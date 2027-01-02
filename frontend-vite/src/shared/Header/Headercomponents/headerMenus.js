// Content of the "For Owners", "For Agents" and "For Builder" header menus (HeaderMegaMenu).
// signupPath is where "Post Property" (list item and banner button) goes when
// signed out; postAs is the role it is meant for once signed in. postLabel renames both.
// postLinks are more ways in to the same place, each with a short line under it;
// links go to their own page (text is optional).
import { LISTED_BY } from "../../../constants/roles";

export const OWNER_MENU = Object.freeze({
  label: "For Owners",
  railLabel: "Owner Offerings",
  signupPath: "/customer-signup",
  postAs: LISTED_BY.OWNER,
  postLinks: Object.freeze([
    { label: "Sell your property", text: "Find buyers" },
    { label: "Rent out your property", text: "Find your tenant" },
  ]),
  banner: Object.freeze({
    title: "Sell faster at the right price!",
    text: "List your property now for FREE",
  }),
});

export const AGENT_MENU = Object.freeze({
  label: "For Agents",
  railLabel: "Agent Offerings",
  signupPath: "/agent-signup",
  postAs: LISTED_BY.AGENT,
  postLinks: Object.freeze([
    { label: "Advertise for sale", text: "Find buyers for your clients" },
    { label: "Advertise for rent", text: "Find tenants for your clients" },
  ]),
  banner: Object.freeze({
    title: "Reach more buyers with your listings!",
    text: "Join as an agent and list for FREE",
  }),
});

// Developers have their own login and can't sign up themselves, so they request access:
// postPath (used signed in or out) opens /post-property on the Developer card.
export const BUILDER_MENU = Object.freeze({
  label: "For Builder",
  railLabel: "Builder Offerings",
  postPath: "/post-property?role=developer",
  postLabel: "Request Access",
  postLinks: Object.freeze([{ label: "Advertise your projects", text: "Find home buyers" }]),
  links: Object.freeze([{ label: "Developer Login", text: "Manage your projects", to: "/login" }]),
  banner: Object.freeze({
    title: "Put your projects in front of buyers!",
    text: "Get an account and list for FREE",
  }),
});

// Inside the developer dashboard they already have access, so it is Post Property again
export const BUILDER_DASHBOARD_MENU = Object.freeze({
  label: BUILDER_MENU.label,
  railLabel: BUILDER_MENU.railLabel,
  postPath: "/dashboard?tab=new",
  links: Object.freeze([
    { label: "My Listings", text: "Manage your projects", to: "/dashboard?tab=properties" },
  ]),
  banner: Object.freeze({
    title: BUILDER_MENU.banner.title,
    text: "List your projects for FREE",
  }),
});

// Content of the "Projects" / "Buy" / "Rent" header menus (HeaderBrowseMenu).
// Every link is basePath plus its params: plain /properties filters, values exactly
// as stored on Property (backend/models/Property.js enums). params are [key, value]
// pairs so a key can repeat (furnishing=Furnished&furnishing=Fully Furnished).
// banner.to "post" means Post Property: signup when signed out, utils/postPropertyPath.js when in.
// basePath + params as a link, e.g. ("/properties?intent=rent", [["bhk","2"]])
// -> "/properties?intent=rent&bhk=2". A key given twice is repeated.
export const buildBrowseHref = (basePath, params = []) => {
  const [path, query = ""] = basePath.split("?");
  const search = new URLSearchParams(query);
  params.forEach(([key, value]) => search.append(key, value));
  return `${path}?${search.toString()}`;
};

const BHK_COLUMN = Object.freeze({
  title: "By size",
  links: Object.freeze([
    { label: "1 BHK", params: [["bhk", "1"]] },
    { label: "2 BHK", params: [["bhk", "2"]] },
    { label: "3 BHK", params: [["bhk", "3"]] },
    { label: "4+ BHK", params: [["bhk", "4+"]] },
  ]),
});

const typeColumn = (types) =>
  Object.freeze({
    title: "By type",
    links: Object.freeze(types.map(([label, value]) => ({ label, params: [["propertyType", value]] }))),
  });

export const BROWSE_MENUS = Object.freeze({
  projects: Object.freeze({
    label: "Projects",
    basePath: "/properties?listedBy=developer",
    allLabel: "All projects",
    columns: Object.freeze([
      Object.freeze({
        title: "By stage",
        links: Object.freeze([
          // Stored both ways ("Ready To Move" on most listings), so match both.
          // "Immediate" also means move-in now.
          {
            label: "Ready to move",
            params: [
              ["possessionStatus", "Ready to Move"],
              ["possessionStatus", "Ready To Move"],
              ["possessionStatus", "Immediate"],
            ],
          },
          { label: "Under construction", params: [["possessionStatus", "Under Construction"]] },
          { label: "New launch", params: [["possessionStatus", "New Launch"]] },
        ]),
      }),
      // No Plots here: a plot has no BHK, so it doesn't fit the size column next to it
      typeColumn([["Flats / Apartments", "Flats/Apartments"], ["Villas", "Villa"]]),
      BHK_COLUMN,
    ]),
    banner: Object.freeze({
      title: "Compare projects side by side",
      text: "Price, size and amenities in one view",
      cta: "Compare",
      to: "/compare",
    }),
  }),
  buy: Object.freeze({
    label: "Buy",
    basePath: "/properties?intent=buy",
    allLabel: "All properties for sale",
    columns: Object.freeze([
      typeColumn([["Flats / Apartments", "Flats/Apartments"], ["Villas", "Villa"], ["Plots", "Plot"]]),
      BHK_COLUMN,
      Object.freeze({
        title: "By budget",
        links: Object.freeze([
          { label: "Under ₹50 L", params: [["priceMax", "5000000"]] },
          { label: "₹50 L – ₹1 Cr", params: [["priceMin", "5000000"], ["priceMax", "10000000"]] },
          { label: "Above ₹1 Cr", params: [["priceMin", "10000000"]] },
        ]),
      }),
    ]),
    banner: Object.freeze({
      title: "Planning a home loan?",
      text: "Check your eligibility and EMI",
      cta: "Explore loans",
      to: "/apnaloan",
    }),
  }),
  rent: Object.freeze({
    label: "Rent",
    basePath: "/properties?intent=rent",
    allLabel: "All rentals",
    columns: Object.freeze([
      typeColumn([["Flats / Apartments", "Flats/Apartments"], ["Villas", "Villa"], ["Office spaces", "Office Space"], ["Shops", "Shop/Showroom"]]),
      BHK_COLUMN,
      // A rental's price is its monthly rent
      Object.freeze({
        title: "By monthly rent",
        links: Object.freeze([
          { label: "Under ₹25,000", params: [["priceMax", "25000"]] },
          { label: "₹25,000 – ₹50,000", params: [["priceMin", "25000"], ["priceMax", "50000"]] },
          { label: "Above ₹50,000", params: [["priceMin", "50000"]] },
        ]),
      }),
    ]),
    banner: Object.freeze({
      title: "Have a home to rent out?",
      text: "List it for FREE",
      cta: "Post Property",
      to: "post",
      signupPath: "/customer-signup",
    }),
  }),
});
