// SkylineNotice: full-page "nothing to show here" message (404 page, a property that
// is gone or didn't load). A navy card with the Home hero's skyline.
// children: the buttons, with class notice-btn (and notice-btn--primary for the first).
// is404: draws a big "404" (in CSS) behind the towers.
import { Link } from "react-router-dom";
import HeroSkyline from "../../pages/Home/HomePageComponents/HeroSkyline";
import "./SkylineNotice.css";

const SkylineNotice = ({ title, text, is404 = false, children }) => (
  <main className="notice-page">
    <section
      className={`notice-card skyline-on-navy${is404 ? " notice-card--404" : ""}`}
      aria-labelledby="notice-title"
    >
      <div role="alert">
        <h1 id="notice-title" className="notice-title">{title}</h1>
        <p className="notice-text">{text}</p>
      </div>
      <div className="notice-actions">{children}</div>
      <p className="notice-help">
        Still stuck? <Link to="/supportHelp">Visit Support &amp; Help</Link>
      </p>
      <HeroSkyline />
    </section>
  </main>
);

export default SkylineNotice;
