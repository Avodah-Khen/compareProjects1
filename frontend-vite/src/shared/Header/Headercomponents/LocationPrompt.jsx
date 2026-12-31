// Small drawer under the nav bar's location, for visitors who didn't allow location.
// "ask": its button brings up the browser's own question again. "blocked": the browser
// refuses without asking, which a site can't change, so its button shows how to turn
// location on. Most browsers tell us when that is done (useDetectLocation); for the rest,
// and for location turned off on the device, the button then becomes "I've turned it on".
import { useEffect, useRef, useState } from "react";
import { LocateFixed, X } from "lucide-react";
import { useEscapeKey } from "../../../hooks/useEscapeKey";
import "./LocationPrompt.css";

const deviceSteps = () => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "On your phone, open Settings > Privacy & Security > Location Services. Turn it on, and allow it for your browser.";
  if (/Android/.test(ua)) return "Swipe down from the top of your phone and turn on Location.";
  if (/Mac/.test(ua)) return "Open System Settings > Privacy & Security > Location Services. Turn it on, and allow it for your browser.";
  if (/Windows/.test(ua)) return "Open Windows Settings > Privacy & security > Location. Turn on Location services and “Let apps access your location”.";
  return "Turn on location in your device's settings.";
};

export default function LocationPrompt({ mode, focus = false, onAllow, onChoose, onClose }) {
  const ref = useRef(null);
  const [showSteps, setShowSteps] = useState(focus);
  useEscapeKey(true, onClose);
  useEffect(() => {
    if (focus) ref.current.focus();
  }, [focus]);

  const blocked = mode === "blocked";
  const allow = blocked && !showSteps
    ? <button type="button" onClick={() => setShowSteps(true)}>Turn on location</button>
    : <button type="button" className={blocked ? "" : "loc-prompt__primary"} onClick={onAllow}>{blocked ? "I've turned it on" : "Allow location"}</button>;
  const choose = <button type="button" className={blocked ? "loc-prompt__primary" : ""} onClick={onChoose}>Choose my area</button>;

  return (
    <section ref={ref} className="loc-prompt" aria-labelledby="loc-prompt-title" tabIndex={-1}>
      <div className="loc-prompt__head">
        <span className="loc-prompt__icon"><LocateFixed size={18} aria-hidden="true" /></span>
        <h2 id="loc-prompt-title">See homes near you</h2>
        <button type="button" className="loc-prompt__close" aria-label="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
      </div>
      <p>{blocked ? "Location is blocked for this site. Choose your area, or turn location on." : "Allow location to see homes in your area first, or choose your area yourself."}</p>
      <div role="status">
        {blocked && showSteps && (
          <ol>
            <li>Tap the icon beside the website address, open the site permissions and set Location to Allow.</li>
            <li>If it still doesn't work: {deviceSteps()}</li>
          </ol>
        )}
      </div>
      <div className="loc-prompt__actions">{blocked ? <>{allow}{choose}</> : <>{choose}{allow}</>}</div>
    </section>
  );
}
