// Developer dashboard menu, in the look of the customer profile's sidebar: its psb-
// classes (ProfileSidebar.css) plus the bell and a sign-out button. Up to 960px it is a
// card on top of the page. Sign out calls the handleLogout passed in by Dashboard.
import React from "react";
import { Building2, LifeBuoy, LogOut, Plus } from "lucide-react";
import NotificationBell from "../../../../shared/NotificationBell/NotificationBell";
import { DEVELOPER_NOTIFICATIONS } from "../../../../shared/NotificationBell/useNotifications";
import "../../../customer-dashboard/CustomerProfileDashComponents/ProfileSidebar.css";
import "./DashboardNav.css";

const NAV_ITEMS = [
  { id: "properties", label: "Listings", Icon: Building2 },
  { id: "support",    label: "Support",  Icon: LifeBuoy },
];

const DashboardNav = ({ activeTab, setActiveTab, onNewListing, user, handleLogout }) => {
  const name = user?.displayName || "Developer";
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const activeIndex = NAV_ITEMS.findIndex((i) => i.id === activeTab);

  return (
    <aside className="psb dnav" aria-label="Dashboard">
      <div className="psb-head">
        <span className="psb-title">Dashboard</span>
        {user && <NotificationBell endpoint={DEVELOPER_NOTIFICATIONS} className="dnav__bell" />}
      </div>

      <button
        type="button"
        className="psb-cta"
        onClick={onNewListing}
        aria-label="New listing"
        aria-current={activeTab === "sell" ? "page" : undefined}
      >
        <Plus size={20} strokeWidth={2.25} aria-hidden="true" />
        <span className="psb-text">New listing</span>
      </button>

      <nav className="psb-nav" aria-label="Dashboard sections">
        <ul
          className={`psb-list ${activeIndex >= 0 ? "has-active" : ""}`}
          style={{ "--psb-active": Math.max(activeIndex, 0) }}
        >
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <li key={id}>
              <button
                type="button"
                className="psb-item"
                aria-current={activeTab === id ? "page" : undefined}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <span className="psb-text">{label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="psb-user">
        <div className="psb-pill dnav__account">
          <span className="psb-avatar" aria-hidden="true">{initials || "D"}</span>
          <span className="psb-pill-text">
            <strong className="psb-text">{name}</strong>
            <span>Developer account</span>
          </span>
          <button type="button" className="dnav__signout" onClick={handleLogout} aria-label="Sign out" title="Sign out">
            <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default React.memo(DashboardNav);
