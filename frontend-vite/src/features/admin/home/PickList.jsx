// The admin's picks for one Home row, in the order visitors see them. Drag a pick
// by its handle, or use its arrows.
import { useState } from "react";
import { Button, Chip, IconButton, TextField } from "@mui/material";
import { ArrowDown, ArrowUp, CalendarDays, GripVertical, Trash2 } from "lucide-react";
import ListingPhoto from "./ListingPhoto";
import { datesState, datesWrong, isInArea } from "./sections";
import { formatCurrencyShort } from "../../../utils/formatters";

const show = (iso) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
// <input type="date"> works in local "YYYY-MM-DD"
const toInput = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA") : "");
const fromInput = (day, time) => {
  const date = new Date(`${day}T${time}`);
  return day && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

const datesText = ({ startsAt, endsAt }) => {
  if (startsAt && endsAt) return `${show(startsAt)} to ${show(endsAt)}`;
  if (startsAt) return `From ${show(startsAt)}`;
  return endsAt ? `Until ${show(endsAt)}` : "No end date";
};

function Pick({ pick, index, count, size, group, place, onChange, onMove, onRemove, drag }) {
  const [editingDates, setEditingDates] = useState(false);
  const { properties } = pick;
  const name = properties.map((p) => p.title).join(", ");
  const missing = group - properties.length;
  const state = datesState(pick);
  const offline = properties.some((p) => !p.live);
  const outside = properties.filter((p) => p.live && (p.city !== place.city || (place.area && !isInArea(place.area, p.locality))));
  const wrong = datesWrong(pick);

  return (
    <li className={`hpk-pick${drag.over ? " is-over" : ""}`} onDragOver={drag.onOver} onDrop={drag.onDrop}>
      <span className="hpk-pick__grip" draggable onDragStart={drag.onStart} onDragEnd={drag.onEnd} title="Drag to change the order">
        <GripVertical size={18} aria-hidden="true" />
      </span>
      <span className="hpk-pick__number" aria-hidden="true">{index + 1}</span>

      <div className="hpk-pick__homes">
        {properties.map((p) => (
          <div key={p._id} className="hpk-home">
            <ListingPhoto listing={p} />
            <div className="hpk-home__text">
              <strong>{p.title}</strong>
              <span>{[p.locality, p.city].filter(Boolean).join(", ")}{p.price ? ` · ${formatCurrencyShort(p.price)}` : ""}</span>
            </div>
          </div>
        ))}
        {missing > 0 && <p className="hpk-pick__missing">Add {missing} more {missing === 1 ? "home" : "homes"} to compare</p>}

        <div className="hpk-pick__notes">
          {offline && <Chip size="small" variant="outlined" color="error" label="Not live, hidden from visitors" />}
          {!offline && state === "waiting" && <Chip size="small" variant="outlined" color="info" label={`Starts ${show(pick.startsAt)}`} />}
          {!offline && state === "ended" && <Chip size="small" variant="outlined" color="error" label="Ended" />}
          {outside.length > 0 && (
            <Chip size="small" variant="outlined" color="warning" label={`Outside ${place.area || place.city}`} />
          )}
        </div>

        <div className="hpk-pick__settings">
          <Button
            size="small" startIcon={<CalendarDays size={16} aria-hidden="true" />}
            aria-expanded={editingDates || wrong} aria-label={`Dates for ${name}: ${datesText(pick)}`}
            onClick={() => setEditingDates((open) => !open)}
          >
            {datesText(pick)}
          </Button>
        </div>

        {(editingDates || wrong) && (
          <div className="hpk-pick__dates">
            <TextField
              label="First day" type="date" size="small" value={toInput(pick.startsAt)}
              onChange={(e) => onChange({ startsAt: fromInput(e.target.value, "00:00") })}
              slotProps={{ inputLabel: { shrink: true } }} helperText="Empty: starts when saved"
            />
            <TextField
              label="Last day" type="date" size="small" value={toInput(pick.endsAt)} error={wrong}
              onChange={(e) => onChange({ endsAt: fromInput(e.target.value, "23:59:59") })}
              slotProps={{ inputLabel: { shrink: true } }}
              helperText={wrong ? "Must be after the first day" : "Empty: until you remove it"}
            />
          </div>
        )}
      </div>

      <div className="hpk-pick__buttons">
        <IconButton size="small" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(index, index - 1)}>
          <ArrowUp size={18} aria-hidden="true" />
        </IconButton>
        <IconButton size="small" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => onMove(index, index + 1)}>
          <ArrowDown size={18} aria-hidden="true" />
        </IconButton>
        <IconButton size="small" color="error" aria-label={`Remove ${name}`} onClick={onRemove}>
          <Trash2 size={18} aria-hidden="true" />
        </IconButton>
      </div>
      {index === size - 1 && count > size && <p className="hpk-pick__limit">The row shows {size}. The ones below wait until a place is free.</p>}
    </li>
  );
}

export default function PickList({ picks, size, group, place, onChange }) {
  const [dragged, setDragged] = useState(null);
  const [over, setOver] = useState(null);

  const move = (from, to) => {
    const next = [...picks];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  const stop = () => {
    setDragged(null);
    setOver(null);
  };

  return (
    <ol className="hpk-picks" aria-label="Your picks">
      {picks.map((pick, i) => (
        <Pick
          key={pick.properties[0]._id}
          pick={pick} index={i} count={picks.length} size={size} group={group} place={place}
          onMove={move}
          onRemove={() => onChange(picks.filter((_, at) => at !== i))}
          onChange={(change) => onChange(picks.map((p, at) => (at === i ? { ...p, ...change } : p)))}
          drag={{
            over: over === i && dragged !== i,
            onStart: (e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", ""); // Firefox starts no drag without data
              setDragged(i);
            },
            onOver: (e) => {
              if (dragged === null) return;
              e.preventDefault();
              setOver(i);
            },
            onDrop: (e) => {
              if (dragged === null) return;
              e.preventDefault();
              if (dragged !== i) move(dragged, i);
              stop();
            },
            onEnd: stop,
          }}
        />
      ))}
    </ol>
  );
}
