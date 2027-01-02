import { useState } from "react";
import toast from "react-hot-toast";
import { BellRing } from "lucide-react";
import { enablePush, offersOn, pushErrorText, pushStatus, setOffers } from "./push";

// Alerts are on: offers can be switched off on their own. Turning all alerts off
// is done in the browser's settings for the site.
function OffersSwitch({ devicesUrl }) {
  const [on, setOn] = useState(offersOn);
  const [busy, setBusy] = useState(false);

  const change = async () => {
    setBusy(true);
    try {
      await setOffers(devicesUrl, !on);
      setOn(!on);
    } catch (err) {
      console.error("Offers change failed:", err.response?.status || err.message);
      toast.error("Couldn't change that. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <label className="notif__push">
      <span>Offers and updates</span>
      <input type="checkbox" role="switch" className="notif__switch" checked={on} disabled={busy} onChange={change} />
    </label>
  );
}

// Offers browser notifications while they are off
export default function PushToggle({ devicesUrl }) {
  const [status, setStatus] = useState(pushStatus);
  const [busy, setBusy] = useState(false);

  if (status === "unsupported") return null;
  if (status === "on") return <OffersSwitch devicesUrl={devicesUrl} />;
  if (status === "blocked") {
    return <p className="notif__push">Alerts are blocked in your browser&rsquo;s settings for this site.</p>;
  }

  const turnOn = async () => {
    setBusy(true);
    try {
      const next = await enablePush(devicesUrl);
      setStatus(next);
      if (next === "on") toast.success("Alerts are on for this device", { icon: "bell" });
    } catch (err) {
      console.error("Push enable failed:", err.response?.status || err.code || err.message);
      toast.error(pushErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="notif__push">
      <BellRing size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>Get alerts and offers on this device</span>
      <button type="button" className="notif__push-btn" disabled={busy} onClick={turnOn}>
        {busy ? "Turning on…" : "Turn on"}
      </button>
    </div>
  );
}
