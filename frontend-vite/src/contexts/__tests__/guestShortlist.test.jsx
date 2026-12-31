// Saving homes without logging in, and moving them to the account at login.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { useContext } from "react";
import toast from "react-hot-toast";
import { CustomerActivityProvider, CustomerActivityContext } from "../CustomerActivityContext";
import { AuthContext } from "../AuthContext";
import API from "../../api/api";
import { addGuestHeart, removeGuestHearts } from "../../utils/guestShortlist";
import suggestPush from "../../shared/push/suggestPush";

vi.mock("../../utils/flyHeart", () => ({ default: vi.fn(() => null) }));
vi.mock("../../shared/push/suggestPush", () => ({ default: vi.fn() }));
vi.mock("../../api/api", () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));

const KEY = "guestShortlist";
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? "[]");
const page = (ids) => ({
  heartProperties: ids.map((_id) => ({ _id })),
  heartPagination: { page: 1, limit: 20, total: ids.length, hasMore: false },
});

function Consumer() {
  const c = useContext(CustomerActivityContext);
  return (
    <>
      <p data-testid="ids">{c.heartedIds.join()}</p>
      <p data-testid="cards">{c.heartProperties.map((p) => p._id).join()}</p>
      <p data-testid="total">{c.heartPagination.total}</p>
      <p data-testid="ready">{`${c.heartsReady}/${c.activityReady}`}</p>
      <button onClick={() => c.toggleHeart("a").catch(() => {})}>toggle</button>
    </>
  );
}
const tree = (currentUser) => (
  <AuthContext.Provider value={{ currentUser }}>
    <CustomerActivityProvider><Consumer /></CustomerActivityProvider>
  </AuthContext.Provider>
);
const shows = (id, text) => waitFor(() => expect(screen.getByTestId(id).textContent).toBe(text));

// The server: cards for whatever ids it is sent; the account holds `account`
let account;
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  removeGuestHearts(addGuestHeart("z")); // also empties the in-memory copy
  localStorage.clear();
  account = ["old"];
  API.get.mockImplementation(async () => ({ data: { heartedIds: account, compareProperties: [], ...page(account) } }));
  API.post.mockImplementation(async (url, body) => {
    if (url.startsWith("/api/properties/shortlist")) return { data: page(body.propertyIds) };
    if (url === "/api/customerActivity/hearts") {
      account = [...new Set([...account, ...body.propertyIds])];
      return { data: { success: true, notAdded: 0 } };
    }
    throw new Error(`unexpected ${url}`);
  });
  vi.spyOn(toast, "success").mockImplementation(() => {});
  vi.spyOn(toast, "error").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("shortlist without a login", () => {
  it("saves in the browser, shows the card and count, and removes again", async () => {
    render(tree(null));
    await shows("ready", "true/false"); // CompareSync must not see the account as loaded
    expect(API.post).not.toHaveBeenCalled(); // nothing saved, nothing asked

    fireEvent.click(screen.getByText("toggle"));
    await shows("cards", "a");
    expect(stored()).toEqual(["a"]);
    expect(screen.getByTestId("total")).toHaveTextContent("1");
    expect(toast.success).toHaveBeenCalledWith("Added to shortlist", { id: "shortlist" });
    expect(suggestPush).not.toHaveBeenCalled(); // alerts need an account

    fireEvent.click(screen.getByText("toggle"));
    await shows("total", "0");
    expect(stored()).toEqual([]);
    expect(API.post).toHaveBeenCalledTimes(1); // only the cards
  });

  it("is still there on the next visit, and keeps what another tab saved", async () => {
    localStorage.setItem(KEY, JSON.stringify(["x"]));
    render(tree(null));
    await shows("cards", "x");
    localStorage.setItem(KEY, JSON.stringify(["x", "other-tab"]));
    fireEvent.click(screen.getByText("toggle"));
    await shows("ids", "x,other-tab,a");
  });

  it("keeps the count when the cards can't be loaded", async () => {
    localStorage.setItem(KEY, JSON.stringify(["x", "y"]));
    API.post.mockRejectedValue(new Error("offline"));
    render(tree(null));
    await shows("ready", "true/false");
    expect(screen.getByTestId("total")).toHaveTextContent("2");
    expect(stored()).toEqual(["x", "y"]);
  });

  it("works for this visit when the browser blocks storage, and ignores broken data", async () => {
    localStorage.setItem(KEY, "{broken");
    const { unmount } = render(tree(null));
    await shows("ready", "true/false");
    unmount();

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    render(tree(null));
    fireEvent.click(screen.getByText("toggle"));
    await shows("cards", "a");
    fireEvent.click(screen.getByText("toggle"));
    await shows("ids", "");
  });

  it("stops at 200", async () => {
    localStorage.setItem(KEY, JSON.stringify(Array.from({ length: 200 }, (_, i) => `p${i}`)));
    render(tree(null));
    await shows("total", "200");
    fireEvent.click(screen.getByText("toggle"));
    expect(toast.error).toHaveBeenCalled();
    expect(stored()).toHaveLength(200);
  });
});

describe("logging in", () => {
  it("adds the saved homes to the account, then clears them from the browser", async () => {
    localStorage.setItem(KEY, JSON.stringify(["x"]));
    const { rerender } = render(tree(null));
    await shows("cards", "x");

    rerender(tree({ _id: "u1" }));
    await shows("cards", "old,x");
    expect(stored()).toEqual([]);
    await shows("ready", "true/true");

    rerender(tree(null)); // logged out: the next person doesn't see them
    await shows("ids", "");
  });

  it("keeps them in the browser when moving fails, and still opens the account's list", async () => {
    localStorage.setItem(KEY, JSON.stringify(["x"]));
    API.post.mockRejectedValue(new Error("offline"));
    render(tree({ _id: "u1" }));
    await shows("cards", "old");
    expect(stored()).toEqual(["x"]);
  });
});
