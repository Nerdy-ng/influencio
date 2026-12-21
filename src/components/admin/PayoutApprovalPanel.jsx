import { useState, useEffect, useRef } from "react";
import { supabase } from "../../lib/supabase";
import { adminDb } from "../../lib/adminDb";
import { compareNames, latestVerifiedName } from "../../lib/nameMatch";
import {
  CheckCircle, XCircle, Clock, RefreshCw, Loader2,
  ChevronDown, ChevronUp, AlertCircle, DollarSign,
} from "lucide-react";

const fmtMoney = (n) => `₦${Number(n || 0).toLocaleString()}`;
const fmtDate  = (d) => d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const STATUS = {
  pending:    { bg: "#fef3c7", text: "#92400e", border: "#fde68a",  label: "Pending Approval" },
  approved:   { bg: "#d1fae5", text: "#065f46", border: "#6ee7b7",  label: "Approved" },
  rejected:   { bg: "#fee2e2", text: "#991b1b", border: "#fca5a5",  label: "Rejected" },
  processing: { bg: "#e0f2fe", text: "#0c4a6e", border: "#7dd3fc",  label: "Locked" },
};

export default function PayoutApprovalPanel({ showToast, auditLog }) {
  const [requests, setRequests]         = useState([]);
  const [loading, setLoading]           = useState(true);
  const [filter, setFilter]             = useState("pending");
  const [expanded, setExpanded]         = useState(null);
  const [rejectModal, setRejectModal]   = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [processing, setProcessing]     = useState(null);
  const [checking, setChecking]         = useState(null);   // request id being checked with Rubies
  const [checkResult, setCheckResult]   = useState({});     // request id → { decision, tone, text, at }
  // request id → { kind: "unknown" | "no_answer", reference, at }: a payout whose outcome is NOT known. While set,
  // the request offers no Approve / Reject (even if a stale list still shows it as pending); only Check with Rubies.
  const [outcomeUnknown, setOutcomeUnknown] = useState({});
  const [adminName, setAdminName]       = useState("Admin");
  // Names for each request (Terms 8.6, information only): { ok, verified: user_id → name | null,
  // lookup: "user_id|account_number" → account name from the bank lookup }. ok=false when the read failed.
  const [names, setNames]               = useState({ ok: true, verified: {}, lookup: {} });
  const namesSeq = useRef(0);   // only the latest load's names are kept

  useEffect(() => {
    try {
      const raw = localStorage.getItem("brandiór_admin_token");
      if (raw) {
        const payload = JSON.parse(atob(raw.split(".")[1] ?? "e30="));
        setAdminName(payload?.name || "Admin");
      }
    } catch {}
    load();
  }, [filter]);

  async function load() {
    setLoading(true);
    const q = adminDb
      .from("payout_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (filter !== "all") q.eq("status", filter);
    const { data, error } = await q;
    if (error) showToast?.("Failed to load payout requests", "error");
    setRequests(data || []);
    loadNames(data || []);
    // Forget an unknown outcome only from the server's own state, never from anything the browser did:
    //   • "unknown" (rubies-payout said payout_outcome_unknown): only when the request is approved / rejected, or after
    //     a Check with Rubies decision that resolved it (handleCheckWithRubies);
    //   • "no_answer" (we never got a reply): when the server shows the request is not locked.
    if (!error && data) setOutcomeUnknown(prev => {
      const next = { ...prev };
      for (const r of data) {
        const f = next[r.id];
        if (f && (r.status === "approved" || r.status === "rejected" || (f.kind === "no_answer" && r.status !== "processing"))) delete next[r.id];
      }
      return next;
    });
    setLoading(false);
  }

  // Verified name = identity_verifications.verified_first_name + verified_last_name (the name the BVN / NIN check
  // accepted, latest verified row). Name from the bank lookup = payout_account_registrations.account_name (saved by
  // resolve-bank-account from the bank's name enquiry) for this creator + account number. Read-only.
  async function loadNames(rows) {
    const seq = ++namesSeq.current;
    const ids = [...new Set(rows.map(r => r.user_id).filter(Boolean))];
    if (!ids.length) { setNames({ ok: true, verified: {}, lookup: {} }); return; }
    const [iv, reg] = await Promise.all([
      adminDb.from("identity_verifications")
        .select("user_id, status, verified_first_name, verified_last_name, verified_at")
        .in("user_id", ids).eq("status", "verified").limit(1000),
      adminDb.from("payout_account_registrations")
        .select("user_id, account_number, account_name")
        .in("user_id", ids).limit(1000),
    ]);
    if (seq !== namesSeq.current) return;
    if (iv.error || reg.error || !Array.isArray(iv.data) || !Array.isArray(reg.data)) {
      setNames({ ok: false, verified: {}, lookup: {} });
      return;
    }
    const verified = {};
    for (const id of ids) verified[id] = latestVerifiedName(iv.data.filter(r => r.user_id === id));
    const lookup = {};
    for (const r of reg.data) if (r.account_name) lookup[`${r.user_id}|${r.account_number}`] = r.account_name;
    setNames({ ok: true, verified, lookup });
  }

  function nameInfo(req) {
    if (!names.ok) return { ok: false };
    const bankLookup = names.lookup[`${req.user_id}|${req.account_number}`] || null;
    const verified   = names.verified[req.user_id] ?? null;
    return { ok: true, bankLookup, verified, match: compareNames(bankLookup || req.account_name, verified) };
  }

  // Server-side execution (brandior-mobile migration 20261214090000 + rubies-payout): the payout is executed from
  // THIS withdrawal request only. rubies-payout locks the request, pays the request's own amount to the request's
  // own account, hands it back to 'pending' on any definitive refusal and marks it 'approved' with the Rubies
  // reference. The browser no longer changes request statuses.
  const PAYOUT_ERRORS = {
    payout_request_not_found:        "This withdrawal request no longer exists.",
    payout_request_not_pending:      "This request is no longer pending.",
    payout_request_already_executed: "This request has already been paid.",
    payout_request_in_execution:     "Another admin is processing this request right now.",
    minimum_withdrawal:              "The amount is below the ₦5,000 minimum.",
    verification_incomplete:         "The creator has not completed BVN, NIN and ID verification.",
    account_not_registered:          "The bank account was not registered through Brandior.",
    account_restricted:              "The bank account was added less than 24 hours ago.",
    payout_already_in_progress:      "A payout for this creator is already in progress.",
    earnings_transfer_pending:       "The creator's earnings transfer is still being confirmed. Try again later.",
    approval_required:               "Your admin session is missing. Please log in again.",
    Forbidden:                       "Only an active admin or manager can pay out.",
    Unauthorized:                    "Your admin session has expired. Please log in again.",
  };

  // rubies-payout (brandior-mobile PR #54) answers 503 { error: "payout_outcome_unknown", payout_request_id, reference }
  // when Rubies did not confirm the transfer: the payout row stays pending and the request stays LOCKED. That is not a
  // failure: money may have left. So is any answer we never received (network / relay error, gateway timeout, a 5xx
  // without a known pre-transfer refusal). Only these server answers are definite "not made" refusals.
  const DEFINITE_5XX = new Set([
    "earnings_transfer_pending",                                   // stopped before any bank transfer; request handed back
    "Internal error",                                               // lock row not written; request handed back
    "Could not confirm verification status. Please try again.",
    "Could not read wallet balance. Please try again.",
    "Could not verify bank account. Please try again.",
    "Could not prepare earnings for withdrawal. Please try again.",  // earnings claim could not start; no bank transfer
    "Could not load the withdrawal request. Please try again.",      // before any transfer (a lock, if any, shows as Locked)
  ]);
  const OUTCOME_UNKNOWN_TEXT = {
    unknown:   "Payout outcome unknown. Rubies did not confirm whether this payout was made. The withdrawal request stays " +
               "locked and nothing will be sent again. Use Check with Rubies (after 15 minutes) to find out what happened. " +
               "Do not approve, retry or pay this creator another way.",
    no_answer: "No confirmed answer from the payout service, so this payout may or may not have been made. Do not retry " +
               "or pay this creator another way. Refresh the queue: if the request shows as locked, use Check with Rubies.",
  };

  async function handleApprove(req) {
    if (outcomeUnknown[req.id]) return;                    // never a second attempt while the outcome is unknown
    setProcessing(req.id);
    const now = new Date().toISOString();

    const adminToken = localStorage.getItem("brandiór_admin_token");
    if (!adminToken) {
      showToast?.("Session expired. Please log in again.", "error");
      setProcessing(null);
      return;
    }

    const { data, error } = await supabase.functions.invoke("rubies-payout", {
      body: { payout_request_id: req.id },
      headers: { "x-admin-token": adminToken },
    });

    if (error || !data?.ok) {
      let body = data;
      if (!body?.error && error?.context?.json) { try { body = await error.context.json(); } catch { /* no readable body */ } }
      const code = body?.error;
      const httpStatus = error?.context?.status;
      const noAnswer = !code && (!httpStatus || httpStatus >= 500);              // network / relay error, gateway timeout
      const uncertain5xx = !!code && httpStatus >= 500 && !DEFINITE_5XX.has(code) && !PAYOUT_ERRORS[code];
      if (code === "payout_outcome_unknown" || noAnswer || uncertain5xx) {
        const kind = code === "payout_outcome_unknown" ? "unknown" : "no_answer";
        setOutcomeUnknown(prev => ({ ...prev, [req.id]: { kind, reference: body?.reference || null, at: new Date().toISOString() } }));
        showToast?.(OUTCOME_UNKNOWN_TEXT[kind], "info");
        auditLog?.("payout_outcome_unknown", { request_id: req.id, reference: body?.reference || null, kind });
        setProcessing(null);
        // Show the request where the server now has it: "Locked" for a known lock; "All" when we never got an answer
        // (it may be locked, or still pending if the payout never started).
        setExpanded(req.id);
        const view = kind === "unknown" ? "processing" : "all";
        if (filter !== view) setFilter(view); else load();
        return;
      }
      showToast?.(`Payout not made: ${PAYOUT_ERRORS[code] || code || error?.message || "Transfer failed"}`, "error");
      setProcessing(null);
      load();
      return;
    }

    const approvedAt = new Date().toISOString();

    // Notify creator
    await adminDb.from("notifications").insert({
      user_id: req.user_id,
      type: "payout_approved",
      message: `Your withdrawal of ${fmtMoney(req.amount)} has been approved and is being processed to ${req.bank_name} (${req.account_number}). Allow 1–3 business days.`,
      read: false,
      created_at: approvedAt,
    });

    await adminDb.from("email_logs").insert({
      to_name:      req.creator_name,
      to_email:     req.creator_handle ? `${req.creator_handle}@brandior` : req.creator_name,
      subject:      `Your withdrawal of ${fmtMoney(req.amount)} has been approved`,
      type:         "payout_approved",
      status:       "sent",
      triggered_by: adminName,
      metadata:     { request_id: req.id, amount: req.amount, bank: req.bank_name, account: req.account_number },
    }).then(() => {}).catch(() => {});

    auditLog?.("payout_approve", { request_id: req.id, creator: req.creator_name, amount: req.amount });
    showToast?.(`Payout of ${fmtMoney(req.amount)} approved for ${req.creator_name}`);
    setRequests(prev => prev.map(r => r.id === req.id
      ? { ...r, status: data.request_status || "approved", payout_reference: data.reference, reviewed_by: adminName, reviewed_at: now }
      : r));
    setExpanded(null);
    setProcessing(null);
  }

  // A request is LOCKED when a payout was started but its Rubies outcome is unknown (network error after
  // submission, or an error after the request was begun). Only "Check with Rubies" applies to it: it asks Rubies
  // about the ORIGINAL payout reference and records only a definitive answer (admin-payout-request-reconcile).
  // It never starts, retries or re-sends a payout, and an unknown answer keeps the request locked.
  const isLocked = (req) => req.status === "processing" && !!req.executed_by && !req.payout_reference;

  const RECONCILE_OUTCOMES = {
    confirmed_success:     { tone: "success", text: "Rubies confirmed the payout was made. The request is now approved — nothing was re-sent." },
    confirmed_failure:     { tone: "info",    text: "Rubies confirmed the payout failed and no money left. The request is back in Pending — approve it again or reject it." },
    no_transfer_attempted: { tone: "info",    text: "No transfer was ever sent for this request. It is back in Pending." },
    unresolved:            { tone: "warning", text: "Rubies could not confirm the outcome (no record, still processing, or no answer). The request stays locked and nothing was sent. Check again later." },
    inconsistent:          { tone: "error",   text: "The payout records do not match this request. It stays locked for investigation — nothing was sent." },
    too_recent:            { tone: "warning", text: "This payout started less than 15 minutes ago. Wait, then check again." },
    already_resolved:      { tone: "info",    text: "This request has already been resolved." },
    not_locked:            { tone: "info",    text: "This request is not waiting for a Rubies check." },
    in_progress:           { tone: "warning", text: "Another admin is checking or paying this request right now. Try again in a moment." },
  };

  async function handleCheckWithRubies(req) {
    const adminToken = localStorage.getItem("brandiór_admin_token");
    if (!adminToken) { showToast?.("Session expired. Please log in again.", "error"); return; }
    setChecking(req.id);
    const { data, error } = await supabase.functions.invoke("admin-payout-request-reconcile", {
      body: { payout_request_id: req.id },
      headers: { "x-admin-token": adminToken },
    });
    let out = data;
    if (error && error?.context?.json) { try { out = await error.context.json(); } catch { /* keep generic */ } }
    const decision = out?.decision;
    // A definitive Rubies answer (or a request already resolved) ends the unknown state; anything else keeps it.
    if (["confirmed_success", "confirmed_failure", "no_transfer_attempted", "already_resolved"].includes(decision)) {
      setOutcomeUnknown(prev => { const next = { ...prev }; delete next[req.id]; return next; });
    }
    const outcome = RECONCILE_OUTCOMES[decision]
      || { tone: "error", text: `Could not check with Rubies: ${PAYOUT_ERRORS[out?.error] || out?.error || error?.message || "unknown error"}. Nothing was sent.` };
    setCheckResult(prev => ({ ...prev, [req.id]: { decision: decision || out?.error || "error", ...outcome, at: new Date().toISOString(),
      reference: out?.payout_reference || out?.tsq?.reference || null } }));
    showToast?.(outcome.text, outcome.tone === "success" ? "success" : outcome.tone === "error" ? "error" : "info");
    auditLog?.("payout_request_checked_with_rubies", { request_id: req.id, decision: decision || out?.error });
    setChecking(null);
    load();
  }

  async function handleReject(req) {
    if (outcomeUnknown[req.id]) { setRejectModal(null); return; }   // a payout may have left: never reject it here
    if (!rejectReason.trim()) { showToast?.("Please enter a rejection reason", "error"); return; }
    setProcessing(req.id);
    const now = new Date().toISOString();
    const { data: rejected, error } = await adminDb.from("payout_requests").update({
      status: "rejected",
      rejection_reason: rejectReason.trim(),
      reviewed_by: adminName,
      reviewed_at: now,
      updated_at: now,
    }).eq("id", req.id).eq("status", "pending").select("id");   // never reject a request that is being paid or paid

    if (!error && !rejected?.length) {
      showToast?.("Only a pending request can be rejected — this one is being processed or was already paid.", "error");
      setProcessing(null);
      load();
      return;
    }
    if (error) {
      showToast?.("Failed to reject request", "error");
      setProcessing(null);
      return;
    }

    // Notify creator
    await adminDb.from("notifications").insert({
      user_id: req.user_id,
      type: "payout_rejected",
      message: `Your withdrawal request of ${fmtMoney(req.amount)} was not approved. Reason: ${rejectReason.trim()}. No funds were deducted.`,
      read: false,
      created_at: now,
    });

    await adminDb.from("email_logs").insert({
      to_name:      req.creator_name,
      to_email:     req.creator_handle ? `${req.creator_handle}@brandior` : req.creator_name,
      subject:      `Your withdrawal request was not approved`,
      type:         "payout_rejected",
      status:       "sent",
      triggered_by: adminName,
      metadata:     { request_id: req.id, amount: req.amount, reason: rejectReason.trim() },
    }).then(() => {}).catch(() => {});
    auditLog?.("payout_reject", { request_id: req.id, creator: req.creator_name, amount: req.amount, reason: rejectReason });
    showToast?.(`Payout rejected for ${req.creator_name}`);
    setRequests(prev => prev.map(r => r.id === req.id
      ? { ...r, status: "rejected", rejection_reason: rejectReason.trim(), reviewed_by: adminName, reviewed_at: now }
      : r));
    setRejectModal(null);
    setRejectReason("");
    setExpanded(null);
    setProcessing(null);
  }

  const pendingCount  = requests.filter(r => r.status === "pending").length;
  const pendingAmount = requests.filter(r => r.status === "pending").reduce((s, r) => s + Number(r.amount || 0), 0);
  const approvedTotal = requests.filter(r => r.status === "approved").reduce((s, r) => s + Number(r.amount || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Payout Approval Queue</h2>
          <p className="text-sm text-gray-500 mt-0.5">Review and approve creator withdrawal requests before funds are released</p>
        </div>
        <button onClick={load} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Pending Requests",  value: pendingCount,        sub: fmtMoney(pendingAmount) + " on hold",   color: "#d97706" },
          { label: "Approved (all)",    value: requests.filter(r => r.status === "approved").length, sub: fmtMoney(approvedTotal) + " paid out", color: "#059669" },
          { label: "Rejected (all)",    value: requests.filter(r => r.status === "rejected").length, sub: "returned to creators", color: "#dc2626" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">{s.label}</p>
            <p className="text-2xl font-black" style={{ color: s.color }}>{loading ? "…" : s.value}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {["pending", "processing", "approved", "rejected", "all"].map(f => {
          const meta = STATUS[f] || { bg: "#f3f4f6", text: "#374151", border: "#d1d5db" };
          const active = filter === f;
          return (
            <button key={f} onClick={() => setFilter(f)}
              className="px-4 py-1.5 rounded-full text-xs font-semibold border transition-all"
              style={{
                backgroundColor: active ? meta.bg : "white",
                color:           active ? meta.text : "#6b7280",
                borderColor:     active ? meta.border : "#e5e7eb",
              }}>
              {f === "all" ? "All" : meta.label}
              {f === "pending" && pendingCount > 0 && (
                <span className="ml-1.5 bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{pendingCount}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-gray-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading requests…
        </div>
      ) : requests.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-gray-400">
          <DollarSign className="w-10 h-10 mb-3 opacity-30" />
          <p className="font-semibold">No {filter === "all" ? "" : (STATUS[filter]?.label?.toLowerCase() + " ")}requests</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map(req => {
            const meta = STATUS[req.status] || STATUS.pending;
            const isOpen = expanded === req.id;
            const busy   = processing === req.id;
            const ni     = nameInfo(req);
            return (
              <div key={req.id} className="rounded-2xl border bg-white overflow-hidden" style={{ borderColor: "#e5e7eb" }}>
                {/* Row header */}
                <button onClick={() => setExpanded(isOpen ? null : req.id)}
                  className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-gray-50 transition-colors">
                  <div className="w-9 h-9 rounded-full bg-violet-600 flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
                    {(req.creator_name || "?")[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{req.creator_name || "Creator"}</p>
                    <p className="text-xs text-gray-500">{req.bank_name} · ****{(req.account_number || "").slice(-4)}</p>
                  </div>
                  {ni.ok && ni.match === "different" && (
                    <span title="The bank account name and the verified name look different"
                      className="text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 flex items-center gap-1"
                      style={{ backgroundColor: "#fff7ed", color: "#9a3412", border: "1px solid #fdba74" }}>
                      <AlertCircle className="w-3 h-3" /> Names differ
                    </span>
                  )}
                  <p className="font-black text-violet-700 flex-shrink-0">{fmtMoney(req.amount)}</p>
                  <span className="text-xs font-semibold px-3 py-1 rounded-full flex-shrink-0"
                    style={{ backgroundColor: meta.bg, color: meta.text, border: `1px solid ${meta.border}` }}>
                    {meta.label}
                  </span>
                  <span className="text-xs text-gray-400 hidden sm:block flex-shrink-0">{fmtDate(req.created_at)}</span>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-gray-400 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />}
                </button>

                {/* Expanded detail */}
                {isOpen && (
                  <div className="border-t px-5 py-5 space-y-5" style={{ borderColor: "#f3f4f6", backgroundColor: "#fafafa" }}>

                    {/* Bank details — the key info for manual transfer */}
                    <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a" }}>
                      <p className="text-xs font-bold text-amber-700 uppercase tracking-wider">Bank Transfer Details</p>
                      {[
                        ["Account Name",   req.account_name],
                        ["Account Number", req.account_number],
                        ["Bank",           req.bank_name],
                        ["Amount",         fmtMoney(req.amount)],
                      ].map(([l, v]) => (
                        <div key={l} className="flex items-center justify-between">
                          <p className="text-xs text-amber-600">{l}</p>
                          <p className="text-sm font-bold text-amber-900 font-mono select-all">{v}</p>
                        </div>
                      ))}
                    </div>

                    {/* Names (Terms 8.6). Information only: approval stays the admin's decision. */}
                    <div className="rounded-2xl p-4 space-y-2 bg-white" style={{ border: "1px solid #e5e7eb" }}>
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Name check</p>
                      {!ni.ok ? (
                        <p className="text-sm text-amber-700">Couldn't load the verified name or bank lookup name. Refresh to try again.</p>
                      ) : (
                        <>
                          {[
                            ["Account name on request",  req.account_name],
                            ["Name from bank lookup",    ni.bankLookup],
                            ["Verified name (BVN / NIN)", ni.verified],
                          ].map(([l, v]) => (
                            <div key={l} className="flex items-center justify-between gap-3">
                              <p className="text-xs text-gray-500">{l}</p>
                              <p className={`text-sm text-right ${v ? "font-semibold text-gray-900" : "italic text-gray-400"}`}>{v || "Not recorded"}</p>
                            </div>
                          ))}
                          {ni.match === "different" && (
                            <p className="text-xs rounded-lg px-3 py-2 flex items-start gap-1.5" style={{ backgroundColor: "#fff7ed", color: "#9a3412", border: "1px solid #fdba74" }}>
                              <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                              The bank account name and the verified name look different. Check before approving.
                            </p>
                          )}
                          {ni.match === "similar" && (
                            <p className="text-xs text-gray-500">Names match apart from extra names or initials.</p>
                          )}
                          {ni.match === "same" && (
                            <p className="text-xs text-green-700 flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" /> Names match.</p>
                          )}
                        </>
                      )}
                    </div>

                    {/* Creator + request info */}
                    <div className="grid sm:grid-cols-2 gap-4">
                      <InfoRow label="Creator"    value={req.creator_name || "—"} />
                      <InfoRow label="Handle"     value={req.creator_handle ? `@${req.creator_handle}` : "—"} />
                      <InfoRow label="Requested"  value={fmtDate(req.created_at)} />
                      {req.reviewed_by && <InfoRow label="Reviewed By" value={req.reviewed_by} />}
                      {req.reviewed_at && <InfoRow label="Reviewed At" value={fmtDate(req.reviewed_at)} />}
                      {req.payout_reference && <InfoRow label="Payout Reference" value={req.payout_reference} />}
                      {req.rejection_reason && (
                        <div className="sm:col-span-2">
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Rejection Reason</p>
                          <p className="text-sm text-gray-800 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{req.rejection_reason}</p>
                        </div>
                      )}
                    </div>

                    {/* Payout outcome unknown (this session): never a definite failure, never an action to pay again */}
                    {outcomeUnknown[req.id] && (
                      <div data-testid="payout-outcome-unknown" role="alert" className="text-sm rounded-xl px-3 py-2 border"
                        style={{ backgroundColor: "#fffbeb", borderColor: "#fcd34d", color: "#92400e" }}>
                        <p className="font-semibold flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> Payout outcome unknown</p>
                        <p className="mt-1">{OUTCOME_UNKNOWN_TEXT[outcomeUnknown[req.id].kind]}</p>
                        {outcomeUnknown[req.id].reference && <p className="text-xs mt-1 opacity-75">Payout reference {outcomeUnknown[req.id].reference}</p>}
                      </div>
                    )}

                    {/* Locked: payout outcome unknown — only "Check with Rubies" (never pays) */}
                    {isLocked(req) && (
                      <div className="space-y-2 pt-2 border-t" style={{ borderColor: "#e5e7eb" }} data-testid="locked-request">
                        <p className="text-sm text-gray-700">
                          A payout was started for this request but its Rubies outcome is not confirmed. The request is locked so it
                          can never be paid twice. Checking asks Rubies about the original payout — it does not send any money.
                        </p>
                        <button onClick={() => handleCheckWithRubies(req)} disabled={checking === req.id}
                          className="flex items-center gap-1.5 px-5 py-2 rounded-full text-sm font-bold text-white disabled:opacity-50"
                          style={{ backgroundColor: "#0369a1" }}>
                          {checking === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                          Check with Rubies
                        </button>
                      </div>
                    )}
                    {checkResult[req.id] && (
                      <div data-testid="rubies-check-result" className="text-sm rounded-xl px-3 py-2 border" style={{
                        backgroundColor: { success: "#ecfdf5", info: "#eff6ff", warning: "#fffbeb", error: "#fef2f2" }[checkResult[req.id].tone],
                        borderColor:     { success: "#6ee7b7", info: "#93c5fd", warning: "#fcd34d", error: "#fca5a5" }[checkResult[req.id].tone],
                        color:           { success: "#065f46", info: "#1e3a8a", warning: "#92400e", error: "#991b1b" }[checkResult[req.id].tone] }}>
                        <p className="font-semibold">{checkResult[req.id].text}</p>
                        <p className="text-xs mt-0.5 opacity-75">
                          {checkResult[req.id].decision}{checkResult[req.id].reference ? ` · ${checkResult[req.id].reference}` : ""} · {fmtDate(checkResult[req.id].at)}
                        </p>
                      </div>
                    )}

                    {/* Actions — only for pending */}
                    {req.status === "pending" && !outcomeUnknown[req.id] && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: "#e5e7eb" }}>
                        <button onClick={() => handleApprove(req)} disabled={busy}
                          className="flex items-center gap-1.5 px-5 py-2 rounded-full text-sm font-bold text-white disabled:opacity-50"
                          style={{ backgroundColor: "#059669" }}>
                          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                          Approve &amp; Release Funds
                        </button>
                        <button onClick={() => { setRejectModal(req); setRejectReason(""); }} disabled={busy}
                          className="flex items-center gap-1.5 px-5 py-2 rounded-full text-sm font-bold text-white disabled:opacity-50"
                          style={{ backgroundColor: "#dc2626" }}>
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reject modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900">Reject Payout Request</h3>
              <button onClick={() => setRejectModal(null)} className="text-gray-400 hover:text-gray-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl p-3 mb-4 bg-red-50 border border-red-100">
              <p className="text-sm font-semibold text-red-800">{rejectModal.creator_name} — {fmtMoney(rejectModal.amount)}</p>
              <p className="text-xs text-red-600 mt-0.5">{rejectModal.bank_name} · {rejectModal.account_number}</p>
            </div>
            <p className="text-sm text-gray-600 mb-3">Provide a reason. The creator will be notified and no funds will be deducted.</p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="e.g. Account details do not match KYC records. Please resubmit with the correct account."
              rows={4}
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-purple-200"
            />
            <div className="flex gap-2 mt-4">
              <button onClick={() => handleReject(rejectModal)} disabled={!rejectReason.trim() || processing === rejectModal.id}
                className="flex-1 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "#dc2626" }}>
                {processing === rejectModal.id ? "Rejecting…" : "Confirm Rejection"}
              </button>
              <button onClick={() => setRejectModal(null)}
                className="flex-1 py-2.5 rounded-full text-sm font-bold border border-gray-200 text-gray-600 hover:bg-gray-50">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-0.5">{label}</p>
      <p className="text-sm text-gray-800 font-medium">{value}</p>
    </div>
  );
}
