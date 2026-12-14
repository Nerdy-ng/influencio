import { useState, useEffect, useCallback } from "react";
import { supabase } from "../../lib/supabase";
import { getAdminToken } from "../../lib/adminAuth";
import { RotateCcw, Lock, CalendarClock, History, Save, X } from "lucide-react";
import {
  KINDS, KIND_LABELS, KIND_NOTES, DEFAULT_LIMITS, formatNaira, formatStart, emptyForm, buildChanges,
  describeChanges, messageFor, addDays,
} from "../../lib/minimumAmounts";

// "Minimum amounts": the only place minimums change (admin-platform-minimums, migration 20261219000000).
// Admins can change; managers can view. Every rule is enforced again on the server, which also records who changed
// what and why in the audit log.

async function callMinimums(body) {
  const { data, error } = await supabase.functions.invoke("admin-platform-minimums", {
    body, headers: { "x-admin-token": getAdminToken() },
  });
  if (!error) return data;
  // Refusals arrive as a non-2xx response; the JSON body is on error.context.
  let reply = null;
  if (error?.context?.json) { try { reply = await error.context.json(); } catch { /* no readable body */ } }
  return reply ?? { ok: false, error: "network" };
}

const STATUS_LABEL = { in_force: "In force", scheduled: "Scheduled", replaced: "Replaced", cancelled: "Cancelled" };
const STATUS_STYLE = {
  in_force: "bg-green-50 text-green-700", scheduled: "bg-indigo-50 text-indigo-700",
  replaced: "bg-gray-100 text-gray-500", cancelled: "bg-red-50 text-red-600",
};

