// The Properties page when an area runs out of homes, and the area alerts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";
import { AuthContext } from "../../../contexts/AuthContext";
import AreaAlerts from "../AreaAlerts";
import Properties from "../../../pages/Properties/Properties";

vi.mock("../../../contexts/CityContext", () => ({ useCity: () => ({ city: "Mumbai", setCity: () => {} }), readStoredCity: () => null }));
vi.mock("../../../config/firebase", () => ({ CustomerAuth: { currentUser: null } }));
vi.mock("../../../database/Seo", () => ({ default: () => null }));
vi.mock("../../../shared/push/suggestPush", () => ({ default: vi.fn() }));
vi.mock("../../property-filters/components/FilterPanel/FilterPanel", () => ({ default: () => null }));
vi.mock("../../properties/components/PropertyCard/PropertyCard", () => ({ default: ({ property }) => <article>{property.title}</article> }));

const home = (id, locality, extra) => ({ _id: id, title: `Home ${id}`, locality, city: "Mumbai", units: [], bhkList: [], ...extra });
const bandra = { area: "Bandra", city: "Mumbai", canAlert: true };
const areas = [{ area: "Khar", city: "Mumbai", km: 2, homes: 40 }, { area: "Naupada", city: "Thane", km: 20, homes: 3 }];
let around;
let nearbyPages;
let list;
let calls;
let alerts;

const Url = () => { const { pathname, search } = useLocation(); return <output data-testid="url">{pathname + search}</output>; };
const open = (path, { user = null, page = <Properties addToCompare={vi.fn()} removeFromCompare={vi.fn()} compareList={[]} /> } = {}) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={{ currentUser: user, loading: false }}>{page}<Url /></AuthContext.Provider>
    </MemoryRouter>
  </QueryClientProvider>
);
const url = () => new URLSearchParams(screen.getByTestId("url").textContent.split("?")[1]);

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  calls = [];
  alerts = [];
  around = { place: bandra, areas, restOfSearch: "", changes: [] };
  nearbyPages = [[home("k1", "Khar", { nearKm: 2 }), home("k2", "Khar", { nearKm: 2 })], [home("n1", "Naupada", { city: "Thane", nearKm: 20 })]];
  list = { data: [home("b1", "Bandra West")], totalProperties: 75, totalProjects: 1, page: 1, totalPages: 1 };
  server.use(
    http.get("*/api/properties/filters", () => HttpResponse.json({})),
    http.get("*/api/properties", () => HttpResponse.json(list)),
    http.get("*/api/properties/nearby", ({ request }) => {
      const params = new URL(request.url).searchParams;
      calls.push(params);
      if (params.get("list") !== "1") return HttpResponse.json(around);
      const page = Number(params.get("page"));
      return HttpResponse.json({ place: bandra, data: nearbyPages[page - 1], page, totalPages: nearbyPages.length });
    }),
    http.get("*/api/customers/area-alerts", () => HttpResponse.json({ alerts })),
    http.post("*/api/customers/area-alerts", async ({ request }) => {
      alerts = [{ _id: "a1", ...(await request.json()) }];
      return HttpResponse.json({ alert: alerts[0] });
    }),
    http.delete("*/api/customers/area-alerts/a1", () => { alerts = []; return HttpResponse.json({ success: true }); }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("after the last home of an area", () => {
  it("shows the nearby homes under their own heading, grouped by area", async () => {
    open("/properties?search=bandra&bhk=2");
    const section = await screen.findByRole("region", { name: "Other nearby areas" });
    expect(section).toHaveTextContent("You've seen all 75 properties in Bandra. The homes below are not in Bandra");
    expect(await within(section).findByRole("heading", { name: /Khar.*About 2 km from Bandra/ })).toBeInTheDocument();
    expect(within(section).getAllByRole("article")).toHaveLength(2);
    expect(within(section).queryByText("Home b1")).not.toBeInTheDocument();
    expect(calls.every((params) => params.get("bhk") === "2")).toBe(true);

    await userEvent.click(within(section).getByRole("button", { name: "Show more nearby homes" }));
    expect(await within(section).findByRole("heading", { name: /Naupada, Thane/ })).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: /Show more/ })).not.toBeInTheDocument();
  });

  it("waits for the last page, and stays away without a place", async () => {
    list = { ...list, totalPages: 3 };
    const { unmount } = open("/properties?search=bandra");
    expect(await screen.findByRole("button", { name: /Khar \(40\)/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Other nearby areas" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(await screen.findByRole("region", { name: "Other nearby areas" })).toBeInTheDocument();
    unmount();

    around = { place: null, areas: [], changes: [] };
    list = { ...list, totalPages: 1 };
    open("/properties?search=gym");
    await screen.findByText("Home b1");
    await waitFor(() => expect(calls.at(-1).get("search")).toBe("gym"));
    expect(screen.queryByText(/Nearby areas|new homes/)).not.toBeInTheDocument();
  });

  it("an area button opens that area with the other filters", async () => {
    around.restOfSearch = "2 bhk";
    open("/properties?search=2+bhk+bandra&furnishing=Furnished");
    await userEvent.click(await screen.findByRole("button", { name: /Khar \(40\)/ }));
    expect(Object.fromEntries(url())).toEqual({ search: "2 bhk", furnishing: "Furnished", city: "Mumbai", locality: "Khar" });
  });

  it("few homes: says which change finds more, and makes it", async () => {
    around.changes = [
      { key: "priceMax", value: 35000000, more: 18 },
      { key: "bhk", value: ["2", "3"], added: 3, more: 1 },
      { key: "furnishing", value: null, more: 1 },
    ];
    open("/properties?search=bandra&priceMin=100&priceMax=30000000&bhk=2&furnishing=Furnished");
    await userEvent.click(await screen.findByRole("button", { name: /Raise the budget to ₹3.5 Cr 18 more homes/ }));
    expect([url().get("priceMin"), url().get("priceMax")]).toEqual(["100", "35000000"]);
    await userEvent.click(await screen.findByRole("button", { name: /Include 3 BHK 1 more home$/ }));
    expect(url().getAll("bhk")).toEqual(["2", "3"]);
    await userEvent.click(await screen.findByRole("button", { name: /Any furnishing/ }));
    expect(url().get("furnishing")).toBeNull();
  });
});

describe("tell me about new homes", () => {
  it("saves the area for a logged-in customer, and says so", async () => {
    open("/properties?search=bandra&intent=rent", { user: { _id: "c1" } });
    await userEvent.click(await screen.findByRole("button", { name: "Tell me about new homes" }));
    expect(await screen.findByText(/We'll tell you about new homes in Bandra/)).toBeInTheDocument();
    expect(alerts).toMatchObject([{ city: "Mumbai", area: "Bandra", rent: true }]);
  });

  it("sends a visitor to the login", async () => {
    open("/properties?search=bandra");
    await userEvent.click(await screen.findByRole("button", { name: "Tell me about new homes" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("/customer-login"), { timeout: 3000 });
    expect(alerts).toEqual([]);
  });

  it("Settings lists the areas and removes one", async () => {
    alerts = [{ _id: "a1", city: "Mumbai", area: "Bandra", rent: false }];
    open("/", { user: { _id: "c1" }, page: <AreaAlerts /> });
    await userEvent.click(await screen.findByRole("button", { name: "Remove Bandra, Mumbai, Buy" }));
    expect(await screen.findByText(/No areas yet/)).toBeInTheDocument();
  });
});
