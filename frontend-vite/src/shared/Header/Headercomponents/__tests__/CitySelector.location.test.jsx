import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import toast from "react-hot-toast";

import API from "../../../../api/api";
import { CityProvider } from "../../../../contexts/CityContext";
import { matchCity } from "../../../../utils/matchCity";
import { matchAreas } from "../../../../utils/matchAreas";
import CitySelector from "../CitySelector";

vi.mock("../../../../api/api", () => ({ default: { get: vi.fn() } }));
vi.mock("../../../../database/cityAreas.json", () => ({ default: { Mumbai: [["Khar", 19.072, 72.834], ["Bandra East", 19.062, 72.85]], "Navi Mumbai": [["Kharghar", 19.047, 73.07]] } }));
vi.mock("react-hot-toast", () => ({ default: Object.assign(vi.fn(), { error: vi.fn() }) }));

const getPosition = vi.fn();
const clearWatch = vi.fn();
// Real browsers answer after watchPosition has returned
const later = (fn) => { setTimeout(fn, 0); return 1; };
const at = (accuracy, latitude = 18.55912) => ({ coords: { latitude, longitude: 73.78681, accuracy } });
const place = { title: "Baner", road: "Baner Road", address: "12, Baner Road, Baner, Pune, Maharashtra, 411045", areas: ["Pune", "Maharashtra"] };

const Url = () => { const { pathname, search } = useLocation(); return <output data-testid="url">{pathname + search}</output>; };
const open = (path = "/") => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <CityProvider><CitySelector /></CityProvider>
        <Url />
      </MemoryRouter>
    </QueryClientProvider>
  );
};
const drawer = () => screen.queryByRole("region", { name: "See homes near you" });
const trigger = () => screen.getByRole("button", { expanded: false });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  window.isSecureContext = true;
  getPosition.mockImplementation((ok) => later(() => ok(at(20))));
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition: getPosition, clearWatch } });
  API.get.mockResolvedValue({ data: place });
});
afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
  delete navigator.geolocation;
});

describe("matchCity", () => {
  it.each([
    [["Mumbai Suburban", "Maharashtra"], "Mumbai"],
    [["Navi Mumbai", "Thane"], "Navi Mumbai"],
    [["Bengaluru"], "Bangalore"],
    [["North Goa", "Goa"], "Goa"],
    [["Jaipur", "Rajasthan"], null],
  ])("%j -> %s", (areas, city) => expect(matchCity(areas)).toBe(city));
});

describe("matchAreas", () => {
  const areas = {
    "Navi Mumbai": [["Kharghar", 19.047, 73.07]],
    Mumbai: [["Khar", 19.072, 72.834], ["Bandra West", 19.058, 72.83], ["Bandra East", 19.062, 72.85], ["Andheri East", 19.12, 72.85]],
    Pune: [["Gandhi Nagar", 18.5, 73.9]],
    Thane: [["Gandhi Nagar", 19.2, 72.9]],
  };
  it.each([
    ["khar", ["Khar", "Kharghar"]],
    ["khar east", ["Khar"]], // the map has no "Khar East"
    ["bandra east", ["Bandra East"]],
    ["bandra e", ["Bandra East"]],
    ["andh ea", ["Andheri East"]],
    ["zzz", []],
    ["--", []],
  ])("%s -> %j", (text, titles) => expect(matchAreas(areas, text).map(({ title }) => title)).toEqual(titles));

  it("puts the selected city first on a tie", () => {
    expect(matchAreas(areas, "gandhi", "Thane")[0]).toEqual({ title: "Gandhi Nagar", subtitle: "Thane", city: "Thane", near: "19.2,72.9" });
  });
});

