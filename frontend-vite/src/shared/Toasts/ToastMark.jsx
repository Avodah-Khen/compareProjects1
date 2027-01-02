// The round icon at the start of a toast, as in the mobile app. Its colour says how it
// went (blue done, red problem, dark note); the icon says what it is about.
import { Bell, Check, Copy, Heart, Images, Lock, Mail, MapPin, Newspaper, Scale, Trash2, User, X } from "lucide-react";

// For toast.success("…", { icon: "mail" }) and so on
const TOPICS = {
  bell: Bell,
  compare: Scale,
  copy: Copy,
  heart: Heart,
  images: Images,
  location: MapPin,
  lock: Lock,
  mail: Mail,
  news: Newspaper,
  person: User,
  trash: Trash2,
};

// These ids already say the topic, so their messages don't name an icon
const TOPIC_BY_ID = {
  "area-alert": "bell",
  compare: "compare",
  location: "location",
  news: "news",
  push: "bell",
  shortlist: "heart",
};

// A plain "i": lucide's Info has its own ring, which would double the circle
const Note = ({ size, strokeWidth }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round">
    <path d="M12 11v8M12 5h.01" />
  </svg>
);

const KINDS = { success: Check, error: X };

export default function ToastMark({ t }) {
  const Icon = TOPICS[t.icon] ?? TOPICS[TOPIC_BY_ID[t.id]];
  const Mark = Icon ?? KINDS[t.type] ?? Note;
  return (
    <span className={`site-toast__mark site-toast__mark--${t.type}`} aria-hidden="true">
      <Mark size={15} strokeWidth={Icon ? 2.25 : 3} />
    </span>
  );
}
