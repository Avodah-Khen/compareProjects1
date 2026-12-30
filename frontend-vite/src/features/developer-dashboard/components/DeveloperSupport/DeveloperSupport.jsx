// DeveloperDashboardComponents/DeveloperSupport.jsx
import { useRef, useState } from "react";
import {
  HelpCircle, Mail, Zap,
  MessageSquare, CheckCircle2,
  Users, FileText, Loader2, Search, Clock, ChevronDown,
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../../../../api/api";
import { formErrors, supportSchema } from "../../../../utils/formSchemas";
import { SUPPORT_TOPICS } from "../../supportTopics";
import HeroSkyline from "../../../../pages/Home/HomePageComponents/HeroSkyline";
import { prefersReducedMotion } from "../../property-form/sectionConfig";
import "./DeveloperSupport.css";

// ── FAQ data ──────────────────────────────────────────────────
const FAQS = [
  {
    topic: "start",
    q: "How do I log into the developer dashboard?",
    a: "Your login credentials (username and password) are provided by the CompareProjects admin team when your account is set up. If you haven't received them, contact support below.",
  },
  {
    topic: "start",
    q: "How do I submit a new property listing?",
    a: "Open 'New listing' in your dashboard and complete the property form. Once submitted, it will be reviewed by our admin team before going live.",
  },
  {
    topic: "listings",
    q: "How long does property approval take?",
    a: "Listings are typically reviewed within 1–2 business days. You'll get a notification in your dashboard once your property is approved or if any changes are required.",
  },
  {
    topic: "listings",
    q: "Why was my listing rejected?",
    a: "If your listing was rejected, you'll receive a reason from our team. Common issues include incomplete details, missing RERA information, or images that don't meet our quality standards.",
  },
  {
    topic: "listings",
    q: "Can I edit a property after submitting it?",
    a: "Yes. Open 'Listings', find the listing, and click Edit. A live listing goes back for review and is hidden from buyers until it is approved again.",
  },
  {
    topic: "account",
    q: "How do I reset my password?",
    a: "Click 'Forgot password?' on the developer sign-in page and send us your username and phone number. Our team will contact you to reset it.",
  },
];

// ── Topic cards data ───────────────────────────────────────────
const TOPICS = [
  {
    id: "start",
    Icon: Zap,
    title: "Getting Started",
    desc: "Understand how to log in, navigate the dashboard, and submit your first property.",
  },
  {
    id: "listings",
    Icon: FileText,
    title: "Listings & Approval",
    desc: "Everything about submitting, editing, and getting properties approved.",
  },
  {
    id: "account",
    Icon: HelpCircle,
    title: "Account & Access",
    desc: "Login help, credential issues, and dashboard access questions.",
  },
];

const CHANNELS = [
  { Icon: Mail, label: "Email", value: "dev@compareprojects.com" },
  { Icon: Clock, label: "Response time", value: "Within 1 business day" },
  { Icon: MessageSquare, label: "Live chat", value: "Mon – Fri, 9am – 6pm IST" },
  { Icon: Users, label: "Security issues", value: "security@compareprojects.com" },
];

// ── FAQ accordion item ─────────────────────────────────────────
const FaqItem = ({ q, a }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={`ds-faq-item${open ? " ds-faq-item--open" : ""}`}>
      <button type="button" className="ds-faq-btn" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span>{q}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && <p className="ds-faq-answer">{a}</p>}
    </div>
  );
};

