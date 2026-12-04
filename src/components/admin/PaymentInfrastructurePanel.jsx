// Payment Infrastructure — the dedicated admin section for the Rubies escrow / held-earnings architecture.
// Sections: Overview · Transactions · Escrow & Holds · Earnings Review · Withdrawals & Payouts ·
//           Reconciliation · Payment Providers · Audit Logs
//
// Reads go through adminDb (admin-db edge function: admin session + role checked server-side).
// The only write here is the In Review entry-date adjustment, which goes through the dedicated
// admin-review-date-adjust function (admin / super admin only, mandatory reason, server-side validation,
// immutable audit history). Withdrawal approval keeps using the existing PayoutApprovalPanel → rubies-payout.
// No provider secrets are read or displayed.
import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "../../lib/supabase";
import { adminDb, attachProfiles } from "../../lib/adminDb";
import { getAdminToken } from "../../lib/adminAuth";
import PayoutApprovalPanel from "./PayoutApprovalPanel";
import {
  HOLD_DAYS, STAGES, STAGE_LABEL, REASON_MIN, REASON_MAX, earningsReviewRows, overviewTotals, overviewAlerts,
  reconStatus, filterTransactions, validateAdjustment, isPaymentAudit,
} from "../../lib/paymentInfraView";
import { AlertTriangle, CheckCircle, Clock, RefreshCw, Search, CalendarClock, ShieldCheck, XCircle, History } from "lucide-react";

