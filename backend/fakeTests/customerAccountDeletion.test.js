// backend/fakeTests/customerAccountDeletion.test.js
//
// DELETE /api/customers/me: a customer deletes their own account.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import request from "supertest";

const { verifyIdToken, deleteUser } = vi.hoisted(() => ({ verifyIdToken: vi.fn(), deleteUser: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({ default: { auth: () => ({ verifyIdToken, deleteUser }) } }));
vi.mock("../config/prisma.js", () => ({ default: {} }));

const { default: app } = await import("./helpers/customerRoutesApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createCustomer, createProperty } = await import("./helpers/fixtures.js");
const { default: Customer } = await import("../models/Customer.js");
const { default: Property } = await import("../models/Property.js");
const { default: Device } = await import("../models/Device.js");

const now = () => Math.floor(Date.now() / 1000);
let asha, other, signedInAt;
const remove = () => request(app).delete("/api/customers/me").set("Authorization", "Bearer token");
const device = (recipientId, token) => Device.create({ token, type: "expo", platform: "android", recipientId, recipientModel: "Customer" });

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  await clearTestDb();
  asha = await createCustomer();
  other = await createCustomer();
  signedInAt = now();
  verifyIdToken.mockImplementation(async () => ({ uid: asha.firebaseUid, auth_time: signedInAt }));
  deleteUser.mockReset().mockResolvedValue();
});

describe("DELETE /api/customers/me", () => {
  it("removes the account, its listings and its devices, and nobody else's", async () => {
    await createProperty({ userId: asha._id, ownerModel: "Customer" });
    const kept = [
      await createProperty({ userId: other._id, ownerModel: "Customer" }),
      await createProperty({ userId: asha._id, ownerModel: "User" }), // a developer with the same id
    ];
    await device(asha._id, "a");
    await device(other._id, "b");

    expect((await remove()).status).toBe(200);
    expect(deleteUser).toHaveBeenCalledWith(asha.firebaseUid);
    expect((await Customer.find().lean()).map((c) => String(c._id))).toEqual([String(other._id)]);
    expect((await Property.find().lean()).map((p) => String(p._id)).sort()).toEqual(kept.map((p) => String(p._id)).sort());
    expect((await Device.find().lean()).map((d) => d.token)).toEqual(["b"]);
  });

  it("needs a recent sign-in", async () => {
    signedInAt = now() - 11 * 60;
    const res = await remove();
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("RECENT_LOGIN_REQUIRED");
    signedInAt = undefined;
    expect((await remove()).status).toBe(403);
    expect(await Customer.countDocuments()).toBe(2);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("is refused without a sign-in, and to a suspended account", async () => {
    expect((await request(app).delete("/api/customers/me")).status).toBe(401);
    await Customer.updateOne({ _id: asha._id }, { isActive: false });
    expect((await remove()).status).toBe(403);
    expect(await Customer.countDocuments()).toBe(2);
  });

  it("can be tried again when Firebase fails, also when the login is already gone", async () => {
    deleteUser.mockRejectedValueOnce(Object.assign(new Error("down"), { code: "auth/internal-error" }));
    expect((await remove()).status).toBe(500);
    expect(await Customer.countDocuments()).toBe(2);

    deleteUser.mockRejectedValueOnce(Object.assign(new Error("gone"), { code: "auth/user-not-found" }));
    expect((await remove()).status).toBe(200);
    expect(await Customer.countDocuments()).toBe(1);
  });
});
