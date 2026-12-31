import { useContext } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import API from "../../api/api";
import { AuthContext } from "../../contexts/AuthContext";
import toastError from "../../utils/toastError";
import { ALERTS_KEY, ALERTS_URL, useAreaAlerts } from "./useAreaAlerts";
import "./Nearby.css";

// Settings > Notifications: the areas they get new homes for, each with a Remove button.
export default function AreaAlerts() {
  const { currentUser } = useContext(AuthContext);
  const { data: alerts, isError } = useAreaAlerts(currentUser?._id);
  const queryClient = useQueryClient();

  const remove = async (id) => {
    try {
      await API.delete(`${ALERTS_URL}/${id}`);
      await queryClient.invalidateQueries({ queryKey: ALERTS_KEY });
    } catch (err) {
      toastError(err, "Couldn't remove the alert. Please try again.");
    }
  };

  return (
    <div className="settings-section">
      <h4>New homes in your areas</h4>
      <p>
        {isError ? "Couldn't load your areas. Please try again later."
          : alerts?.length ? "We tell you when a new home is added in these areas."
            : "No areas yet. Open an area on the Properties page and choose “Tell me about new homes” below the list."}
      </p>
      {alerts?.length > 0 && (
        <ul className="near-mine">
          {alerts.map(({ _id, city, area, rent }) => {
            const name = [area, city].filter(Boolean).join(", ");
            return (
              <li key={_id}>
                {name} · {rent ? "Rent" : "Buy"}
                <button type="button" aria-label={`Remove ${name}, ${rent ? "Rent" : "Buy"}`} onClick={() => remove(_id)}><X size={14} aria-hidden="true" /></button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
