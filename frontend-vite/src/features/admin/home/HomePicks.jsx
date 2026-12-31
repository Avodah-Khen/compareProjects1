// Admin > Home page: choose the listings of each Home row, by location.
// Endpoints: /api/admin/home-picks (backend/controllers/homePicksController.js)
import { useCallback, useEffect, useState } from "react";
import {
  Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Skeleton, TextField, Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import API from "../../../api/api";
import { TOP_SELECTOR_CITIES } from "../../../database/citySelectorData";
import toastError from "../../../utils/toastError";
import ListingFinder from "./ListingFinder";
import PickList from "./PickList";
import RowPreview from "./RowPreview";
import { areaOptions, datesWrong, MAX_PICKS, SECTIONS } from "./sections";
import "./HomePicks.css";

const URL = "/api/admin/home-picks";
const PLACES_KEY = ["adminHomePlaces"];
const samePlace = (a, b) => a.city === b.city && a.area.toLowerCase() === b.area.toLowerCase();
const forServer = (picks) => picks.map(({ properties, startsAt, endsAt }) => ({
  properties: properties.map((p) => p._id), startsAt: startsAt ?? null, endsAt: endsAt ?? null,
}));

const audienceText = ({ city, area }, needsArea) => {
  if (!area) return `Everyone who chose ${city} sees these. Picks for a visitor's own area come before them.`;
  return needsArea
    ? `Visitors in ${area} see these first, then the homes nearest to them.`
    : `Visitors in ${area} see these first, then the ${city} picks, then automatic ones.`;
};

function Editor({ section, place, data, onDirty, onSaved, onReload }) {
  const { value, size, group } = section;
  const [picks, setPicks] = useState(data.picks);
  const body = forServer(picks);
  const dirty = JSON.stringify(body) !== JSON.stringify(forServer(data.picks));
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  const last = picks.at(-1);
  const open = last && last.properties.length < group;
  const missing = open ? group - last.properties.length : 0;
  const add = (listing) => setPicks((list) => {
    const end = list.at(-1);
    return end && end.properties.length < group
      ? [...list.slice(0, -1), { ...end, properties: [...end.properties, listing] }]
      : [...list, { properties: [listing], startsAt: null, endsAt: null }];
  });

  const save = useMutation({
    mutationFn: async () => (await API.put(URL, { section: value, ...place, picks: body, version: data.version })).data,
    onSuccess: (saved) => {
      toast.success("Saved. Visitors see it within a few minutes.");
      onSaved(saved);
    },
    onError: (err) => err.response?.status !== 409 && toastError(err, "Couldn't save the picks"),
  });
  const conflict = save.error?.response?.status === 409;
  const wrongDates = picks.some(datesWrong);

  return (
    <>
      <div className="hpk-columns">
        <ListingFinder
          place={place} onAdd={add} full={picks.length >= MAX_PICKS && !open}
          chosen={new Set(picks.flatMap((p) => p.properties.map(({ _id }) => _id)))}
        />
        <section className="hpk-panel" aria-labelledby="hpk-yours">
          <h3 id="hpk-yours">Your picks <span className="hpk-count">{picks.length}</span></h3>
          <p className="hpk-panel__note">
            {group > 1 ? `Every ${group} homes you add make one comparison. ` : ""}The row shows up to {size}, in this order.
          </p>
          {picks.length === 0 ? (
            <p className="hpk-empty">No picks yet. Add a property and it shows first.</p>
          ) : (
            <PickList picks={picks} size={size} group={group} place={place} onChange={setPicks} />
          )}
        </section>
      </div>

      <RowPreview section={value} size={size} group={group} place={place} picks={picks} fill={data.fill} />

      {conflict && (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={onReload}>Load the latest</Button>}>
          Someone else changed this list while you were editing. Loading the latest removes your changes.
        </Alert>
      )}
      {dirty && (
        <div className="hpk-save">
          <span role="status">
            {missing ? `Add ${missing} more ${missing === 1 ? "home" : "homes"} to finish the comparison`
              : wrongDates ? "Check the dates" : "You have unsaved changes"}
          </span>
          <Button onClick={() => setPicks(data.picks)} disabled={save.isPending}>Discard</Button>
          <Button variant="contained" onClick={() => save.mutate()} disabled={save.isPending || missing > 0 || wrongDates}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      )}
    </>
  );
}

