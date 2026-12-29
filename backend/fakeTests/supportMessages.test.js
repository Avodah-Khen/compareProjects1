// backend/fakeTests/supportMessages.test.js
//
// The support form in the developer dashboard, and the admin's list of messages.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createAdminUser, createUser } from "./helpers/fixtures.js";
import { loginAsAdmin, loginAsDeveloper } from "./helpers/auth.js";
import SupportMessage from "../models/SupportMessage.js";

const SEND = "/api/auth/support-messages";
const LIST = "/api/admin/support-messages";
const NOBODY = "64b000000000000000000001";
const form = { name: "Asha", email: "Asha@Example.com", topic: "bug", message: "Photos <b>fail</b>" };
let developer, asDeveloper, asAdmin;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  await clearTestDb();
  developer = await createUser({ role: "developer", username: "acme", displayName: "Acme" });
  asDeveloper = loginAsDeveloper(developer);
  asAdmin = loginAsAdmin(await createAdminUser({ username: "boss" }));
});

describe("developer support messages", () => {
  it("lets only developers send and only admins read", async () => {
    expect((await request(app).post(SEND).send(form)).status).toBe(401);
    for (const [method, url] of [["get", LIST], ["put", `${LIST}/${NOBODY}/resolve`]]) {
      expect((await request(app)[method](url)).status).toBe(401);
      expect((await request(app)[method](url).set(asDeveloper)).status).toBe(403);
    }
    expect(await SupportMessage.countDocuments()).toBe(0);
  });

  it("reaches the admin with the account that sent it, until it is done", async () => {
    const sent = await request(app).post(SEND).set(asDeveloper).send({ ...form, userId: NOBODY, status: "resolved" });
    expect(sent.status).toBe(201);

    const { data, total } = (await request(app).get(LIST).set(asAdmin)).body;
    expect(total).toBe(1);
    expect(data[0]).toMatchObject({
      name: "Asha", email: "asha@example.com", topic: "bug", message: "Photos fail",
      developer: { username: "acme", displayName: "Acme" },
    });
    expect(data[0].developer).not.toHaveProperty("password");

    const resolve = (id) => request(app).put(`${LIST}/${id}/resolve`).set(asAdmin).send({});
    expect((await resolve(data[0]._id)).status).toBe(200);
    expect((await request(app).get(LIST).set(asAdmin)).body).toMatchObject({ data: [], total: 0 });
    expect((await resolve("nope")).status).toBe(400);
    expect((await resolve(NOBODY)).status).toBe(404);
  });

  it("says which field is wrong and saves nothing", async () => {
    const res = await request(app).post(SEND).set(asDeveloper).send({ ...form, email: "x", message: " " });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({ email: "Enter a valid email address", message: "Enter a message" });
    expect(await SupportMessage.countDocuments()).toBe(0);
  });
});