export default function MinimumAmountsPanel({ showToast }) {
  const [data, setData]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm]           = useState(null);
  const [reason, setReason]       = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving]       = useState(false);
  const [cancelling, setCancelling] = useState(null);   // { id, reason }

  const load = useCallback(async () => {
    setLoading(true);
    const reply = await callMinimums({ action: "get" });
    if (reply?.ok) {
      setData(reply);
      setLoadError("");
      setForm(emptyForm(reply.today, reply.limits ?? DEFAULT_LIMITS));
    } else {
      setLoadError(messageFor(reply));
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const limits = data?.limits ?? DEFAULT_LIMITS;
  const today = data?.today;

  function setRow(kind, patch) {
    setForm((f) => ({ ...f, [kind]: { ...f[kind], ...patch } }));
    setFormError("");
  }

  async function refused(reply) {
    const msg = messageFor(reply);
    setFormError(msg);
    showToast?.(msg, "error");
    if (["changed_since_loaded", "change_not_found"].includes(reply?.error)) await load();
  }

  async function save() {
    const built = buildChanges(form, { today, limits, current: data.current });
    if (built.error) { setFormError(built.error); return; }
    if (reason.trim().length < 3) { setFormError("Write a short reason (at least 3 characters)."); return; }
    const summary = describeChanges(built.changes, data.current).join("\n");
    if (!window.confirm(`Change minimum amounts?\n\n${summary}\n\nReason: ${reason.trim()}`)) return;
    setSaving(true);
    const reply = await callMinimums({ action: "set", changes: built.changes, version: data.version, reason: reason.trim() });
    setSaving(false);
    if (!reply?.ok) { await refused(reply); return; }
    showToast?.("Minimum amounts saved");
    setReason("");
    await load();
  }

  async function confirmCancel() {
    if ((cancelling?.reason ?? "").trim().length < 3) { setFormError("Write a short reason for cancelling (at least 3 characters)."); return; }
    setSaving(true);
    const reply = await callMinimums({ action: "cancel", change_id: cancelling.id, version: data.version, reason: cancelling.reason.trim() });
    setSaving(false);
    if (!reply?.ok) { await refused(reply); return; }
    showToast?.("Scheduled change cancelled");
    setCancelling(null);
    await load();
  }

  const nextFor = (kind) => (data?.scheduled ?? []).find((s) => s.kind === kind);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Minimum Amounts</h2>
          <p className="text-sm text-gray-500 mt-0.5">The lowest booking, creator rate and withdrawal allowed on Brandior</p>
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
                ? "Only admins can change these. Every change is recorded with who made it, when and why."
                : "You can view these amounts. Only admins can change them."}
            </p>
          </div>

          {/* Current amounts */}
          <div className="grid grid-cols-3 gap-4">
            {KINDS.map((k) => {
              const next = nextFor(k);
              return (
                <div key={k} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100" data-testid={`current-${k}`}>
                  <p className="text-xs font-semibold text-gray-500">{KIND_LABELS[k]}</p>
                  <p className="text-2xl font-bold text-gray-900 font-mono mt-1">{formatNaira(data.current?.[k])}</p>
                  <p className="text-[11px] text-gray-400 mt-1">{KIND_NOTES[k]}</p>
                  {next && (
                    <p className="text-xs text-indigo-700 font-semibold mt-2">
                      Next: {formatNaira(next.amount)} from {formatStart(next.starts_at)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Change form (admins only) */}
          {data.can_change && form && (
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4" data-testid="minimums-change-form">
              <p className="text-sm font-bold text-gray-700">Change minimum amounts</p>
              <p className="text-xs text-gray-400">Leave a row empty to keep it as it is. Changes start at midnight (Lagos time) on the chosen day.</p>
              <div className="space-y-3">
                {KINDS.map((k) => {
                  const lim = limits[k] ?? DEFAULT_LIMITS[k];
                  const notice = lim.notice_days ?? 0;
                  const row = form[k];
                  return (
                    <div key={k} className="grid grid-cols-12 gap-3 items-start">
                      <div className="col-span-4">
                        <p className="text-sm font-semibold text-gray-800">{KIND_LABELS[k]}</p>
                        <p className="text-[11px] text-gray-400">Now {formatNaira(data.current?.[k])} · allowed {formatNaira(lim.min)}–{formatNaira(lim.max)}</p>
                      </div>
                      <div className="col-span-3 relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-semibold">₦</span>
                        <input type="number" inputMode="numeric" min={lim.min} max={lim.max} step={1000} placeholder="New amount"
                          value={row.amount} onChange={(e) => setRow(k, { amount: e.target.value })}
                          aria-label={`New ${KIND_LABELS[k]}`}
                          className="w-full pl-6 pr-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400" />
                      </div>
                      <div className="col-span-5 flex items-center gap-2">
                        <select value={notice > 0 ? "date" : row.when} disabled={notice > 0}
                          onChange={(e) => setRow(k, { when: e.target.value })}
                          aria-label={`When the new ${KIND_LABELS[k]} starts`}
                          className="py-2 px-2 rounded-xl border border-gray-200 text-sm bg-white disabled:bg-gray-50">
                          {notice === 0 && <option value="now">Immediately</option>}
                          <option value="date">From date</option>
                        </select>
                        {(notice > 0 || row.when === "date") && (
                          <input type="date" value={row.date} min={addDays(today, Math.max(notice, 0))}
                            max={addDays(today, limits.max_days_ahead ?? DEFAULT_LIMITS.max_days_ahead)}
                            onChange={(e) => setRow(k, { date: e.target.value })}
                            aria-label={`Start date for the new ${KIND_LABELS[k]}`}
                            className="py-2 px-2 rounded-xl border border-gray-200 text-sm" />
                        )}
                        {notice > 0 && <span className="text-[11px] text-gray-400">{notice} days’ notice</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 mb-1 block">Reason (recorded in the audit log)</label>
                <textarea value={reason} onChange={(e) => { setReason(e.target.value); setFormError(""); }} maxLength={500} rows={2}
                  placeholder="e.g. Lower the withdrawal minimum for launch"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400" />
              </div>
              {formError && <p className="text-sm text-red-600" data-testid="minimums-form-error">{formError}</p>}
              <button onClick={save} disabled={saving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "#4f46e5" }}>
                <Save className="w-3.5 h-3.5" /> {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          )}

          {/* Scheduled changes */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3">
            <p className="text-sm font-bold text-gray-700 flex items-center gap-2"><CalendarClock className="w-4 h-4 text-indigo-500" /> Scheduled changes</p>
            {(data.scheduled ?? []).length === 0 && <p className="text-xs text-gray-400">None.</p>}
            {(data.scheduled ?? []).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 border-t border-gray-50 pt-3">
                <div>
                  <p className="text-sm text-gray-800">
                    <span className="font-semibold">{KIND_LABELS[s.kind]}</span>: {formatNaira(s.previous_amount)} → {formatNaira(s.amount)} from {formatStart(s.starts_at)}
                  </p>
                  <p className="text-[11px] text-gray-400">By {s.by} · {s.reason}</p>
                </div>
                {data.can_change && cancelling?.id !== s.id && (
                  <button onClick={() => { setCancelling({ id: s.id, reason: "" }); setFormError(""); }}
                    className="text-xs font-semibold text-red-600 hover:underline">Cancel change</button>
                )}
                {data.can_change && cancelling?.id === s.id && (
                  <div className="flex items-center gap-2">
                    <input value={cancelling.reason} onChange={(e) => setCancelling({ ...cancelling, reason: e.target.value })}
                      placeholder="Why cancel?" maxLength={500} aria-label="Reason for cancelling"
                      className="px-2 py-1.5 rounded-lg border border-gray-200 text-xs" />
                    <button onClick={confirmCancel} disabled={saving} className="px-2 py-1.5 rounded-lg text-xs font-bold text-white bg-red-600 disabled:opacity-50">Confirm</button>
                    <button onClick={() => setCancelling(null)} aria-label="Keep this change" className="p-1 text-gray-400"><X className="w-3.5 h-3.5" /></button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* History */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3">
            <p className="text-sm font-bold text-gray-700 flex items-center gap-2"><History className="w-4 h-4 text-indigo-500" /> History</p>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-400">
                  <th className="py-1 font-semibold">Recorded</th><th className="font-semibold">Minimum</th><th className="font-semibold">Change</th>
                  <th className="font-semibold">Starts</th><th className="font-semibold">By</th><th className="font-semibold">Reason</th><th className="font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {(data.history ?? []).map((h) => (
                  <tr key={h.id} className="border-t border-gray-50 align-top">
                    <td className="py-1.5 text-gray-500">{formatStart(h.created_at)}</td>
                    <td className="text-gray-800">{KIND_LABELS[h.kind]}</td>
                    <td className="font-mono text-gray-800">{h.previous_amount != null ? `${formatNaira(h.previous_amount)} → ` : ""}{formatNaira(h.amount)}</td>
                    <td className="text-gray-500">{formatStart(h.starts_at)}</td>
                    <td className="text-gray-500">{h.by}</td>
                    <td className="text-gray-500">
                      {h.reason}
                      {h.cancelled_at && <span className="block text-red-500">Cancelled by {h.cancelled_by}: {h.cancel_reason}</span>}
                    </td>
                    <td><span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${STATUS_STYLE[h.status] ?? ""}`}>{STATUS_LABEL[h.status] ?? h.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
