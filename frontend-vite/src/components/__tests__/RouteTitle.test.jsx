import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HeadProvider } from "react-head";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import RouteTitle from "../RouteTitle";
import Seo from "../../database/Seo";
import { pageTitle } from "../../constants/pageTitles";

const renderAt = (path) => render(
  <HeadProvider>
    <MemoryRouter initialEntries={[path]}>
      <RouteTitle />
      <Link to="/compare">Compare</Link>
      <Link to="/property/2">Second home</Link>
      <Routes>
        <Route path="/property/:id" element={<Seo title="Sea View | CompareProjects" />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>
  </HeadProvider>
);

describe("RouteTitle", () => {
  it.each([
    ["/", "CompareProjects"],
    ["/compare", "Compare Properties | CompareProjects"],
    ["/supporthelp/", "Support & Help | CompareProjects"],
    ["/property/1", "Property Details | CompareProjects"],
    ["/no-such-page", "CompareProjects"],
  ])("names %s", (path, title) => {
    expect(pageTitle(path)).toBe(title);
  });

  it("lets a page's own title win, and replaces it on the next page", async () => {
    renderAt("/property/1");
    expect(document.title).toBe("Sea View | CompareProjects");

    // Same page, same title: the route title must not stick
    await userEvent.click(screen.getByRole("link", { name: "Second home" }));
    expect(document.title).toBe("Sea View | CompareProjects");

    await userEvent.click(screen.getByRole("link", { name: "Compare" }));
    expect(document.title).toBe("Compare Properties | CompareProjects");
  });
});
