// Browser tab title for each route in App.jsx. Pages that render <Seo> set a more
// specific title over this one (property name, chosen city).
export const SITE_NAME = "CompareProjects";

const PAGE_TITLES = {
  "/properties": "Properties for Sale",
  "/compare": "Compare Properties",
  "/shortlist": "Shortlist",
  "/supportHelp": "Support & Help",
  "/interior": "Home Interiors",
  "/apnaloan": "Loans",
  "/property-guide": "Property Guide",
  "/privacy-policy": "Privacy Policy",
  "/terms": "Terms of Use",
  "/login": "Developer Login",
  "/customer-signup": "Customer Sign Up",
  "/customer-login": "Customer Login",
  "/agent-signup": "Agent Sign Up",
  "/agent-login": "Agent Login",
  "/post-property": "Post a Property",
  "/dashboard": "Developer Dashboard",
  "/admin": "Admin Dashboard",
  "/customer-profile": "My Profile",
};

// Routes match in any letter case and with a trailing slash, so titles do too
const TITLES_BY_PATH = new Map(
  Object.entries(PAGE_TITLES).map(([path, title]) => [path.toLowerCase(), title])
);

export const pageTitle = (pathname) => {
  const path = pathname.toLowerCase().replace(/\/+$/, "");
  const title = path.startsWith("/property/") ? "Property Details" : TITLES_BY_PATH.get(path);
  return title ? `${title} | ${SITE_NAME}` : SITE_NAME;
};
