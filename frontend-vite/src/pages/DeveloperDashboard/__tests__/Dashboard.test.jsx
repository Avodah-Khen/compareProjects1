import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import API from "../../../api/api";
import Dashboard from "../Dashboard";

vi.mock("../../../api/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../../../features/developer-dashboard/property-form/SellPropertyForm", () => ({ default: () => null }));
vi.mock("../../../shared/NotificationBell/NotificationBell", () => ({ default: () => null }));

describe("developer dashboard", () => {
  it("counts all, live and pending listings", async () => {
    const statuses = ["approved", "approved", "pending", "rejected"];
    API.get.mockImplementation((url) => Promise.resolve({
      data: url === "/api/auth/me" ? { user: { displayName: "Acme", username: "acme" } }
        : statuses.map((status, i) => ({ _id: `p${i}`, title: `Flat ${i}`, status, price: 5000000 })),
    }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard?tab=properties"]}><Dashboard /></MemoryRouter>
      </QueryClientProvider>
    );
    const total = await screen.findByText("Total");
    expect([...total.closest("dl").children].map((el) => el.textContent)).toEqual(["Total4", "Live2", "Pending1"]);
    expect(screen.getAllByRole("link", { name: /View live/ })).toHaveLength(2);
  });
});
