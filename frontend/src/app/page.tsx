"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileText,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquareText,
  Search,
  Send,
  Settings2,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type ApplicationStatus =
  | "Applied"
  | "Assessment"
  | "Interview"
  | "HR round"
  | "Offer received"
  | "Rejected"
  | "Withdrawn"
  | "No response";

type Application = {
  id: number | string;
  company: string;
  initials: string;
  color: string;
  role: string;
  date: string;
  status: ApplicationStatus;
  followUp?: string;
  latestUpdate?: string;
};

type GmailStatus = {
  connected: boolean;
  email?: string | null;
};

type GmailSyncStatus = {
  total_tracked: number;
  last_sync_at: string | null;
  running?: boolean;
  processed?: number;
  error?: string | null;
};

type GmailTrackedApplication = {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  applied_at: string;
  latest_update: string;
};

type GmailMessageSummary = {
  id: string;
  subject: string;
  sender: string;
  received_at: string;
  snippet: string;
  company: string | null;
  role: string | null;
  status: ApplicationStatus | null;
};

type GmailMessageDetail = GmailMessageSummary & { body: string };

const apiBaseUrl = process.env.NODE_ENV === "production" ? "" : (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");

const gmailCallbackMessages: Record<string, string> = {
  denied: "Google access was not granted. You can try again whenever you’re ready.",
  state_error: "The Google sign-in expired or could not be verified. Please start again.",
  identity_error: "Google could not verify the account identity. Please try again.",
  reauthorize: "Google did not return an offline access token. Try again and approve the requested access.",
  storage_error: "Google authorized the account, but JobPilot could not save the connection. Check the database and try again.",
  connect_error: "Google sign-in did not complete. Please try again.",
};

const starterApplications: Application[] = [
  { id: 1, company: "Linear", initials: "L", color: "#6e5de7", role: "Product Designer", date: "Oct 28, 2026", status: "Interview", followUp: "Nov 3" },
  { id: 2, company: "Stripe", initials: "S", color: "#6258d9", role: "Senior Product Designer", date: "Oct 25, 2026", status: "Assessment", followUp: "Nov 2" },
  { id: 3, company: "Notion", initials: "N", color: "#20242c", role: "Product Designer", date: "Oct 22, 2026", status: "Applied", followUp: "Nov 1" },
  { id: 4, company: "Figma", initials: "F", color: "#ef6c55", role: "UX Designer, Growth", date: "Oct 19, 2026", status: "No response", followUp: "Nov 1" },
  { id: 5, company: "Vercel", initials: "V", color: "#17191d", role: "Design Engineer", date: "Oct 16, 2026", status: "Applied" },
];

const statusMix = [
  { name: "Applied", value: 9, color: "#7a6cf0" },
  { name: "Interview", value: 6, color: "#39a981" },
  { name: "Assessment", value: 4, color: "#e1a745" },
  { name: "No response", value: 3, color: "#a6afc0" },
  { name: "Other", value: 2, color: "#e47c69" },
];

const recentEmails = [
  { company: "Linear", subject: "Your interview is confirmed", time: "Today · 9:42 AM", kind: "Interview invite", color: "#6e5de7" },
  { company: "Stripe", subject: "Next steps: product design exercise", time: "Yesterday · 2:18 PM", kind: "Assessment", color: "#6258d9" },
  { company: "Notion", subject: "We received your application", time: "Oct 22 · 11:06 AM", kind: "Application update", color: "#20242c" },
];

const navItems = [
  { label: "Overview", href: "#overview", icon: LayoutDashboard },
  { label: "Email intelligence", href: "#email-activity", icon: Mail },
  { label: "Analytics", href: "#analytics", icon: Activity },
];

function GmailEmailRow({ message, onOpen, onFollowUp }: { message: GmailMessageSummary; onOpen: () => void; onFollowUp: () => void }) {
  const senderName = message.company || message.sender.split("<")[0].trim() || message.sender;
  return <div className="email-row email-row-action">
    <button type="button" className="email-open-row" onClick={onOpen}>
      <span className="email-mark" style={{ backgroundColor: "#6e5de7" }}>{senderName.slice(0, 1).toUpperCase()}</span>
      <span className="email-copy">
        <span className="email-copy-heading"><strong>{senderName}</strong><time>{new Date(message.received_at).toLocaleDateString()}</time></span>
        <span className="email-subject">{message.subject}</span>
        <Badge className="email-kind">{message.status || "Job email"}</Badge>
      </span>
    </button>
    <Button variant="outline" size="sm" className="email-follow-up" onClick={onFollowUp}>Follow up</Button>
  </div>;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<"gmail" | "mail" | "mail-list" | "follow-up" | "notifications" | "assistant" | "settings" | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState("");
  const [gmailEmail, setGmailEmail] = useState<string | null>(null);
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailError, setGmailError] = useState("");
  const [gmailNotice, setGmailNotice] = useState("");
  const [gmailTracked, setGmailTracked] = useState(0);
  const [gmailLastSync, setGmailLastSync] = useState<string | null>(null);
  const [gmailApplications, setGmailApplications] = useState<Application[]>([]);
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [openedMessage, setOpenedMessage] = useState<GmailMessageDetail | null>(null);
  const [mailLoading, setMailLoading] = useState(false);
  const [mailError, setMailError] = useState("");
  const [mailActionBusy, setMailActionBusy] = useState(false);
  const [followUpMessage, setFollowUpMessage] = useState<GmailMessageSummary | null>(null);
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [followUpConsent, setFollowUpConsent] = useState(false);
  const [followUpDraft, setFollowUpDraft] = useState<{ recipient: string; subject: string; generated_body: string } | null>(null);
  const [replySent, setReplySent] = useState(false);
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [followUpError, setFollowUpError] = useState("");
  const [followUpSuccess, setFollowUpSuccess] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const autoSyncStarted = useRef(false);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const callbackResult = params.get("gmail");
    if (callbackResult === "draft_enabled") {
      window.close();
      window.history.replaceState(null, "", window.location.pathname);
    } else if (callbackResult) {
      window.setTimeout(() => {
        if (!active) return;
        setDialog("gmail");
        setGmailError(callbackResult === "connected"
          ? ""
          : gmailCallbackMessages[callbackResult] || gmailCallbackMessages.connect_error);
      }, 0);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    }

    void (async () => {
      try {
        const response = await fetch(`${apiBaseUrl}/api/v1/auth/google/status`, { credentials: "include", cache: "no-store" });
        if (!response.ok) throw new Error("Could not read Gmail connection status.");
        const status = await response.json() as GmailStatus;
        if (!active) return;
        setGmailEmail(status.connected ? status.email || null : null);
        if (!status.connected) {
          autoSyncStarted.current = false;
          setGmailTracked(0);
          setGmailLastSync(null);
          setGmailApplications([]);
          setGmailMessages([]);
          return;
        }
        const syncResponse = await fetch(`${apiBaseUrl}/api/v1/gmail/sync/status`, { credentials: "include", cache: "no-store" });
        const syncStatus = syncResponse.ok ? await syncResponse.json() as GmailSyncStatus : null;
        if (syncStatus && active) {
          setGmailTracked(syncStatus.total_tracked);
          setGmailLastSync(syncStatus.last_sync_at);
        }
        if (!autoSyncStarted.current) {
          autoSyncStarted.current = true;
          await syncGmail();
        }
      } catch {
        if (active) setGmailEmail(null);
      }
    })();

    return () => { active = false; };
  // This mount-only effect performs one automatic sync per dashboard visit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applications = gmailEmail ? gmailApplications : starterApplications;

  const filteredGmailMessages = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return gmailMessages.filter((message) => !normalizedQuery || `${message.company || ""} ${message.role || ""} ${message.subject} ${message.sender}`.toLowerCase().includes(normalizedQuery));
  }, [gmailMessages, query]);
  const filteredDemoEmails = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return recentEmails.filter((email) => !normalizedQuery || `${email.company} ${email.subject} ${email.kind}`.toLowerCase().includes(normalizedQuery));
  }, [query]);

  const [activityNow, setActivityNow] = useState<Date | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => setActivityNow(new Date()), 0); return () => window.clearTimeout(timer); }, []);
  const yearlyActivity = useMemo(() => {
    if (!activityNow) return [];
    const now = activityNow;
    const firstMonth = new Date(now.getFullYear(), now.getMonth() - 12, 1);
    const buckets = Array.from({ length: 13 }, (_, index) => {
      const date = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
      return { day: date.toLocaleDateString(undefined, { month: "short", year: "2-digit" }), applications: 0, interviews: 0 };
    });
    const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 365);
    for (const application of gmailApplications) {
      const date = new Date(application.date);
      if (Number.isNaN(date.getTime()) || date < cutoff || date > now) continue;
      const index = (date.getFullYear() - firstMonth.getFullYear()) * 12 + date.getMonth() - firstMonth.getMonth();
      if (buckets[index]) {
        buckets[index].applications += 1;
        if (application.status === "Interview" || application.status === "HR round") buckets[index].interviews += 1;
      }
    }
    return buckets;
  }, [gmailApplications, activityNow]);

  const totalApplications = gmailEmail ? gmailApplications.length : 24;
  const countStatus = (status: ApplicationStatus) => applications.filter((application) => application.status === status).length;
  const dashboardStatusMix = gmailEmail
    ? [
        { name: "Applied", value: countStatus("Applied"), color: "#7a6cf0" },
        { name: "Interview", value: countStatus("Interview"), color: "#39a981" },
        { name: "Assessment", value: countStatus("Assessment"), color: "#e1a745" },
        { name: "No response", value: countStatus("No response"), color: "#a6afc0" },
        { name: "Other", value: countStatus("HR round") + countStatus("Offer received") + countStatus("Rejected"), color: "#e47c69" },
      ].filter((item) => item.value > 0)
    : statusMix;

  async function loadTrackedApplications() {
    const response = await fetch(`${apiBaseUrl}/api/v1/gmail/applications`, { credentials: "include", cache: "no-store" });
    if (!response.ok) return;
    const result = await response.json() as { applications: GmailTrackedApplication[] };
    setGmailApplications(result.applications.map((item) => ({
      id: item.id,
      company: item.company,
      initials: item.company.slice(0, 1).toUpperCase(),
      color: "#6e5de7",
      role: item.role,
      date: new Date(item.applied_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }),
      status: item.status,
      latestUpdate: item.latest_update,
    })));
  }

  async function loadGmailMessages() {
    const response = await fetch(`${apiBaseUrl}/api/v1/gmail/messages`, { credentials: "include", cache: "no-store" });
    if (!response.ok) return;
    const result = await response.json() as { messages: GmailMessageSummary[] };
    setGmailMessages(result.messages);
  }

  async function openGmailMessage(message: GmailMessageSummary) {
    setOpenedMessage({ ...message, body: "" });
    setMailError("");
    setMailLoading(true);
    setDialog("mail");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/gmail/messages/${encodeURIComponent(message.id)}`, { credentials: "include", cache: "no-store" });
      const result = await response.json() as GmailMessageDetail & { detail?: string };
      if (!response.ok) throw new Error(result.detail || "This email could not be opened.");
      setOpenedMessage(result);
    } catch (error) {
      setMailError(error instanceof Error ? error.message : "This email could not be opened.");
    } finally {
      setMailLoading(false);
    }
  }

  async function saveMessageCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openedMessage) return;
    setMailActionBusy(true);
    setMailError("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/gmail/messages/${encodeURIComponent(openedMessage.id)}/correction`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: openedMessage.company, role: openedMessage.role, status: openedMessage.status }),
      });
      const result = await response.json() as GmailMessageSummary & { detail?: string };
      if (!response.ok) throw new Error(result.detail || "The correction could not be saved.");
      setOpenedMessage({ ...openedMessage, company: result.company, role: result.role, status: result.status as ApplicationStatus });
      await Promise.all([loadGmailMessages(), loadTrackedApplications()]);
    } catch (error) {
      setMailError(error instanceof Error ? error.message : "The correction could not be saved.");
    } finally {
      setMailActionBusy(false);
    }
  }

  async function excludeOpenedMessage() {
    if (!openedMessage || !window.confirm("Exclude this email from your job tracking?")) return;
    setMailActionBusy(true);
    setMailError("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/gmail/messages/${encodeURIComponent(openedMessage.id)}/exclude`, { method: "POST", credentials: "include" });
      const result = await response.json().catch(() => ({})) as { detail?: string };
      if (!response.ok) throw new Error(result.detail || "This email could not be excluded.");
      setGmailMessages((messages) => messages.filter((item) => item.id !== openedMessage.id));
      setOpenedMessage(null);
      setDialog(null);
      await loadTrackedApplications();
    } catch (error) {
      setMailError(error instanceof Error ? error.message : "This email could not be excluded.");
    } finally {
      setMailActionBusy(false);
    }
  }

  function startFollowUp(message: GmailMessageSummary) {
    setReplySent(false);
    setFollowUpMessage(message);
    setFollowUpPrompt("");
    setFollowUpConsent(false);
    setFollowUpDraft(null);
    setFollowUpError("");
    setFollowUpSuccess("");
    setDialog("follow-up");
  }

  async function submitFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!followUpMessage) return;
    setFollowUpBusy(true);
    setFollowUpError("");
    setFollowUpSuccess("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/gmail/messages/${encodeURIComponent(followUpMessage.id)}/follow-up`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: followUpPrompt, consent: followUpConsent }),
      });
      const result = await response.json() as { detail?: string; recipient: string; subject: string; generated_body: string };
      if (!response.ok) throw new Error(result.detail || "The draft could not be generated.");
      setFollowUpDraft(result);
      setFollowUpSuccess("Draft ready for review. Nothing was sent.");
    } catch (error) {
      setFollowUpError(error instanceof Error ? error.message : "The draft could not be generated.");
    } finally {
      setFollowUpBusy(false);
    }
  }

  async function authorizeGmailDrafts() {
    const popup = window.open("about:blank", "_blank");
    if (!popup) { setFollowUpError("Allow pop-ups to authorize Gmail drafts."); return; }
    popup.opener = null;
    setFollowUpError("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/auth/google/draft-permission`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true }),
      });
      const result = await response.json() as { authorization_url: string; detail?: string };
      if (!response.ok) throw new Error(result.detail || "Could not start authorization.");
      popup.location.href = result.authorization_url;
      setFollowUpSuccess("Complete Google authorization in the new tab, then save or send here.");
    } catch (error) {
      popup.close();
      setFollowUpError(error instanceof Error ? error.message : "Authorization failed.");
    }
  }

  async function sendReply() {
    if (!followUpDraft || !followUpMessage || !gmailEmail || followUpBusy || replySent) return;
    const { recipient, subject, generated_body: body } = followUpDraft;
    if (!body.trim() || !window.confirm(`Send now from ${gmailEmail} to ${recipient}?\n\n${subject}\n\n${body}`)) return;
    setFollowUpBusy(true);
    setFollowUpError("");
    setFollowUpSuccess("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/gmail/messages/${encodeURIComponent(followUpMessage.id)}/send`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm_send: true, recipient, sender: gmailEmail, body }),
      });
      const result = await response.json();
      if (!response.ok && response.status < 500) {
        setFollowUpError(typeof result.detail === "string" ? result.detail : "Please review your reply.");
        return;
      }
      if (!response.ok || !result.message_id) throw new Error();
      setReplySent(true);
      setFollowUpSuccess(`Sent to ${recipient}.`);
    } catch {
      setFollowUpError("Delivery could not be confirmed. Check Gmail Sent before retrying.");
    } finally { setFollowUpBusy(false); }
  }

  async function saveGmailDraft() {
    if (!followUpDraft || !followUpMessage) return;
    setFollowUpBusy(true);
    setFollowUpError("");
    setFollowUpSuccess("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/gmail/messages/${encodeURIComponent(followUpMessage.id)}/draft`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true, body: followUpDraft.generated_body }),
      });
      const result = await response.json() as { detail?: string };
      if (!response.ok) throw new Error(result.detail || "Could not save the Gmail draft.");
      setFollowUpSuccess("Saved to Gmail Drafts. Nothing was sent.");
    } catch (error) {
      setFollowUpError(error instanceof Error ? error.message : "Could not save the Gmail draft.");
    } finally { setFollowUpBusy(false); }
  }

  async function connectGmail() {
    setGmailBusy(true);
    setGmailError("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/auth/google/connect`, {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json() as { authorization_url?: string; detail?: string };
      if (!response.ok) throw new Error(result.detail || "Google sign-in could not start.");
      if (!result.authorization_url) throw new Error("Google sign-in returned no authorization URL.");
      window.location.assign(result.authorization_url);
    } catch (error) {
      setGmailError(error instanceof TypeError
        ? `Could not reach the JobPilot API at ${apiBaseUrl}. Start the backend and try again.`
        : error instanceof Error ? error.message : "Could not start Google sign-in.");
      setGmailBusy(false);
    }
  }

  async function disconnectGmail() {
    setGmailBusy(true);
    setGmailError("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/auth/google/disconnect`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error("JobPilot could not disconnect Gmail. Please try again.");
      setGmailEmail(null);
      setGmailTracked(0);
      setGmailLastSync(null);
      setGmailApplications([]);
      setGmailMessages([]);
    } catch (error) {
      setGmailError(error instanceof Error ? error.message : "Could not disconnect Gmail.");
    } finally {
      setGmailBusy(false);
    }
  }

  async function syncGmail(rescan = false) {
    setGmailBusy(true);
    setGmailError("");
    setGmailNotice("");
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/gmail/sync${rescan ? "?rescan=true" : ""}`, {
        method: "POST",
        credentials: "include",
      });
      const result = await response.json() as { detail?: string };
      if (!response.ok) throw new Error(result.detail || "Gmail sync could not start.");
      setGmailNotice("Sync started. You can use the dashboard while messages are imported.");
      const poll = async () => {
        try {
          const statusResponse = await fetch(`${apiBaseUrl}/api/v1/gmail/sync/status`, { credentials: "include", cache: "no-store" });
          if (!statusResponse.ok) throw new Error("Could not check sync progress.");
          const status = await statusResponse.json() as GmailSyncStatus;
          setGmailTracked(status.total_tracked);
          setGmailLastSync(status.last_sync_at);
          await loadTrackedApplications();
          await loadGmailMessages();
          if (status.error) { setGmailError(status.error); setGmailNotice(""); return; }
          if (status.running) {
            setGmailNotice(`Syncing in the background · ${status.processed || 0} messages checked · ${status.total_tracked} relevant messages saved.`);
            window.setTimeout(() => void poll(), 5000);
          } else {
            setGmailNotice(`Sync complete. ${status.total_tracked} relevant messages tracked.`);
          }
        } catch { setGmailError("Could not check sync progress. Refresh the page to try again."); }
      };
      void poll();
    } catch (error) {
      setGmailError(error instanceof TypeError
        ? `Could not reach the JobPilot API at ${apiBaseUrl}. Start the backend and try again.`
        : error instanceof Error ? error.message : "Could not sync Gmail.");
    } finally {
      setGmailBusy(false);
    }
  }

  function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = assistantQuestion.trim().toLowerCase();
    if (!question) return;
    if (question.includes("interview")) {
      setAssistantAnswer(gmailEmail
        ? `I found ${countStatus("Interview") + countStatus("HR round")} interview-stage roles in your Gmail tracking.`
        : "Your demo workspace has 4 interviews in progress. Sample records are shown for preview only.");
    } else if (question.includes("how many") || question.includes("total") || question.includes("application")) {
      setAssistantAnswer(gmailEmail
        ? `I found ${totalApplications} likely job application records in the Gmail messages scanned so far.`
        : `Your demo workspace has ${totalApplications} sample applications. Gmail messages and live job-search data are not loaded.`);
    } else {
      setAssistantAnswer("The career assistant is in demo mode. Connect the backend and configure an AI provider to get answers grounded in your own application records.");
    }
  }

  return (
    <div className={`app-shell ${mobileNavOpen ? "nav-open" : ""}`} id="overview">
      <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="JobPilot AI home">
          <span className="brand-mark"><Sparkles size={19} strokeWidth={2.3} /></span>
          <span className="brand-name">jobpilot<span>AI</span></span>
        </a>
        <div className="workspace-switcher">
          <span className="workspace-avatar">A</span>
          <span className="workspace-copy"><strong>Alex Morgan</strong><small>Personal workspace</small></span>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(({ label, href, icon: Icon }, index) => (
            <a key={label} href={href} className={`nav-link ${index === 0 ? "active" : ""}`} onClick={() => setMobileNavOpen(false)}>
              <Icon size={17} strokeWidth={1.85} />
              <span>{label}</span>
              {label === "Applications" && <span className="nav-count">{gmailEmail ? gmailApplications.length : 24}</span>}
            </a>
          ))}
          <button className="nav-link assistant-link" onClick={() => { setDialog("assistant"); setMobileNavOpen(false); }}>
            <MessageSquareText size={17} strokeWidth={1.85} /><span>Career assistant</span><span className="new-dot" />
          </button>
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-tip">
          <div className="tip-icon"><Sparkles size={16} /></div>
          <strong>{gmailEmail ? "Gmail linked" : "Connect your inbox"}</strong>
          <p>Connect Google to link your inbox without sharing your password.</p>
          <button onClick={() => setDialog("gmail")}>{gmailEmail ? "Gmail connected" : "Connect Gmail"} <ArrowRight size={13} /></button>
        </div>
        <button className="nav-link settings-link" onClick={() => setDialog("settings")}><Settings2 size={17} /><span>Settings & support</span><CircleHelp size={15} className="settings-help" /></button>
        <div className="profile-row">
          <div className="profile-avatar">AM</div>
          <div className="profile-copy"><strong>Alex Morgan</strong><small>Free plan</small></div>
          <button className="profile-more" aria-label="Account options" onClick={() => setDialog("settings")}><ChevronDown size={15} /></button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>Overview</strong></div>
          <div className="topbar-actions">
            <label className="global-search">
              <Search size={16} />
              <Input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search email activity..." aria-label="Search email activity" />
              <kbd>⌘ K</kbd>
            </label>
            <Button variant="ghost" size="icon" className="notification-button" aria-label="Notifications" onClick={() => setDialog("notifications")}><Bell size={18} /><span /></Button>
            <div className="top-avatar" aria-label="Alex Morgan">AM</div>
          </div>
        </header>

        <div className="content-wrap">
          <div className="demo-banner"><span className="demo-indicator" /> <strong>{gmailEmail ? "Gmail tracking" : "Demo workspace"}</strong><span>{gmailEmail ? `${gmailApplications.length} roles detected from Gmail messages${gmailLastSync ? ` · last synced ${new Date(gmailLastSync).toLocaleString()}` : " · syncing your recent mail"}.` : "Connect Gmail to scan the last 60 days for application updates and detected roles."}</span><button onClick={() => setDialog("gmail")}>{gmailEmail ? "Gmail connected" : "Connect Gmail"} <ArrowUpRight size={13} /></button></div>

          <section className="welcome-row">
            <div>
              <div className="eyebrow"><CalendarDays size={14} /> SUNDAY, NOVEMBER 1, 2026</div>
              <h1>Your job search, <span>at a glance.</span></h1>
              <p className="welcome-subtitle">Keep your momentum going. Here&apos;s your progress this week.</p>
            </div>
            <div className="welcome-actions">
              <span className="sync-label"><span className="sync-dot" /> {gmailEmail ? gmailLastSync ? `Gmail synced · ${new Date(gmailLastSync).toLocaleDateString()}` : "Gmail syncing…" : "Demo data · not synced"}</span>
              <Button className="primary-action" onClick={() => setDialog("gmail")}><Mail size={15} /> {gmailEmail ? "Gmail connected" : "Connect inbox"}</Button>
            </div>
          </section>

          <section className="stats-grid" aria-label="Application statistics">
            <Card className="stat-card">
              <CardHeader className="stat-heading"><CardTitle>Total applications</CardTitle><span className="stat-icon lavender"><BriefcaseBusiness size={17} /></span></CardHeader>
              <CardContent className="stat-content"><div className="stat-value">{totalApplications}</div><div className="stat-meta positive"><TrendingUp size={14} /><strong>12%</strong><span>vs last month</span></div></CardContent>
            </Card>
            <Card className="stat-card">
              <CardHeader className="stat-heading"><CardTitle>Interviews</CardTitle><span className="stat-icon green"><MessageSquareText size={17} /></span></CardHeader>
              <CardContent className="stat-content"><div className="stat-value">{String(gmailEmail ? countStatus("Interview") + countStatus("HR round") : 4).padStart(2, "0")}</div><div className="stat-meta positive"><TrendingUp size={14} /><span>{gmailEmail ? "from Gmail" : "2 new this week"}</span></div></CardContent>
            </Card>
            <Card className="stat-card">
              <CardHeader className="stat-heading"><CardTitle>Assessments</CardTitle><span className="stat-icon amber"><FileText size={17} /></span></CardHeader>
              <CardContent className="stat-content"><div className="stat-value">{String(gmailEmail ? countStatus("Assessment") : 3).padStart(2, "0")}</div><div className="stat-meta neutral"><Clock3 size={14} /><span>{gmailEmail ? "from Gmail" : "1 due this week"}</span></div></CardContent>
            </Card>
            <Card className="stat-card">
              <CardHeader className="stat-heading"><CardTitle>Awaiting response</CardTitle><span className="stat-icon blue"><Mail size={17} /></span></CardHeader>
              <CardContent className="stat-content"><div className="stat-value">{String(gmailEmail ? countStatus("Applied") + countStatus("No response") : 9).padStart(2, "0")}</div><div className="stat-meta due"><ArrowDownRight size={14} /><span>{gmailEmail ? "awaiting an update" : "3 need follow-up"}</span></div></CardContent>
            </Card>
          </section>

          <section className="chart-grid" id="analytics" aria-label="Job search analytics">
            <Card className="panel activity-panel">
              <CardHeader className="panel-heading">
                <div><CardTitle>Application activity</CardTitle><p>Applications and current interview statuses over the past year</p></div>
                <span className="range-button" aria-label="Activity range: past year">Past year</span>
              </CardHeader>
              <CardContent className="activity-chart-wrap">
                <div className="chart-legend"><span><i className="legend-square purple-square" /> Applications</span><span><i className="legend-square green-square" /> Interviews</span></div>
                <div className="activity-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={yearlyActivity} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barGap={5}>
                      <CartesianGrid vertical={false} stroke="#eef0f5" strokeDasharray="4 5" />
                      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#98a0af", fontSize: 11 }} dy={12} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: "#a4aab6", fontSize: 10 }} allowDecimals={false} />
                      <Tooltip cursor={{ fill: "#f7f7fc" }} contentStyle={{ border: "1px solid #ebeaf2", borderRadius: 10, fontSize: 12, boxShadow: "0 8px 24px #20243a14" }} />
                      <Bar dataKey="applications" name="Applications" fill="#8879f4" radius={[5, 5, 1, 1]} maxBarSize={20} />
                      <Bar dataKey="interviews" name="Interviews" fill="#52b994" radius={[5, 5, 1, 1]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="panel status-panel">
              <CardHeader className="panel-heading">
                <div><CardTitle>Application status</CardTitle><p>Where things stand right now</p></div>
              </CardHeader>
              <CardContent className="status-content">
                <div className="donut-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                    <Pie data={dashboardStatusMix} dataKey="value" nameKey="name" innerRadius={52} outerRadius={70} paddingAngle={4} stroke="none">
                      {dashboardStatusMix.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                      </Pie>
                      <Tooltip contentStyle={{ border: "1px solid #ebeaf2", borderRadius: 10, fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center"><strong>{totalApplications}</strong><span>total</span></div>
                </div>
                <div className="status-legend">
                  {dashboardStatusMix.map((item) => <div key={item.name}><span><i style={{ backgroundColor: item.color }} />{item.name}</span><strong>{item.value}</strong></div>)}
                </div>
              </CardContent>
            </Card>
          </section>

          <section className="bottom-grid">
            <Card className="panel email-panel" id="email-activity">
              <CardHeader className="panel-heading compact-heading"><div><CardTitle>Recent email activity</CardTitle><p>{gmailEmail ? `${gmailTracked} relevant messages tracked` : "Demo email activity · not synced"}</p></div><button className="icon-subtle" aria-label="Connect email" onClick={() => setDialog("gmail")}><Mail size={16} /></button></CardHeader>
              <CardContent className="email-list">
                {gmailEmail ? filteredGmailMessages.slice(0, 3).map((message) => <GmailEmailRow key={message.id} message={message} onOpen={() => void openGmailMessage(message)} onFollowUp={() => startFollowUp(message)} />) : filteredDemoEmails.slice(0, 3).map((email) => <div className="email-row" key={email.subject}><span className="email-mark" style={{ backgroundColor: email.color }}>{email.company.slice(0, 1)}</span><div className="email-copy"><div><strong>{email.company}</strong><time>{email.time}</time></div><p>{email.subject}</p><Badge className="email-kind">{email.kind}</Badge></div></div>)}
                {gmailEmail && filteredGmailMessages.length === 0 && <p className="email-empty">{query.trim() ? "No matching emails. Try a different search." : "No job-related emails found yet. Use Sync Gmail to check again."}</p>}
                {!gmailEmail && filteredDemoEmails.length === 0 && <p className="email-empty">No matching email activity.</p>}
                {gmailEmail && gmailMessages.length > 3 ? <button className="connect-email-link" onClick={() => setDialog("mail-list")}>View all {gmailMessages.length} job emails <ArrowRight size={14} /></button> : <button className="connect-email-link" onClick={() => setDialog("gmail")}>{gmailEmail ? `Connected as ${gmailEmail}` : "Connect Gmail with Google OAuth"} <ArrowRight size={14} /></button>}
              </CardContent>
            </Card>
          </section>

          <footer className="page-footer"><a className="underline" href="/privacy.html">Privacy policy</a><span><span className="footer-dot" /> {gmailEmail ? "Gmail connected · detected roles shown" : "Demo mode · no account connected"}</span></footer>
        </div>
      </main>

      <Dialog open={dialog === "mail-list"} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <DialogContent className="app-dialog mail-list-dialog">
          <DialogHeader><div className="dialog-hero-icon"><Mail size={20} /></div><DialogTitle>Job related emails</DialogTitle><DialogDescription>Open an email to read it here in JobPilot.</DialogDescription></DialogHeader>
          <div className="mail-list-scroll">{gmailMessages.map((message) => <GmailEmailRow key={message.id} message={message} onOpen={() => void openGmailMessage(message)} onFollowUp={() => startFollowUp(message)} />)}</div>
          <DialogFooter><Button variant="outline" onClick={() => setDialog(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "mail"} onOpenChange={(open) => { if (!open) { setDialog(null); setOpenedMessage(null); } }}>
        <DialogContent className="app-dialog mail-dialog">
          <DialogHeader><div className="dialog-hero-icon"><Mail size={20} /></div><DialogTitle>{openedMessage?.subject || "Job email"}</DialogTitle><DialogDescription>{openedMessage?.sender}{openedMessage ? ` · ${new Date(openedMessage.received_at).toLocaleString()}` : ""}</DialogDescription></DialogHeader>
          {openedMessage?.company && <div className="mail-job-summary"><strong>{openedMessage.company}</strong><span>{openedMessage.role || "Role not identified"}</span>{openedMessage.status && <Badge className="email-kind">{openedMessage.status}</Badge>}</div>}
          {mailLoading && <p className="dialog-description">Loading message…</p>}
          {mailError && <div className="integration-error" role="alert">{mailError}</div>}
          {!mailLoading && !mailError && <pre className="mail-reader">{openedMessage?.body}</pre>}
          {openedMessage && <form className="follow-up-form" onSubmit={(event) => void saveMessageCorrection(event)}>
            <strong>Correct this detection</strong>
            <label htmlFor="correction-company">Company</label>
            <Input id="correction-company" maxLength={255} value={openedMessage.company || ""} onChange={(event) => setOpenedMessage({ ...openedMessage, company: event.target.value || null })} />
            <label htmlFor="correction-role">Role</label>
            <Input id="correction-role" maxLength={255} value={openedMessage.role || ""} onChange={(event) => setOpenedMessage({ ...openedMessage, role: event.target.value || null })} />
            <label htmlFor="correction-status">Status</label>
            <select id="correction-status" value={openedMessage.status || "Applied"} onChange={(event) => setOpenedMessage({ ...openedMessage, status: event.target.value as ApplicationStatus })}>
              {["Applied", "Assessment", "Interview", "HR round", "Offer received", "Rejected", "Withdrawn", "No response"].map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
            <div className="mail-correction-actions"><Button type="submit" variant="outline" disabled={mailActionBusy}>{mailActionBusy ? "Saving…" : "Save correction"}</Button><Button type="button" variant="outline" disabled={mailActionBusy} onClick={() => void excludeOpenedMessage()}>Exclude email</Button></div>
          </form>}
          <DialogFooter><Button variant="outline" onClick={() => { setDialog(null); setOpenedMessage(null); }}>Close</Button><Button className="primary-action" onClick={() => openedMessage && startFollowUp(openedMessage)}>Follow up</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "follow-up"} onOpenChange={(open) => { if (!open && !followUpBusy) setDialog(null); }}>
        <DialogContent className="app-dialog follow-up-dialog">
          <DialogHeader><div className="dialog-hero-icon"><Send size={20} /></div><DialogTitle>Follow up by email</DialogTitle><DialogDescription>Replying to {followUpMessage?.company || followUpMessage?.sender} · {followUpMessage?.subject}</DialogDescription></DialogHeader>
          <form className="follow-up-form" onSubmit={(event) => void submitFollowUp(event)}>
            {!followUpDraft && <>
              <label htmlFor="follow-up-prompt">What would you like to ask?</label>
              <textarea id="follow-up-prompt" required minLength={3} maxLength={4000} value={followUpPrompt} onChange={(event) => setFollowUpPrompt(event.target.value)} placeholder="For example: Ask whether there is an update on my application and reiterate my interest in the role." />
            </>}
            {!followUpDraft && <>
              <label><input type="checkbox" checked={followUpConsent} onChange={(event) => setFollowUpConsent(event.target.checked)} /> I consent to sending this selected email and my request to the AI provider for drafting.</label>
              <p className="follow-up-disclosure">The draft stays in this workspace for review. Sending requires separate confirmation.</p>
            </>}
            {followUpDraft && <>
              <p className="follow-up-disclosure">To: {followUpDraft.recipient} · {followUpDraft.subject}</p>
              <label htmlFor="follow-up-draft">Edit your draft</label>
              <textarea id="follow-up-draft" disabled={followUpBusy || replySent} maxLength={18000} value={followUpDraft.generated_body} onChange={(event) => setFollowUpDraft({ ...followUpDraft, generated_body: event.target.value })} />
              <p className="follow-up-disclosure">Authorize Gmail compose access once to save or send. Send asks for confirmation.</p>
              <Button type="button" variant="outline" disabled={followUpBusy} onClick={() => void authorizeGmailDrafts()}>Authorize Gmail compose</Button>
            </>}
            {followUpError && <div className="integration-error" role="alert">{followUpError}</div>}
            {followUpSuccess && <div className="integration-success" role="status">{followUpSuccess}</div>}
            <DialogFooter><Button type="button" variant="outline" disabled={followUpBusy} onClick={() => setDialog(null)}>Close</Button>
              {followUpDraft && <Button type="button" disabled={replySent || followUpBusy || !followUpDraft.generated_body.trim()} onClick={() => void saveGmailDraft()}>Save to Gmail Drafts</Button>}
              {followUpDraft && <Button type="button" className="primary-action" disabled={replySent || followUpBusy || !gmailEmail || !followUpDraft.generated_body.trim()} onClick={() => void sendReply()}>{replySent ? "Sent" : "Send"}</Button>}
              {followUpDraft ? <Button type="button" variant="outline" disabled={followUpBusy} onClick={async () => {
                try { await navigator.clipboard.writeText(followUpDraft.generated_body); setFollowUpSuccess("Draft copied."); }
                catch { setFollowUpError("Copy failed. Select the draft text to copy it."); }
              }}>Copy draft</Button> :
                <Button type="submit" className="primary-action" disabled={followUpBusy || !followUpPrompt.trim() || !followUpConsent}>{followUpBusy ? "Writing draft…" : "Generate draft"}</Button>}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "gmail"} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <DialogContent className="app-dialog simple-dialog">
          <DialogHeader><div className="dialog-hero-icon"><Mail size={20} /></div><DialogTitle>{gmailEmail ? "Gmail connected" : "Connect your Gmail"}</DialogTitle><DialogDescription>{gmailEmail ? `Connected as ${gmailEmail}.` : "Continue to Google to choose an account and approve Gmail access. JobPilot never asks for your Gmail password."}</DialogDescription></DialogHeader>
          <div className="permission-note"><strong>Read-only Gmail access</strong><p>After you connect, JobPilot scans up to the last 60 days for job-search messages and checks for updates when you reopen the dashboard. It fetches an email body only when you open it or request an AI follow-up. Message bodies and résumé contents are not stored.</p><p>With your consent, Google Gemini processes the selected email and your instructions to draft a reply. Sending requires your confirmation. <a className="underline" href="/privacy.html" target="_blank" rel="noopener">Privacy policy</a></p></div>
          {gmailEmail && <p className="dialog-description">{gmailTracked} relevant messages tracked{gmailLastSync ? ` · last synced ${new Date(gmailLastSync).toLocaleString()}` : " · not synced yet"}.</p>}
          {gmailError && <div className="integration-error" role="alert">{gmailError}</div>}
          {gmailNotice && <div className="integration-success" role="status">{gmailNotice}</div>}
          <DialogFooter>
            {gmailEmail && <Button variant="outline" disabled={gmailBusy} onClick={disconnectGmail}>{gmailBusy ? "Disconnecting…" : "Disconnect Gmail"}</Button>}
            <Button variant="outline" disabled={gmailBusy} onClick={() => setDialog(null)}>Close</Button>
            {gmailEmail && <Button className="primary-action" disabled={gmailBusy} onClick={() => void syncGmail(true)}>{gmailBusy ? "Syncing…" : "Scan last 60 days"}</Button>}
            {!gmailEmail && <Button className="primary-action" disabled={gmailBusy} onClick={connectGmail}>{gmailBusy ? "Connecting…" : "Continue with Google"}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "notifications"} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <DialogContent className="app-dialog simple-dialog">
          <DialogHeader><div className="dialog-hero-icon"><Bell size={20} /></div><DialogTitle>You&apos;re all caught up</DialogTitle><DialogDescription>Notifications will appear here when live email sync and account settings are available.</DialogDescription></DialogHeader>
          <DialogFooter><Button onClick={() => setDialog(null)} className="primary-action">Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "settings"} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <DialogContent className="app-dialog simple-dialog">
          <DialogHeader><div className="dialog-hero-icon"><Settings2 size={20} /></div><DialogTitle>Workspace settings</DialogTitle><DialogDescription>Profile, privacy, and account settings will be available after sign-in is implemented. This demo has no connected account.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setDialog(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "assistant"} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <DialogContent className="app-dialog assistant-dialog">
          <DialogHeader><div className="dialog-hero-icon assistant-icon"><Sparkles size={20} /></div><DialogTitle>Career assistant</DialogTitle><DialogDescription>{gmailEmail ? "Ask for a count from the roles detected in your connected Gmail." : "Ask about this sample workspace. Personal records and AI services are not connected."}</DialogDescription></DialogHeader>
          <div className="assistant-suggestion"><Sparkles size={14} /><span>Try: “How many applications do I have?”</span></div>
          {assistantAnswer && <div className="assistant-answer"><span className="assistant-mini-mark"><Sparkles size={13} /></span><p>{assistantAnswer}</p></div>}
          <form className="assistant-form" onSubmit={askAssistant}><Input value={assistantQuestion} onChange={(event) => setAssistantQuestion(event.target.value)} placeholder="Ask about your job search..." aria-label="Ask the career assistant" /><Button type="submit" className="primary-action" size="icon" aria-label="Send question"><Send size={16} /></Button></form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
