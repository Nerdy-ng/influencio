import { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import { adminDb } from "../../lib/adminDb";
import { getAdminToken } from "../../lib/adminAuth";
import { Settings, Save, RotateCcw, AlertTriangle, Server } from "lucide-react";

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\\`]/g, '');

// Each switch is backed by the setting the apps and server actually read:
//   sys_maintenance_mode          — mobile + web maintenance screen
//   feature_* flags               — the same flags as Feature Switches; values are a JSON boolean or
//                                   { enabled, platforms }. Saving here only changes `enabled` and keeps
//                                   any per-platform overrides. Unset means on.
//   feature_wallet_topup / feature_withdrawals — narrow money switches (rubies-fund-wallet; DB trigger
//                                   on payout_requests).
// "User Registration" is both sign-up flags together.
const BOOL_SETTINGS = [
  { key: "maintenance_mode",     label: "Maintenance Mode",     desc: "Show the maintenance screen to all users (web and app)", danger: true, db: "sys_maintenance_mode" },
  { key: "registration_enabled", label: "User Registration",    desc: "Allow new creators and brands to sign up", derived: ["creator_reg_enabled", "brand_reg_enabled"] },
  { key: "creator_reg_enabled",  label: "Creator Registration", desc: "Allow new creators to register", feature: "feature_creator_signup" },
  { key: "brand_reg_enabled",    label: "Brand Registration",   desc: "Allow new brands to register", feature: "feature_brand_signup" },
  { key: "pitching_enabled",     label: "Pitching System",      desc: "Allow creators to submit pitches and proposals", feature: "feature_proposals" },
  { key: "collabs_enabled",      label: "Collaboration System", desc: "Allow brands to hire and pay for new collaborations", feature: "feature_marketplace" },
  { key: "withdrawals_enabled",  label: "Withdrawals",          desc: "Allow creators to request withdrawals (pending requests are not affected)", feature: "feature_withdrawals" },
  { key: "wallet_topup_enabled", label: "Wallet Top-up",        desc: "Allow brands to add money to their wallet (also pauses card payments for hires and collabs in the app, which top up first)", feature: "feature_wallet_topup" },
];

const TEXT_SETTINGS = [
  { key: "min_app_version_ios",     label: "Min iOS App Version",     placeholder: "1.0.0", hint: "Older app versions are asked to update before continuing." },
  { key: "min_app_version_android", label: "Min Android App Version", placeholder: "1.0.0", hint: "Older app versions are asked to update before continuing." },
  { key: "maintenance_message",     label: "Maintenance Message",     placeholder: "We're doing maintenance. Back shortly!", hint: "Shown on the maintenance screen." },
  // Stored in app_config.support_email (the value the mobile app and Payment Config already use).
  { key: "support_email",           label: "Support Email",           placeholder: "support@brandior.africa", hint: "Shown wherever the apps offer a support contact.", appConfig: "support_email" },
];
// Not configurable: the apps use fixed buckets, and renaming one would break every existing file link.
const STORAGE_BUCKETS = ["portfolio", "avatars", "deliverables", "chat-files"];

const FEATURE_KEYS = [...new Set(BOOL_SETTINGS.filter(s => s.feature).map(s => s.feature))];
function parseJson(raw) { try { return JSON.parse(raw); } catch { return undefined; } }
function featureOn(parsed) {
  if (typeof parsed === "boolean") return parsed;
  if (parsed && typeof parsed === "object") return parsed.enabled !== false;
  return true; // unset / unreadable = on (same as the apps and server)
}

export default function SystemSettingsPanel({ showToast, auditLog }) {
  const [settings, setSettings] = useState({});
  const [cronStatus, setCronStatus] = useState([]);
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [tab, setTab]           = useState("general");

  const [featureRaw, setFeatureRaw] = useState({});

  async function load() {
    setLoading(true);
    const sysKeys = ["sys_maintenance_mode", "setting_maintenanceMode", "app_config", ...TEXT_SETTINGS.filter(s => !s.appConfig).map(s => `sys_${s.key}`)];
    const [{ data: sData }, { data: logs }] = await Promise.all([
      adminDb.from("site_settings").select("key, value").in("key", [...sysKeys, ...FEATURE_KEYS]),
      adminDb.from("webhook_logs").select("*").order("created_at", { ascending: false }).limit(20).catch(() => ({ data: [] })),
    ]);
    const byKey = Object.fromEntries((sData || []).map(r => [r.key, r.value]));
    const raw = Object.fromEntries(FEATURE_KEYS.map(k => [k, byKey[k] === undefined ? undefined : parseJson(byKey[k])]));
    const obj = {};
    BOOL_SETTINGS.forEach(s => {
      // Maintenance: on if either the mobile key or the web key is on (General settings writes the web one).
      if (s.db) obj[s.key] = byKey[s.db] === "true" || (s.key === "maintenance_mode" && byKey.setting_maintenanceMode === "true");
      else if (s.feature) obj[s.key] = featureOn(raw[s.feature]);
    });
    BOOL_SETTINGS.filter(s => s.derived).forEach(s => { obj[s.key] = s.derived.every(k => obj[k]); });
    const appCfg = parseJson(byKey.app_config) || {};
    TEXT_SETTINGS.forEach(s => { obj[s.key] = (s.appConfig ? appCfg[s.appConfig] : byKey[`sys_${s.key}`]) || ""; });
    setFeatureRaw(raw);
    setSettings(obj);
    setWebhookLogs(logs || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function save() {
    setSaving(true);
    const featureValue = (key, on) => {
      const prev = featureRaw[key];
      return JSON.stringify(prev && typeof prev === "object" ? { ...prev, enabled: on } : on);
    };
    const upserts = [
      { key: "sys_maintenance_mode", value: String(!!settings.maintenance_mode) },
      { key: "setting_maintenanceMode", value: JSON.stringify(!!settings.maintenance_mode) },
      ...BOOL_SETTINGS.filter(s => s.feature).map(s => ({ key: s.feature, value: featureValue(s.feature, !!settings[s.key]) })),
      ...TEXT_SETTINGS.filter(s => !s.appConfig).map(s => ({ key: `sys_${s.key}`, value: stripInjection(settings[s.key] || "").trim() })),
    ];
    // app_config is shared with other panels: re-read it now and change only our fields.
    const appFields = TEXT_SETTINGS.filter(s => s.appConfig);
    if (appFields.length) {
      const { data: cfgRow, error: cfgErr } = await adminDb.from("site_settings").select("value").eq("key", "app_config").maybeSingle();
      if (cfgErr) { showToast("Failed to save: could not read app_config", "error"); setSaving(false); return; }
      const cfg = parseJson(cfgRow?.value) || {};
      appFields.forEach(s => { const v = stripInjection(settings[s.key] || "").trim(); if (v) cfg[s.appConfig] = v; });
      upserts.push({ key: "app_config", value: JSON.stringify(cfg) });
    }
    const { error: invokeErr, data: invokeData } = await supabase.functions.invoke(
      "admin-site-settings-write",
      {
        body:    { rows: upserts.map(u => ({ key: u.key, value: u.value })) },
        headers: { "x-admin-token": getAdminToken() },
      },
    );
    if (invokeErr || !invokeData?.ok) {
      showToast("Failed to save: " + (invokeErr?.message || invokeData?.error || "unknown error"), "error");
      setSaving(false);
      return;
    }
    auditLog?.("update_system_settings", "system", null, "System Settings");
    showToast("System settings saved");
    setSaving(false);
  }

  function set(key, value) {
    setSettings(prev => {
      const next = { ...prev, [key]: value };
      const def = BOOL_SETTINGS.find(s => s.key === key);
      if (def?.derived) def.derived.forEach(k => { next[k] = value; });
      BOOL_SETTINGS.filter(s => s.derived).forEach(s => { next[s.key] = s.derived.every(k => next[k]); });
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">System Settings</h2>
          <p className="text-sm text-gray-500 mt-0.5">Platform controls, feature flags, and configuration</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
            <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button onClick={save} disabled={saving || loading} className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50" style={{ backgroundColor: "#4f46e5" }}>
            <Save className="w-3.5 h-3.5" /> {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      {/* Maintenance warning */}
      {settings.maintenance_mode && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm font-semibold text-red-700">Maintenance mode is ON — users cannot access the platform</p>
        </div>
      )}

      <div className="flex gap-1.5 mb-0">
        {["general", "feature_flags", "webhooks"].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all"
            style={tab === t ? { backgroundColor: "#4f46e5", color: "#fff" } : { backgroundColor: "#f1f5f9", color: "#64748b" }}>
            {t.replace("_", " ")}
          </button>
        ))}
      </div>

      {tab === "general" && (
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <p className="text-sm font-bold text-gray-700 flex items-center gap-2"><Server className="w-4 h-4 text-indigo-500" /> General Configuration</p>
          {TEXT_SETTINGS.map(s => (
            <div key={s.key}>
              <label className="text-xs font-semibold text-gray-500 mb-1 block">{s.label}</label>
              <input value={settings[s.key] || ""} onChange={e => set(s.key, e.target.value)}
                placeholder={s.placeholder}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400" />
              {s.hint && <p className="text-xs text-gray-400 mt-1">{s.hint}</p>}
            </div>
          ))}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">Storage Buckets</label>
            <p className="w-full px-3 py-2 rounded-xl border border-gray-100 bg-gray-50 text-sm text-gray-600 font-mono">{STORAGE_BUCKETS.join(", ")}</p>
            <p className="text-xs text-gray-400 mt-1">Fixed. Renaming a bucket would break existing file links.</p>
          </div>
        </div>
      )}

      {tab === "feature_flags" && (
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <p className="text-sm font-bold text-gray-700 mb-4 flex items-center gap-2"><Settings className="w-4 h-4 text-indigo-500" /> Feature Flags</p>
          <div className="divide-y divide-gray-50">
            {BOOL_SETTINGS.map(s => (
              <div key={s.key} className="flex items-center justify-between py-4 gap-4">
                <div>
                  <p className="text-sm font-semibold text-gray-800" style={s.danger && settings[s.key] ? { color: "#dc2626" } : {}}>{s.label}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{s.desc}</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input type="checkbox" checked={!!settings[s.key]} onChange={e => set(s.key, e.target.checked)} className="sr-only peer" />
                  <div className={`w-11 h-6 rounded-full transition-colors relative ${!!settings[s.key] ? (s.danger ? "bg-red-500" : "bg-indigo-500") : "bg-gray-200"}`}>
                    <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${settings[s.key] ? "translate-x-5" : ""}`} />
                  </div>
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "webhooks" && (
        <div className="space-y-3">
          <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
              <p className="text-sm font-bold text-gray-700">Recent Webhook Events</p>
            </div>
            {webhookLogs.length === 0 ? (
              <div className="text-center py-10 text-sm text-gray-300">No webhook logs</div>
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="bg-gray-50">
                  <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-500 uppercase">Event</th>
                  <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-500 uppercase">Source</th>
                  <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-500 uppercase">Time</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {webhookLogs.map((log, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 text-xs font-mono text-gray-700">{log.event || log.event_type || "—"}</td>
                      <td className="px-4 py-2.5 text-xs text-gray-500 capitalize">{log.source || log.gateway || "—"}</td>
                      <td className="px-4 py-2.5">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={log.status === "success" || log.processed ? { backgroundColor: "#dcfce7", color: "#16a34a" } : { backgroundColor: "#fee2e2", color: "#dc2626" }}>
                          {log.status || (log.processed ? "processed" : "failed")}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-gray-400">{new Date(log.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
