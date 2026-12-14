import { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import { adminDb } from "../../lib/adminDb";
import { getAdminToken } from "../../lib/adminAuth";
import { Scale, RotateCcw, Search, FileText, Download, CheckCircle, XCircle, RefreshCw, Sparkles, MessageSquare, AlertCircle } from "lucide-react";

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\\`]/g, '');
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtDateTime = (d) => d ? new Date(d).toLocaleString("en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const fmtMoney = (n) => `₦${Number(n || 0).toLocaleString()}`;
// " (₦x to wallet, ₦y owed to card)" for a settlement reply.
const refundWhere = (d) => {
  const parts = [];
  if (Number(d?.to_wallet) > 0) parts.push(`${fmtMoney(d.to_wallet)} to wallet`);
  if (Number(d?.to_card) > 0) parts.push(`${fmtMoney(d.to_card)} owed to card`);
  return parts.length ? ` (${parts.join(", ")})` : "";
};

const STATUS_COLOR = {
  open:       { bg: "#fee2e2", color: "#dc2626" },
  reviewing:  { bg: "#fef3c7", color: "#d97706" },
  resolved:   { bg: "#dcfce7", color: "#16a34a" },
  closed:     { bg: "#f1f5f9", color: "#64748b" },
  escalated:  { bg: "#ede9fe", color: "#7c3aed" },
};

const FILTERS = [
  { key: "all",      label: "All" },
  { key: "open",     label: "Open" },
  { key: "reviewing",label: "Reviewing" },
  { key: "resolved", label: "Resolved" },
  { key: "closed",   label: "Closed" },
];

const isTerminal = (s) => s === "resolved" || s === "closed";

const DETAIL_TABS = ["overview", "statements", "timeline", "evidence", "messages", "payment"];

export default function DisputeCenterPanel({ showToast, auditLog }) {
  const [disputes, setDisputes]   = useState([]);
  const [selected, setSelected]   = useState(null);
  const [filter, setFilter]       = useState("all");
  const [search, setSearch]       = useState("");
  const [tab, setTab]             = useState("overview");
  const [loading, setLoading]     = useState(true);
  const [busy, setBusy]           = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [resolution, setResolution] = useState({ type: "", note: "" });
  const [splitPct, setSplitPct]   = useState(50);
  const [messages, setMessages]   = useState([]);
  const [refundLegs, setRefundLegs] = useState([]);
  const [providerRef, setProviderRef] = useState("");

  async function load() {
    setLoading(true);
    const { data: rows } = await adminDb.from("disputes").select("*").order("created_at", { ascending: false });
    const list = rows || [];

    const userIds = [...new Set(list.flatMap(d => [d.brand_id, d.creator_id]).filter(Boolean))];
    let nameMap = {};
    if (userIds.length) {
      const { data: profs } = await adminDb.from("profiles").select("id, full_name, company_name, handle").in("id", userIds);
      (profs || []).forEach(p => { nameMap[p.id] = p.company_name || p.full_name || p.handle || "User"; });
    }

    const collabIds = [...new Set(list.map(d => d.collab_id).filter(Boolean))];
    let collabMap = {};
    if (collabIds.length) {
      const { data: collabs } = await adminDb.from("collabs").select("id, total_amount, creator_payout, platform_fee, payment_status").in("id", collabIds);
      (collabs || []).forEach(c => { collabMap[c.id] = c; });
    }

    setDisputes(list.map(d => {
      const c = collabMap[d.collab_id] || {};
      return {
        ...d,
        brandName:      nameMap[d.brand_id]   || "Brand",
        creatorName:    nameMap[d.creator_id] || "Creator",
        total_amount:   c.total_amount   ?? d.amount ?? 0,
        creator_payout: c.creator_payout ?? 0,
        platform_fee:   c.platform_fee   ?? 0,
        payment_status: c.payment_status ?? d.payment_status ?? "—",
      };
    }));
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  // The brand's refund by original source: BRD-DSP-B-<id> (Brandior wallet) and BRD-DSP-BC-<id> (owed back to the
  // card / account used at the Rubies checkout until an admin records the refund).
  useEffect(() => {
    setRefundLegs([]); setProviderRef("");
    if (!selected) return;
    adminDb.from("rubies_transactions")
      .select("reference, amount, status, destination, contract_reference, confirmed_by, confirmed_at")
      .in("reference", [`BRD-DSP-B-${selected.id}`, `BRD-DSP-BC-${selected.id}`])
      .then(({ data }) => setRefundLegs(data || []));
  }, [selected?.id, selected?.status]);

  useEffect(() => {
    if (!selected || tab !== "messages") return;
    adminDb.from("messages").select("*").eq("collab_id", selected.collab_id || "").order("created_at").then(({ data }) => setMessages(data || []));
  }, [selected?.id, tab]);

  const filtered = disputes.filter(d => {
    const t = search.toLowerCase();
    const matchSearch = !t
      || d.brandName.toLowerCase().includes(t)
      || d.creatorName.toLowerCase().includes(t)
      || (d.reason || "").toLowerCase().includes(t)
      || (d.dispute_reference || "").toLowerCase().includes(t);
    const matchFilter = filter === "all" || d.status === filter;
    return matchSearch && matchFilter;
  });

  const counts = Object.fromEntries(FILTERS.map(f => [f.key, f.key === "all" ? disputes.length : disputes.filter(d => d.status === f.key).length]));

  async function callResolve(action, extra = {}) {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-dispute-resolve", {
        body: { dispute_id: selected.id, action, note: resolution.note, ...extra },
        headers: { "x-admin-token": getAdminToken() },
      });
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? "Resolution failed");
      auditLog?.(`dispute_${action}`, "dispute", selected.id, `${selected.brandName} vs ${selected.creatorName}`, extra);
      const toasts = {
        release: `Released ${fmtMoney(data.payout)} to creator`,
        refund:  `Refunded ${fmtMoney(data.refunded)} to brand${refundWhere(data)}`,
        split:   `Split: ${fmtMoney(data.brand_share)} to brand${refundWhere(data)}, ${fmtMoney(data.creator_share)} to creator`,
        card_refund_sent: data.already_recorded ? "Card refund was already recorded" : `Card refund of ${fmtMoney(data.amount)} recorded`,
        close:   "Dispute closed",
      };
      showToast(toasts[action] || `Dispute ${action}`);
      await load();
      setSelected(null);
    } catch (e) {
      showToast(`Error: ${e.message}`);
    }
    setBusy(false);
  }

  const handleRefund  = () => callResolve("refund");
  const handleRelease = () => callResolve("release");
  const handleSplit   = () => callResolve("split", { split_pct: splitPct });
  const handleClose   = () => callResolve("close");
  const handleCardRefundSent = () => {
    const ref = providerRef.trim();
    if (!ref) { showToast("Enter the refund reference from Rubies first"); return; }
    callResolve("card_refund_sent", { provider_reference: ref });
  };

  async function requestAiAnalysis() {
    if (!selected || aiLoading) return;
    setAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("analyze-dispute", {
        body: { dispute_id: selected.id, force: true },
      });
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? "Analysis failed");
      // Update selected in-place with returned AI fields; load() refreshes the list
      setSelected(prev => prev ? {
        ...prev,
        ai_summary:        data.ai_summary,
        ai_recommendation: data.ai_recommendation,
        ai_analyzed_at:    data.ai_analyzed_at,
      } : null);
      await load();
    } catch (e) {
      showToast?.(`AI analysis error: ${e.message}`);
    }
    setAiLoading(false);
  }

  function exportDispute() {
    if (!selected) return;
    const csv = [
      ["Field", "Value"],
      ["Reference",  selected.dispute_reference || selected.id],
      ["ID",         selected.id],
      ["Status",     selected.status],
      ["Brand",      selected.brandName],
      ["Creator",    selected.creatorName],
      ["Reason",     selected.reason],
      ["Amount",     fmtMoney(selected.amount)],
      ["Created",    fmtDate(selected.created_at)],
      ["Resolved",   fmtDate(selected.resolved_at)],
      ["Resolution", selected.resolution_type || "—"],
      ["Note",       selected.resolution_note || "—"],
    ].map(r => r.join(",")).join("\n");
    const a = document.createElement("a");
    a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
    a.download = `dispute_${selected.dispute_reference || selected.id}.csv`;
    a.click();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Dispute Center</h2>
          <p className="text-sm text-gray-500 mt-0.5">{disputes.filter(d => d.status === "open").length} open · {disputes.length} total</p>
        </div>
        <button onClick={load} disabled={loading} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {FILTERS.map(f => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
            style={filter === f.key ? { backgroundColor: "#4f46e5", color: "#fff" } : { backgroundColor: "#f1f5f9", color: "#64748b" }}>
            {f.label} <span className="ml-1 text-xs opacity-70">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input type="text" placeholder="Search by brand, creator, reason or BD###…" value={search}
            onChange={e => setSearch(stripInjection(e.target.value))}
            className="w-full pl-9 pr-4 py-2 rounded-lg text-sm border border-gray-200 outline-none focus:border-indigo-400" />
        </div>
      </div>

      <div className="flex gap-4" style={{ minHeight: 520 }}>
        {/* List */}
        <div className="w-80 flex-shrink-0 space-y-2 overflow-y-auto" style={{ maxHeight: 680 }}>
          {loading ? <p className="text-center text-sm text-gray-400 py-10">Loading…</p>
          : filtered.length === 0 ? <div className="text-center py-16"><Scale className="w-10 h-10 mx-auto mb-2 text-gray-200" /><p className="text-sm text-gray-400">No disputes</p></div>
          : filtered.map(d => {
            const sc = STATUS_COLOR[d.status] || { bg: "#f1f5f9", color: "#64748b" };
            return (
              <button key={d.id} onClick={() => { setSelected(d); setTab("overview"); }}
                className="w-full text-left p-4 rounded-xl transition-all"
                style={{ backgroundColor: selected?.id === d.id ? "#eef2ff" : "#fff", border: `1px solid ${selected?.id === d.id ? "#c7d2fe" : "#e2e8f0"}` }}>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="min-w-0">
                    {d.dispute_reference && <p className="text-xs font-bold text-indigo-500 mb-0.5">{d.dispute_reference}</p>}
                    <p className="text-sm font-semibold text-gray-900 truncate">{d.brandName} vs {d.creatorName}</p>
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 capitalize" style={sc}>{d.status}</span>
                </div>
                <p className="text-xs text-gray-500 truncate mb-1">{d.reason || "No reason stated"}</p>
                <p className="text-xs text-gray-400">{fmtMoney(d.total_amount)} · {fmtDate(d.created_at)}</p>
              </button>
            );
          })}
        </div>

        {/* Detail */}
        {selected ? (
          <div className="flex-1 rounded-2xl bg-white overflow-hidden flex flex-col" style={{ border: "1px solid #e2e8f0", maxHeight: 680 }}>
            {/* Header */}
            <div className="px-6 pt-5 pb-0 border-b border-gray-100 flex-shrink-0">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  {selected.dispute_reference && (
                    <p className="text-xs font-bold text-indigo-500 mb-0.5 uppercase tracking-wide">{selected.dispute_reference}</p>
                  )}
                  <h3 className="text-lg font-bold text-gray-900">{selected.brandName} vs {selected.creatorName}</h3>
                  <p className="text-sm text-gray-500">{selected.reason || "No reason stated"}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full capitalize" style={STATUS_COLOR[selected.status] || { bg: "#f1f5f9", color: "#64748b" }}>{selected.status}</span>
                  <button onClick={exportDispute} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="Export CSV"><Download className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="flex gap-1 mb-0 pb-3 overflow-x-auto">
                {DETAIL_TABS.map(t => (
                  <button key={t} onClick={() => setTab(t)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all"
                    style={tab === t ? { backgroundColor: "#eef2ff", color: "#4f46e5" } : { color: "#94a3b8" }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Tab body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {tab === "overview" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      ["Ref",       selected.dispute_reference || "—"],
                      ["Raised by", selected.raised_by || "User"],
                      ["Brand",     selected.brandName],
                      ["Creator",   selected.creatorName],
                      ["Amount",    fmtMoney(selected.total_amount)],
                      ["Opened",    fmtDate(selected.created_at)],
                      ["Resolved",  fmtDate(selected.resolved_at)],
                      ["Status",    selected.status],
                    ].map(([l, v]) => (
                      <div key={l} className="bg-gray-50 rounded-xl p-3">
                        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-0.5">{l}</p>
                        <p className="text-sm font-semibold text-gray-800">{v}</p>
                      </div>
                    ))}
                  </div>

                  {/* AI-Assisted Analysis */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">AI-Assisted Analysis</p>
                      </div>
                      {!isTerminal(selected.status) && (
                        <button onClick={requestAiAnalysis} disabled={aiLoading}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-600 disabled:opacity-50">
                          <RefreshCw className={`w-3 h-3 ${aiLoading ? "animate-spin" : ""}`} />
                          {aiLoading ? "Analyzing…" : selected.ai_analyzed_at ? "Re-analyze" : "Analyze"}
                        </button>
                      )}
                    </div>
                    {aiLoading ? (
                      <div className="bg-indigo-50 rounded-xl p-4 text-sm text-indigo-400 text-center">Running AI analysis…</div>
                    ) : selected.ai_summary ? (
                      <div className="space-y-2">
                        <div className="bg-indigo-50 rounded-xl p-4">
                          <p className="text-xs font-bold text-indigo-400 uppercase tracking-wide mb-1">Summary</p>
                          <p className="text-sm text-indigo-900">{selected.ai_summary}</p>
                        </div>
                        {selected.ai_recommendation && (
                          <div className="bg-amber-50 rounded-xl p-4 border border-amber-100">
                            <div className="flex items-center gap-1.5 mb-1">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                              <p className="text-xs font-bold text-amber-500 uppercase tracking-wide">AI Recommendation — Advisory Only</p>
                            </div>
                            <p className="text-sm text-amber-900">{selected.ai_recommendation}</p>
                            <p className="text-xs text-amber-500 mt-2">This is a suggestion. The admin is the sole decision-maker.</p>
                          </div>
                        )}
                        <p className="text-xs text-gray-400 text-right">Analyzed {fmtDateTime(selected.ai_analyzed_at)}</p>
                      </div>
                    ) : (
                      <div className="bg-gray-50 rounded-xl p-4 text-sm text-gray-400">
                        No AI analysis yet. Click "Analyze" after both party statements have been submitted.
                      </div>
                    )}
                  </div>

                  {/* Resolution actions */}
                  {!isTerminal(selected.status) && (
                    <div>
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Resolve Dispute</p>
                      <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                        <textarea rows={2} value={resolution.note} onChange={e => setResolution(r => ({ ...r, note: stripInjection(e.target.value) }))}
                          placeholder="Resolution note (optional)…"
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm outline-none focus:border-indigo-400 resize-none bg-white" />
                        <div className="flex gap-2 flex-wrap">
                          <button onClick={handleRefund} disabled={busy} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 disabled:opacity-50">
                            <CheckCircle className="w-3 h-3 inline mr-1" />Refund Brand (original payment)
                          </button>
                          <button onClick={handleRelease} disabled={busy} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-green-50 text-green-700 disabled:opacity-50">
                            <CheckCircle className="w-3 h-3 inline mr-1" />Release to Creator
                          </button>
                          <div className="flex items-center gap-2">
                            <button onClick={handleSplit} disabled={busy} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-50 text-purple-700 disabled:opacity-50">
                              Split
                            </button>
                            <div className="flex items-center gap-1.5">
                              <input type="range" min="0" max="100" value={splitPct} onChange={e => setSplitPct(Number(e.target.value))} className="w-24 h-1.5 accent-purple-600" />
                              <span className="text-xs font-semibold text-purple-600 w-20">{splitPct}% / {100 - splitPct}%</span>
                            </div>
                          </div>
                          <button onClick={handleClose} disabled={busy}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 text-gray-600 disabled:opacity-50">
                            <XCircle className="w-3 h-3 inline mr-1" />Close No Action
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  {(selected.resolution_type || selected.resolution_note) && (
                    <div className="bg-green-50 rounded-xl p-4">
                      <p className="text-xs font-bold text-green-700 mb-1 uppercase tracking-wide">Resolution</p>
                      <p className="text-sm text-green-800 capitalize">{selected.resolution_type} {selected.split_brand_pct ? `(${selected.split_brand_pct}% / ${100 - selected.split_brand_pct}%)` : ""}</p>
                      {selected.resolution_note && <p className="text-xs text-green-700 mt-1">{selected.resolution_note}</p>}
                    </div>
                  )}
                </>
              )}

              {tab === "statements" && (
                <div className="space-y-4">
                  {/* Brand statement */}
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Brand Statement</p>
                    </div>
                    {selected.brand_statement ? (
                      <div className="bg-blue-50 rounded-xl p-4">
                        <p className="text-sm text-blue-900 whitespace-pre-wrap">{selected.brand_statement}</p>
                      </div>
                    ) : (
                      <div className="bg-gray-50 rounded-xl p-4">
                        <p className="text-sm text-gray-400">Not submitted yet</p>
                      </div>
                    )}
                  </div>

                  {/* Creator statement */}
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <MessageSquare className="w-3.5 h-3.5 text-purple-400" />
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Creator Statement</p>
                    </div>
                    {selected.creator_statement ? (
                      <div className="bg-purple-50 rounded-xl p-4">
                        <p className="text-sm text-purple-900 whitespace-pre-wrap">{selected.creator_statement}</p>
                      </div>
                    ) : (
                      <div className="bg-gray-50 rounded-xl p-4">
                        <p className="text-sm text-gray-400">Not submitted yet</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === "timeline" && (
                <div className="space-y-3">
                  {[
                    { label: "Dispute opened", date: selected.created_at, icon: "⚠️" },
                    { label: "Under review", date: selected.reviewing_at, icon: "🔍" },
                    { label: "Resolved", date: selected.resolved_at, icon: "✅" },
                  ].filter(e => e.date).map((e, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50">
                      <span className="text-lg">{e.icon}</span>
                      <div>
                        <p className="text-sm font-semibold text-gray-800">{e.label}</p>
                        <p className="text-xs text-gray-400">{fmtDate(e.date)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {tab === "evidence" && (
                <div className="space-y-2">
                  {Array.isArray(selected.evidence) && selected.evidence.length > 0
                    ? selected.evidence.map((f, i) => (
                        <a key={i} href={f.url} target="_blank" rel="noreferrer"
                          className="flex items-center justify-between p-3 rounded-xl border border-gray-100 hover:bg-gray-50 text-sm">
                          <span className="text-gray-700 truncate">{f.name || f.url}</span>
                          <span className="text-gray-400 text-xs ml-2">{f.uploaded_by}</span>
                        </a>
                      ))
                    : <p className="text-sm text-gray-300 text-center py-12">No evidence files</p>}
                </div>
              )}

              {tab === "messages" && (
                <div className="space-y-2">
                  {messages.length === 0
                    ? <p className="text-sm text-gray-300 text-center py-12">No conversation messages</p>
                    : messages.map(m => (
                        <div key={m.id} className="p-3 rounded-xl border border-gray-100">
                          <div className="flex justify-between mb-1">
                            <span className="text-xs font-semibold text-gray-600">{m.sender_name || m.sender_id?.slice(0, 8)}</span>
                            <span className="text-xs text-gray-400">{fmtDate(m.created_at)}</span>
                          </div>
                          <p className="text-sm text-gray-700">{m.content || m.text || "—"}</p>
                        </div>
                      ))}
                </div>
              )}

              {tab === "payment" && (
                <div className="space-y-3">
                  {[
                    ["Total Amount",    fmtMoney(selected.total_amount)],
                    ["Platform Fee",   fmtMoney(selected.platform_fee)],
                    ["Creator Payout", fmtMoney(selected.creator_payout)],
                    ["Payment Status", selected.payment_status || "—"],
                    ["Resolution",     selected.resolution_type || "Pending"],
                  ].map(([l, v]) => (
                    <div key={l} className="bg-gray-50 rounded-xl p-3 flex items-center justify-between">
                      <p className="text-sm text-gray-500">{l}</p>
                      <p className="text-sm font-semibold text-gray-800">{v}</p>
                    </div>
                  ))}
                  {refundLegs.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 mt-2">Brand refund (to original payment)</p>
                      <div className="space-y-2">
                        {refundLegs.map(l => {
                          const toCard = String(l.destination || "").startsWith("card:");
                          const owedToCard = toCard && l.status === "pending_manual";
                          return (
                            <div key={l.reference} className="bg-gray-50 rounded-xl p-3 space-y-1">
                              <div className="flex items-center justify-between">
                                <p className="text-sm text-gray-600">{toCard ? "Card / account used at checkout" : "Brandior wallet"}</p>
                                <p className="text-sm font-semibold text-gray-800">{fmtMoney(l.amount)}</p>
                              </div>
                              <p className="text-xs text-gray-400">
                                {toCard
                                  ? (owedToCard ? "Owed — refund it through Rubies, then record it below." : l.status === "completed" ? `Refunded · ref ${l.contract_reference} · ${fmtDateTime(l.confirmed_at)}` : `Status: ${l.status}`)
                                  : (l.status === "completed" ? `Credited · ${fmtDateTime(l.confirmed_at)}` : `Status: ${l.status}`)}
                              </p>
                              {toCard && <p className="text-xs text-gray-400 break-all">Checkout reference: {String(l.destination).slice(5) || "—"}</p>}
                              {owedToCard && (
                                <div className="flex gap-2 pt-1">
                                  <input value={providerRef} onChange={e => setProviderRef(stripInjection(e.target.value))} maxLength={100}
                                    placeholder="Rubies refund reference"
                                    className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 text-xs outline-none focus:border-indigo-400 bg-white" />
                                  <button onClick={handleCardRefundSent} disabled={busy}
                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 disabled:opacity-50">
                                    Mark refund sent
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 rounded-2xl bg-white flex items-center justify-center" style={{ border: "1px solid #e2e8f0" }}>
            <div className="text-center"><Scale className="w-10 h-10 mx-auto mb-2 text-gray-200" /><p className="text-sm text-gray-400">Select a dispute</p></div>
          </div>
        )}
      </div>
    </div>
  );
}
