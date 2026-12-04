import { useState, useEffect, useCallback, useRef } from "react";
import { RotateCcw, Search, Users, User, Send, Layers, Wallet, ShieldCheck, LifeBuoy, Star, Gift, Activity } from "lucide-react";
import { adminDb } from "../../lib/adminDb";

// Platform-wide user activity (web + mobile + server), recorded by database triggers
// into public.activity_log. Admin-only: read through admin-db (service role).

export const ACTIVITY_CATEGORIES = {
  signup:   { label: "Sign-ups",      icon: Users,       color: "#7c3aed" },
  profile:  { label: "Profiles",      icon: User,        color: "#0ea5e9" },
  pitch:    { label: "Campaigns & pitches", icon: Send,  color: "#6366f1" },
  offer:    { label: "Offers & bookings",   icon: Layers, color: "#ec4899" },
  collab:   { label: "Collabs & disputes",  icon: Layers, color: "#f97316" },
  money:    { label: "Payments & withdrawals", icon: Wallet, color: "#10b981" },
  kyc:      { label: "Verification",  icon: ShieldCheck, color: "#14b8a6" },
  support:  { label: "Support",       icon: LifeBuoy,    color: "#64748b" },
  review:   { label: "Reviews",       icon: Star,        color: "#eab308" },
  referral: { label: "Referrals",     icon: Gift,        color: "#a855f7" },
};
export const activityMeta = (category) => ACTIVITY_CATEGORIES[category] ?? { label: category, icon: Activity, color: "#7c3aed" };

export function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return `${Math.floor(s / 86400)} days ago`;
}

const PAGE = 100;

export default function UserActivityPanel() {
  const [rows, setRows]         = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState("");
  const [category, setCategory] = useState("all");
  const [search, setSearch]     = useState("");
  const [hasMore, setHasMore]   = useState(false);
  const reqId = useRef(0);

  const load = useCallback(async (append = false, before = null) => {
    const id = ++reqId.current;
    setLoading(true); setError("");
    const chain = adminDb.from("activity_log")
      .select("id, created_at, actor_name, actor_role, event, category, summary")
      .order("created_at", { ascending: false })
      .limit(PAGE);
    const q1 = category === "all" ? chain : chain.eq("category", category);
    const q2 = search.trim() ? q1.ilike("summary", `%${search.trim()}%`) : q1;
    const q  = before ? q2.lt("created_at", before) : q2;
    const { data, error: err } = await q;
    if (id !== reqId.current) return;            // a newer request superseded this one
    if (err) { setError("Could not load activity. Please refresh."); setLoading(false); return; }
    setRows(prev => append ? [...prev, ...(data || [])] : (data || []));
    setHasMore((data || []).length === PAGE);
    setLoading(false);
  }, [category, search]);

  // Reload on filter change (search debounced), and refresh the first page every 30s.
  useEffect(() => {
    const t = setTimeout(() => load(false), search ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, search]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") load(false); }, 30000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-lg font-black text-gray-900">User Activity</p>
        <p className="text-sm text-gray-500">Everything creators and brands do on the website and mobile app. Updates every 30 seconds.</p>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or activity…"
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl outline-none" />
        </div>
        <select value={category} onChange={e => setCategory(e.target.value)}
          className="text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none bg-white">
          <option value="all">All activity</option>
          {Object.entries(ACTIVITY_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button onClick={() => load(false)} disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors disabled:opacity-50">
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {error ? (
          <div className="py-16 text-center text-sm text-red-500">{error}</div>
        ) : loading && rows.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-400">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-400">No activity found.</div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {rows.map(r => {
              const meta = activityMeta(r.category);
              const Icon = meta.icon;
              return (
                <li key={r.id} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50/50">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: meta.color + "18" }}>
                    <Icon className="w-4 h-4" style={{ color: meta.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800 break-words">{r.summary}</p>
                    <p className="text-xs text-gray-400">
                      {meta.label}{r.actor_role ? ` · ${r.actor_role}` : ""} · {new Date(r.created_at).toLocaleString("en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                  <span className="text-xs text-gray-400 whitespace-nowrap">{timeAgo(r.created_at)}</span>
                </li>
              );
            })}
          </ul>
        )}
        {hasMore && !error && (
          <div className="p-3 text-center border-t border-gray-100">
            <button onClick={() => load(true, rows[rows.length - 1]?.created_at)} disabled={loading}
              className="text-sm font-semibold text-indigo-600 hover:underline disabled:opacity-50">
              {loading ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