// ── Main component ─────────────────────────────────────────────
const DeveloperSupport = () => {
  const [form, setForm] = useState({ name: "", email: "", type: "", message: "" });
  const [status, setStatus] = useState("idle"); // idle | loading | success
  const [errors, setErrors] = useState({});
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState(null); // null = every question
  const faqRef = useRef(null);
  const scrollTo = ({ current: el }) => {
    const behavior = prefersReducedMotion() ? "auto" : "smooth";
    el?.scrollIntoView?.({ behavior, block: "start" });
  };

  const term = query.trim().toLowerCase();
  const faqs = FAQS.filter((f) => (!topic || f.topic === topic) && `${f.q} ${f.a}`.toLowerCase().includes(term));

  // A search looks through every question, and a topic shows all of its own
  const search = (value) => { setQuery(value); setTopic(null); };
  const pickTopic = (id) => { setTopic(id === topic ? null : id); setQuery(""); scrollTo(faqRef); };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    const e = formErrors(supportSchema, form);
    const [firstInvalid] = Object.keys(e);
    if (firstInvalid) {
      setErrors(e); // red borders; the toast explains the first one
      toast.error(e[firstInvalid], { id: "developer-support" });
      document.getElementById(`c-${firstInvalid}`)?.focus();
      return;
    }
    setErrors({});
    setStatus("loading");
    const { type, ...message } = form;
    try {
      await API.post("/api/auth/support-messages", { ...message, ...(type && { topic: type }) });
    } catch (err) {
      setStatus("idle"); // what they wrote stays in the form
      const { errors: fields, message: reason } = err.response?.data ?? {};
      if (fields) setErrors(fields);
      toast.error((fields || err.response?.status === 429) && reason ? reason : "Couldn't send your message. Please try again.", { id: "developer-support" });
      return;
    }
    setStatus("success");
    setForm({ name: "", email: "", type: "", message: "" });
    setTimeout(() => setStatus("idle"), 5000);
  };

  const inputClass = (id) => `ds-input${errors[id] ? " ds-input--error" : ""}`;

  return (
    <div className="dashboard-tab-content ds-root">
      <header className="dashboard-hero skyline-on-navy">
        <div className="dashboard-hero__text">
          <h1 className="dashboard-hero__title">How can we help?</h1>
          <p className="dashboard-hero__sub">Find an answer, or send our team a message.</p>
        </div>
        <form className="ds-search" role="search" onSubmit={(e) => { e.preventDefault(); scrollTo(faqRef); }}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search for answers…"
            aria-label="Search help articles"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button type="submit">Search</button>
        </form>
        <HeroSkyline />
      </header>

      <section className="ds-section">
        <h2 className="ds-title">Browse topics</h2>
        <div className="ds-topics">
          {TOPICS.map(({ id, Icon, title, desc }) => (
            <button type="button" className={`ds-topic${id === topic ? " is-active" : ""}`} key={id} aria-pressed={id === topic} onClick={() => pickTopic(id)}>
              <span className="ds-icon"><Icon size={20} strokeWidth={1.75} aria-hidden="true" /></span>
              <span className="ds-topic__title">{title}</span>
              <span className="ds-topic__desc">{desc}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="ds-section" ref={faqRef}>
        <h2 className="ds-title">Common questions</h2>
        <p className="ds-faq-none" role="status">
          {faqs.length === 0 && `No answers match “${query.trim()}”. Try another word, or send us a message below.`}
        </p>
        <div className="ds-faq-grid">
          {faqs.map((item) => (
            <FaqItem key={item.q} q={item.q} a={item.a} />
          ))}
        </div>
      </section>

      <section className="ds-section ds-contact">
        <div>
          <h2 className="ds-title">Talk to our support team</h2>
          <p className="ds-text">
            Found a bug, or stuck on a listing or your account? Tell us what happened.
          </p>
          <ul className="ds-channels">
            {CHANNELS.map(({ Icon, label, value }) => (
              <li key={label}>
                <span className="ds-icon"><Icon size={18} strokeWidth={1.75} aria-hidden="true" /></span>
                <span>
                  <span className="ds-channel__label">{label}</span>
                  <span className="ds-channel__value">{value}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="ds-card">
          <h3 className="ds-card__title">Send us a message</h3>
          {status === "success" ? (
            <p className="ds-success" role="status">
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
              Message received. We&apos;ll get back to you soon.
            </p>
          ) : (
            <form className="ds-form" onSubmit={handleSubmit} noValidate>
              <div className="ds-field">
                <label htmlFor="c-name">Full name</label>
                <input
                  id="c-name" type="text" className={inputClass("name")}
                  placeholder="Jane Smith" autoComplete="name"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>

              <div className="ds-field">
                <label htmlFor="c-email">Email address</label>
                <input
                  id="c-email" type="email" className={inputClass("email")}
                  placeholder="jane@company.com" autoComplete="email"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                />
              </div>

              <div className="ds-field ds-field--wide">
                <label htmlFor="c-type">Category</label>
                <select
                  id="c-type" className="ds-input"
                  value={form.type}
                  onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                >
                  <option value="" disabled>Select a category</option>
                  {SUPPORT_TOPICS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>

              <div className="ds-field ds-field--wide">
                <label htmlFor="c-message">Message</label>
                <textarea
                  id="c-message" className={inputClass("message")}
                  placeholder="Describe your issue or question…"
                  rows={4}
                  maxLength={2000}
                  value={form.message}
                  onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                />
              </div>

              <button type="submit" className="ds-send" disabled={status === "loading"}>
                {status === "loading" && <Loader2 size={16} className="ds-spin" aria-hidden="true" />}
                {status === "loading" ? "Sending…" : "Send message"}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
};

export default DeveloperSupport;
