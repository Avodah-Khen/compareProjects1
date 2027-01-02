import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import HeaderMegaMenu from "../HeaderMegaMenu";
import { OWNER_MENU, AGENT_MENU, BUILDER_MENU, BUILDER_DASHBOARD_MENU } from "../headerMenus";

vi.mock("../../../../config/features", () => ({ CUSTOMER_LISTINGS_ENABLED: true }));

const customer = { agent: { status: "none" } };
const agent = { agent: { status: "approved" } };

const renderMenu = (menu = OWNER_MENU, closeMenu = vi.fn(), currentUser = null) => {
  render(
    <MemoryRouter>
      <ul>
        <HeaderMegaMenu menu={menu} closeMenu={closeMenu} currentUser={currentUser} />
      </ul>
    </MemoryRouter>
  );
  return { closeMenu, trigger: screen.getByRole("button", { name: menu.label }) };
};

describe("HeaderMegaMenu", () => {
  it("starts closed", () => {
    const { trigger } = renderMenu();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Owner Offerings")).not.toBeInTheDocument();
  });

  it("opens on click and shows the rail, sell and rent links, and banner", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Owner Offerings")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /articles & news/i })).toHaveAttribute("href", "/property-guide");
    expect(screen.getByText("Sell faster at the right price!")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sell your property\s*find buyers/i })).toHaveAttribute("href", "/customer-signup");
    expect(screen.getByRole("link", { name: /rent out your property\s*find your tenant/i })).toHaveAttribute("href", "/customer-signup");
  });

  it("sends owners to /customer-signup from both Post Property links", () => {
    const { trigger } = renderMenu(OWNER_MENU);
    fireEvent.click(trigger);

    const links = screen.getAllByRole("link", { name: /post property/i });
    expect(links).toHaveLength(2); // list item + banner button
    links.forEach((link) => expect(link).toHaveAttribute("href", "/customer-signup"));
  });

  it("sends agents to /agent-signup", () => {
    const { trigger } = renderMenu(AGENT_MENU);
    fireEvent.click(trigger);

    screen.getAllByRole("link", { name: /post property/i }).forEach((link) =>
      expect(link).toHaveAttribute("href", "/agent-signup")
    );
    expect(screen.getByText("Agent Offerings")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /advertise for sale\s*find buyers/i })).toHaveAttribute("href", "/agent-signup");
    expect(screen.getByRole("link", { name: /advertise for rent\s*find tenants/i })).toHaveAttribute("href", "/agent-signup");
  });

  it.each([["signed out", null], ["signed in as a customer", customer]])(
    "For Builder, %s: developer login, and Request Access on the Developer card",
    (_name, user) => {
      const { trigger } = renderMenu(BUILDER_MENU, vi.fn(), user);
      fireEvent.click(trigger);

      expect(screen.getByRole("link", { name: /developer login/i })).toHaveAttribute("href", "/login");
      const links = screen.getAllByRole("link", { name: /request access|advertise your projects/i });
      expect(links).toHaveLength(3); // two list items + banner button
      links.forEach((link) => expect(link).toHaveAttribute("href", "/post-property?role=developer"));
      expect(screen.queryByText("Post Property")).not.toBeInTheDocument();
    }
  );

  it("For Builder in the dashboard: Post Property and My Listings, no Request Access", () => {
    const { trigger } = renderMenu(BUILDER_DASHBOARD_MENU);
    fireEvent.click(trigger);

    screen.getAllByRole("link", { name: /post property/i }).forEach((link) =>
      expect(link).toHaveAttribute("href", "/dashboard?tab=new")
    );
    expect(screen.getByRole("link", { name: /my listings/i })).toHaveAttribute("href", "/dashboard?tab=properties");
    expect(screen.queryByText("Request Access")).not.toBeInTheDocument();
  });

  it.each([
    ["customer, For Owners", OWNER_MENU, customer, "/customer-profile?tab=post"],
    ["agent, For Agents", AGENT_MENU, agent, "/customer-profile?tab=post"],
    ["customer, For Agents", AGENT_MENU, customer, "/post-property?role=agent"],
  ])("signed in: %s", (_name, menu, user, href) => {
    const { trigger } = renderMenu(menu, vi.fn(), user);
    fireEvent.click(trigger);

    screen.getAllByRole("link", { name: /post property/i }).forEach((link) =>
      expect(link).toHaveAttribute("href", href)
    );
  });

  it("closes on Escape", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on a click outside", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.mouseDown(document.body);

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("stays open when clicking inside the panel", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByText("Owner Offerings"));

    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("closes itself and the mobile drawer when a link is chosen", () => {
    const { trigger, closeMenu } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("link", { name: /articles & news/i }));

    expect(closeMenu).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