// leaveRef: a ref the dashboard calls before it switches tab
export default function HomePicks({ leaveRef }) {
  const queryClient = useQueryClient();
  const [place, setPlace] = useState({ city: TOP_SELECTOR_CITIES[0].name, area: "" });
  const [sectionName, setSectionName] = useState(SECTIONS[0].value);
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState(null); // what to do once the admin agrees to lose changes
  const section = SECTIONS.find(({ value }) => value === sectionName);
  const needsPlace = section.needsArea && !place.area;

  const guard = useCallback((go) => (dirty ? setLeaving(() => go) : go()), [dirty]);
  useEffect(() => {
    if (!leaveRef) return undefined;
    leaveRef.current = guard;
    return () => { leaveRef.current = null; };
  }, [leaveRef, guard]);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const { data: areas } = useQuery({
    queryKey: ["city-areas"],
    queryFn: async () => (await import("../../../database/cityAreas.json")).default,
    staleTime: Infinity,
  });
  const options = areaOptions(place.city, areas?.[place.city]);
  const area = options.find(({ value }) => value === place.area) ?? { value: place.area, label: place.area };

  const { data: lists = [] } = useQuery({
    queryKey: PLACES_KEY,
    queryFn: async () => (await API.get(`${URL}/places`)).data.lists,
  });
  const places = lists.filter((list, i) => lists.findIndex((other) => samePlace(other, list)) === i);
  const countIn = (name) => lists.find((list) => list.section === name && samePlace(list, place))?.count;

  // Never refreshed behind the admin's back: that would drop what they are editing
  const key = ["adminHomePicks", sectionName, place.city, place.area];
  const { data, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => (await API.get(URL, { params: { section: sectionName, ...place } })).data,
    enabled: !needsPlace,
    staleTime: Infinity,
    gcTime: 0,
  });

  const openPlace = ({ city, area: name }) => guard(() => {
    setPlace({ city, area: name });
    const there = lists.filter((list) => samePlace(list, { city, area: name }));
    if (!there.some((list) => list.section === sectionName)) setSectionName(there[0].section);
  });

  return (
    <Paper variant="outlined" component="section" className="hpk" aria-labelledby="hpk-title">
      <header>
        <Typography variant="h5" component="h2" id="hpk-title">Home page properties</Typography>
        <p className="hpk-lead">Choose what visitors see first, based on where they are.</p>
      </header>

      <div className="hpk-place">
        <TextField
          select label="City" value={place.city}
          onChange={(e) => guard(() => setPlace({ city: e.target.value, area: "" }))}
        >
          {TOP_SELECTOR_CITIES.map(({ name }) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
        </TextField>
        <Autocomplete
          disableClearable options={options} value={area}
          isOptionEqualToValue={(a, b) => a.value === b.value}
          onChange={(_, next) => guard(() => setPlace((p) => ({ ...p, area: next.value })))}
          renderInput={(params) => <TextField {...params} label="Area" />}
        />
        {places.length > 0 && (
          <div className="hpk-saved" role="group" aria-label="Places with picks">
            <span>Places with picks</span>
            {places.map((p) => (
              <button
                key={`${p.city}|${p.area}`} type="button" className="hpk-saved__place"
                aria-pressed={samePlace(p, place)} onClick={() => openPlace(p)}
              >
                {p.area ? `${p.area}, ${p.city}` : `All ${p.city}`}
              </button>
            ))}
          </div>
        )}
      </div>

      <fieldset className="hpk-rows">
        <legend>Row on the home page</legend>
        {SECTIONS.map(({ value, label, Icon }) => (
          <label key={value} className="hpk-row">
            <input type="radio" name="home-row" value={value} checked={value === sectionName} onChange={() => guard(() => setSectionName(value))} />
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <strong>{label}</strong>
            <span>{countIn(value) ? `${countIn(value)} picked here` : "Automatic"}</span>
          </label>
        ))}
      </fieldset>

      {needsPlace ? (
        <Alert severity="info">Choose an area above. Only visitors with an area see this row.</Alert>
      ) : isError ? (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>Try again</Button>}>
          Couldn't load the picks.
        </Alert>
      ) : !data ? (
        <Skeleton variant="rounded" height={360} />
      ) : (
        <>
          <p className="hpk-audience">{audienceText(place, section.needsArea)}</p>
          <Editor
            key={`${key.join("|")}|${data.version}`}
            section={section} place={place} data={data} onDirty={setDirty}
            onReload={() => refetch()}
            onSaved={(saved) => {
              queryClient.setQueryData(key, saved);
              queryClient.invalidateQueries({ queryKey: PLACES_KEY });
            }}
          />
        </>
      )}

      <Dialog open={Boolean(leaving)} onClose={() => setLeaving(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Leave without saving?</DialogTitle>
        <DialogContent>Your changes to {section.label} in {place.area || place.city} will be lost.</DialogContent>
        <DialogActions>
          <Button onClick={() => setLeaving(null)}>Keep editing</Button>
          <Button
            variant="contained" color="error"
            onClick={() => {
              leaving();
              setLeaving(null);
            }}
          >
            Leave
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
