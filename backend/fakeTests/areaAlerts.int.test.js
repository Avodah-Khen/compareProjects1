// "Tell me about new homes in Bandra": saving the choice, and the message when one is approved.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken, sendEach } = vi.hoisted(() => ({ verifyIdToken: vi.fn(), sendEach: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({ default: { auth: () => ({ verifyIdToken, deleteUser: async () => {} }), messaging: () => ({ sendEach }) } }));

const { default: app } = await import("./helpers/customerRoutesApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createAdminUser, createCustomer, createProperty } = await import("./helpers/fixtures.js");
const { loginAsCustomer } = await import("./helpers/auth.js");
const { bulkUpdatePropertyStatus, updatePropertyStatus } = await import("../services/propertyAdminService.js");
const { deleteCustomerAccount } = await import("../services/customerAccountService.js");
const { default: AreaAlert } = await import("../models/AreaAlert.js");
const { default: Notification } = await import("../models/Notification.js");
const { default: Property } = await import("../models/Property.js");

const URL = "/api/customers/area-alerts";
beforeAll(async () => {
  await startTestDb();
  await AreaAlert.init(); // the unique index
});
afterAll(stopTestDb);
afterEach(clearTestDb);

const ask = (customer, body) => request(app).post(URL).set(loginAsCustomer(customer, verifyIdToken)).send(body);
const approve = async (overrides) => {
  const property = await createProperty(overrides);
  const admin = await createAdminUser();
  await updatePropertyStatus(property._id, "approved", admin._id, null, 0);
  return property;
};
const sent = () => Notification.find({ type: "area_alert" }).lean();

describe("the customer's alerts", () => {
  it("needs a login, checks the place, and keeps one per area", async () => {
    expect((await request(app).post(URL).send({ city: "Mumbai" })).status).toBe(401);
    expect((await request(app).get(URL)).status).toBe(401);
    expect((await request(app).delete(`${URL}/abc`)).status).toBe(401);
    const customer = await createCustomer();
    expect((await ask(customer, { area: "Bandra" })).status).toBe(400);
    expect((await ask(customer, { city: { $ne: 1 } })).status).toBe(400);
    expect((await ask(customer, { city: "Mumbai", area: "<b>x</b>" })).status).toBe(400);

    const { body } = await ask(customer, { city: "Mumbai", area: "Bandra", customerId: "x", lastSentAt: "2099-01-01" });
    expect(body.alert).toMatchObject({ city: "Mumbai", area: "Bandra", rent: false });
    await ask(customer, { city: "mumbai", area: "BANDRA" });
    expect(await AreaAlert.find().lean()).toMatchObject([{ customerId: customer._id, lastSentAt: null }]);
  });

  it("lists and removes only one's own; at most 20", async () => {
    const [me, other] = [await createCustomer(), await createCustomer()];
    const { body } = await ask(me, { city: "Mumbai", area: "Khar" });
    const url = `${URL}/${body.alert._id}`;
    await request(app).delete(url).set(loginAsCustomer(other, verifyIdToken));
    expect((await request(app).get(URL).set(loginAsCustomer(other, verifyIdToken))).body.alerts).toEqual([]);
    expect((await request(app).get(URL).set(loginAsCustomer(me, verifyIdToken))).body.alerts).toHaveLength(1);
    expect((await request(app).delete(url).set(loginAsCustomer(me, verifyIdToken))).status).toBe(200);
    expect(await AreaAlert.countDocuments()).toBe(0);

    await AreaAlert.insertMany(Array.from({ length: 20 }, (_, i) => ({ customerId: me._id, city: "Mumbai", cityKey: "mumbai", area: `A${i}`, areaKey: `a${i}` })));
    expect((await ask(me, { city: "Mumbai", area: "Khar" })).status).toBe(400);
    expect((await ask(me, { city: "Mumbai", area: "A1" })).status).toBe(200); // has it already
  });

  it("goes with the account", async () => {
    const customer = await createCustomer();
    await ask(customer, { city: "Mumbai" });
    await deleteCustomerAccount(customer);
    expect(await AreaAlert.countDocuments()).toBe(0);
  });
});

describe("when a home is approved", () => {
  it("tells whoever asked about that area, once a day", async () => {
    const [bandra, khar] = [await createCustomer(), await createCustomer()];
    await ask(bandra, { city: "Mumbai", area: "Bandra" });
    await ask(bandra, { city: "Mumbai" }); // both match: still one message
    await ask(khar, { city: "Mumbai", area: "Khar" });
    const home = await approve({ title: "Sea View", locality: "Bandra West" });
    expect(await sent()).toMatchObject([{
      recipientId: bandra._id, recipientModel: "Customer", title: "New home in Bandra", body: '"Sea View" was just added.',
      link: "/properties?city=Mumbai&search=Bandra&intent=buy", propertyIds: [home._id],
    }]);

    await approve({ locality: "Bandra East" });
    expect(await sent()).toHaveLength(1);
    await AreaAlert.updateMany({}, { lastSentAt: new Date(Date.now() - 24 * 60 * 60 * 1000) });
    await approve({ locality: "Bandra East" });
    expect(await sent()).toHaveLength(2);
  });

  it("not for a rental, a rejected or edited listing, or one's own", async () => {
    const customer = await createCustomer();
    await ask(customer, { city: "Mumbai", area: "Khar" });
    const admin = await createAdminUser();
    await approve({ locality: "Khar", listingType: "rent" });
    await approve({ locality: "Khar", userId: customer._id, ownerModel: "Customer", listedBy: "owner" });
    const rejected = await createProperty({ locality: "Khar" });
    await updatePropertyStatus(rejected._id, "rejected", admin._id, "no", 0);
    const edited = await createProperty({ locality: "Khar" });
    await Property.updateOne({ _id: edited._id }, { firstApprovedAt: new Date("2026-01-01") });
    await updatePropertyStatus(edited._id, "approved", admin._id, null, 0);
    expect(await sent()).toEqual([]);
  });

  it("many approved together are one message", async () => {
    const customer = await createCustomer();
    await ask(customer, { city: "Goa", area: "" });
    const homes = [await createProperty({ city: "North Goa", locality: "Siolim" }), await createProperty({ city: "South Goa", locality: "Navelim" })];
    const admin = await createAdminUser();
    const ids = homes.map((h) => String(h._id));
    await bulkUpdatePropertyStatus(ids, "approved", admin._id, null, Object.fromEntries(ids.map((id) => [id, 0])));
    expect(await sent()).toMatchObject([{ title: "New homes in Goa", body: "2 new homes were just added." }]);
  });
});
