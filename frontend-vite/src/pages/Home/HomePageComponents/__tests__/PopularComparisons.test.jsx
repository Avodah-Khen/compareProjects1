import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const get = vi.fn();
vi.mock("../../../../api/api", () => ({ default: { get: (...args) => get(...args) } }));
vi.mock("../../../../contexts/CityContext", () => ({ useCity: () => ({ city: "Mumbai" }) }));
const compare = { compareList: [], setCompareList: vi.fn() };
vi.mock("../../../../contexts/CompareContext", () => ({ useCompare: () => compare }));
vi.mock("react-hot-toast", () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }) }));
const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

import toast from "react-hot-toast";
import PopularComparisons from "../PopularComparisons";

const home = (id) => ({ _id: id, title: `Home ${id}`, city: "Mumbai", locality: "Powai", price: 1e7, bhk: 2 });
const group = { properties: [home("a"), home("b"), home("c")], compares: 3 };

const renderSection = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><PopularComparisons /></MemoryRouter>
    </QueryClientProvider>
  );

describe("PopularComparisons", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    compare.compareList = [];
    // The full listing, loaded when a comparison is opened (hooks/useProperty)
    vi.stubGlobal("fetch", vi.fn(async (url) => ({ ok: true, json: async () => ({ ...home(url.split("/").pop()), full: true }) })));
  });

  it("adds the homes to what is already compared and opens the compare page", async () => {
    compare.compareList = [home("a"), home("x")];
    get.mockResolvedValue({ data: { popular: true, groups: [group] } });
    renderSection();

    expect(await screen.findByRole("heading", { name: "Popular comparisons in Mumbai" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/api/properties/popular-comparisons?city=Mumbai");
    expect(screen.getByText("3 buyers")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Compare now: Home a, Home b, Home c" }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/compare"));
    const next = compare.setCompareList.mock.calls[0][0](compare.compareList);
    expect(next.map((p) => p._id)).toEqual(["a", "x", "b", "c"]);
    expect(next[2].full).toBe(true);
  });

  it("opens the homes on their own when the list has no room, and can put the old list back", async () => {
    const before = ["a", "x", "y", "z"].map(home);
    compare.compareList = before;
    get.mockResolvedValue({ data: { popular: true, groups: [group] } });
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: /^Compare now: Home a/ }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/compare"));
    expect(compare.setCompareList.mock.calls[0][0].map((p) => p._id)).toEqual(["a", "b", "c"]);

    render(toast.mock.calls[0][0]);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(compare.setCompareList).toHaveBeenLastCalledWith(before);
  });

  it("leaves the list alone when a home can't be loaded", async () => {
    fetch.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    get.mockResolvedValue({ data: { popular: true, groups: [group] } });
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: /^Compare now: Home a/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled(), { timeout: 4000 });
    expect(compare.setCompareList).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("doesn't call similar homes popular", async () => {
    get.mockResolvedValue({ data: { popular: false, groups: [{ properties: group.properties }] } });
    renderSection();

    expect(await screen.findByRole("heading", { name: "Compare similar homes in Mumbai" })).toBeInTheDocument();
    expect(screen.queryByText(/popular|buyers/i)).not.toBeInTheDocument();
  });

  it("shows nothing without comparisons", async () => {
    get.mockResolvedValue({ data: { popular: false, groups: [] } });
    const { container } = renderSection();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("doesn't call groups an admin picked popular or similar", async () => {
    get.mockResolvedValue({ data: { popular: true, picked: 1, groups: [{ properties: group.properties }] } });
    renderSection();
    expect(await screen.findByRole("heading", { name: "Compare homes in Mumbai" })).toBeInTheDocument();
    expect(screen.queryByText(/other buyers|close in price/)).not.toBeInTheDocument();
  });
});
