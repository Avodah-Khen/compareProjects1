// Homes saved without logging in. Only the ids are kept in the browser; the
// cards come from the server, so prices are always today's. They move to the
// account at login (CustomerActivityContext).
const KEY = "guestShortlist";
export const MAX_GUEST_HEARTS = 200; // the account's own limit

let memory = []; // for this visit only, when the browser blocks storage

export function readGuestHearts() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && id) : [];
  } catch (err) {
    return err instanceof SyntaxError ? [] : memory;
  }
}

function write(ids) {
  memory = ids;
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // blocked or full: kept in memory
  }
  return ids;
}

// Each change starts from what is stored now, so another open tab's saves are kept.
export const addGuestHeart = (id) => write([...readGuestHearts().filter((saved) => saved !== id), id]);
export const removeGuestHearts = (ids) => write(readGuestHearts().filter((saved) => !ids.includes(saved)));
