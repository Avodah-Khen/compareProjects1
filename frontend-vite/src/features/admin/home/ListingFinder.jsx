// Find a live listing and add it: the place's own listings at first, any by name.
import { useState } from "react";
import { Button, InputAdornment, Skeleton, TextField } from "@mui/material";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Check, Plus, Search } from "lucide-react";
import API from "../../../api/api";
import { useDebounce } from "../../../hooks/useDebounceHook";
import { bhkLabel, formatCurrencyShort } from "../../../utils/formatters";
import ListingPhoto from "./ListingPhoto";

export default function ListingFinder({ place, chosen, full, onAdd }) {
  const [text, setText] = useState("");
  const q = useDebounce(text.trim(), 300);
  const where = place.area || place.city;

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["adminHomeListings", place.city, place.area, q],
    queryFn: async () =>
      (await API.get("/api/admin/home-picks/listings", {
        params: { ...(q ? { q } : { city: place.city, area: place.area || undefined }) },
      })).data.listings,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  return (
    <section className="hpk-panel" aria-labelledby="hpk-find">
      <h3 id="hpk-find">Add properties</h3>
      <TextField
        fullWidth size="small" type="search" value={text} onChange={(e) => setText(e.target.value)}
        placeholder="Project, builder or area"
        slotProps={{
          htmlInput: { "aria-label": "Search properties", maxLength: 100 },
          input: { startAdornment: <InputAdornment position="start"><Search size={18} aria-hidden="true" /></InputAdornment> },
        }}
      />
      <p className="hpk-panel__note">{q ? `Results for "${q}", anywhere` : `Newest in ${where}`}</p>

      {isPending ? (
        <Skeleton variant="rounded" height={240} />
      ) : isError ? (
        <p className="hpk-empty">Couldn't load properties. <Button size="small" onClick={() => refetch()}>Try again</Button></p>
      ) : data.length === 0 ? (
        <p className="hpk-empty">{q ? "No live property matches. Try another name." : `No live properties in ${where} yet. Search to add one from another area.`}</p>
      ) : (
        <ul className="hpk-found">
          {data.map((p) => {
            const added = chosen.has(p._id);
            return (
              <li key={p._id} className="hpk-home">
                <ListingPhoto listing={p} />
                <div className="hpk-home__text">
                  <strong>{p.title}</strong>
                  <span>{[p.locality, p.city].filter(Boolean).join(", ")}</span>
                  <span>{[bhkLabel(p.bhk, p.propertyType), p.price && formatCurrencyShort(p.price), p.developerName].filter(Boolean).join(" · ")}</span>
                </div>
                <Button
                  size="small" variant={added ? "text" : "outlined"} disabled={added || full}
                  aria-label={added ? `${p.title} is added` : `Add ${p.title}`}
                  startIcon={added ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                  onClick={() => onAdd(p)}
                >
                  {added ? "Added" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
