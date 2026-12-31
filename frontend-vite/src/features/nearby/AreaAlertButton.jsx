import { useContext, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { BellRing, Check } from "lucide-react";
import API from "../../api/api";
import { AuthContext } from "../../contexts/AuthContext";
import { CUSTOMER_DEVICES } from "../../shared/push/push";
import suggestPush from "../../shared/push/suggestPush";
import toastError from "../../utils/toastError";
import { ALERTS_KEY, ALERTS_URL, findAlert, useAreaAlerts } from "./useAreaAlerts";
import "./Nearby.css";

// "Tell me about new homes in Bandra": a message under the bell, and on the device
// when they allowed that.
export default function AreaAlertButton({ place, rent }) {
  const { currentUser, loading } = useContext(AuthContext);
  const { data: alerts } = useAreaAlerts(currentUser?._id);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const name = place.area || place.city;
  const wanted = { city: place.city, area: place.area, rent };

  if (currentUser && findAlert(alerts, wanted)) {
    return <p className="near-alert is-on" role="status"><Check size={18} aria-hidden="true" /> We&apos;ll tell you about new homes in {name}.</p>;
  }

  const save = async () => {
    if (!currentUser) {
      toast(loading ? "Still signing you in. Try again in a moment." : "Please log in to get alerts.", { id: "area-alert" });
      if (!loading) setTimeout(() => navigate("/customer-login"), 1500);
      return;
    }
    setSaving(true);
    try {
      await API.post(ALERTS_URL, wanted);
      await queryClient.invalidateQueries({ queryKey: ALERTS_KEY });
      suggestPush(CUSTOMER_DEVICES);
    } catch (err) {
      console.error("Area alert failed:", err.response?.status || err.message);
      toastError(err, "Couldn't save the alert. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="near-alert">
      <BellRing size={20} aria-hidden="true" />
      <p><strong>Didn&apos;t find the right home?</strong> We can tell you when new ones are added in {name}.</p>
      <button type="button" onClick={save} disabled={saving}>{saving ? "Saving…" : "Tell me about new homes"}</button>
    </div>
  );
}
