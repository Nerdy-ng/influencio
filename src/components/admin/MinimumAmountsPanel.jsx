import { useState, useEffect, useCallback } from "react";
import { supabase } from "../../lib/supabase";
import { getAdminToken } from "../../lib/adminAuth";
import { fetchPlatformMinimums } from "../../lib/platformMinimums";
import { RotateCcw, Lock, History, Save, AlertTriangle } from "lucide-react";
import {
  EDITABLE_KINDS, ALL_KINDS, KIND_LABELS, KIND_NOTES, BIG_CHANGE_FACTOR, formatNaira, checkChange, messageFor,
} from "../../lib/minimumAmounts";

// "Minimum Amounts": the only place the minimum booking and creator-rate amounts change (admin-platform-minimums).
// Admins can change them at any time, to any amount, effective immediately; managers can view. The server applies
// the same typo guard again and records who changed what, and why, in the audit log.

async function callMinimums(body) {
  const { data, error } = await supabase.functions.invoke("admin-platform-minimums", {
    body, headers: { "x-admin-token": getAdminToken() },
  });
  if (!error) return data;
  // Refusals arrive as a non-2xx response; the JSON body is on error.context.
  let reply = null;
  if (error?.context?.json) { try { reply = await error.context.json(); } catch { /* no readable body */ } }
  return reply ?? { error: "network" };
}

const formatWhen = (ts) => {
  if (!ts || String(ts).startsWith("-infinity")) return "Since launch";
  return new Date(ts).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
};

const emptyRow = () => ({ amount: "", confirm: "", reason: "", error: "", needsConfirm: false });

