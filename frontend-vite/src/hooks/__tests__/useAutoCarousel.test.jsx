import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import useAutoCarousel from "../useAutoCarousel";

const ITEMS = ["a", "b", "c", "d"];

function Row({ name, middle }) {
  const { sectionRef, trackRef, ordered, playing, setPlaying } = useAutoCarousel(ITEMS);
  return (
    <section
      ref={(el) => {
        sectionRef.current = el;
        if (el) el.getBoundingClientRect = () => ({ top: middle - 100, bottom: middle + 100 });
      }}
    >
      <button onClick={() => setPlaying((p) => !p)}>{`${name} ${playing ? "on" : "off"}`}</button>
      <div
        data-testid={name}
        ref={(el) => {
          trackRef.current = el;
          if (el) Object.defineProperty(el, "scrollWidth", { configurable: true, value: 1200 });
        }}
      >
        {ordered.map((item) => <i key={item}>{item}</i>)}
      </div>
    </section>
  );
}

const moved = (name) => screen.getByTestId(name).scrollLeft > 0;
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

describe("useAutoCarousel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.innerHeight = 800;
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("moves only the row nearest the middle of the screen", () => {
    render(<><Row name="near" middle={450} /><Row name="far" middle={700} /></>);
    wait(4500);
    expect(moved("near")).toBe(true);
    expect(moved("far")).toBe(false);
  });

  it("pausing that row does not start its neighbour", () => {
    render(<><Row name="near" middle={450} /><Row name="far" middle={700} /></>);
    fireEvent.click(screen.getByRole("button", { name: "near on" }));
    wait(4500);
    expect(moved("near")).toBe(false);
    expect(moved("far")).toBe(false);
  });
});
