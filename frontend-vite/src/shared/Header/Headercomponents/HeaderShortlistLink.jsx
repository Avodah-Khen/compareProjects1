import { useContext } from "react";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import useShortlistPath from "../../../hooks/useShortlistPath";
import { CustomerActivityContext } from "../../../contexts/CustomerActivityContext";

// Heart in the navbar: opens the saved homes. Looks like the compare button
// beside it, so it shares .compare-popup-btn (Header.css).
export default function HeaderShortlistLink({ closeMenu }) {
  const path = useShortlistPath();
  const count = useContext(CustomerActivityContext)?.heartPagination?.total ?? 0;

  return (
    <Link
      to={path}
      className="compare-popup-btn"
      data-heart-target
      aria-label={count > 0 ? `My shortlist (${count} saved)` : "My shortlist"}
      onClick={() => closeMenu()}
    >
      {count > 0 && <span className="compare-count-bubble">{count > 99 ? "99+" : count}</span>}
      <Heart size={20} strokeWidth={1.75} aria-hidden="true" />
      <span className="header-compare-label" aria-hidden="true">Shortlist</span>
    </Link>
  );
}
