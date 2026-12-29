import { it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { HeaderAuthSection } from "../HeaderAuthSection";

it("shows a quiet placeholder, not the word Loading, while the account loads", () => {
  render(<HeaderAuthSection loading />);
  expect(screen.getByRole("status", { name: "Loading your account" })).toBeEmptyDOMElement();
});
