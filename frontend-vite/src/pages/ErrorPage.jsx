// ErrorPage: the 404 page.
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Seo from "../database/Seo";
import SkylineNotice from "../shared/SkylineNotice/SkylineNotice";

const ErrorPage = () => (
  <>
    <Seo
      title="404 | CompareProjects"
      description="The page you were looking for could not be found. Return to CompareProjects Home to continue exploring verified real estate projects."
    />
    <SkylineNotice is404 title="We can't find that page" text="The link may be old, or the address has a typo.">
      <Link to="/properties" className="notice-btn notice-btn--primary">
        Browse properties
        <ArrowRight size={18} aria-hidden="true" />
      </Link>
      <Link to="/" className="notice-btn">Go to home page</Link>
    </SkylineNotice>
  </>
);

export default ErrorPage;
