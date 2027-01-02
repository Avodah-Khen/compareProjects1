// HeaderMegaMenu: the "For Owners" / "For Agents" / "For Builder" dropdown in the header.
// Open/close behaviour is shared with HeaderBrowseMenu (hooks/useHoverMenu):
// hover on desktop, click/touch/keyboard toggles, one menu at a time. Content comes from headerMenus.js. Post Property
// goes to the signup page for visitors; signed in, see utils/postPropertyPath.js.
import { useId } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { useHoverMenu } from "../hooks/useHoverMenu";
import { postPropertyPath } from "../../../utils/postPropertyPath";
import "./HeaderMegaMenu.css";

export default function HeaderMegaMenu({ menu, closeMenu, currentUser = null }) {
  const { open, close, toggle, rootRef, panelRef, rootProps } = useHoverMenu();
  const panelId = useId();
  const postPath =
    menu.postPath ?? (currentUser ? postPropertyPath(currentUser, menu.postAs) : menu.signupPath);

  const postLabel = menu.postLabel ?? "Post Property";

  // A link was chosen: close this menu and the mobile drawer
  const handleNavigate = () => {
    close();
    closeMenu();
  };

  return (
    <li className="header-mega" ref={rootRef} {...rootProps}>
      <button
        type="button"
        className="header-nav-link header-mega__trigger"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
      >
        {menu.label}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`header-mega__chevron${open ? " header-mega__chevron--open" : ""}`}
        />
      </button>

      {open && (
        <div id={panelId} ref={panelRef} className="header-mega__panel">
          <div className="header-mega__rail">
            <span className="header-mega__rail-label">{menu.railLabel}</span>
            <Link to="/property-guide" className="header-mega__rail-link" onClick={handleNavigate}>
              Articles &amp; News
            </Link>
          </div>

          <ul className="header-mega__list">
            <li>
              <Link to={postPath} className="header-mega__item" onClick={handleNavigate}>
                {postLabel}
                <span className="header-mega__badge">Free</span>
              </Link>
            </li>
            {menu.postLinks?.map(({ label, text }) => (
              <li key={label}>
                <Link to={postPath} className="header-mega__item header-mega__item--stacked" onClick={handleNavigate}>
                  {label}
                  <span className="header-mega__item-text">{text}</span>
                </Link>
              </li>
            ))}
            {menu.links?.map(({ label, text, to }) => (
              <li key={label}>
                <Link to={to} className="header-mega__item header-mega__item--stacked" onClick={handleNavigate}>
                  {label}
                  {text && <span className="header-mega__item-text">{text}</span>}
                </Link>
              </li>
            ))}
          </ul>

          <div className="header-mega__banner">
            <p className="header-mega__banner-title">{menu.banner.title}</p>
            <p className="header-mega__banner-text">{menu.banner.text}</p>
            <Link to={postPath} className="header-mega__cta" onClick={handleNavigate}>
              {postLabel}
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}
