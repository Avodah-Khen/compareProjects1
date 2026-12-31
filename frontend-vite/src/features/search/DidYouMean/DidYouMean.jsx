import { Fragment } from "react";
import "./DidYouMean.css";

// "Did you mean mumbai or mumbra?" — each name searches for it.
const DidYouMean = ({ suggestions, onSearch }) => (
  <p className="did-you-mean" role="status">
    Did you mean{" "}
    {suggestions.map((text, i) => (
      <Fragment key={text}>
        {i > 0 && " or "}
        <button type="button" onClick={() => onSearch(text)}>{text}</button>
      </Fragment>
    ))}
    ?
  </p>
);

export default DidYouMean;
