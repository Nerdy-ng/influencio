import { useState, useEffect } from "react";
import { adminDb } from "../../lib/adminDb";
import {
  RotateCcw, RefreshCw, Loader2, Search, ChevronDown, ChevronUp,
  Check, X, AlertTriangle, Clock, User, DollarSign, FileText,
  ArrowRight, CheckCircle, XCircle, Eye, UserCheck, Inbox,
} from "lucide-react";

const STATUS_CONFIG = {
  pending:      { label: "Pending",      color: "#d97706", bg: "#fef3c7", Icon: Clock       },
  under_review: { label: "Under Review", color: "#0891b2", bg: "#cffafe", Icon: Eye         },
  approved:     { label: "Approved",     color: "#059669", bg: "#d1fae5", Icon: CheckCircle  },
  rejected:     { label: "Rejected",     color: "#dc2626", bg: "#fee2e2", Icon: XCircle      },
};

const fmtDate = (d) => d
  ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "—";

const fmtNaira = (n) => `₦${Number(n || 0).toLocaleString()}`;

// View-only: refunds are handled in Collabs → Disputes.
export default function RefundWorkflowPanel() {
  const [refunds, setRefunds]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch]           = useState("");
  const [selected, setSelected]       = useState(null);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data } = await adminDb
      .from("refund_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    setRefunds(data || []);
    setLoading(false);
  }

  const counts = {
    all:          refunds.length,
    pending:      refunds.filter(r => r.status === "pending").length,
    under_review: refunds.filter(r => r.status === "under_review").length,
    approved:     refunds.filter(r => r.status === "approved").length,
    rejected:     refunds.filter(r => r.status === "rejected").length,
  };

  const totalApproved = refunds
    .filter(r => r.status === "approved")
    .reduce((s, r) => s + Number(r.amount || 0), 0);

  const filtered = refunds.filter(r =>
    (statusFilter === "all" || r.status === statusFilter) &&
    (!search ||
      r.requester_name?.toLowerCase().includes(search.toLowerCase()) ||
      r.requester_email?.toLowerCase().includes(search.toLowerCase()) ||
      r.reason?.toLowerCase().includes(search.toLowerCase()) ||
      r.transaction_ref?.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Refund Workflow</h2>
          <p className="text-sm text-gray-500 mt-0.5">View-only. Refunds are handled in Collabs → Disputes.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
            <RefreshCw className="w-4 h-4 text-gray-400" />
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Pending",      value: counts.pending,      color: "#d97706" },
          { label: "Under Review", value: counts.under_review, color: "#0891b2" },
          { label: "Approved",     value: counts.approved,     color: "#059669" },
          { label: "Total Refunded", value: fmtNaira(totalApproved), color: "#7c3aed", raw: true },
        ].map(s => (
          <div key={s.label} className="rounded-2xl border bg-white p-4" style={{ borderColor: "#e5e7eb" }}>
            <p className={`font-black text-gray-900 ${s.raw ? "text-lg" : "text-2xl"}`} style={{ color: s.color }}>{s.value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        {[
          { key: "all",          label: "All" },
          { key: "pending",      label: "Pending" },
          { key: "under_review", label: "Under Review" },
          { key: "approved",     label: "Approved" },
          { key: "rejected",     label: "Rejected" },
        ].map(f => (
          <button key={f.key} onClick={() => setStatusFilter(f.key)}
            className="px-4 py-2 rounded-full text-sm font-bold transition-all"
            style={{
              backgroundColor: statusFilter === f.key ? "#7c3aed" : "white",
              color:           statusFilter === f.key ? "white"    : "#6b7280",
              border:          `1px solid ${statusFilter === f.key ? "#7c3aed" : "#e5e7eb"}`,
            }}>
            {f.label}{counts[f.key] > 0 ? ` (${counts[f.key]})` : ""}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name, email, reason, or reference…"
          className="w-full border border-gray-200 rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2" />
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-gray-400 rounded-2xl border" style={{ borderColor: "#e5e7eb" }}>
          <Inbox className="w-10 h-10 mb-3 opacity-25" />
          <p className="font-semibold">No refund requests</p>
          <p className="text-xs mt-1 text-gray-300">
            {statusFilter !== "all" ? "Try switching the filter" : "Refunds are handled in Collabs → Disputes"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(r => {
            const cfg    = STATUS_CONFIG[r.status] || STATUS_CONFIG.pending;
            const isOpen = selected?.id === r.id;

            return (
              <div key={r.id} className="rounded-2xl border bg-white overflow-hidden"
                style={{ borderColor: cfg.color + "30" }}>
                {/* Row */}
                <button onClick={() => setSelected(isOpen ? null : r)}
                  className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-gray-50 transition-colors flex-wrap">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: cfg.bg }}>
                    <cfg.Icon className="w-4 h-4" style={{ color: cfg.color }} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-gray-900">{r.requester_name || "Unknown user"}</p>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: cfg.bg, color: cfg.color }}>{cfg.label}</span>
                      <span className="text-xs font-bold text-gray-900">{fmtNaira(r.amount)}</span>
                    </div>
                    <div className="flex flex-wrap gap-3 mt-0.5 text-xs text-gray-400">
                      <span>{r.reason}</span>
                      {r.transaction_ref && <span>Ref: {r.transaction_ref}</span>}
                      {r.assigned_to && <span>→ {r.assigned_to}</span>}
                      <span>{fmtDate(r.created_at)}</span>
                    </div>
                  </div>

                  {isOpen ? <ChevronUp className="w-4 h-4 text-gray-400 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />}
                </button>

                {/* Detail / action panel */}
                {isOpen && (
                  <div className="border-t px-5 py-4 space-y-4" style={{ borderColor: "#f3f4f6" }}>
                    {/* Details grid */}
                    <div className="grid sm:grid-cols-2 gap-3 text-sm">
                      {[
                        { label: "Requester",       value: r.requester_name },
                        { label: "Email",            value: r.requester_email || "—" },
                        { label: "Amount",           value: fmtNaira(r.amount) },
                        { label: "Reason",           value: r.reason },
                        { label: "Transaction ref",  value: r.transaction_ref || "—" },
                        { label: "Logged by",        value: r.logged_by || "—" },
                        { label: "Assigned to",      value: r.assigned_to || "Unassigned" },
                        { label: "Resolved by",      value: r.resolved_by || "—" },
                        { label: "Resolved at",      value: fmtDate(r.resolved_at) },
                        { label: "Status",           value: cfg.label },
                      ].map(d => (
                        <div key={d.label} className="rounded-xl p-3" style={{ backgroundColor: "#fafafa" }}>
                          <p className="text-xs font-bold text-gray-400">{d.label}</p>
                          <p className="text-sm text-gray-800 mt-0.5">{d.value}</p>
                        </div>
                      ))}
                    </div>

                    {r.description && (
                      <div className="rounded-xl p-3" style={{ backgroundColor: "#fafafa" }}>
                        <p className="text-xs font-bold text-gray-400 mb-1">Description</p>
                        <p className="text-sm text-gray-700">{r.description}</p>
                      </div>
                    )}

                    {r.resolution_note && (
                      <div className="rounded-xl p-3" style={{ backgroundColor: r.status === "approved" ? "#d1fae5" : "#fee2e2" }}>
                        <p className="text-xs font-bold mb-1" style={{ color: r.status === "approved" ? "#059669" : "#dc2626" }}>Resolution note</p>
                        <p className="text-sm text-gray-700">{r.resolution_note}</p>
                      </div>
                    )}

                    {(r.status === "approved" || r.status === "rejected") && (
                      <div className="flex items-center gap-2 text-sm text-gray-400">
                        <cfg.Icon className="w-4 h-4" style={{ color: cfg.color }} />
                        <span style={{ color: cfg.color }}>
                          {r.status === "approved" ? "Approved" : "Rejected"}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
