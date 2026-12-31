// What comes after the last result: areas around the place, their homes, and which filter to change.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";

const userId = new mongoose.Types.ObjectId();
const live = (title, locality, overrides) => createProperty({ userId, title, locality, status: "approved", ...overrides });
const get = async (query) => {
  const res = await request(app).get("/api/properties/nearby").query(query);
  expect(res.status).toBe(200);
  return res.body;
};
const titles = ({ data }) => data.map((p) => p.title);
const names = ({ areas }) => areas.map((a) => a.area);

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  await clearTestDb();
  invalidatePropertyCaches();
});

// Real positions (constants/cityAreas.json): Khar is next to Bandra, Colaba is far, Borivali farther
const seed = () => Promise.all([
  live("Sea View", "Bandra West", { bhk: 2 }),
  live("Hill View", "Bandra East", { bhk: 3 }),
  live("Khar home", "Khar", { bhk: 2 }),
  live("Khar big", "Khar", { bhk: 4 }),
  live("Colaba home", "Colaba", { bhk: 2 }),
  live("Hidden", "Khar", { bhk: 2, status: "pending" }),
  live("To rent", "Khar", { bhk: 2, listingType: "rent" }),
  live("Pune home", "Baner", { city: "Pune", bhk: 2 }),
]);

describe("GET /api/properties/nearby", () => {
  it("lists the areas around a searched place, nearest first, with their homes", async () => {
    await seed();
    const body = await get({ search: "bandra" });
    expect(body.place).toEqual({ area: "Bandra", city: "Mumbai", canAlert: true });
    expect(body.areas).toMatchObject([{ area: "Khar", city: "Mumbai", homes: 2 }, { area: "Colaba", homes: 1 }]);
    expect(body.areas[0].km).toBeLessThan(body.areas[1].km);

    const list = await get({ search: "bandra", list: 1 });
    expect(titles(list).slice(0, 2).sort()).toEqual(["Khar big", "Khar home"]);
    expect(titles(list)[2]).toBe("Colaba home");
    expect(list).toMatchObject({ totalProperties: 3, totalPages: 1 });
    expect(list.data[0].nearKm).toBe(body.areas[0].km);
  });

  it("keeps the filters, typed or picked, and says what stays when another area is opened", async () => {
    await seed();
    expect(titles(await get({ search: "2 bhk in bandra", list: 1 }))).toEqual(["Khar home", "Colaba home"]);
    expect((await get({ search: "2 bhk in bandra" })).restOfSearch).toBe("2 bhk");
    expect(titles(await get({ search: "bandra", bhk: 4, list: 1 }))).toEqual(["Khar big"]);
    expect(titles(await get({ search: "bandra", intent: "rent", list: 1 }))).toEqual(["To rent"]);
  });

  it("knows a picked area, several of them, and two words for one place", async () => {
    await seed();
    const west = await get({ city: "Mumbai", locality: "Bandra West" });
    expect(west.place.area).toBe("Bandra West");
    expect(names(west).sort()).toEqual(["Bandra East", "Colaba", "Khar"]);
    expect((await get({ city: "Mumbai", locality: ["Bandra West", "Bandra East"] })).place).toMatchObject({ area: "Bandra", canAlert: true });
    expect((await get({ city: "Mumbai", locality: ["Khar", "Colaba"] })).place).toMatchObject({ area: "Khar and 1 more", canAlert: false });
    const typed = await get({ search: "bandra west" });
    expect(typed.place.area).toBe("Bandra West");
    expect(names(typed)).toContain("Bandra East");
  });

  it("never repeats a home that the search already found", async () => {
    await live("Sea View", "Bandra West");
    await live("Near Bandra station", "Khar"); // found by its title
    expect(titles(await get({ search: "bandra", list: 1 }))).toEqual([]);
  });

  it("starts from a real area that has no homes, and from a misspelled one", async () => {
    await seed();
    const empty = await get({ search: "santacruz west" });
    expect(empty.place).toMatchObject({ area: "Santacruz West", city: "Mumbai" });
    expect(names(empty)[0]).toBe("Khar");
    expect((await get({ search: "bandraa" })).place.area).toBe("Bandra");
  });

  it("goes from a whole city to the next one, and says nothing without a place", async () => {
    await live("Thane home", "Naupada", { city: "Thane" });
    await seed();
    const city = await get({ city: "Mumbai" });
    expect(city.place).toEqual({ area: "", city: "Mumbai", canAlert: true });
    expect(city.areas.map((a) => a.city)).toEqual(["Thane"]);
    expect(await get({})).toMatchObject({ place: null, areas: [] });
    expect(await get({ list: 1 })).toMatchObject({ data: [], totalPages: 0 });
    expect(await get({ search: { $ne: 1 }, locality: { $gt: "" }, city: { $ne: 1 } })).toMatchObject({ place: null });
  });

  it("doesn't return the exact spot of an owner's home", async () => {
    await seed();
    await live("Owner's", "Khar", { bhk: 5, listedBy: "owner", ownerModel: "Customer", address: "9 Secret Lane", coordinates: { lat: 19.07, lng: 72.83 } });
    const [home] = (await get({ search: "bandra", bhk: 5, list: 1 })).data;
    expect(home.title).toBe("Owner's");
    expect(home).not.toHaveProperty("address");
    expect(home).not.toHaveProperty("coordinates");
  });
});

describe("which filter to change when few homes are found", () => {
  it("offers a higher budget, another size and dropping a filter, with how many more", async () => {
    await live("Now", "Khar", { bhk: 2, price: 28_000_000, furnishing: "Furnished" });
    await live("Dearer", "Khar", { bhk: 2, price: 33_000_000, furnishing: "Furnished" });
    await live("Bigger", "Khar", { bhk: 3, price: 29_000_000, furnishing: "Furnished" });
    await live("Bare", "Khar", { bhk: 2, price: 20_000_000 });
    await live("Bare 2", "Khar", { bhk: 2, price: 20_000_000 });
    const { changes } = await get({ city: "Mumbai", locality: "Khar", bhk: 2, priceMax: 30_000_000, furnishing: "Furnished" });
    expect(changes).toHaveLength(3);
    expect(changes[0]).toEqual({ key: "furnishing", value: null, more: 2 });
    expect(changes).toContainEqual({ key: "priceMax", value: 35_000_000, more: 1 });
    expect(changes).toContainEqual({ key: "bhk", value: ["2", "3"], added: 3, more: 1 });
  });

  it("also for a typed budget; not when nothing helps or there are enough", async () => {
    await live("Now", "Khar", { price: 28_000_000 });
    await live("Dearer", "Khar", { price: 33_000_000 });
    expect((await get({ search: "khar under 3 crore" })).changes).toEqual([{ key: "priceMax", value: 35_000_000, more: 1 }]);
    expect((await get({ search: "khar", furnishing: "Unfurnished" })).changes).toEqual([]);
    await Promise.all(Array.from({ length: 10 }, (_, i) => live(`H${i}`, "Khar", { price: 1_000_000 })));
    expect((await get({ search: "khar", priceMax: 30_000_000 })).changes).toEqual([]);
  });
});
