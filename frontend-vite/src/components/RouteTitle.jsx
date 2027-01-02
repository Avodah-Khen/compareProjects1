import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { pageTitle } from "../constants/pageTitles";

// Names the browser tab after the current page. Must stay above <Routes> in App.jsx:
// effects run in order, so a page's own <Seo> title is set after this one and wins.
const RouteTitle = () => {
  const { pathname } = useLocation();

  useEffect(() => { document.title = pageTitle(pathname); }, [pathname]);

  return null;
};

export default RouteTitle;
