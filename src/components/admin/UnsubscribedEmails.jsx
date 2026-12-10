// Email Notifications → Unsubscribed: the "do not email" list (table email_unsubscribes, migration
// 20261206000400). Addresses here get no announcements, newsletters or reminders; account and payment
// email still sends. Nothing is deleted: "Resubscribe" flips the row back and keeps the history.
import { useEffect, useState } from "react";
import { adminDb } from "../../lib/adminDb";
import { UserX, Plus } from "lucide-react";

const SOURCE = { link: "Email link", one_click: "Gmail/Yahoo button", admin: "Added by admin" };
const fmt = d => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function UnsubscribedEmails({ showToast, auditLog }) {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [search, setSearch]   = useState("");
  const [email, setEmail]     = useState("");
  const [note, setNote]       = useState("");
  const [busy, setBusy]       = useState(false);

  async function load() {
    setLoading(true);
    const { data, error } = await adminDb.from("email_unsubscribes")
      .select("email, unsubscribed, source, note, updated_at, updated_by").order("updated_at", { ascending: false }).limit(1000);
    setMissing(!!error);
    setRows(data || []);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function setStatus(address, unsubscribed, extra = {}) {
    setBusy(true);
    const { error } = await adminDb.from("email_unsubscribes").upsert({
      email: address, unsubscribed, source: "admin", updated_by: "admin", updated_at: new Date().toISOString(), ...extra,
    }, { onConflict: "email" });
    setBusy(false);
    if (error) { showToast?.("Couldn't save — please try again", "error"); return false; }
    auditLog?.(unsubscribed ? "email_unsubscribe" : "email_resubscribe", "email_unsubscribes", null, address);
    showToast?.(unsubscribed ? `${address} unsubscribed` : `${address} will get updates again`);
    load();
    return true;
  }

  async function add(e) {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { showToast?.("Enter a valid email address", "error"); return; }
    if (await setStatus(address, true, note.trim() ? { note: note.trim().slice(0, 300) } : {})) { setEmail(""); setNote(""); }
  }

  const q = search.trim().toLowerCase();
  const shown = rows.filter(r => !q || r.email.includes(q));
  const count = rows.filter(r => r.unsubscribed).length;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Unsubscribed</h3>
        <p className="text-xs text-gray-500 mt-1">
          These addresses get no announcements, newsletters or reminders. Emails about their account, collabs and payments still send.
        </p>
      </div>

      {missing ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
          The unsubscribe list isn't switched on yet — it's waiting for a database update (migration 20261206000400).
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <form onSubmit={add} className="flex flex-wrap gap-2 p-4 border-b border-gray-100">
            <input value={email} onChange={e => setEmail(e.target.value)} placeholder="email@example.com"
              className="flex-1 min-w-[180px] px-3 py-2 text-sm border border-gray-200 rounded-lg" />
            <input value={note} onChange={e => setNote(e.target.value)} placeholder="Note (optional)"
              className="flex-1 min-w-[140px] px-3 py-2 text-sm border border-gray-200 rounded-lg" />
            <button disabled={busy || !email.trim()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 text-white text-sm font-semibold disabled:opacity-50">
              <Plus size={14} /> Unsubscribe
            </button>
          </form>

          <div className="flex items-center gap-3 px-4 py-2.5 bg-gray-50 border-b border-gray-100">
            <UserX size={14} className="text-gray-400" />
            <span className="text-xs text-gray-600"><span className="font-bold text-gray-900">{count}</span> unsubscribed</span>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"
              className="ml-auto w-40 px-2.5 py-1 text-xs border border-gray-200 rounded-lg bg-white" />
          </div>

          {loading ? (
            <div className="text-center py-8 text-gray-400 text-sm">Loading…</div>
          ) : shown.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-sm">{q ? "No matches" : "Nobody has unsubscribed"}</div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
              {shown.map(r => (
                <div key={r.email} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-gray-900 truncate">{r.email}</div>
                    <div className="text-xs text-gray-500 truncate">
                      {SOURCE[r.source] || r.source} · {fmt(r.updated_at)}{r.note ? ` · ${r.note}` : ""}
                    </div>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                    r.unsubscribed ? "bg-red-50 text-red-600 border border-red-200" : "bg-green-50 text-green-700 border border-green-200"}`}>
                    {r.unsubscribed ? "Unsubscribed" : "Resubscribed"}
                  </span>
                  <button disabled={busy} onClick={() => setStatus(r.email, !r.unsubscribed)}
                    className="text-xs font-semibold text-purple-600 hover:underline disabled:opacity-50 shrink-0">
                    {r.unsubscribed ? "Resubscribe" : "Unsubscribe"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
