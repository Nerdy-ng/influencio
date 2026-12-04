import { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import { adminDb } from "../../lib/adminDb";
import { getAdminToken } from "../../lib/adminAuth";
import { ArrowUpCircle, RotateCcw, Search, CheckCircle, XCircle, Clock, Info, AlertTriangle } from "lucide-react";

const fmtMoney = (n) => `₦${Number(n || 0).toLocaleString()}`;
const fmtDate  = (d) => d ? new Date(d).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" }) : "—";
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\\`]/g, '');

const STATUS_META = {
  pending:   { bg: "#fef3c7", color: "#d97706", label: "Pending",   Icon: Clock },
  completed: { bg: "#dcfce7", color: "#16a34a", label: "Completed", Icon: CheckCircle },
  failed:    { bg: "#fee2e2", color: "#dc2626", label: "Failed",    Icon: XCircle },
};

const FILTERS = [
  { key: "all",       label: "All" },
  { key: "pending",   label: "Pending" },
  { key: "completed", label: "Completed" },
  { key: "failed",    label: "Failed" },
];

// Calls an admin edge function with the admin session; returns { data, error } with the function's error body.
async function adminFn(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body, headers: { "x-admin-token": getAdminToken() } });
  if (!error) return { data, error: null };
  let b = null; try { b = await error.context.json(); } catch { b = null; }
  return { data: b, error: b?.error || error.message || "unknown error" };
}

const CONFIRMED_BY = {
  rubies_webhook: "Rubies (webhook)", rubies_tsq: "Rubies (status check)", rubies_tsq_no_record: "Rubies had no record (failed)",
  submission_declined: "Rubies declined at submission", manual_override: "Manual override (two super admins)",
};
const OVERRIDE_ERRORS = {
  forbidden: "Only super admins can request or decide overrides.", second_approver_required: "A different super admin must approve this override.",
  rubies_reference_required: "A Rubies transaction reference is required.", reason_required: "A reason of at least 10 characters is required.",
  not_pending: "The payout is no longer pending — Rubies has settled it.", override_already_requested: "An override is already awaiting approval.",
};

export default function WithdrawalPanel({ showToast, auditLog }) {
  const [payouts, setPayouts]         = useState([]);
  const [selected, setSelected]       = useState(null);
  const [filter, setFilter]           = useState("all");
  const [search, setSearch]           = useState("");
  const [loading, setLoading]         = useState(true);
  const [busy, setBusy]               = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [overrides, setOverrides]     = useState([]);
  const [ovr, setOvr]                 = useState({ status: "completed", ref: "", reason: "" });
  let role = ""; try { role = (localStorage.getItem("brandiór_admin_role") || "").toLowerCase().trim(); } catch { role = ""; }
  const isSuper = role === "super admin" || role === "superadmin";

  async function load() {
    setLoading(true);
    const { data: rows } = await adminDb
      .from("rubies_transactions")
      .select("*")
      .eq("type", "payout")
      .order("created_at", { ascending: false })
      .limit(100);

    const list = rows || [];
    const ids  = [...new Set(list.map(r => r.user_id).filter(Boolean))];
    let nameMap = {};
    if (ids.length) {
      const { data: profs } = await adminDb
        .from("profiles")
        .select("id, full_name, handle, payout_accounts")
        .in("id", ids);
      (profs || []).forEach(p => { nameMap[p.id] = p; });
    }

    setPayouts(list.map(r => ({
      ...r,
      creatorName: nameMap[r.user_id]?.full_name || nameMap[r.user_id]?.handle || "Creator",
      profile: nameMap[r.user_id] || null,
    })));
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function loadOverrides(txId) {
    const { data } = await adminDb.from("payout_override_requests").select("*").eq("transaction_id", txId).order("created_at", { ascending: false });
    setOverrides(data || []);
  }
  useEffect(() => { setCheckResult(null); setOvr({ status: "completed", ref: "", reason: "" }); if (selected?.id) loadOverrides(selected.id); else setOverrides([]); }, [selected?.id]);

  async function refreshSelected(id) {
    await load();
    const { data } = await adminDb.from("rubies_transactions").select("*").eq("id", id).maybeSingle();
    if (data) setSelected(prev => ({ ...prev, ...data }));
    await loadOverrides(id);
  }

  // "Check with Rubies": records only what Rubies reports (admin-payout-check). Never marks Withdrawn by itself.
  async function handleCheck() {
    if (!selected) return;
    setBusy(true);
    const { data, error } = await adminFn("admin-payout-check", { transaction_id: selected.id });
    setBusy(false);
    if (error && !data?.result) { showToast("Check failed: " + error, "error"); return; }
    const r = data.result;
    const msg = r.outcome === "completed" ? "Rubies confirmed the transfer — payout completed."
      : r.outcome === "failed" ? "Rubies reports the transfer failed — payout marked failed (the creator's earnings stay available)."
      : r.detail === "tsq_no_record_investigate"
        ? "Rubies has no record of this transfer after 30 minutes. It stays pending: a missing record is never assumed to mean failed, so the money cannot be paid twice. Ask Rubies to confirm; if they confirm it failed, two super admins can record that below with the Rubies reference."
      : `Still pending at Rubies (${r.detail}). Checked automatically again later.`;
    setCheckResult({ outcome: r.outcome, msg, conflict: r.conflict, error: r.error });
    auditLog?.("payout_checked_with_rubies", "rubies_transaction", selected.id, selected.creatorName, { outcome: r.outcome, detail: r.detail });
    await refreshSelected(selected.id);
  }

  async function handleRequestOverride() {
    setBusy(true);
    const { error } = await adminFn("admin-payout-override", { action: "request", transaction_id: selected.id, status: ovr.status, rubies_reference: ovr.ref.trim(), reason: ovr.reason.trim() });
    setBusy(false);
    if (error) { showToast(OVERRIDE_ERRORS[error] || ("Override request failed: " + error), "error"); return; }
    showToast("Override requested — a second super admin must approve it.");
    setOvr({ status: "completed", ref: "", reason: "" });
    await loadOverrides(selected.id);
  }

  async function handleDecide(requestId, approve) {
    setBusy(true);
    const { error } = await adminFn("admin-payout-override", { action: approve ? "approve" : "reject", request_id: requestId });
    setBusy(false);
    if (error) { showToast(OVERRIDE_ERRORS[error] || ("Override decision failed: " + error), "error"); return; }
    showToast(approve ? "Override approved and applied." : "Override rejected.");
    await refreshSelected(selected.id);
  }

  const filtered = payouts.filter(r => {
    const t = search.toLowerCase();
    const matchSearch = !t || r.creatorName.toLowerCase().includes(t) || (r.destination || "").toLowerCase().includes(t);
    const matchFilter = filter === "all" || r.status === filter;
    return matchSearch && matchFilter;
  });

  const totalPaid    = payouts.filter(r => r.status === "completed").reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalPending = payouts.filter(r => r.status === "pending").reduce((s, r) => s + Number(r.amount || 0), 0);
  const counts = Object.fromEntries(FILTERS.map(f => [f.key, f.key === "all" ? payouts.length : payouts.filter(r => r.status === f.key).length]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Creator Payout History</h2>
          <p className="text-sm text-gray-500 mt-0.5">Admin-approved withdrawals paid via Rubies · settled only when Rubies confirms</p>
        </div>
        <button onClick={load} disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {/* Info banner */}
      <div className="flex items-start gap-2 bg-indigo-50 border border-indigo-100 rounded-xl p-3">
        <Info className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-indigo-700 leading-relaxed">
          Withdrawals are paid after admin approval (Payout Queue). A payout's status changes only when Rubies confirms it — by webhook, by "Check with Rubies", or by the automatic check of payouts pending longer than 30 minutes.
        </p>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total Paid Out",   value: fmtMoney(totalPaid),         color: "#16a34a" },
          { label: "Pending",          value: fmtMoney(totalPending),       color: "#d97706" },
          { label: "Failed",           value: counts.failed,                color: "#dc2626" },
          { label: "Total Payouts",    value: counts.all,                   color: "#4f46e5" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-3 shadow-sm border border-gray-100">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-0.5">{s.label}</p>
            <p className="text-lg font-black" style={{ color: s.color }}>{loading ? "…" : s.value}</p>
          </div>
        ))}
      </div>

      {/* Filter + Search */}
      <div className="flex gap-1.5 flex-wrap">
        {FILTERS.map(f => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
            style={filter === f.key ? { backgroundColor: "#4f46e5", color: "#fff" } : { backgroundColor: "#f1f5f9", color: "#64748b" }}>
            {f.label} <span className="ml-1 opacity-70">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input type="text" placeholder="Search by creator or bank account…" value={search}
            onChange={e => setSearch(stripInjection(e.target.value))}
            className="w-full pl-9 pr-4 py-2 rounded-lg text-sm border border-gray-200 outline-none focus:border-indigo-400" />
        </div>
      </div>

      {/* List + Detail */}
      <div className="flex gap-4" style={{ minHeight: 420 }}>
        <div className="w-80 flex-shrink-0 space-y-1.5 overflow-y-auto" style={{ maxHeight: 580 }}>
          {loading ? <p className="text-center text-sm text-gray-400 py-10">Loading…</p>
          : filtered.length === 0
            ? <div className="text-center py-12"><ArrowUpCircle className="w-8 h-8 mx-auto mb-2 text-gray-200" /><p className="text-sm text-gray-400">No payouts found</p></div>
            : filtered.map(r => {
              const sm = STATUS_META[r.status] || STATUS_META.pending;
              return (
                <button key={r.id} onClick={() => setSelected(r)}
                  className="w-full text-left p-3 rounded-xl transition-all"
                  style={{ backgroundColor: selected?.id === r.id ? "#eef2ff" : "#fff", border: `1px solid ${selected?.id === r.id ? "#c7d2fe" : "#e2e8f0"}` }}>
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-semibold text-gray-900 truncate">{r.creatorName}</p>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ml-1" style={{ backgroundColor: sm.bg, color: sm.color }}>{sm.label}</span>
                  </div>
                  <p className="text-sm font-black text-indigo-600">{fmtMoney(r.amount)}</p>
                  <p className="text-xs text-gray-400 truncate">{r.destination || "—"}</p>
                  <p className="text-xs text-gray-400">{fmtDate(r.created_at)}</p>
                </button>
              );
            })}
        </div>

        {/* Detail pane */}
        {selected ? (
          <div className="flex-1 rounded-2xl bg-white overflow-hidden flex flex-col" style={{ border: "1px solid #e2e8f0" }}>
            <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-bold text-gray-900">{selected.creatorName}</h3>
                  <p className="text-xs text-gray-400">{fmtDate(selected.created_at)}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-black text-indigo-600">{fmtMoney(selected.amount)}</p>
                  {(() => {
                    const sm = STATUS_META[selected.status] || STATUS_META.pending;
                    return <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: sm.bg, color: sm.color }}>{sm.label}</span>;
                  })()}
                </div>
              </div>
              <div className="flex gap-2 items-center flex-wrap">
                <button onClick={handleCheck} disabled={busy}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 disabled:opacity-50">
                  <RotateCcw className="w-3 h-3" /> {busy ? "Checking…" : "Check with Rubies"}
                </button>
                <span className="text-xs text-gray-400">A payout is marked Withdrawn only when Rubies confirms it.</span>
              </div>
              {checkResult && (
                <p data-testid="check-result" className="mt-2 text-xs font-semibold" style={{ color: checkResult.outcome === "completed" ? "#15803d" : checkResult.outcome === "failed" ? "#b91c1c" : "#92400e" }}>
                  {checkResult.msg}{checkResult.conflict ? " (corrected an earlier manual/legacy status)" : ""}{checkResult.error && checkResult.error !== "conflict_not_applied" ? ` — ${checkResult.error}` : ""}
                  {checkResult.error === "conflict_not_applied" ? " Rubies' answer contradicts an earlier Rubies confirmation — recorded for investigation, nothing changed." : ""}
                </p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Payout Details</p>
                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                  {[
                    ["Destination",    selected.destination || "—"],
                    ["Reference",      selected.reference   || "—"],
                    ["Amount",         fmtMoney(selected.amount)],
                    ["Status",         selected.status],
                    ["Confirmed by",   selected.status === "pending" ? "Awaiting Rubies" : (CONFIRMED_BY[selected.confirmed_by] || "Before Rubies confirmation was required")],
                    ["Last check",     selected.last_recovery_at ? `${fmtDate(selected.last_recovery_at)} · ${selected.last_recovery_outcome || ""}` : "—"],
                    ["Date",           fmtDate(selected.created_at)],
                    ["Note",           selected.note || "—"],
                  ].map(([l, v]) => (
                    <div key={l} className="flex items-start justify-between">
                      <p className="text-xs text-gray-500 flex-shrink-0 w-28">{l}</p>
                      <p className="text-xs font-semibold text-gray-800 text-right break-all">{v}</p>
                    </div>
                  ))}
                </div>
              </div>

              {selected.profile?.payout_accounts && (
                <div>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Creator Bank Account</p>
                  <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                    {(() => {
                      const acct = typeof selected.profile.payout_accounts === "string"
                        ? JSON.parse(selected.profile.payout_accounts)
                        : selected.profile.payout_accounts;
                      const entries = Array.isArray(acct) ? acct[0] : acct;
                      return Object.entries(entries || {}).map(([k, v]) => (
                        <div key={k} className="flex items-start justify-between">
                          <p className="text-xs text-gray-500 flex-shrink-0 w-28 capitalize">{k.replace(/_/g, " ")}</p>
                          <p className="text-xs font-semibold text-gray-800 text-right break-all">{String(v)}</p>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}

              {selected.status === "failed" && (
                <div className="rounded-xl p-4 border" style={{ backgroundColor: "#fff7ed", borderColor: "#fed7aa" }}>
                  <p className="text-xs font-bold text-orange-700 mb-1">Failed Payout</p>
                  <p className="text-xs text-orange-600">Check the Rubies BaaS dashboard for the reference <strong>{selected.reference}</strong> to investigate. The money stays in the creator's Rubies wallet and remains Available; they can request a new withdrawal.</p>
                </div>
              )}

              {selected.status === "pending" && (isSuper || overrides.some(o => o.status === "pending")) && (
                <div className="rounded-xl p-4 border space-y-2" style={{ backgroundColor: "#f8fafc", borderColor: "#e2e8f0" }} data-testid="override-section">
                  <p className="text-xs font-bold text-gray-700">Exceptional manual override (super admins, two-person)</p>
                  <p className="text-xs text-gray-500">Only when Rubies cannot confirm automatically. Requires the Rubies transaction reference as evidence and a reason; a different super admin must approve. A later Rubies confirmation still corrects it.</p>
                  {overrides.filter(o => o.status === "pending").map(o => (
                    <div key={o.id} className="rounded-lg bg-white border border-gray-200 p-2 text-xs text-gray-800">
                      <p><strong>Requested:</strong> mark {o.requested_status} · Rubies ref <span className="font-mono">{o.rubies_reference}</span> · by {o.requested_by}</p>
                      <p className="text-gray-500">{o.reason}</p>
                      {isSuper && (
                        <div className="flex gap-2 mt-1">
                          <button onClick={() => handleDecide(o.id, true)} disabled={busy} className="px-2 py-1 rounded bg-green-600 text-white font-bold disabled:opacity-50">Approve</button>
                          <button onClick={() => handleDecide(o.id, false)} disabled={busy} className="px-2 py-1 rounded bg-gray-100 text-gray-700 font-bold disabled:opacity-50">Reject</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {isSuper && !overrides.some(o => o.status === "pending") && (
                    <div className="space-y-2">
                      <select value={ovr.status} onChange={e => setOvr(v => ({ ...v, status: e.target.value }))} className="w-full px-2 py-1.5 rounded border border-gray-200 text-xs" aria-label="Override outcome">
                        <option value="completed">Rubies shows it completed</option>
                        <option value="failed">Rubies shows it failed</option>
                      </select>
                      <input value={ovr.ref} onChange={e => setOvr(v => ({ ...v, ref: stripInjection(e.target.value) }))} placeholder="Rubies transaction reference (required)"
                        className="w-full px-2 py-1.5 rounded border border-gray-200 text-xs" aria-label="Rubies transaction reference" />
                      <textarea value={ovr.reason} onChange={e => setOvr(v => ({ ...v, reason: stripInjection(e.target.value) }))} placeholder="Reason (required, at least 10 characters)"
                        className="w-full px-2 py-1.5 rounded border border-gray-200 text-xs" rows={2} aria-label="Override reason" />
                      <button onClick={handleRequestOverride} disabled={busy || ovr.ref.trim().length < 6 || ovr.reason.trim().length < 10}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-800 text-white disabled:opacity-40">Request override</button>
                    </div>
                  )}
                </div>
              )}

              {selected.status === "pending" && (
                <div className="rounded-xl p-4 border" style={{ backgroundColor: "#fefce8", borderColor: "#fef08a" }}>
                  <p className="text-xs font-bold text-yellow-700 mb-1">Pending Confirmation</p>
                  <p className="text-xs text-yellow-600">Rubies has accepted the transfer. Funds typically arrive within 1–3 business days. Status will update once confirmed.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 rounded-2xl bg-white flex items-center justify-center" style={{ border: "1px solid #e2e8f0" }}>
            <div className="text-center">
              <ArrowUpCircle className="w-10 h-10 mx-auto mb-2 text-gray-200" />
              <p className="text-sm text-gray-400">Select a payout to view details</p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
