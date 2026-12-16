import { useState, useEffect, useCallback } from "react";
import { supabase } from "../../lib/supabase";
import { getAdminToken } from "../../lib/adminAuth";
import { fetchPlatformMinimums } from "../../lib/platformMinimums";
import { RotateCcw, Lock, History, Save, AlertTriangle } from "lucide-react";
import {
  SETTING_LABEL, SETTING_NOTE, WITHDRAWAL_LABEL, WITHDRAWAL_NOTE, BIG_CHANGE_FACTOR, formatNaira, checkChange, messageFor,
} from "../../lib/minimumAmounts";

// "Minimum Amounts": the only place the minimum for a new collab changes (admin-platform-minimums). There is one
// setting; the creator-rate minimum follows it and the withdrawal minimum is fixed. Admins can change it at any time,
// to any amount, effective immediately; managers can view. The server applies the same typo guard again and records
// who changed it, and why, in the audit log.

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

const emptyForm = () => ({ amount: "", confirm: "", reason: "", error: "", needsConfirm: false });

export default function MinimumAmountsPanel({ showToast }) {
  const [data, setData]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm]           = useState(emptyForm());
  const [saving, setSaving]       = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const reply = await callMinimums({ action: "get" });
    if (reply?.current && !reply.error) { setData(reply); setLoadError(""); }
    else setLoadError(messageFor(reply));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const cur = data?.current?.collab ?? {};
  const withdrawal = data?.current?.withdrawal ?? {};

  function patch(p) {
    setForm((f) => ({ ...f, error: "", ...p }));
  }

  async function save() {
    const current = cur.amount;
    const checked = checkChange({ current, raw: form.amount, confirmRaw: form.needsConfirm ? form.confirm : "" });
    if (checked.error) { patch({ error: checked.error }); return; }
    if (checked.needsConfirm) {
      patch({
        needsConfirm: true,
        error: `That is more than ${BIG_CHANGE_FACTOR} times the current amount. Type the new amount again to confirm.`,
      });
      return;
    }
    if (!window.confirm(`Change the minimum for a new collab from ${formatNaira(current)} to ${formatNaira(checked.amount)}?\n\nIt applies immediately to new bookings on the website and the app, and creators' lowest rate card price follows it.`)) return;
    setSaving(true);
    const reply = await callMinimums({
      action: "set", amount: checked.amount,
      ...(checked.confirm_amount ? { confirm_amount: checked.confirm_amount } : {}),
      ...(form.reason.trim() ? { reason: form.reason.trim() } : {}),
    });
    setSaving(false);
    if (!reply?.ok) {
      const msg = messageFor(reply);
      patch({ error: msg, needsConfirm: form.needsConfirm || reply?.error === "confirm_required" });
      showToast?.(msg, "error");
      return;
    }
    showToast?.(`The minimum for a new collab is now ${formatNaira(reply.amount)}.`, "success");
    setForm(emptyForm());
    fetchPlatformMinimums({ fresh: true });
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Minimum Amounts</h2>
          <p className="text-sm text-gray-500 mt-0.5">The smallest first or direct collab on Brandior, on the website and the app</p>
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
                ? "Only admins can change this. A change applies immediately to new bookings; collabs already agreed keep the minimum they were made under. Every change is recorded with who made it and when."
                : "You can view this amount. Only admins can change it."}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3" data-testid="current-collab">
              <div>
                <p className="text-xs font-semibold text-gray-500">{SETTING_LABEL}</p>
                <p className="text-2xl font-bold text-gray-900 font-mono mt-1">{formatNaira(cur.amount)}</p>
                <p className="text-[11px] text-gray-400 mt-1">{SETTING_NOTE}</p>
                <p className="text-[11px] text-gray-400">In force {formatWhen(cur.since) === "Since launch" ? "since launch" : `since ${formatWhen(cur.since)}`}{cur.changed_by ? ` · set by ${cur.changed_by}` : ""}</p>
              </div>

              {data.can_change && (
                <div className="space-y-2 pt-2 border-t border-gray-100" data-testid="change-collab">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-semibold">₦</span>
                    <input type="text" inputMode="numeric" placeholder="New amount" value={form.amount}
                      onChange={(e) => patch({ amount: e.target.value, confirm: "", needsConfirm: false })}
                      aria-label="New minimum for a new collab"
                      className="w-full pl-6 pr-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400" />
                  </div>
                  {form.needsConfirm && (
                    <div className="rounded-xl p-2.5 bg-amber-50 border border-amber-100 space-y-2">
                      <p className="text-[11px] text-amber-800 flex gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                        Big change: type the new amount again to confirm it isn&apos;t a typo.
                      </p>
                      <input type="text" inputMode="numeric" placeholder="Type the amount again" value={form.confirm}
                        onChange={(e) => patch({ confirm: e.target.value })}
                        aria-label="Confirm the new minimum for a new collab"
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 text-sm outline-none focus:border-amber-400" />
                    </div>
                  )}
                  <input type="text" placeholder="Reason (optional)" value={form.reason} maxLength={300}
                    onChange={(e) => patch({ reason: e.target.value })}
                    aria-label="Reason for changing the minimum for a new collab"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs outline-none focus:border-indigo-400" />
                  {form.error && <p className="text-xs text-red-600" data-testid="error-collab">{form.error}</p>}
                  <button onClick={save} disabled={saving || form.amount.trim() === ""}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                    style={{ backgroundColor: "#4f46e5" }}>
                    <Save className="w-3.5 h-3.5" /> {saving ? "Saving…" : "Change"}
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100" data-testid="current-withdrawal">
              <p className="text-xs font-semibold text-gray-500">{WITHDRAWAL_LABEL}</p>
              <p className="text-2xl font-bold text-gray-900 font-mono mt-1">{formatNaira(withdrawal.amount)}</p>
              <p className="text-[11px] text-gray-400 mt-1">{WITHDRAWAL_NOTE}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <p className="text-sm font-bold text-gray-700 flex items-center gap-2"><History className="w-4 h-4" /> History</p>
            {(data.history ?? []).length === 0
              ? <p className="text-xs text-gray-400 mt-3">No changes yet.</p>
              : (
                <table className="w-full text-xs mt-3" data-testid="minimums-history">
                  <thead>
                    <tr className="text-left text-gray-400">
                      <th className="py-1.5 font-semibold">When</th>
                      <th className="font-semibold">From</th><th className="font-semibold">To</th>
                      <th className="font-semibold">By</th><th className="font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.map((h, i) => (
                      <tr key={i} className="border-t border-gray-50 text-gray-700">
                        <td className="py-1.5">{formatWhen(h.effective_from)}</td>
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
