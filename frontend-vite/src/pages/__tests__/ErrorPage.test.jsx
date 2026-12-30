import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ErrorPage from "../ErrorPage";

vi.mock("../../database/Seo", () => ({ default: () => null }));

describe("ErrorPage", () => {
  it("says the page is missing and links to pages that exist", () => {
    render(<MemoryRouter><ErrorPage /></MemoryRouter>);

    expect(screen.getByRole("heading", { level: 1, name: "We can't find that page" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse properties" })).toHaveAttribute("href", "/properties");
    expect(screen.getByRole("link", { name: "Go to home page" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Visit Support & Help" })).toHaveAttribute("href", "/supportHelp");
  });
});
