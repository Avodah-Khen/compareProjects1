import toast from "react-hot-toast";
import { copyToClipboard } from "./copyToClipboard";

// Opens the device's share sheet, or copies the link where there is none.
export default async function shareLink({ title, url }) {
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return;
    }
    await copyToClipboard(url);
    toast.success("Link copied to clipboard", { icon: "copy" });
  } catch (err) {
    if (err?.name === "AbortError") return; // closed the share sheet
    toast.error("Couldn't share the link. Copy it from the address bar.");
  }
}
