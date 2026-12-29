// backend/fakeTests/listingViews.test.js
//
// The view count shown on a poster's own listing cards.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createUser } from "./helpers/fixtures.js";
import { loginAsDeveloper } from "./helpers/auth.js";
import Property from "../models/Property.js";

let developer, asDeveloper;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  await clearTestDb();
  developer = await createUser({ role: "developer", username: "acme", displayName: "Acme" });
  asDeveloper = loginAsDeveloper(developer);
});

describe("listing views", () => {
  const updatedAt = new Date("2026-01-01T00:00:00Z");
  const listing = async (status) => {
    const { insertedId } = await Property.collection.insertOne({ title: "Flat", status, userId: developer._id, ownerModel: "User", updatedAt });
    return insertedId;
  };
  const open = (id) => request(app).post(`/api/properties/${id}/view`);

  it("counts visits on a live listing without marking it as edited", async () => {
    const id = await listing("approved");
    expect((await open(id)).status).toBe(204);
    await open(id);
    const saved = await Property.collection.findOne({ _id: id });
    expect(saved.metadata.analytics.viewCount).toBe(2);
    expect(saved.updatedAt).toEqual(updatedAt);

    const mine = await request(app).get("/api/properties/my-properties").set(asDeveloper);
    expect(mine.body[0].metadata.analytics.viewCount).toBe(2);
  });

  it("ignores a listing that isn't live, and a bad id", async () => {
    const id = await listing("pending");
    expect((await open(id)).status).toBe(204);
    expect((await Property.collection.findOne({ _id: id })).metadata).toBeUndefined();
    expect((await open("nope")).status).toBe(400);
  });
});
