// backend/fakeTests/popularComparisons.int.test.js
//
// GET /api/properties/popular-comparisons: groups of three for the Home row.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import Property from "../models/Property.js";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createCustomer, createProperty } from "./helpers/fixtures.js";
import { clearCache } from "../utils/withCache.js";

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  clearCache();
  await clearTestDb();
});

// Any id will do as the owner: creating a user for each listing makes these tests slow
const userId = new mongoose.Types.ObjectId();
const live = (overrides) => createProperty({ userId, status: "approved", ...overrides });
const compare = (...properties) => createCustomer({ compareProperties: properties.map((p) => p._id) });
const get = async (query = {}) => {
  const res = await request(app).get("/api/properties/popular-comparisons").query(query);
  expect(res.status).toBe(200);
  return res.body;
};
const titles = (group) => group.properties.map((p) => p.title).sort().join(" + ");

const liveMany = (names, overrides) => Promise.all([...names].map((title) => live({ title, ...overrides })));

describe("GET /api/properties/popular-comparisons", () => {
  it("returns groups that several customers compare, most compared first, each home once", async () => {
    const [a, b, c, d, e, f] = await liveMany("ABCDEF");
    await compare(a, b, c, d); // A + B + D is compared twice too, but A is already shown
    await compare(c, b, a);
    await compare(a, b, c);
    await compare(a, b, d);
    await compare(d, e, f);
    await compare(f, e, d);

    const { popular, groups } = await get();

    expect(popular).toBe(true);
    expect(groups.map((g) => [titles(g), g.compares])).toEqual([["A + B + C", 3], ["D + E + F", 2]]);
  });

  it("never shows a group only one customer compares", async () => {
    const [a, b, c] = await Promise.all([1e6, 9e6, 9e7].map((price) => live({ price })));
    await compare(a, b, c);
    await compare(a, a, b); // a repeated id is still one home

    expect(await get()).toEqual({ popular: false, groups: [] });
  });

  it("copes with an imported project name saved as a number", async () => {
    const [a] = await liveMany("ABC");
    await Property.collection.updateOne({ _id: a._id }, { $set: { projectName: 45 } });

    expect((await get()).groups.map(titles)).toEqual(["A + B + C"]);
  });

  it("leaves out listings that aren't live, and other cities when a city is given", async () => {
    const [a, b, c, d, e, f] = await liveMany("ABCDEF");
    const [x, y, z] = await liveMany("XYZ", { city: "Pune" });
    const hidden = await createProperty({ userId, title: "Hidden" });
    const lists = [[a, b, c, hidden], [d, e, f], [x, y, z]];
    await Promise.all([...lists, ...lists].map((list) => compare(...list)));

    const all = (await get()).groups.map(titles);
    expect(all).toHaveLength(3);
    expect(all.join()).not.toMatch(/Hidden/);

    const mumbai = await get({ city: "mumbai" });
    expect(mumbai.popular).toBe(true);
    expect(mumbai.groups.map(titles).sort()).toEqual(["A + B + C", "D + E + F"]);
  });

  it("falls back to three similar listings, marked as not popular", async () => {
    await live({ title: "A", price: 5e6 });
    await live({ title: "B", price: 6e6 });
    await live({ title: "C", price: 5.5e6 });
    await live({ title: "Too dear", price: 9e6 });
    await live({ title: "Other type", propertyType: "Plot" });
    await live({ title: "Other city", city: "Pune" });

    const { popular, groups } = await get();

    expect(popular).toBe(false);
    expect(groups.map(titles)).toEqual(["A + B + C"]);
    expect(groups[0]).not.toHaveProperty("compares");
  });

  it("shows nothing when only two homes are similar", async () => {
    await liveMany("AB", { price: 5e6 });
    expect((await get()).groups).toEqual([]);
  });

  it("uses a project once, however many flat sizes it lists", async () => {
    for (const bhk of ["1", "2"]) {
      for (const projectName of ["Alpha", "Beta", "Gamma"]) {
        await live({ title: `${projectName} ${bhk}`, projectName, bhk, developerName: `Dev ${bhk}`, price: 5e6 });
      }
    }

    const { groups } = await get();

    expect(groups).toHaveLength(1);
    expect(titles(groups[0])).toMatch(/^Alpha (\d) \+ Beta \1 \+ Gamma \1$/);
  });

  it("returns only public card fields", async () => {
    await liveMany("ABC", { price: 5e6, listedBy: "owner" });

    const [property] = (await get()).groups[0].properties;
    for (const field of ["userId", "address", "pincode", "coordinates", "status"]) {
      expect(property).not.toHaveProperty(field);
    }
  });
});
