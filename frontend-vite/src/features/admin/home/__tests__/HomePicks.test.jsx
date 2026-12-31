import { createRef } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import API from "../../../../api/api";
import HomePicks from "../HomePicks";
import { areaOptions, datesState, isInArea } from "../sections";

vi.mock("../../../../api/api", () => ({ default: { get: vi.fn(), put: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../../database/cityAreas.json", () => ({
  default: { Mumbai: [["Bandra East", 1, 1], ["Bandra West", 1, 1], ["Worli", 1, 1]] },
}));

configure({ defaultHidden: true });
vi.setConfig({ testTimeout: 15_000 });

const user = userEvent.setup({ delay: null });
const URL = "/api/admin/home-picks";
const home = (id, extra) => ({ _id: id, title: `Home ${id}`, locality: "Bandra West", city: "Mumbai", price: 2e7, live: true, ...extra });
const pick = (id, extra) => ({ properties: [home(id)], startsAt: null, endsAt: null, ...extra });
let state;

beforeEach(() => {
  vi.clearAllMocks();
  state = { version: 0, picks: [], fill: [[home("auto")]] };
  API.get.mockImplementation(async (url) => ({
    data: url === `${URL}/places` ? { lists: [{ section: "recent", city: "Mumbai", area: "Bandra", count: 2 }] }
      : url === `${URL}/listings` ? { listings: [home("a"), home("b"), home("c", { locality: "Worli" })] }
      : state,
  }));
  API.put.mockImplementation(async (_, body) => ({ data: { ...state, version: body.version + 1, picks: body.picks.map((p) => ({ ...p, properties: p.properties.map((id) => home(id)) })) } }));
});

const renderTab = (props) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <HomePicks {...props} />
  </QueryClientProvider>
);
const button = (name) => screen.getByRole("button", { name });
const add = async (id) => user.click(await screen.findByRole("button", { name: `Add Home ${id}` }));
const picks = () => within(screen.getByRole("list", { name: "Your picks" })).getAllByRole("listitem").map((li) => li.querySelector("strong").textContent);
const chooseArea = async (name) => {
  await user.click(screen.getByRole("combobox", { name: "Area" }));
  await user.click(await screen.findByRole("option", { name }));
};

describe("HomePicks", () => {
  it("adds, orders and saves the picks of an area", async () => {
    renderTab();
    await chooseArea("Bandra (all areas)");
    await add("a");
    await add("c");
    expect(button("Home a is added")).toBeDisabled();
    expect(screen.getByText("Outside Bandra")).toBeInTheDocument();

    await user.click(button("Move Home c up"));
    expect(picks()).toEqual(["Home c", "Home a"]);

    await user.click(button("Save"));
    await waitFor(() => expect(API.put).toHaveBeenCalledExactlyOnceWith(URL, {
      section: "featured", city: "Mumbai", area: "Bandra", version: 0,
      picks: [
        { properties: ["c"], startsAt: null, endsAt: null },
        { properties: ["a"], startsAt: null, endsAt: null },
      ],
    }));
    await waitFor(() => expect(screen.queryByText("You have unsaved changes")).not.toBeInTheDocument());
  });

  it("previews the running picks, then what fills the row", async () => {
    state.picks = [pick("x"), pick("later", { startsAt: "2999-01-01T00:00:00Z" }), pick("off", { properties: [home("off", { live: false })] })];
    renderTab();
    const preview = await screen.findByRole("region", { name: "Handpicked projects in Mumbai" });
    expect(within(preview).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^Your pickHome x/), expect.stringMatching(/^Fills inHome auto/),
    ]);
    expect(screen.getByText("Not live, hidden from visitors")).toBeInTheDocument();
    expect(screen.getByText(/^Starts/)).toBeInTheDocument();
  });

  it("makes a comparison of every three homes and waits for the third", async () => {
    renderTab();
    await user.click(screen.getByRole("radio", { name: /Comparisons/ }));
    await add("a");
    await add("b");
    expect(button("Save")).toBeDisabled();
    await add("c");
    await user.click(button("Save"));
    await waitFor(() => expect(API.put.mock.calls[0][1].picks).toEqual([
      { properties: ["a", "b", "c"], startsAt: null, endsAt: null },
    ]));
  });

  it("refuses an end before the start", async () => {
    state.picks = [pick("x")];
    renderTab();
    await user.click(await screen.findByRole("button", { name: /^Dates for Home x/ }));
    fireEvent.change(screen.getByLabelText("First day"), { target: { value: "2030-01-10" } });
    fireEvent.change(screen.getByLabelText("Last day"), { target: { value: "2030-01-09" } });
    expect(screen.getByText("Must be after the first day")).toBeInTheDocument();
    expect(button("Save")).toBeDisabled();
  });

  it("asks before unsaved changes are lost, also when the tab changes", async () => {
    const leaveRef = createRef();
    renderTab({ leaveRef });
    await add("a");
    await user.click(screen.getByRole("radio", { name: /New launch/ }));
    await user.click(button("Keep editing"));
    expect(picks()).toEqual(["Home a"]);

    const go = vi.fn();
    act(() => leaveRef.current(go));
    expect(go).not.toHaveBeenCalled();
    await user.click(button("Leave"));
    expect(go).toHaveBeenCalledOnce();
  });

  it("asks for an area for the nearby row, and opens a place that has picks", async () => {
    renderTab();
    await user.click(screen.getByRole("radio", { name: /near you/ }));
    expect(screen.getByText(/Choose an area above/)).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Bandra, Mumbai" }));
    expect(screen.getByRole("radio", { name: /New launch projects 2 picked here/ })).toBeChecked();
    await waitFor(() => expect(API.get).toHaveBeenCalledWith(URL, { params: { section: "recent", city: "Mumbai", area: "Bandra" } }));
  });

  it("offers the latest list when someone else saved first", async () => {
    API.put.mockRejectedValue({ response: { status: 409 } });
    renderTab();
    await add("a");
    await user.click(button("Save"));
    await screen.findByText(/Someone else changed this list/);
    state = { ...state, version: 5, picks: [pick("theirs")] };
    await user.click(button("Load the latest"));
    await waitFor(() => expect(picks()).toEqual(["Home theirs"]));
  });
});

describe("sections", () => {
  it("offers one choice for all parts of an area", () => {
    expect(areaOptions("Mumbai", [["Bandra West"], ["Bandra East"], ["Worli"]]).map((o) => o.value))
      .toEqual(["", "Bandra", "Bandra East", "Bandra West", "Worli"]);
  });

  it("matches areas like the server, and knows a pick's dates", () => {
    expect(["Bandra West", "Pali Hill, Bandra", "Worli", undefined].map((l) => isInArea("Bandra", l))).toEqual([true, true, false, false]);
    const now = new Date("2026-06-01");
    expect(datesState({ startsAt: "2026-07-01" }, now)).toBe("waiting");
    expect(datesState({ endsAt: "2026-05-01" }, now)).toBe("ended");
    expect(datesState({}, now)).toBe("running");
  });
});
