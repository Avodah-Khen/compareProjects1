// Homes saved before logging in: their cards, and moving them to the account.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({ default: { auth: () => ({ verifyIdToken }) } }));

const { default: publicApp } = await import("./helpers/testApp.js");
const { default: customerApp } = await import("./helpers/customerActivityApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createCustomer, createProperty } = await import("./helpers/fixtures.js");
const { default: Customer } = await import("../models/Customer.js");

const live = (title, more) => createProperty({ title, status: "approved", ...more });
const cards = (propertyIds, query = "") =>
  request(publicApp).post(`/api/properties/shortlist${query}`).send({ propertyIds });
const move = (customer, propertyIds) => {
  verifyIdToken.mockResolvedValue({ uid: customer.firebaseUid });
  return request(customerApp).post("/api/customerActivity/hearts").set("Authorization", "Bearer t").send({ propertyIds });
};
const heartsOf = async ({ _id }) => (await Customer.findById(_id).lean()).heartProperties.map(String);

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  await clearTestDb();
  vi.clearAllMocks();
});

describe("POST /api/properties/shortlist", () => {
  it("returns live homes in the saved order, a page at a time, without private fields", async () => {
    const a = await live("A", { address: "12 Secret Lane" });
    const b = await live("B");
    const c = await live("C");
    const hidden = await createProperty({ title: "Hidden", status: "pending" });
    const ids = [c, hidden, a, b].map((p) => String(p._id));

    const first = await cards(["junk", { $ne: 1 }, ...ids, ids[0]], "?heartLimit=2");
    expect(first.status).toBe(200);
    expect(first.body.heartProperties.map((p) => p.title)).toEqual(["C", "A"]);
    expect(first.body.heartPagination).toEqual({ page: 1, limit: 2, total: 3, hasMore: true });
    expect(first.body.heartProperties[1]).not.toHaveProperty("address");
    expect(first.body.heartProperties[1]).not.toHaveProperty("userId");

    const second = await cards(ids, "?heartLimit=2&heartPage=2");
    expect(second.body.heartProperties.map((p) => p.title)).toEqual(["B"]);
    expect(second.body.heartPagination.hasMore).toBe(false);
  });

  it("refuses a body without a list", async () => {
    expect((await cards("nope")).status).toBe(400);
  });
});

describe("POST /api/customerActivity/hearts", () => {
  it("needs a login", async () => {
    expect((await request(customerApp).post("/api/customerActivity/hearts").send({ propertyIds: [] })).status).toBe(401);
  });

  it("adds to what the account has, and sending it twice changes nothing", async () => {
    const [mine, both, guest] = [await live("mine"), await live("both"), await live("guest")];
    const pending = await createProperty({ status: "pending" });
    const customer = await createCustomer({ heartProperties: [mine._id, both._id] });
    const list = [both, guest, pending].map((p) => String(p._id)).concat(String(new mongoose.Types.ObjectId()));

    for (let i = 0; i < 2; i += 1) {
      const res = await move(customer, list);
      expect(res.body).toEqual({ success: true, notAdded: 0 });
      expect(await heartsOf(customer)).toEqual([mine, both, guest].map((p) => String(p._id)));
    }
  });

  it("stops at 200 and says how many didn't fit", async () => {
    const old = Array.from({ length: 199 }, () => new mongoose.Types.ObjectId());
    const customer = await createCustomer({ heartProperties: old });
    const [x, y] = [await live("x"), await live("y")];
    const res = await move(customer, [String(x._id), String(y._id)]);
    expect(res.body.notAdded).toBe(1);
    const now = await heartsOf(customer);
    expect(now).toHaveLength(200);
    expect(now.at(-1)).toBe(String(x._id));
  });
});
