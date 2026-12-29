// Browsers only offer navigator.clipboard on https and localhost. On plain http
// (testing by IP address) this falls back to copying a hidden, selected field.
// Rejects when neither way works.
export async function copyToClipboard(text) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);

  const active = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;opacity:0";
  // An open dialog takes focus back from anything outside it, so stay inside it.
  (active?.closest('[role="dialog"]') ?? document.body).append(field);
  try {
    field.select();
    if (!document.execCommand("copy")) throw new Error("Copy was refused");
  } finally {
    field.remove();
    active?.focus({ preventScroll: true });
  }
}
