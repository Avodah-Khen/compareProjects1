import { Link, Navigate } from "react-router-dom";
import ShortlistTab from "../../features/customer-dashboard/CustomerProfileDashComponents/tabs/ShortlistTab";
import useShortlistPath from "../../hooks/useShortlistPath";
import "../CustomerProfileDashboard/CustomerProfilePage.css"; // ShortlistTab's styles
import "./ShortlistPage.css";

// Homes saved without logging in. Customers have the same list in their profile.
export default function ShortlistPage() {
  const path = useShortlistPath();
  if (path !== "/shortlist") return <Navigate to={path} replace />;

  return (
    <main className="shortlist-page">
      <ShortlistTab />
      <p className="shortlist-page__note">
        Saved on this device. <Link to="/customer-login">Log in</Link> to see your shortlist on your other devices too.
      </p>
    </main>
  );
}
