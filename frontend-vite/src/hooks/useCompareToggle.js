import { useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useCompare } from "../contexts/CompareContext";
import { propertyQuery } from "./useProperty";
import { MAX_COMPARE } from "./useCompareList";

// Add/remove for cards that carry only a few fields (shortlist, recommendations):
// the full listing is loaded before it is added, because the compare page needs it.
export default function useCompareToggle() {
  const queryClient = useQueryClient();
  const { compareList, setCompareList, addToCompare, removeFromCompare } = useCompare();
  const compareIds = useMemo(() => new Set(compareList.map((p) => p._id)), [compareList]);
  const adding = useRef(false);

  const toggleCompare = async (property) => {
    if (compareIds.has(property._id)) return removeFromCompare(property._id);
    if (compareList.length >= MAX_COMPARE) return addToCompare(property); // only shows "remove one first"
    if (adding.current) return;

    adding.current = true;
    try {
      addToCompare(await queryClient.fetchQuery(propertyQuery(property._id)));
    } catch {
      toast.error("Couldn't add this property to compare. Please try again.", { id: "compare" });
    } finally {
      adding.current = false;
    }
  };

  // Puts a ready-made group in the list, next to what is already there. Without room for
  // that the group takes the list's place. Resolves to { replaced }: the old list in that
  // case (for an Undo), else null. Resolves to undefined when a home couldn't be loaded.
  const addAllToCompare = async (properties) => {
    const missing = properties.filter((p) => !compareIds.has(p._id));
    const fits = compareList.length + missing.length <= MAX_COMPARE;
    if (adding.current) return undefined;

    adding.current = true;
    try {
      const full = await Promise.all(missing.map((p) => queryClient.fetchQuery(propertyQuery(p._id))));
      if (!fits) {
        const kept = compareList.filter((p) => properties.some((q) => q._id === p._id));
        setCompareList([...kept, ...full]);
        return { replaced: compareList };
      }
      if (full.length) {
        setCompareList((prev) => [...prev, ...full.filter((p) => !prev.some((q) => q._id === p._id))].slice(0, MAX_COMPARE));
      }
      return { replaced: null };
    } catch {
      toast.error("Couldn't open this comparison. Please try again.", { id: "compare" });
      return undefined;
    } finally {
      adding.current = false;
    }
  };

  return { compareIds, toggleCompare, addAllToCompare };
}