describe("CitySelector location", () => {
  it("brings up the browser's own question on Home, without a popup of ours", async () => {
    let answer;
    getPosition.mockImplementation((ok) => { answer = () => ok(at(20)); return 1; });
    open();
    await waitFor(() => expect(getPosition).toHaveBeenCalledOnce());
    expect(drawer()).toBeNull();
    expect(trigger()).toHaveTextContent("Mumbai"); // not "Locating…" while it is unanswered
    answer();
    expect(await screen.findByText("Baner")).toBeInTheDocument();
    expect(API.get).toHaveBeenCalledWith("/api/geocode/reverse", { params: { lat: "18.5591", lon: "73.7868" } });
    expect(localStorage.getItem("selectedCity")).toBe("Pune");
  });

  it("doesn't ask again, on other pages, or over a link with a city", async () => {
    open("/compare");
    cleanup();
    open("/?city=Pune");
    cleanup();
    sessionStorage.setItem("locationAsked", "1");
    open("/");
    await Promise.resolve();
    expect(drawer()).toBeNull();
    expect(getPosition).not.toHaveBeenCalled();
  });

  it("asks once per visit, also with a saved city", async () => {
    localStorage.setItem("selectedCity", "Mumbai");
    getPosition.mockImplementation((_ok, fail) => later(() => fail({ code: 1 })));
    open();
    await waitFor(() => expect(drawer()).toBeInTheDocument());
    expect(toast.error).not.toHaveBeenCalled();
    cleanup();
    open();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(getPosition).toHaveBeenCalledOnce();
    expect(drawer()).toBeNull();
    cleanup();
    sessionStorage.clear(); // a new visit
    open();
    await waitFor(() => expect(getPosition).toHaveBeenCalledTimes(2));
  });

  describe("the drawer under the location", () => {
    const permission = (...states) =>
      Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: async () => ({ state: states.length > 1 ? states.shift() : states[0] }) } });
    afterEach(() => {
      vi.useRealTimers();
      delete navigator.permissions;
    });

    it("question closed: its button asks the browser again", async () => {
      permission("prompt");
      getPosition.mockImplementationOnce((_ok, fail) => later(() => fail({ code: 1 })));
      open();
      fireEvent.click(await screen.findByRole("button", { name: "Allow location" }));
      expect(await screen.findByText("Baner")).toBeInTheDocument();
      expect(drawer()).toBeNull();
    });

    it("just blocked: offers the areas, which opens the city menu", async () => {
      permission("prompt", "denied");
      getPosition.mockImplementation((_ok, fail) => later(() => fail({ code: 1 })));
      open();
      expect(await screen.findByText(/Location is blocked/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Choose my area" }));
      expect(screen.getByRole("textbox", { name: "Search city, area or road" })).toBeInTheDocument();
      expect(drawer()).toBeNull();
    });

    it("blocked on an earlier visit: shows once, without asking the browser; Escape closes it", async () => {
      permission("denied");
      open();
      expect(await screen.findByText(/Location is blocked/)).toBeInTheDocument();
      expect(getPosition).not.toHaveBeenCalled();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(drawer()).toBeNull();
      cleanup();
      open();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(drawer()).toBeNull();
    });

    it.each([["granted", "Baner"], ["prompt", "Allow location"]])("blocked: shows the steps, and notices a change to %s in the settings", async (state, shown) => {
      const status = Object.assign(new EventTarget(), { state: "denied" });
      const listen = vi.spyOn(status, "addEventListener");
      Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: async () => status } });
      open();
      fireEvent.click(await screen.findByRole("button", { name: "Turn on location" }));
      expect(screen.getByText(/set Location to Allow/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "I've turned it on" })).toBeInTheDocument();
      expect(getPosition).not.toHaveBeenCalled();
      await waitFor(() => expect(listen).toHaveBeenCalled()); // it listens a moment after the drawer shows
      status.state = state;
      status.dispatchEvent(new Event("change"));
      expect(await screen.findByText(shown)).toBeInTheDocument();
      expect(screen.queryByText(/Location is blocked/)).toBeNull();
    });

    it("no answer: shows after a while, and goes when they allow it after all", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      permission("prompt");
      let answer;
      getPosition.mockImplementation((ok) => { answer = () => ok(at(20)); return 1; });
      open();
      await waitFor(() => expect(getPosition).toHaveBeenCalledOnce());
      await vi.advanceTimersByTimeAsync(7000);
      expect(drawer()).toBeNull();
      await vi.advanceTimersByTimeAsync(1500);
      expect(await screen.findByRole("button", { name: "Allow location" })).toBeInTheDocument();
      answer();
      expect(await screen.findByText("Baner")).toBeInTheDocument();
      expect(drawer()).toBeNull();
    });
  });

  it("allowed only for the last visit: looks again", async () => {
    localStorage.setItem("selectedCity", "Mumbai");
    localStorage.setItem("detectedPlace", JSON.stringify({ title: "Khar", address: "", city: "Mumbai", near: "19.055,72.834", at: 1 }));
    open();
    expect(await screen.findByText("Baner")).toBeInTheDocument();
    expect(drawer()).toBeNull();
  });

  describe("already allowed", () => {
    beforeEach(() => {
      Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: async () => ({ state: "granted" }) } });
    });
    afterEach(() => { delete navigator.permissions; });

    it("finds the location by itself, also with a saved city, and shows that it is looking", async () => {
      localStorage.setItem("selectedCity", "Mumbai");
      sessionStorage.setItem("locationAsked", "1");
      getPosition.mockImplementation((ok) => { setTimeout(() => ok(at(20)), 100); return 1; });
      open();
      expect(await screen.findByText("Locating…")).toBeInTheDocument();
      expect(await screen.findByText("Baner")).toBeInTheDocument();
      expect(screen.queryByText("Locating…")).toBeNull();
      expect(drawer()).toBeNull();
    });

    it("keeps a city chosen by hand on the next visit", async () => {
      open("/compare");
      fireEvent.click(trigger());
      fireEvent.click(screen.getByRole("option", { name: "Thane" }));
      cleanup();
      open();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(trigger()).toHaveTextContent("Thane");
      expect(getPosition).not.toHaveBeenCalled();
    });

    it("typing in the menu stops it", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [] }) }));
      getPosition.mockImplementation((ok) => { setTimeout(() => ok(at(20)), 50); return 1; });
      open();
      await screen.findByText("Locating…");
      fireEvent.click(trigger());
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "th" } });
      await new Promise((resolve) => setTimeout(resolve, 120));
      expect(screen.getByRole("textbox")).toHaveValue("th");
      expect(localStorage.getItem("detectedPlace")).toBeNull();
    });
  });

  it("picking a city by hand replaces the address", async () => {
    open();
    await screen.findByText("Baner");
    fireEvent.click(trigger());
    expect(screen.getByRole("button", { name: /Your current location\s*Baner\s*Baner Road, Pune/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "Thane" }));
    expect(trigger()).toHaveTextContent("Thane");
    expect(localStorage.getItem("detectedPlace")).toBeNull();
  });

  it("a blocked permission shows how to turn it on, and trying again works", async () => {
    getPosition.mockImplementation((_ok, fail) => later(() => fail({ code: 1 })));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    expect(await screen.findByText(/Location is blocked/)).toBeInTheDocument();
    expect(localStorage.getItem("selectedCity")).toBeNull();
    getPosition.mockImplementation((ok) => later(() => ok(at(20))));
    fireEvent.click(screen.getByRole("button", { name: "I've turned it on" }));
    await waitFor(() => expect(localStorage.getItem("selectedCity")).toBe("Pune"));
    expect(drawer()).toBeNull();
  });

  it.each([2, 3])("allowed but no position (code %i): uses the connection's city, without an address", async (code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ city: "Thane", region: "Maharashtra" }) }));
    getPosition.mockImplementation((_ok, fail) => later(() => fail({ code })));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await waitFor(() => expect(localStorage.getItem("selectedCity")).toBe("Thane"));
    expect(localStorage.getItem("detectedPlace")).toBeNull();
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/internet connection/), expect.anything());
  });

  it("waits for a sharper reading and uses the best one", async () => {
    getPosition.mockImplementation((ok) => later(() => { ok(at(900, 18.1)); ok(at(30)); }));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await screen.findByText("Baner");
    expect(API.get).toHaveBeenCalledTimes(1);
    expect(API.get.mock.calls[0][1].params.lat).toBe("18.5591");
    expect(clearWatch).toHaveBeenCalledWith(1);
  });

  it("a rough position sets only the city", async () => {
    getPosition.mockImplementation((ok) => later(() => ok(at(5000))));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringMatching(/within 5 km/), expect.anything()), { timeout: 8000 });
    expect(localStorage.getItem("selectedCity")).toBe("Pune");
    expect(localStorage.getItem("detectedPlace")).toBeNull();
  }, 10_000);

  it("a blocked permission never looks up the connection", async () => {
    vi.stubGlobal("fetch", vi.fn());
    getPosition.mockImplementation((_ok, fail) => later(() => fail({ code: 1 })));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await screen.findByText(/Location is blocked/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a failed address lookup says so, without the blocked popup", async () => {
    API.get.mockRejectedValue({ isAxiosError: true, code: "ERR_BAD_REQUEST" });
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Couldn't find/), expect.anything()));
    expect(drawer()).toBeNull();
  });
});

