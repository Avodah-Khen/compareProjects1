// backend/fakeTests/passwordRequestsAdmin.test.js
//
// The admin's list of developers' "Forgot password?" requests.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createAdminUser, createUser } from "./helpers/fixtures.js";
import { loginAsAdmin, loginAsDeveloper } from "./helpers/auth.js";
import PasswordResetRequest from "../models/PasswordResetRequest.js";

const URL = "/api/admin/password-requests";
let asAdmin;
const list = async () => (await request(app).get(URL).set(asAdmin)).body;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  await clearTestDb();
  asAdmin = loginAsAdmin(await createAdminUser({ username: "boss" }));
});

describe("admin password requests", () => {
  it("is for admins only", async () => {
    const asDeveloper = loginAsDeveloper(await createUser({ role: "developer" }));
    for (const [method, url] of [["get", URL], ["put", `${URL}/64b000000000000000000001/resolve`]]) {
      expect((await request(app)[method](url)).status).toBe(401);
      expect((await request(app)[method](url).set(asDeveloper)).status).toBe(403);
    }
  });

  it("shows who asked and whether the number is the one we hold", async () => {
    await createUser({ role: "developer", username: "acme", displayName: "Acme", phone: "+919800000000" });
    await PasswordResetRequest.create([
      { username: "Acme", phone: "98000 00000", note: "Locked out" },
      { username: "acme", phone: "9111111111" },
      { username: "nobody", phone: "9222222222" },
      { username: "boss", phone: "9333333333" }, // an admin account is never offered
      { username: "acme", phone: "9800000000", status: "resolved" },
    ]);
    const { data, total } = await list();
    expect(total).toBe(4);
    const by = Object.fromEntries(data.map((r) => [r.phone, r]));
    expect(by["98000 00000"]).toMatchObject({ note: "Locked out", phoneMatches: true, developer: { displayName: "Acme" } });
    expect(by["98000 00000"].developer).not.toHaveProperty("password");
    expect(by["9111111111"].phoneMatches).toBe(false);
    expect(by["9222222222"]).toMatchObject({ developer: null, phoneMatches: false });
    expect(by["9333333333"].developer).toBeNull();
  });

  it("drops off the list once done", async () => {
    const { _id } = await PasswordResetRequest.create({ username: "acme", phone: "9800000000" });
    const resolve = (id) => request(app).put(`${URL}/${id}/resolve`).set(asAdmin).send({});
    expect((await resolve(_id)).status).toBe(200);
    expect(await list()).toMatchObject({ data: [], total: 0 });
    expect((await resolve("nope")).status).toBe(400);
    expect((await resolve("64b000000000000000000001")).status).toBe(404);
  });
});
