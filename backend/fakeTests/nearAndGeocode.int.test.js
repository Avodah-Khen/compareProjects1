// "Nearest first" (?near=lat,lng) and GET /api/geocode/reverse.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty, createCustomer } from "./helpers/fixtures.js";
import { clearCache } from "../utils/withCache.js";
import { correctedByNeighbours, toPlace } from "../controllers/geocodeController.js";
import { parseNear } from "../utils/near.js";
import { LISTED_BY, OWNER_MODEL } from "../constants/roles.js";

const NEAR = "19.230,72.850";

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(async () => {
  vi.unstubAllGlobals();
  clearCache();
  await clearTestDb();
});

const listing = (title, lat, lng, extra = {}) =>
  createProperty({ title, status: "approved", featured: true, city: "Mumbai", coordinates: { lat, lng }, ...extra });

describe("?near", () => {
  it.each(["", "abc", "91,10", "1,2,3", undefined, ["1,2"]])("ignores an invalid value: %s", (value) => {
    expect(parseNear(value)).toBeNull();
  });

  it.each(["/api/properties", "/api/properties/featured"])("%s lists the nearest first and doesn't return the distance", async (url) => {
    await listing("Close", 19.231, 72.851);
    await listing("Far", 18.92, 72.83);
    const res = await request(app).get(url).query({ near: NEAR, city: "Mumbai", limit: 5 });
    const items = res.body.data ?? res.body;
    expect(items.map((p) => p.title)).toEqual(["Close", "Far"]);
    expect(items[0]).not.toHaveProperty("distance");
  });

  it.each(["/api/properties", "/api/properties/featured"])("%s never ranks a private listing by its hidden spot", async (url) => {
    const customer = await createCustomer();
    const owner = { listedBy: LISTED_BY.OWNER, ownerModel: OWNER_MODEL.CUSTOMER, userId: customer._id };
    await listing("Hidden", 19.23, 72.85, owner);
    await listing("Shown", 19.24, 72.86, { ...owner, showExactLocation: true });
    await listing("Developer", 18.92, 72.83);
    const res = await request(app).get(url).query({ near: NEAR, limit: 5 });
    expect((res.body.data ?? res.body).map((p) => p.title)).toEqual(["Shown", "Developer", "Hidden"]);
  });

  it("an explicit sort wins", async () => {
    await listing("Close", 19.231, 72.851, { price: 900 });
    await listing("Far", 18.92, 72.83, { price: 100 });
    const res = await request(app).get("/api/properties").query({ near: NEAR, sortBy: "price-low-high" });
    expect(res.body.data.map((p) => p.title)).toEqual(["Far", "Close"]);
  });
});

describe("GET /api/geocode/reverse", () => {
  const answer = {
    display_name: "SV Road, Borivali West, Mumbai Suburban, Maharashtra, 400092, India",
    address: { road: "SV Road", suburb: "Borivali West", state_district: "Mumbai Suburban", state: "Maharashtra" },
  };

  it("returns the place, sends rounded coordinates, and caches", async () => {
    const fetchMock = vi.fn(async (url) => ({ ok: true, json: async () => (url.includes("photon") ? { features: [] } : url.includes("zoom=13") ? { name: "Borivali West", addresstype: "suburb" } : answer) }));
    vi.stubGlobal("fetch", fetchMock);
    const get = () => request(app).get("/api/geocode/reverse").query({ lat: 19.2304567, lon: 72.8501234 });
    const res = await get();
    await get();
    expect(res.body).toEqual({
      title: "Borivali West",
      road: "SV Road",
      address: "SV Road, Borivali West, Mumbai Suburban, Maharashtra, 400092",
      areas: ["Mumbai Suburban", "Maharashtra"],
    });
    expect(fetchMock).toHaveBeenCalledTimes(3); // Nominatim twice and Photon, once each
    expect(fetchMock.mock.calls[1][0]).toContain("lat=19.2305&lon=72.8501&");
  });

  // Real positions and Nominatim answers, 30 Dec 2026
  it.each([
    ["Hill Road", 19.055, 72.8305, "Bandra West"],
    ["Khar station", 19.0695, 72.8385, "Khar"],
  ])("between Bandra West and Khar, names the closer one: %s", async (_name, lat, lon, title) => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.includes("photon")) return { ok: false, status: 503 };
      const body = url.includes("/search?")
        ? [{ lat: "19.0725", lon: "72.8337", addresstype: "suburb" }, { lat: "19.055", lon: "72.8305", addresstype: "restaurant" }]
        : url.includes("zoom=13")
          ? { name: "Bandra West", addresstype: "suburb", lat: "19.0583", lon: "72.8303" }
          : { display_name: "Some Road, Khar, H/W Ward, Mumbai, Maharashtra, India", address: { road: "Some Road", suburb: "Khar", city: "Mumbai" } };
      return { ok: true, json: async () => body };
    }));
    const res = await request(app).get("/api/geocode/reverse").query({ lat, lon });
    expect(res.body).toMatchObject({ title, address: `Some Road, ${title}, H/W Ward, Mumbai, Maharashtra` });
  });

  it("keeps the first name on a near tie, or when the second check fails", async () => {
    const malad = { display_name: "Kurar, Malad East, Mumbai, India", address: { suburb: "Malad East", city: "Mumbai" } };
    let widerUp = true;
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.includes("photon") || (url.includes("zoom=13") && !widerUp)) return { ok: false, status: 503 };
      const body = url.includes("/search?")
        ? [{ lat: "19.0100", lon: "72.8", addresstype: "suburb" }]
        : url.includes("zoom=13") ? { name: "Dindoshi", addresstype: "suburb", lat: "18.9905", lon: "72.8" } : malad;
      return { ok: true, json: async () => body };
    }));
    const title = async (lat) => (await request(app).get("/api/geocode/reverse").query({ lat, lon: 72.8 })).body.title;
    expect(await title(19)).toBe("Malad East");
    widerUp = false;
    expect(await title(18.99)).toBe("Malad East");
  });

  it("names the locality, not the municipal ward", () => {
    expect(toPlace({ address: { suburb: "R/C Ward", quarter: "Shimpoli", neighbourhood: "Govind Nagar" } }).title).toBe("Shimpoli");
  });

  it("near a border, uses the locality of the places around when their PIN code differs", () => {
    const border = {
      display_name: "Kandivali East, R/S Ward, Mumbai Zone 4, Mumbai, Maharashtra, 400101, India",
      address: { suburb: "Kandivali East", city_district: "Mumbai Zone 4", city: "Mumbai", state: "Maharashtra", postcode: "400101" },
    };
    const malad = { locality: "Malad East", postcode: "400097" };
    expect(toPlace(correctedByNeighbours(border, [malad, malad, { postcode: "400097" }]))).toMatchObject({
      title: "Malad East",
      address: "Malad East, Mumbai Zone 4, Mumbai, Maharashtra, 400097",
    });
    // Same PIN code, no clear majority, or no answer: unchanged
    const kandivali = { locality: "Thakur Village", postcode: "400101" };
    for (const around of [[kandivali], [malad, kandivali], []]) {
      expect(correctedByNeighbours(border, around)).toBe(border);
    }
  });

  it("rejects bad coordinates and reports an upstream failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    expect((await request(app).get("/api/geocode/reverse").query({ lat: "x", lon: 1 })).status).toBe(400);
    expect((await request(app).get("/api/geocode/reverse").query({ lat: 1, lon: 1 })).status).toBe(502);
  });
});