describe("CitySelector suggestions", () => {
  const feature = (name, city, extra = {}) => ({
    properties: { name, city, state: "Maharashtra", countrycode: "IN", ...extra },
    geometry: { coordinates: [72.83401, 19.05512] },
  });
  const photon = (...features) =>
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features }) }));
  const type = (value) => {
    fireEvent.click(trigger());
    const input = screen.getByRole("textbox", { name: "Search city, area or road" });
    fireEvent.change(input, { target: { value } });
    return input;
  };

  it("suggests places while typing; picking one makes it the location and keeps the filters", async () => {
    photon(
      feature("Bandra West", "Mumbai", { district: "H/W Ward" }),
      feature("Bandra West", "Mumbai", { district: "H/W Ward" }), // mapped twice
      feature("Bandra", "Kanpur", { state: "Uttar Pradesh" }), // no listings there
      feature("Bandra", "Mumbai", { countrycode: "LK" }),
    );
    open("/properties?city=Pune&locality=Baner&bhk=2");
    type("bandra");
    const option = await screen.findByRole("option", { name: /Bandra West/ });
    await screen.findByRole("option", { name: /Bandra East/ }); // our own list loads separately
    expect(screen.getAllByRole("option", { name: /Bandra/ })).toHaveLength(2);
    expect(option).toHaveTextContent("Bandra WestMumbai, Maharashtra");
    fireEvent.click(option);
    expect(trigger()).toHaveTextContent("Bandra West");
    expect(screen.getByTestId("url")).toHaveTextContent("/properties?city=Mumbai&bhk=2");
    expect(JSON.parse(localStorage.getItem("detectedPlace"))).toMatchObject({ near: "19.055,72.834", city: "Mumbai", picked: true });
    fireEvent.click(trigger());
    expect(screen.getByRole("button", { name: "Use my current location" })).toBeInTheDocument();
  });

  it("a chosen place isn't replaced by the current position on the next visit", async () => {
    localStorage.setItem("selectedCity", "Mumbai");
    localStorage.setItem("detectedPlace", JSON.stringify({ title: "Bandra West", city: "Mumbai", near: "19.055,72.834", picked: true }));
    const query = vi.fn().mockResolvedValue({ state: "granted" });
    Object.defineProperty(navigator, "permissions", { configurable: true, value: { query } });
    open("/");
    await new Promise((resolve) => setTimeout(resolve, 20));
    delete navigator.permissions;
    expect(trigger()).toHaveTextContent("Bandra West");
    expect(getPosition).not.toHaveBeenCalled();
  });

  it("finds an area in our own list while Photon is down", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    open("/compare");
    type("khar east");
    fireEvent.click(await screen.findByRole("option", { name: /Khar\s*Mumbai/ }));
    expect(trigger()).toHaveTextContent("Khar");
    expect(API.get).not.toHaveBeenCalled();
  });

  it("falls back to the areas with listings and opens them", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    API.get.mockResolvedValue({ data: { results: [
      { type: "locality", label: "Pokharan Road, Thane", city: "Thane", localities: ["Pokharan Road"] },
    ] } });
    open("/compare");
    type("pokha");
    expect(screen.getByRole("status", { name: "Searching" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("option", { name: /Pokharan Road/ }));
    expect(screen.getByTestId("url")).toHaveTextContent("/properties?city=Thane&locality=Pokharan+Road");
  });

  it("Enter takes the first suggestion", () => {
    photon();
    open("/compare");
    fireEvent.keyDown(type("than"), { key: "Enter" });
    expect(trigger()).toHaveTextContent("Thane");
    expect(screen.getByTestId("url")).toHaveTextContent("/compare");
  });

  it("says when nothing matches, also when the lookups fail", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    API.get.mockRejectedValue(new Error("offline"));
    open("/compare");
    type("zzz");
    expect(await screen.findByText(/No place found for/)).toBeInTheDocument();
  });
});
