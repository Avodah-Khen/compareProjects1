// The admin's picks for the Home rows, and what visitors then get.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createAdminUser, createProperty, createUser, signToken } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";
import HomePicks from "../models/HomePicks.js";
import Property from "../models/Property.js";

const userId = new mongoose.Types.ObjectId();
const live = (title, overrides) => createProperty({ userId, title, status: "approved", ...overrides });
const DAY = 24 * 60 * 60 * 1000;
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString();
let token;

beforeAll(async () => {
  await startTestDb();
  await HomePicks.init(); // the unique index
});
afterAll(stopTestDb);
beforeEach(async () => {
  invalidatePropertyCaches();
  await clearTestDb();
  token = signToken(await createAdminUser());
});

const admin = (method, path = "", as = token) =>
  request(app)[method](`/api/admin/home-picks${path}`).set("Authorization", `Bearer ${as}`);
const save = (section, area, picks, extra) =>
  admin("put").send({
    section, city: "Mumbai", area, version: 0,
    picks: picks.map((p) => ({ properties: [].concat(p.of ?? p).map((x) => String(x._id)), ...p.with })), ...extra,
  });
const saved = async (...args) => {
  const res = await save(...args);
  expect(res.body.message).toBeUndefined();
  expect(res.status).toBe(200);
  return res.body;
};
const row = async (name, query) => {
  const res = await request(app).get(`/api/properties/${name}`).query({ city: "Mumbai", ...query });
  expect(res.status).toBe(200);
  return res.body;
};
const titles = (list) => list.map((p) => p.title);

describe("who sees which picks", () => {
  it("shows the area's picks, then the city's, then the automatic ones, each once", async () => {
    const [west, bandra, city, flagged] = await Promise.all([
      live("West"), live("Bandra"), live("City"), live("Flagged", { featured: true }),
    ]);
    await saved("featured", "Bandra West", [west]);
    await saved("featured", "Bandra", [bandra, west]);
    await saved("featured", "", [city, flagged]);

    const at = async (area) => titles(await row("featured", { area, limit: 9 }));
    expect(await at("Bandra West")).toEqual(["West", "Bandra", "City", "Flagged"]);
    expect(await at("bandra east")).toEqual(["Bandra", "West", "City", "Flagged"]);
    expect(await at("Worli")).toEqual(["City", "Flagged"]);
    expect(await at(undefined)).toEqual(["City", "Flagged"]);
    expect(titles(await row("featured", { area: "Bandra", limit: 1 }))).toEqual(["Bandra"]);
  });

  it("fills Featured from the visitor's area before the city's featured listings", async () => {
    await Promise.all([
      live("Vasai", { locality: "Vasai West", featured: true }),
      live("West plain", { locality: "Bandra West", projectName: "One" }),
      live("West featured", { locality: "Bandra West", projectName: "Two", featured: true }),
      live("West same project", { locality: "Bandra West", projectName: "Two" }),
      live("East", { locality: "Bandra East", projectName: "Three" }),
      live("Khar", { locality: "Khar", projectName: "Four", coordinates: { lat: 19.07, lng: 72.84 } }),
      live("Offline", { locality: "Bandra West", status: "rejected" }),
    ]);
    const at = async (query) => titles(await row("featured", { limit: 9, ...query }));
    expect(await at({ area: "Bandra West" })).toEqual(["West featured", "West plain", "East", "Vasai"]);
    expect(await at({ area: "Bandra West", near: "19.06,72.83" })).toEqual(["West featured", "West plain", "East", "Khar", "Vasai"]);
    expect((await at({})).sort()).toEqual(["Vasai", "West featured"]);
    const shown = await row("featured", { area: "Bandra West", limit: 2 });
    expect(shown.map((p) => p.featured)).toEqual([true, false]);
  });

  it("does the same for new launches, and a renamed city is one place", async () => {
    const [old, , newest] = [await live("Old"), await live("Middle"), await live("New")];
    await saved("recent", "Bandra", [old]);
    expect(titles(await row("recent", { area: "Bandra", limit: 2 }))).toEqual(["Old", newest.title]);

    const blr = await live("Blr", { city: "Bengaluru" });
    await live("Blr new", { city: "Bengaluru" });
    await saved("recent", "", [blr], { city: "Bangalore" });
    expect(titles(await row("recent", { city: "Bengaluru", limit: 1 }))).toEqual(["Blr"]);
  });

  it("puts picked comparisons first and says how many were picked", async () => {
    const homes = await Promise.all([..."ABC"].map((t, i) => live(t, { price: 1e6 * 10 ** i })));
    await saved("comparisons", "Bandra", [homes]);
    const body = await row("popular-comparisons", { area: "Bandra West" });
    expect(body.picked).toBe(1);
    expect(titles(body.groups[0].properties)).toEqual(["A", "B", "C"]);
    expect((await row("popular-comparisons", { area: "Worli" })).picked).toBeUndefined();

    // One of the three goes offline: the comparison goes too
    await Property.updateOne({ _id: homes[0]._id }, { status: "rejected" });
    expect((await row("popular-comparisons", { area: "Bandra West" })).groups).toEqual([]);
  });

  it("nearby picks only reach visitors in the area", async () => {
    await saved("nearby", "Bandra", [await live("Near")]);
    expect(titles(await row("nearby-picks", { area: "Bandra West" }))).toEqual(["Near"]);
    expect(await row("nearby-picks", { area: "Worli" })).toEqual([]);
    expect(await row("nearby-picks", { area: { $ne: 1 } })).toEqual([]);
    expect((await save("nearby", "", [])).status).toBe(400);
  });

  it("shows no home without a main photo in any row, and doesn't offer it to admins", async () => {
    const galleryImages = [{ url: "https://res.cloudinary.com/demo/image/upload/room.jpg" }];
    const near = { projectName: undefined, price: 5e6, bhk: 2, featured: true };
    await Promise.all(["A", "B", "C"].map((title) => live(title, near)));
    const [none, galleryOnly] = await Promise.all([
      live("None", { ...near, coverImage: undefined }),
      live("Gallery only", { ...near, coverImage: { url: "" }, galleryImages }),
    ]);
    await saved("featured", "", [none]);
    await saved("nearby", "Andheri", [none, galleryOnly]);

    const shown = ["A", "B", "C"];
    expect(titles(await row("featured", { limit: 9 })).sort()).toEqual(shown);
    expect(titles(await row("featured", { limit: 9, area: "Andheri" })).sort()).toEqual(shown);
    expect(titles(await row("recent", { limit: 9 })).sort()).toEqual(shown);
    expect(await row("nearby-picks", { area: "Andheri" })).toEqual([]);
    expect((await row("popular-comparisons")).groups.flatMap((g) => titles(g.properties)).sort()).toEqual(shown);
    expect(titles((await admin("get", "/listings?city=Mumbai")).body.listings).sort()).toEqual(shown);

    // Still found on the Properties page
    const all = await request(app).get("/api/properties?limit=50");
    expect(titles(all.body.data)).toContain("None");
  });

  it("keeps to the dates and hides offline listings", async () => {
    const [now, later, ended, offline] = await Promise.all(["Now", "Later", "Ended", "Offline"].map((t) => live(t)));
    await saved("featured", "", [
      { of: ended, with: { endsAt: inDays(-1) } },
      { of: later, with: { startsAt: inDays(1) } },
      { of: offline },
      { of: now, with: { startsAt: inDays(-1), endsAt: inDays(1) } },
    ]);
    await Property.updateOne({ _id: offline._id }, { status: "rejected" });

    const shown = await row("featured");
    expect(titles(shown)).toEqual(["Now"]);
  });
});

