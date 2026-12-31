import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthContext } from "../../../contexts/AuthContext";
import ShortlistPage from "../ShortlistPage";

vi.mock("../../../contexts/AuthContext", async () => ({ AuthContext: (await import("react")).createContext() }));
vi.mock("../../../features/customer-dashboard/CustomerProfileDashComponents/tabs/ShortlistTab", () => ({
  default: () => <p>the saved homes</p>,
}));

const open = (auth) =>
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={["/shortlist"]}>
        <Routes>
          <Route path="/shortlist" element={<ShortlistPage />} />
          <Route path="/customer-profile" element={<p>profile</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

describe("ShortlistPage", () => {
  it("shows a visitor their saved homes", () => {
    open({ currentUser: null });
    expect(screen.getByText("the saved homes")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/customer-login");
  });

  it("sends a customer to the same list in their profile", () => {
    open({ currentUser: { _id: "1" } });
    expect(screen.getByText("profile")).toBeInTheDocument();
  });
});
