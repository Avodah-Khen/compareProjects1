//frontend-vite/src/hooks/useHeartProperty.js
import { useMemo, useCallback, useContext } from "react";
import { CustomerActivityContext } from "../contexts/CustomerActivityContext";

// Works with or without a login: a visitor's homes are kept in the browser.
function useHeartProperty(propertyId) {
  const { heartedIds, toggleHeart } = useContext(CustomerActivityContext);

  // derive saved state globally  — heartedIds is always the full, unpopulated
  // list (not paginated like heartProperties), so this is accurate regardless
  // of which page of the Shortlist tab happens to be loaded.
  const isSaved = useMemo(() => {
    if (!propertyId) return false;

    return heartedIds.includes(propertyId.toString());
  }, [heartedIds, propertyId]);

  // unified toggle; pass the click event so the heart flies from that button
  const handleToggleHeart = useCallback(async (event) => {
    const button = event?.currentTarget;
    try {
      await toggleHeart(propertyId, button);
    } catch (err) {
      // toggleHeart has already shown the error toast
      console.error("Toggle heart error:", err);
    }
  }, [toggleHeart, propertyId]);

  return { isSaved, handleToggleHeart };
}

export default useHeartProperty;
