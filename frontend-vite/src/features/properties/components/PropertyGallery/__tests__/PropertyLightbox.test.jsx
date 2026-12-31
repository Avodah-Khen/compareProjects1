import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PropertyLightbox from "../PropertyLightbox";
import { fallbackImg } from "../../../../../utils/propertyHelpers";

const media = ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/tour.mp4"];
const originalShowModal = HTMLDialogElement.prototype.showModal;

const open = (props = {}) => {
  const onClose = vi.fn();
  return { onClose, ...render(<PropertyLightbox media={media} initialIndex={0} onClose={onClose} {...props} />) };
};
const photo = () => screen.getByAltText(/^Property photo/);

beforeEach(() => {
  // jsdom has no showModal
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
});
afterEach(() => { HTMLDialogElement.prototype.showModal = originalShowModal; });

describe("PropertyLightbox", () => {
  it("starts on the chosen photo and loads it straight away", () => {
    open({ initialIndex: 1 });
    expect(photo()).toHaveAttribute("src", media[1]);
    expect(photo()).not.toHaveAttribute("loading", "lazy");
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
  });

  it("shows a spinner until the photo has loaded", () => {
    open();
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.load(photo());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("moves with the arrows, keyboard and thumbnails, wrapping at the ends", () => {
    const { container } = open();
    fireEvent.click(screen.getByRole("button", { name: "Previous photo" }));
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    expect(container.querySelector("video")).toHaveAttribute("src", media[2]);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show photo 2" }));
    expect(photo()).toHaveAttribute("src", media[1]);
  });

  it("moves on a sideways swipe but not a vertical one", () => {
    open();
    const swipe = (x, y) => {
      fireEvent.touchStart(photo(), { touches: [{ clientX: 200, clientY: 200 }] });
      fireEvent.touchEnd(photo(), { changedTouches: [{ clientX: x, clientY: y }] });
    };
    swipe(180, 20);
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    swipe(80, 210);
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
  });

  it("falls back to the placeholder and hides the controls for a single photo", () => {
    open({ media: [media[0]] });
    fireEvent.error(photo());
    expect(photo().src).toContain(fallbackImg);
    expect(screen.queryByRole("button", { name: "Next photo" })).not.toBeInTheDocument();
  });

  it("slides the old photo out in the right direction, then removes it", () => {
    const { container } = open();
    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    const leaving = container.querySelector("[data-leaving]");
    expect(leaving).toHaveAttribute("src", media[0]);
    expect(leaving.parentElement).toHaveAttribute("data-direction", "next");
    fireEvent.animationEnd(leaving);
    expect(container.querySelector("[data-leaving]")).toBeNull();
    expect(photo()).toHaveAttribute("src", media[1]);
  });

  it("closes after the fade-out, and gives page scrolling back", () => {
    const { onClose, unmount } = open();
    expect(document.documentElement.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("button", { name: "Close gallery" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.animationEnd(photo()); // a photo's own animation must not close the viewer
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.animationEnd(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(document.documentElement.style.overflow).toBe("");
  });
});