export default function MinimumAmountsPanel({ showToast }) {
  const [data, setData]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState("");
  const [rows, setRows]           = useState({ booking: emptyRow(), creator_rate: emptyRow() });
  const [saving, setSaving]       = useState(null);   // kind being saved

  const load = useCallback(async () => {
    setLoading(true);
    const reply = await callMinimums({ action: "get" });
    if (reply?.current && !reply.error) { setData(reply); setLoadError(""); }
    else setLoadError(messageFor(reply));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const currentOf = (k) => data?.current?.[k]?.amount;

  function setRow(kind, patch) {
    setRows((r) => ({ ...r, [kind]: { ...r[kind], error: "", ...patch } }));
  }

  async function save(kind) {
    const row = rows[kind];
    const current = currentOf(kind);
    const checked = checkChange({ current, raw: row.amount, confirmRaw: row.needsConfirm ? row.confirm : "" });
    if (checked.error) { setRow(kind, { error: checked.error }); return; }
    if (checked.needsConfirm) {
      setRow(kind, {
        needsConfirm: true,
        error: `That is more than ${BIG_CHANGE_FACTOR} times the current amount. Type the new amount again to confirm.`,
      });
      return;
    }
    if (!window.confirm(`Change the ${KIND_LABELS[kind].toLowerCase()} from ${formatNaira(current)} to ${formatNaira(checked.amount)}?\n\nIt applies immediately to new bookings on the website and the app.`)) return;
    setSaving(kind);
    const reply = await callMinimums({
      action: "set", kind, amount: checked.amount,
      ...(checked.confirm_amount ? { confirm_amount: checked.confirm_amount } : {}),
      ...(row.reason.trim() ? { reason: row.reason.trim() } : {}),
    });
    setSaving(null);
    if (!reply?.ok) {
      const msg = messageFor(reply);
      setRow(kind, { error: msg, needsConfirm: row.needsConfirm || reply?.error === "confirm_required" });
      showToast?.(msg, "error");
      return;
    }
    showToast?.(`${KIND_LABELS[kind]} is now ${formatNaira(reply.amount)}.`, "success");
    setRows((r) => ({ ...r, [kind]: emptyRow() }));
    fetchPlatformMinimums({ fresh: true });
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Minimum Amounts</h2>
          <p className="text-sm text-gray-500 mt-0.5">The lowest booking and creator rate allowed on Brandior, on the website and the app</p>
        </div>
        <button onClick={load} disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {loadError && (
        <div className="rounded-2xl p-4 border border-red-100 bg-red-50 text-sm text-red-700" data-testid="minimums-load-error">{loadError}</div>
      )}

      {data && (
        <>
          <div className="rounded-2xl p-4 border border-blue-100 bg-blue-50 flex gap-3">
            <Lock className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-blue-800">
              {data.can_change
                ? "Only admins can change these. A change applies immediately to new bookings; bookings already agreed keep the minimum they were made under. Every change is recorded with who made it and when."
                : "You can view these amounts. Only admins can change them."}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ALL_KINDS.map((k) => {
              const cur = data.current?.[k] ?? {};
              const editable = data.can_change && EDITABLE_KINDS.includes(k);
              const row = rows[k];
              return (
                <div key={k} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3" data-testid={`current-${k}`}>
                  <div>
                    <p className="text-xs font-semibold text-gray-500">{KIND_LABELS[k]}</p>
                    <p className="text-2xl font-bold text-gray-900 font-mono mt-1">{formatNaira(cur.amount)}</p>
                    <p className="text-[11px] text-gray-400 mt-1">{KIND_NOTES[k]}</p>
                    {!cur.fixed && <p className="text-[11px] text-gray-400">In force {formatWhen(cur.since).toLowerCase() === "since launch" ? "since launch" : `since ${formatWhen(cur.since)}`}{cur.changed_by ? ` · set by ${cur.changed_by}` : ""}</p>}
                  </div>

                  {editable && (
                    <div className="space-y-2 pt-2 border-t border-gray-100" data-testid={`change-${k}`}>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-semibold">₦</span>
                        <input type="text" inputMode="numeric" placeholder="New amount" value={row.amount}
                          onChange={(e) => setRow(k, { amount: e.target.value, confirm: "", needsConfirm: false })}
                          aria-label={`New ${KIND_LABELS[k]}`}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400" />
                      </div>
                      {row.needsConfirm && (
                        <div className="rounded-xl p-2.5 bg-amber-50 border border-amber-100 space-y-2">
                          <p className="text-[11px] text-amber-800 flex gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                            Big change: type the new amount again to confirm it isn&apos;t a typo.
                          </p>
                          <input type="text" inputMode="numeric" placeholder="Type the amount again" value={row.confirm}
                            onChange={(e) => setRow(k, { confirm: e.target.value })}
                            aria-label={`Confirm new ${KIND_LABELS[k]}`}
                            className="w-full px-3 py-2 rounded-xl border border-amber-200 text-sm outline-none focus:border-amber-400" />
                        </div>
                      )}
                      <input type="text" placeholder="Reason (optional)" value={row.reason} maxLength={300}
                        onChange={(e) => setRow(k, { reason: e.target.value })}
                        aria-label={`Reason for changing the ${KIND_LABELS[k]}`}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs outline-none focus:border-indigo-400" />
                      {row.error && <p className="text-xs text-red-600" data-testid={`error-${k}`}>{row.error}</p>}
                      <button onClick={() => save(k)} disabled={saving !== null || row.amount.trim() === ""}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                        style={{ backgroundColor: "#4f46e5" }}>
                        <Save className="w-3.5 h-3.5" /> {saving === k ? "Saving…" : "Change"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <p className="text-sm font-bold text-gray-700 flex items-center gap-2"><History className="w-4 h-4" /> History</p>
            {(data.history ?? []).length === 0
              ? <p className="text-xs text-gray-400 mt-3">No changes yet.</p>
              : (
                <table className="w-full text-xs mt-3" data-testid="minimums-history">
                  <thead>
                    <tr className="text-left text-gray-400">
                      <th className="py-1.5 font-semibold">When</th><th className="font-semibold">Minimum</th>
                      <th className="font-semibold">From</th><th className="font-semibold">To</th>
                      <th className="font-semibold">By</th><th className="font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.map((h, i) => (
                      <tr key={i} className="border-t border-gray-50 text-gray-700">
                        <td className="py-1.5">{formatWhen(h.effective_from)}</td>
                        <td>{KIND_LABELS[h.kind] ?? h.kind}</td>
                        <td className="font-mono">{h.previous == null ? "—" : formatNaira(h.previous)}</td>
                        <td className="font-mono font-semibold">{formatNaira(h.amount)}</td>
                        <td>{h.changed_by ?? "—"}</td>
                        <td className="text-gray-500">{h.reason ?? ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        </>
      )}
    </div>
  );
}
