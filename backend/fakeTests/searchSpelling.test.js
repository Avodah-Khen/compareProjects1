// GET /api/properties?search= with a typo. Wrong corrections are the risk, so
// most of these check when it must NOT correct.
import { readFileSync } from "node:fs";
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";
import { editDistance } from "../services/spellingService.js";

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(async () => {
  invalidatePropertyCaches();
  await clearTestDb();
});

const listing = (overrides) => createProperty({ status: "approved", city: "Mumbai", ...overrides });
const search = async (text, extra = "") => {
  const res = await request(app).get(`/api/properties?search=${encodeURIComponent(text)}${extra}`);
  expect(res.status).toBe(200);
  return { titles: res.body.data.map((p) => p.title).sort(), spelling: res.body.spelling };
};

describe("search spelling", () => {
  it("corrects a misspelled place and says so", async () => {
    await listing({ title: "Hill View", locality: "Bandra West" });
    await listing({ title: "Sea View", locality: "Worli" });

    expect(await search("bandraa")).toEqual({ titles: ["Hill View"], spelling: { correctedTo: "bandra" } });
    expect(await search("Badnra west")).toEqual({ titles: ["Hill View"], spelling: { correctedTo: "bandra west" } });
  });

  it("corrects project and developer names, and keeps the typed filters", async () => {
    await listing({ title: "Two", projectName: "Cliff Tower", developerName: "Rustomjee Group", bhk: 2 });
    await listing({ title: "Three", projectName: "Cliff Tower", developerName: "Rustomjee Group", bhk: 3 });

    expect(await search("3 bhk rustomji")).toEqual({ titles: ["Three"], spelling: { correctedTo: "3 bhk rustomjee" } });
  });

  it("leaves a correct search alone", async () => {
    await listing({ title: "Hill View", locality: "Bandra West", description: "Has a gymnasium" });

    expect(await search("bandra")).toEqual({ titles: ["Hill View"], spelling: undefined });
    expect(await search("gymnasium")).toEqual({ titles: ["Hill View"], spelling: undefined });
  });

  it("never corrects a real place we have no listings in", async () => {
    await listing({ title: "Hill View", locality: "Banerr" }); // one letter from Baner, a real area

    expect(await search("baner")).toMatchObject({ titles: ["Hill View"] }); // part of the word: still a match
    await listing({ title: "Lookalike", locality: "Bhandug" });
    expect(await search("bhandup west")).toEqual({ titles: [], spelling: { emptyPlace: "Bhandup West" } });
    await listing({ title: "Other city", locality: "Chennaj" });
    expect(await search("chennai")).toEqual({ titles: [], spelling: undefined });
  });

  it("asks when two names are equally close", async () => {
    await listing({ title: "One", locality: "Zorlex" });
    await listing({ title: "Two", locality: "Zorlen" });

    expect(await search("zorlek")).toEqual({ titles: [], spelling: { suggestions: ["zorlen", "zorlex"] } });
  });

  it("only corrects to names in the picked city", async () => {
    await listing({ title: "Hill View", city: "Pune", locality: "Zorlex" });

    expect(await search("zorlexx", "&city=Mumbai")).toEqual({ titles: [], spelling: undefined });
    expect(await search("zorlexx", "&city=Pune")).toEqual({ titles: ["Hill View"], spelling: { correctedTo: "zorlex" } });
  });

  it("doesn't correct short words, big mistakes or nonsense", async () => {
    await listing({ title: "Hill View", locality: "Khar" });
    await listing({ title: "Sea View", locality: "Bandra West" });

    for (const text of ["khxr", "bxndrxx", "qwertyuiop", "bandraa qwertyuiop", "x".repeat(100)]) {
      expect(await search(text), text).toEqual({ titles: [], spelling: undefined });
    }
  });

  it("never reveals names from listings that aren't approved", async () => {
    await listing({ title: "Hill View" });
    await createProperty({ title: "Secret", locality: "Zorlex", city: "Mumbai", status: "pending" });

    expect(await search("zorlexx")).toEqual({ titles: [], spelling: undefined });
  });

  it("counts edits, with swapped letters as one", () => {
    expect(editDistance("bandra", "bandra")).toBe(0);
    expect(editDistance("badnra", "bandra")).toBe(1);
    expect(editDistance("banglore", "bangalore")).toBe(1);
    expect(editDistance("worli", "bandra")).toBeGreaterThan(3);
  });

  it("has the same areas as the frontend (else run scripts/syncAreaNames.js)", () => {
    const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
    expect(read("../constants/cityAreas.json")).toEqual(read("../../frontend-vite/src/database/cityAreas.json"));
  });
});