const fmtMoney = (n) => `₦${Number(n || 0).toLocaleString()}`;
const fmtDateTime = (d) => d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const short = (s) => (s ? String(s).slice(0, 8) : "—");
const stripInjection = (s) => String(s ?? "").replace(/[<>{}\\`]/g, "");

const CATEGORY = {
  "in-review":             { label: "In Review (hold running)", bg: "#fef3c7", color: "#92400e" },
  "awaiting-verification": { label: "Hold over · verification incomplete", bg: "#fee2e2", color: "#991b1b" },
  available:               { label: "Available", bg: "#dcfce7", color: "#166534" },
  claiming:                { label: "Withdrawal claim in flight", bg: "#dbeafe", color: "#1e40af" },
};
const STATUS = {
  held: ["#fef3c7", "#92400e"], claiming: ["#dbeafe", "#1e40af"], completed: ["#dcfce7", "#166534"],
  pending: ["#fef3c7", "#92400e"], failed: ["#fee2e2", "#991b1b"], approved: ["#dcfce7", "#166534"], rejected: ["#fee2e2", "#991b1b"],
};
const ADJUST_ERRORS = {
  forbidden: "Only admins and super admins can change the In Review date.",
  reason_required: `A reason of ${REASON_MIN}–${REASON_MAX} characters is required.`,
  invalid_date: "The date is not valid.",
  future_date: "The In Review entry date cannot be in the future.",
  before_payment: "The date is before the brand's payment was confirmed.",
  unchanged: "The new date is the same as the current one.",
  not_found: "That held earning was not found.",
  not_adjustable: "This earning is no longer held (a withdrawal claim is in flight or completed).",
  unauthorized: "Your admin session has expired. Sign in again.",
  session_expired: "Your admin session has expired. Sign in again.",
};

function Chip({ bg, color, children }) {
  return <span className="text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: bg, color }}>{children}</span>;
}
function StatusChip({ s }) {
  const [bg, color] = STATUS[s] || ["#f1f5f9", "#475569"];
  return <Chip bg={bg} color={color}>{s || "—"}</Chip>;
}
function Card({ label, value, sub, color = "#111827" }) {
  return (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">{label}</p>
      <p className="text-xl font-black" style={{ color }}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}
function Section({ title, subtitle, onRefresh, loading, children }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
        {onRefresh && (
          <button onClick={onRefresh} disabled={loading} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 text-gray-700 disabled:opacity-50">
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
function Table({ cols, rows, empty = "Nothing to show" }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-gray-400 uppercase tracking-wide border-b border-gray-100">
          {cols.map(c => <th key={c.key} className="px-3 py-2 font-semibold whitespace-nowrap">{c.label}</th>)}
        </tr></thead>
        <tbody>
          {rows.length === 0
            ? <tr><td colSpan={cols.length} className="px-3 py-10 text-center text-gray-400">{empty}</td></tr>
            : rows.map((r, i) => (
              <tr key={r.id ?? i} className="border-b border-gray-50 last:border-0 align-top">
                {cols.map(c => <td key={c.key} className="px-3 py-2 text-gray-700">{c.render ? c.render(r) : r[c.key]}</td>)}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
function VerificationChips({ v }) {
  return (
    <div className="flex gap-1 flex-wrap">
      {STAGES.map(s => {
        const st = v?.stages?.[s] || "missing";
        const ok = st === "verified";
        return <Chip key={s} bg={ok ? "#dcfce7" : "#fee2e2"} color={ok ? "#166534" : "#991b1b"}>{STAGE_LABEL[s]}{ok ? " ✓" : ` · ${st}`}</Chip>;
      })}
    </div>
  );
}

// ── Shared data loader ────────────────────────────────────────────────────────
async function loadHeld() {
  const [heldRes, verRes] = await Promise.all([
    adminDb.from("rubies_transactions").select("id, type, user_id, collab_id, amount, status, reference, review_entered_at, available_at, created_at")
      .eq("type", "escrow_release").in("status", ["held", "claiming"]).order("available_at", { ascending: true }).limit(1000),
    adminDb.from("creator_verifications").select("user_id, stage, status, expires_at, revoked_at"),
  ]);
  const held = heldRes.data || [];
  const withProfiles = await attachProfiles(held, "user_id", "profile", "full_name, handle");
  const profilesById = Object.fromEntries(withProfiles.filter(r => r.profile).map(r => [r.user_id, r.profile]));
  return { held, verifications: verRes.data || [], profilesById, error: heldRes.error || verRes.error };
}

// ── Adjust In Review entry date (modal) ──────────────────────────────────────
function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso); const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function AdjustReviewDateModal({ row, onClose, onDone, showToast }) {
  const [when, setWhen] = useState(toLocalInput(row.enteredAt));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [history, setHistory] = useState([]);
  const newIso = when ? new Date(when).toISOString() : null;
  const check = validateAdjustment({ row, newEntry: newIso, reason });

  useEffect(() => {
    adminDb.from("earnings_review_date_adjustments").select("*").eq("transaction_id", row.id).order("created_at", { ascending: false })
      .then(({ data }) => setHistory(data || []));
  }, [row.id]);

  async function submit() {
    if (!check.ok || busy) return;
    setBusy(true); setServerError("");
    const { data, error } = await supabase.functions.invoke("admin-review-date-adjust", {
      body: { transaction_id: row.id, new_review_entered_at: newIso, reason: reason.trim() },
      headers: { "x-admin-token": getAdminToken() },
    });
    let body = data;
    if (error) { try { body = await error.context.json(); } catch { body = { error: error.message }; } }
    setBusy(false);
    if (!body?.ok) { setServerError(ADJUST_ERRORS[body?.error] || body?.error || "Adjustment failed"); return; }
    showToast?.(`In Review date updated — hold now ends ${fmtDateTime(body.available_at)}`);
    onDone?.();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(15,23,42,0.5)" }} role="dialog" aria-modal="true" aria-labelledby="adjust-title">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-5 py-4 border-b border-gray-100">
          <h3 id="adjust-title" className="font-bold text-gray-900 flex items-center gap-2"><CalendarClock className="w-4 h-4" /> Adjust In Review entry date</h3>
          <p className="text-xs text-gray-500 mt-1">{row.creatorName} · {fmtMoney(row.amount)} · {row.reference}</p>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-gray-50"><p className="text-gray-500">Current entry</p><p className="font-semibold text-gray-800">{fmtDateTime(row.enteredAt)}</p></div>
            <div className="p-3 rounded-xl bg-gray-50"><p className="text-gray-500">Current hold end</p><p className="font-semibold text-gray-800">{fmtDateTime(row.endsAt)}</p></div>
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">New In Review entry date</span>
            <input type="datetime-local" value={when} max={toLocalInput(new Date().toISOString())} onChange={e => setWhen(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg text-sm border border-gray-200 outline-none focus:border-indigo-400" />
            {check.newEndsAt && <span className="text-xs text-gray-500">The {HOLD_DAYS}-day hold would end {fmtDateTime(check.newEndsAt)}</span>}
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Reason (required, recorded permanently)</span>
            <textarea value={reason} maxLength={REASON_MAX} rows={3} onChange={e => setReason(stripInjection(e.target.value))}
              placeholder="e.g. Brand approved on 26 Nov; release was delayed by an outage (ticket #4411)"
              className="mt-1 w-full px-3 py-2 rounded-lg text-sm border border-gray-200 outline-none focus:border-indigo-400" />
            <span className="text-xs text-gray-400">{reason.trim().length}/{REASON_MAX} · minimum {REASON_MIN}</span>
          </label>
          {(check.errors.length > 0 || serverError) && (
            <ul className="text-xs text-red-600 space-y-0.5">
              {serverError && <li>{serverError}</li>}
              {check.errors.map(e => <li key={e}>{e}</li>)}
            </ul>
          )}
          <p className="text-xs text-gray-500">The change is validated on the server, applies only while the earning is held, and is written to the
            immutable audit history with your name, role and reason. No payment is made.</p>
          {history.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-600 mb-1 flex items-center gap-1"><History className="w-3 h-3" /> Previous adjustments</p>
              <ul className="space-y-1">
                {history.map(h => (
                  <li key={h.id} className="text-xs p-2 rounded-lg bg-gray-50">
                    <span className="font-semibold">{fmtDateTime(h.created_at)}</span> · {h.admin_email} ({h.admin_role}) · {fmtDateTime(h.previous_review_entered_at)} → {fmtDateTime(h.new_review_entered_at)}
                    <br /><span className="text-gray-500">{h.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-semibold text-gray-600 bg-gray-100">Cancel</button>
          <button onClick={submit} disabled={!check.ok || busy} className="px-4 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: "#4f46e5" }}>
            {busy ? "Saving…" : "Save adjustment"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 1. Overview ──────────────────────────────────────────────────────────────
function OverviewSection({ setActiveTab }) {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const [h, funded, payouts, requests, recon] = await Promise.all([
      loadHeld(),
      adminDb.from("collabs").select("id, creator_payout").eq("payment_status", "paid").limit(5000),
      adminDb.from("rubies_transactions").select("amount, status, created_at").eq("type", "payout").order("created_at", { ascending: false }).limit(2000),
      adminDb.from("payout_requests").select("amount, status, created_at").eq("status", "pending"),
      adminDb.from("escrow_reconciliation_runs").select("*").order("run_at", { ascending: false }).limit(1),
    ]);
    const totals = overviewTotals({ funded: funded.data || [], held: h.held, verifications: h.verifications, payouts: payouts.data || [],
      requests: requests.data || [], recon: recon.data?.[0] || null });
    setState({ totals, alerts: overviewAlerts(totals, { requests: requests.data || [] }) });
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const t = state?.totals;
  return (
    <Section title="Overview" subtitle="Funds held in Rubies escrow, the 7-day In Review hold, withdrawals and reconciliation at a glance." onRefresh={load} loading={loading}>
      {!t ? <p className="text-sm text-gray-400 py-10 text-center">Loading…</p> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card label="Work in Progress" value={fmtMoney(t.wip)} sub={`${t.wipCount} funded, active collabs (escrow)`} color="#4f46e5" />
            <Card label="In Review" value={fmtMoney(t.inReview)} sub={`${t.inReviewCount} within the ${HOLD_DAYS}-day hold`} color="#d97706" />
            <Card label="Hold over · unverified" value={fmtMoney(t.awaitingVerification)} sub={`${t.awaitingVerificationCount} awaiting BVN / NIN / IdentifyOrg`} color="#dc2626" />
            <Card label="Available" value={fmtMoney(t.available)} sub={`${t.availableCount} ready to withdraw (unclaimed)`} color="#16a34a" />
            <Card label="Claims in flight" value={fmtMoney(t.claiming)} sub={`${t.claimingCount} escrow → wallet claims`} />
            <Card label="Payouts processing" value={fmtMoney(t.payoutsProcessing)} sub="Awaiting Rubies confirmation" />
            <Card label="Withdrawal requests" value={t.pendingRequests} sub={`${fmtMoney(t.pendingRequestsAmount)} awaiting admin approval`} color="#d97706" />
            <Card label="Reconciliation" value={{ ok: "Balanced", shortfall: "Shortfall", error: "Failed", stale: "Stale", none: "No runs" }[t.recon.state]}
              sub={t.recon.run ? fmtDateTime(t.recon.run.run_at) : "—"} color={t.recon.state === "ok" ? "#16a34a" : "#dc2626"} />
          </div>
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <p className="text-sm font-bold text-gray-800 mb-2">Alerts</p>
            {state.alerts.length === 0
              ? <p className="text-sm text-green-700 flex items-center gap-1"><CheckCircle className="w-4 h-4" /> No issues detected</p>
              : <ul className="space-y-1">{state.alerts.map(a => (
                  <li key={a.text} className="text-sm flex items-center gap-2" style={{ color: a.level === "critical" ? "#b91c1c" : "#92400e" }}>
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {a.text}
                  </li>))}</ul>}
            <div className="flex gap-2 mt-3 flex-wrap">
              {[["pi-review", "Earnings Review"], ["pi-payouts", "Withdrawals & Payouts"], ["pi-recon", "Reconciliation"]].map(([id, l]) => (
                <button key={id} onClick={() => setActiveTab?.(id)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700">{l} →</button>
              ))}
            </div>
          </div>
        </>
      )}
    </Section>
  );
}

// ── 2. Transactions ──────────────────────────────────────────────────────────
function TransactionsSection() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ type: "all", status: "all", q: "" });
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await adminDb.from("rubies_transactions").select("*").order("created_at", { ascending: false }).limit(500);
    setRows(data || []); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const types = useMemo(() => [...new Set(rows.map(r => r.type))].sort(), [rows]);
  const statuses = useMemo(() => [...new Set(rows.map(r => r.status))].sort(), [rows]);
  const shown = filterTransactions(rows, filters);
  return (
    <Section title="Transactions" subtitle="The Rubies ledger (latest 500 rows): escrow locks, held releases, fees, refunds, payouts." onRefresh={load} loading={loading}>
      <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={filters.q} onChange={e => setFilters(f => ({ ...f, q: stripInjection(e.target.value) }))} placeholder="Reference, collab, user, destination…"
            className="w-full pl-9 pr-3 py-2 rounded-lg text-sm border border-gray-200 outline-none focus:border-indigo-400" />
        </div>
        <select value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))} className="px-3 py-2 rounded-lg text-sm border border-gray-200">
          <option value="all">All types</option>{types.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))} className="px-3 py-2 rounded-lg text-sm border border-gray-200">
          <option value="all">All statuses</option>{statuses.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <p className="text-xs text-gray-400">{shown.length} of {rows.length} rows</p>
      <Table rows={shown.slice(0, 200)} empty={loading ? "Loading…" : "No transactions match"} cols={[
        { key: "created_at", label: "Created", render: r => fmtDateTime(r.created_at) },
        { key: "type", label: "Type" },
        { key: "status", label: "Status", render: r => <StatusChip s={r.status} /> },
        { key: "amount", label: "Amount", render: r => fmtMoney(r.amount) },
        { key: "reference", label: "Reference", render: r => <span className="font-mono text-xs">{r.reference || "—"}</span> },
        { key: "collab_id", label: "Collab", render: r => <span className="font-mono text-xs">{short(r.collab_id)}</span> },
        { key: "available_at", label: "Hold end", render: r => r.type === "escrow_release" ? fmtDateTime(r.available_at) : "—" },
      ]} />
    </Section>
  );
}

// ── 3. Escrow & Holds ────────────────────────────────────────────────────────
function EscrowHoldsSection({ showToast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [adjusting, setAdjusting] = useState(null);
  const load = useCallback(async () => {
    setLoading(true);
    const [h, funded] = await Promise.all([
      loadHeld(),
      adminDb.from("collabs").select("id, creator_id, status, creator_payout, total_amount, paid_at, created_at").eq("payment_status", "paid").order("created_at", { ascending: false }).limit(500),
    ]);
    const wip = await attachProfiles(funded.data || [], "creator_id", "creator", "full_name, handle");
    setData({ holds: earningsReviewRows(h.held, h.verifications, h.profilesById), wip });
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <Section title="Escrow & Holds" subtitle={`Money stays in Rubies escrow until withdrawn. Work in Progress = funded, active collabs; held earnings run a ${HOLD_DAYS}-day hold from entry into In Review.`} onRefresh={load} loading={loading}>
      {!data ? <p className="text-sm text-gray-400 py-10 text-center">Loading…</p> : (
        <>
          <p className="text-sm font-bold text-gray-800">Held earnings ({data.holds.length})</p>
          <Table rows={data.holds} empty="No held earnings" cols={[
            { key: "creatorName", label: "Creator" },
            { key: "amount", label: "Amount", render: r => fmtMoney(r.amount) },
            { key: "enteredAt", label: "Entered In Review", render: r => fmtDateTime(r.enteredAt) },
            { key: "endsAt", label: "Hold ends", render: r => <>{fmtDateTime(r.endsAt)}{!r.consistent && <span className="block text-xs text-red-600">≠ entry + {HOLD_DAYS} days</span>}</> },
            { key: "daysLeft", label: "Remaining", render: r => r.elapsed ? <Chip bg="#dcfce7" color="#166534">elapsed</Chip> : <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{r.daysLeft}d</span> },
            { key: "status", label: "Status", render: r => <StatusChip s={r.status} /> },
            { key: "act", label: "", render: r => r.adjustable && (
              <button onClick={() => setAdjusting(r)} className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 whitespace-nowrap">
                <CalendarClock className="w-3 h-3" /> Adjust date
              </button>) },
          ]} />
          <p className="text-sm font-bold text-gray-800 pt-2">Work in Progress — funded collaborations ({data.wip.length})</p>
          <Table rows={data.wip} empty="No funded, active collaborations" cols={[
            { key: "creator", label: "Creator", render: r => r.creator?.full_name || r.creator?.handle || "Creator" },
            { key: "creator_payout", label: "Creator payout", render: r => fmtMoney(r.creator_payout) },
            { key: "total_amount", label: "Escrowed", render: r => fmtMoney(r.total_amount) },
            { key: "status", label: "Collab status", render: r => (r.status || "").replace(/_/g, " ") },
            { key: "paid_at", label: "Paid", render: r => fmtDateTime(r.paid_at || r.created_at) },
          ]} />
        </>
      )}
      {adjusting && <AdjustReviewDateModal row={adjusting} showToast={showToast} onClose={() => setAdjusting(null)} onDone={() => { setAdjusting(null); load(); }} />}
    </Section>
  );
}

// ── 4. Earnings Review ───────────────────────────────────────────────────────
function EarningsReviewSection({ showToast }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cat, setCat] = useState("all");
  const [adjusting, setAdjusting] = useState(null);
  const load = useCallback(async () => {
    setLoading(true);
    const h = await loadHeld();
    setRows(earningsReviewRows(h.held, h.verifications, h.profilesById)); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const counts = rows.reduce((a, r) => ({ ...a, [r.category]: (a[r.category] || 0) + 1 }), {});
  const shown = cat === "all" ? rows : rows.filter(r => r.category === cat);
  return (
    <Section title="Earnings Review" subtitle={`Earnings become Available only after ${HOLD_DAYS} full days in In Review AND all three verifications (Rubies BVN, Rubies NIN, IdentifyOrg). Verifying early still waits out the hold.`} onRefresh={load} loading={loading}>
      <div className="flex gap-2 flex-wrap">
        {["all", "in-review", "awaiting-verification", "available", "claiming"].map(c => (
          <button key={c} onClick={() => setCat(c)} className="px-3 py-1.5 rounded-lg text-xs font-bold"
            style={{ backgroundColor: cat === c ? "#4f46e5" : "#f1f5f9", color: cat === c ? "#fff" : "#475569" }}>
            {c === "all" ? `All (${rows.length})` : `${CATEGORY[c].label} (${counts[c] || 0})`}
          </button>
        ))}
      </div>
      <Table rows={shown} empty={loading ? "Loading…" : "No earnings in this category"} cols={[
        { key: "creatorName", label: "Creator" },
        { key: "amount", label: "Amount", render: r => fmtMoney(r.amount) },
        { key: "category", label: "Category", render: r => <Chip {...CATEGORY[r.category]}>{CATEGORY[r.category].label}</Chip> },
        { key: "verification", label: "Verification", render: r => <VerificationChips v={r.verification} /> },
        { key: "endsAt", label: "Hold ends", render: r => <>{fmtDateTime(r.endsAt)}<span className="block text-xs text-gray-400">entered {fmtDateTime(r.enteredAt)}</span></> },
        { key: "act", label: "", render: r => r.adjustable && (
          <button onClick={() => setAdjusting(r)} className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 whitespace-nowrap">
            <CalendarClock className="w-3 h-3" /> Adjust date
          </button>) },
      ]} />
      {adjusting && <AdjustReviewDateModal row={adjusting} showToast={showToast} onClose={() => setAdjusting(null)} onDone={() => { setAdjusting(null); load(); }} />}
    </Section>
  );
}

// ── 5. Withdrawals & Payouts ─────────────────────────────────────────────────
function WithdrawalsSection({ showToast, auditLog }) {
  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await adminDb.from("rubies_transactions").select("id, user_id, amount, status, reference, destination, created_at, confirmed_by, last_recovery_outcome").eq("type", "payout").order("created_at", { ascending: false }).limit(200);
    setPayouts(await attachProfiles(data || [], "user_id", "creator", "full_name, handle")); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <Section title="Withdrawals & Payouts" subtitle="Minimum withdrawal ₦5,000 (enforced on the server). Every withdrawal needs admin approval; a payout counts as Withdrawn only when Rubies confirms it (webhook, Check with Rubies in Finance → Withdrawals, or the automatic check).">
      <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
        <PayoutApprovalPanel showToast={showToast} auditLog={auditLog} />
      </div>
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-gray-800">Bank payouts (latest 200)</p>
        <button onClick={load} disabled={loading} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 text-gray-700"><RefreshCw className="w-3 h-3" /> Refresh</button>
      </div>
      <Table rows={payouts} empty={loading ? "Loading…" : "No payouts yet"} cols={[
        { key: "created_at", label: "Submitted", render: r => fmtDateTime(r.created_at) },
        { key: "creator", label: "Creator", render: r => r.creator?.full_name || r.creator?.handle || short(r.user_id) },
        { key: "amount", label: "Amount", render: r => fmtMoney(r.amount) },
        { key: "status", label: "Rubies status", render: r => <StatusChip s={r.status === "pending" ? "pending" : r.status} /> },
        { key: "shown", label: "Creator sees", render: r => r.status === "completed" ? "Withdrawn" : r.status === "pending" ? "Processing" : "Not listed (failed)" },
        { key: "confirmed_by", label: "Confirmed by", render: r => r.status === "pending" ? <span className="text-xs text-gray-400">awaiting Rubies{r.last_recovery_outcome ? ` · ${r.last_recovery_outcome}` : ""}</span> : <span className="text-xs">{({ rubies_webhook: "Rubies webhook", rubies_tsq: "Rubies status check", rubies_tsq_no_record: "Rubies: no record", submission_declined: "Rubies declined", manual_override: "Two-person override" })[r.confirmed_by] || "legacy"}</span> },
        { key: "reference", label: "Reference", render: r => <span className="font-mono text-xs">{r.reference || "—"}</span> },
      ]} />
    </Section>
  );
}

// ── 6. Reconciliation ────────────────────────────────────────────────────────
function ReconciliationSection() {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await adminDb.from("escrow_reconciliation_runs").select("*").order("run_at", { ascending: false }).limit(60);
    setRuns(data || []); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const latest = reconStatus(runs[0]);
  const liab = runs[0]?.liabilities || {};
  return (
    <Section title="Reconciliation" subtitle="The scheduled job compares the Rubies escrow balance with everything Brandior owes from it. A shortfall needs immediate attention." onRefresh={load} loading={loading}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card label="Latest result" value={{ ok: "Balanced", shortfall: "Shortfall", error: "Failed", stale: "Stale", none: "No runs" }[latest.state]} color={latest.state === "ok" ? "#16a34a" : "#dc2626"} sub={runs[0] ? fmtDateTime(runs[0].run_at) : "—"} />
        <Card label="Escrow balance" value={fmtMoney(runs[0]?.escrow_balance)} />
        <Card label="Total owed" value={fmtMoney(runs[0]?.total_owed)} />
        <Card label="Shortfall" value={fmtMoney(runs[0]?.shortfall)} color={Number(runs[0]?.shortfall) > 0 ? "#dc2626" : "#16a34a"} />
      </div>
      {Object.keys(liab).length > 0 && (
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
          <p className="text-sm font-bold text-gray-800 mb-2">Liabilities in the latest run</p>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {Object.entries(liab).filter(([k]) => k !== "computed_at").map(([k, v]) => (
              <div key={k} className="flex justify-between p-2 rounded-lg bg-gray-50 text-xs"><span className="text-gray-500">{k.replace(/_/g, " ")}</span><span className="font-semibold">{fmtMoney(v)}</span></div>
            ))}
          </div>
        </div>
      )}
      <Table rows={runs} empty={loading ? "Loading…" : "No reconciliation runs recorded"} cols={[
        { key: "run_at", label: "Run", render: r => fmtDateTime(r.run_at) },
        { key: "ok", label: "Result", render: r => r.error ? <Chip bg="#fee2e2" color="#991b1b">error</Chip> : r.ok ? <Chip bg="#dcfce7" color="#166534">balanced</Chip> : <Chip bg="#fee2e2" color="#991b1b">shortfall</Chip> },
        { key: "escrow_balance", label: "Escrow balance", render: r => fmtMoney(r.escrow_balance) },
        { key: "total_owed", label: "Owed", render: r => fmtMoney(r.total_owed) },
        { key: "shortfall", label: "Shortfall", render: r => fmtMoney(r.shortfall) },
        { key: "error", label: "Error", render: r => <span className="text-xs text-red-600">{r.error || ""}</span> },
      ]} />
    </Section>
  );
}

// ── 7. Payment Providers ─────────────────────────────────────────────────────
function ProvidersSection() {
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const [flags, tx, io, ver, hooks] = await Promise.all([
      adminDb.from("site_settings").select("key, value").like("key", "feature_%"),
      adminDb.from("rubies_transactions").select("type, status, created_at").gte("created_at", since).limit(5000),
      adminDb.from("identifyorg_webhook_events").select("event, outcome, received_at").gte("received_at", since).order("received_at", { ascending: false }).limit(1000),
      adminDb.from("creator_verifications").select("stage, status"),
      adminDb.from("webhook_logs").select("source, gateway, event_type, status, created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(500),
    ]);
    const count = (rows, key) => (rows || []).reduce((a, r) => { const k = key(r); a[k] = (a[k] || 0) + 1; return a; }, {});
    setD({
      flags: flags.data || [],
      tx: count(tx.data, r => `${r.type} · ${r.status}`),
      lastTx: (tx.data || []).map(r => r.created_at).sort().pop(),
      io: count(io.data, r => r.outcome || "unknown"), lastIo: io.data?.[0]?.received_at,
      ver: count(ver.data, r => `${STAGE_LABEL[r.stage] || r.stage} · ${r.status}`),
      hooks: count(hooks.data, r => `${r.source || r.gateway || "webhook"} · ${r.status || (r.processed ? "processed" : "received")}`), lastHook: hooks.data?.[0]?.created_at,
    });
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const flagOn = (v) => { try { const o = typeof v === "string" ? JSON.parse(v) : v; return o?.enabled === true; } catch { return false; } };
  const Counts = ({ title, obj, last }) => (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
      <p className="text-sm font-bold text-gray-800">{title}</p>
      {last !== undefined && <p className="text-xs text-gray-400 mb-2">Last activity: {fmtDateTime(last)}</p>}
      {Object.keys(obj || {}).length === 0 ? <p className="text-xs text-gray-400">No activity in the last 7 days</p>
        : <div className="space-y-1">{Object.entries(obj).sort().map(([k, v]) => (
            <div key={k} className="flex justify-between text-xs p-1.5 rounded bg-gray-50"><span className="text-gray-600">{k}</span><span className="font-semibold">{v}</span></div>))}</div>}
    </div>
  );
  return (
    <Section title="Payment Providers" subtitle="Rubies (escrow, wallets, transfers, payouts) and IdentifyOrg (identity verification). Credentials live in Supabase secrets and are never shown here." onRefresh={load} loading={loading}>
      {!d ? <p className="text-sm text-gray-400 py-10 text-center">Loading…</p> : (
        <>
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <p className="text-sm font-bold text-gray-800 mb-2">Money-movement switches</p>
            <div className="flex gap-2 flex-wrap">
              {d.flags.length === 0 ? <p className="text-xs text-gray-500">No feature flags set — payment entry points fail closed.</p>
                : d.flags.map(f => <Chip key={f.key} bg={flagOn(f.value) ? "#dcfce7" : "#fee2e2"} color={flagOn(f.value) ? "#166534" : "#991b1b"}>
                    {flagOn(f.value) ? <ShieldCheck className="w-3 h-3 inline mr-1" /> : <XCircle className="w-3 h-3 inline mr-1" />}{f.key.replace("feature_", "")}: {flagOn(f.value) ? "on" : "off"}
                  </Chip>)}
            </div>
          </div>
          <div className="grid lg:grid-cols-2 gap-3">
            <Counts title="Rubies — ledger activity (7 days)" obj={d.tx} last={d.lastTx ?? null} />
            <Counts title="Rubies — webhooks received (7 days)" obj={d.hooks} last={d.lastHook ?? null} />
            <Counts title="IdentifyOrg — webhook outcomes (7 days)" obj={d.io} last={d.lastIo ?? null} />
            <Counts title="Verification stages (all creators)" obj={d.ver} />
          </div>
        </>
      )}
    </Section>
  );
}

// ── 8. Audit Logs ────────────────────────────────────────────────────────────
function AuditSection() {
  const [adj, setAdj] = useState([]);
  const [log, setLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const [a, l] = await Promise.all([
      adminDb.from("earnings_review_date_adjustments").select("*").order("created_at", { ascending: false }).limit(500),
      adminDb.from("admin_audit_log").select("id, admin_name, admin_role, action, target_type, target_id, target_label, detail, created_at").order("created_at", { ascending: false }).limit(1000),
    ]);
    setAdj(a.data || []); setLog((l.data || []).filter(isPaymentAudit)); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <Section title="Audit Logs" subtitle="In Review date adjustments are append-only: they cannot be edited or deleted by anyone." onRefresh={load} loading={loading}>
      <p className="text-sm font-bold text-gray-800">In Review date adjustments ({adj.length})</p>
      <Table rows={adj} empty={loading ? "Loading…" : "No adjustments have been made"} cols={[
        { key: "created_at", label: "When", render: r => fmtDateTime(r.created_at) },
        { key: "admin_email", label: "Admin", render: r => <>{r.admin_email}<span className="block text-xs text-gray-400">{r.admin_role}</span></> },
        { key: "reference", label: "Earning", render: r => <span className="font-mono text-xs">{r.reference}</span> },
        { key: "change", label: "Entry date", render: r => <>{fmtDateTime(r.previous_review_entered_at)} → {fmtDateTime(r.new_review_entered_at)}</> },
        { key: "hold", label: "Hold end", render: r => <>{fmtDateTime(r.previous_available_at)} → {fmtDateTime(r.new_available_at)}</> },
        { key: "reason", label: "Reason", render: r => <span className="text-xs">{r.reason}</span> },
      ]} />
      <p className="text-sm font-bold text-gray-800 pt-2">Payment-related admin actions ({log.length})</p>
      <Table rows={log.slice(0, 300)} empty={loading ? "Loading…" : "No payment-related admin actions"} cols={[
        { key: "created_at", label: "When", render: r => fmtDateTime(r.created_at) },
        { key: "admin_name", label: "Admin", render: r => <>{r.admin_name}<span className="block text-xs text-gray-400">{r.admin_role}</span></> },
        { key: "action", label: "Action" },
        { key: "target_type", label: "Target", render: r => <>{r.target_type}<span className="block font-mono text-xs text-gray-400">{r.target_label || short(r.target_id)}</span></> },
      ]} />
    </Section>
  );
}

export const PAYMENT_INFRA_SECTIONS = ["pi-overview", "pi-transactions", "pi-escrow", "pi-review", "pi-payouts", "pi-recon", "pi-providers", "pi-audit"];

export default function PaymentInfrastructurePanel({ section, showToast, auditLog, setActiveTab }) {
  switch (section) {
    case "pi-transactions": return <TransactionsSection />;
    case "pi-escrow":       return <EscrowHoldsSection showToast={showToast} />;
    case "pi-review":       return <EarningsReviewSection showToast={showToast} />;
    case "pi-payouts":      return <WithdrawalsSection showToast={showToast} auditLog={auditLog} />;
    case "pi-recon":        return <ReconciliationSection />;
    case "pi-providers":    return <ProvidersSection />;
    case "pi-audit":        return <AuditSection />;
    default:                return <OverviewSection setActiveTab={setActiveTab} />;
  }
}