describe("the admin page", () => {
  it("is for admins only", async () => {
    const other = signToken(await createUser());
    const paths = [["get", ""], ["put", ""], ["get", "/places"], ["get", "/listings"]];
    for (const [method, path] of paths) {
      expect((await request(app)[method](`/api/admin/home-picks${path}`)).status).toBe(401);
      expect((await admin(method, path, other)).status).toBe(403);
    }
  });

  it("returns the saved picks, what fills the rest, and the places with picks", async () => {
    const [a, b] = [await live("A"), await live("B", { featured: true })];
    const body = await saved("featured", "Bandra", [{ of: a }]);
    expect(body).toMatchObject({ version: 1, picks: [{ properties: [{ title: "A", live: true }] }] });
    expect(titles(body.fill.flat())).toEqual([b.title]);

    await Property.deleteOne({ _id: a._id });
    const again = await admin("get").query({ section: "featured", city: "Mumbai", area: "bandra" });
    expect(again.body.picks[0].properties[0]).toMatchObject({ _id: String(a._id), live: false });
    expect((await admin("get", "/places")).body.lists).toEqual([{ section: "featured", city: "Mumbai", area: "Bandra", count: 1 }]);
  });

  it("refuses a save over someone else's change", async () => {
    const a = await live("A");
    await saved("featured", "", [a]);
    expect((await save("featured", "", [])).status).toBe(409);
    expect(titles(await row("featured"))).toEqual(["A"]);
    await saved("featured", "", [], { version: 1 });
    expect(await row("featured")).toEqual([]);
  });

  it("refuses listings that aren't live or are for rent, repeats, half comparisons and bad dates", async () => {
    const [a, b, pending, rent] = [
      await live("A"), await live("B"), await createProperty({ userId }), await live("R", { listingType: "rent" }),
    ];
    const bad = [
      ["featured", [pending]], ["featured", [rent]], ["featured", [a, a]], ["featured", [[a, b]]], ["comparisons", [[a, b]]],
      ["featured", [{ of: a, with: { startsAt: inDays(2), endsAt: inDays(1) } }]],
      ["hero", [a]],
    ];
    for (const [section, picks] of bad) expect((await save(section, "", picks)).status).toBe(400);
    expect((await admin("put").send({ section: "featured", city: { $ne: 1 }, picks: [], version: 0 })).status).toBe(400);
    expect(await HomePicks.countDocuments()).toBe(0);
  });

  it("finds live listings: the place's own first, any by name", async () => {
    await live("Palm", { locality: "Bandra West" });
    await live("Sea Face", { locality: "Worli" });
    await createProperty({ userId, title: "Waiting", locality: "Bandra West" });
    const find = async (query) => titles((await admin("get", "/listings").query({ city: "Mumbai", area: "Bandra", ...query })).body.listings);
    expect(await find()).toEqual(["Palm"]);
    expect(await find({ q: "sea face" })).toEqual(["Sea Face"]);
  });
});
