import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import ScrollToTop from "../ScrollToTop";

let router;
const go = (...args) => act(() => router.navigate(...args));

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  router = createMemoryRouter([{ path: "*", element: <ScrollToTop /> }], { initialEntries: ["/properties"] });
  render(<RouterProvider router={router} />);
});
afterEach(() => vi.restoreAllMocks());

it("opens a new page at the top", async () => {
  expect(window.scrollTo).not.toHaveBeenCalled();
  await go("/property/1");
  expect(window.scrollTo.mock.calls).toEqual([[0, 0]]);
});

it("leaves the position alone on Back, and on a filter change after it", async () => {
  await go("/property/1");
  window.scrollTo.mockClear();
  await go(-1);
  expect(router.state.location.pathname).toBe("/properties");
  await go("/properties?bhk=2", { replace: true });
  expect(window.scrollTo).not.toHaveBeenCalled();
});
