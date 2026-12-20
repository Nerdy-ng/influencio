import { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import { adminDb } from "../../lib/adminDb";
import { getAdminToken } from "../../lib/adminAuth";
import { keepStoredMinimums } from "../../lib/lockedMinimums";
import { usePlatformMinimums } from "../../lib/platformMinimums";
import { CreditCard, Save, RotateCcw, Info, Globe, Lock } from "lucide-react";

// Minimum amounts are not edited here: admins change the one setting (the minimum for a new collab) on
// Finance → Minimum Amounts (admin-platform-minimums). This panel shows the amounts in force and never writes the
// app_config min_* keys (kept as stored on save).
const MINIMUM_ROWS = [
  { kind: "booking",      label: "Minimum for a new collab", note: "First or direct booking of a collaboration" },
  { kind: "creator_rate", label: "Minimum creator rate",     note: "Lowest rate card price: always the same as the minimum for a new collab" },
  { kind: "withdrawal",   label: "Minimum withdrawal",       note: "Lowest creator withdrawal (fixed)" },
];

const DEFAULT_CONFIG = {
  commission_pct:          10,   // legacy app_config.platform_commission_pct: no longer edited here, kept as stored
  escrow_auto_release_days: 14,
  auto_release_enabled:    true,
  bank_verification_required: true,
  support_email:           "support@brandior.africa",
  instagram_url:           "https://instagram.com/brandior",
  tiktok_url:              "https://tiktok.com/@brandior",
  twitter_url:             "https://twitter.com/brandior",
  youtube_url:             "https://youtube.com/@brandior",
  onboarding_collabs_completed: "5,000+",
  onboarding_paid_to_creators:  "₦2.4B+",
  onboarding_avg_rating:        "4.8",
};

function Toggle({ checked, onChange }) {
  return (
    <button onClick={() => onChange(!checked)}
      className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0"
      style={{ backgroundColor: checked ? "#4f46e5" : "#cbd5e1" }}>
      <span className="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
        style={{ transform: checked ? "translateX(22px)" : "translateX(2px)" }} />
    </button>
  );
}

export default function PaymentConfigPanel({ showToast, auditLog }) {
  const minimums = usePlatformMinimums();
  const [config, setConfig]   = useState({ ...DEFAULT_CONFIG });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);

  async function load() {
    setLoading(true);
    const { data } = await adminDb.from("site_settings").select("value").eq("key", "app_config").single();
    const cfg = data?.value ? JSON.parse(data.value) : {};
    setConfig({
      commission_pct:           Number(cfg.platform_commission_pct   ?? DEFAULT_CONFIG.commission_pct),
      escrow_auto_release_days: Number(cfg.auto_release_days         ?? DEFAULT_CONFIG.escrow_auto_release_days),
      auto_release_enabled:     cfg.auto_release_enabled !== false,
      bank_verification_required: cfg.bank_verification_required !== false,
      support_email:                        cfg.support_email                        ?? DEFAULT_CONFIG.support_email,
      instagram_url:                        cfg.instagram_url                        ?? DEFAULT_CONFIG.instagram_url,
      tiktok_url:                           cfg.tiktok_url                           ?? DEFAULT_CONFIG.tiktok_url,
      twitter_url:                          cfg.twitter_url                          ?? DEFAULT_CONFIG.twitter_url,
      youtube_url:                          cfg.youtube_url                          ?? DEFAULT_CONFIG.youtube_url,
      onboarding_collabs_completed:         cfg.onboarding_collabs_completed         ?? DEFAULT_CONFIG.onboarding_collabs_completed,
      onboarding_paid_to_creators:          cfg.onboarding_paid_to_creators          ?? DEFAULT_CONFIG.onboarding_paid_to_creators,
      onboarding_avg_rating:                cfg.onboarding_avg_rating                ?? DEFAULT_CONFIG.onboarding_avg_rating,
    });
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function save() {
    setSaving(true);
    // Load full blob so we never destroy other fields (pitch config etc.). The min_* keys are carried over exactly
    // as stored: this panel no longer changes minimums.
    const { data: existing } = await adminDb.from("site_settings").select("value").eq("key", "app_config").single();
    const current = existing?.value ? JSON.parse(existing.value) : {};
    const merged = keepStoredMinimums({
      ...current,
      platform_commission_pct:    Number(config.commission_pct),
      escrow_release_delay_hours: Number(config.escrow_auto_release_days) * 24,
      auto_release_days:          Number(config.escrow_auto_release_days),
      auto_release_enabled:       config.auto_release_enabled,
      bank_verification_required: config.bank_verification_required,
      support_email:                        config.support_email,
      instagram_url:                        config.instagram_url,
      tiktok_url:                           config.tiktok_url,
      twitter_url:                          config.twitter_url,
      youtube_url:                          config.youtube_url,
      onboarding_collabs_completed:         config.onboarding_collabs_completed,
      onboarding_paid_to_creators:          config.onboarding_paid_to_creators,
      onboarding_avg_rating:                config.onboarding_avg_rating,
    }, current);
    const { error: invokeErr, data: invokeData } = await supabase.functions.invoke(
      "admin-site-settings-write",
      {
        body:    { rows: [{ key: "app_config", value: JSON.stringify(merged) }] },
        headers: { "x-admin-token": getAdminToken() },
      },
    );
    if (invokeErr || !invokeData?.ok) {
      showToast("Failed to save: " + (invokeErr?.message || invokeData?.error || "unknown error"), "error");
      setSaving(false);
      return;
    }
    auditLog?.("update_payment_config", "payment_config", null, "Payment Configuration");
    showToast("Payment configuration saved");
    setSaving(false);
  }

  function set(key, value) { setConfig(prev => ({ ...prev, [key]: value })); }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Payment Configuration</h2>
          <p className="text-sm text-gray-500 mt-0.5">Escrow timing and platform minimums</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
            <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button onClick={save} disabled={saving || loading}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#4f46e5" }}>
            <Save className="w-3.5 h-3.5" /> {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      {/* Payment stack info */}
      <div className="rounded-2xl p-4 border border-blue-100 bg-blue-50 flex gap-3">
        <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-blue-700 space-y-0.5">
          <p className="font-bold text-blue-800">Payment Stack: Rubies BaaS + Interswitch</p>
          <p>Wallet funding and escrow use Rubies internal transfers. Card payments use Interswitch PaymentEngine.</p>
          <p>API keys are stored as Supabase Edge Function Secrets — not editable here. Update them in the Supabase dashboard under Edge Functions → Secrets.</p>
          <p className="font-semibold mt-1">Secrets required: RUBIES_SK, RUBIES_ESCROW_ACCOUNT, RUBIES_WEBHOOK_SECRET, BRANDIOR_ADMIN_API_KEY</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-5">
        {/* Platform minimums (Brandior fees are on Finance → Commission) */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <p className="text-sm font-bold text-gray-700 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-indigo-500" /> Platform Minimums
          </p>

          <div className="rounded-xl p-3 bg-amber-50 border border-amber-100 flex gap-2" data-testid="minimums-locked-note">
            <Lock className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800">
              The amounts in force now. Admins change the minimum for a new collab on{" "}
              <span className="font-semibold">Finance → Minimum Amounts</span>; the creator rate follows it.
            </p>
          </div>

          {MINIMUM_ROWS.map(f => (
            <div key={f.kind} className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-gray-500">{f.label}</p>
                <p className="text-[11px] text-gray-400">{f.note}</p>
              </div>
              <p className="text-sm font-bold text-gray-800 font-mono">₦{Number(minimums[f.kind]).toLocaleString("en-NG")}</p>
            </div>
          ))}
        </div>

        {/* Escrow Settings */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <p className="text-sm font-bold text-gray-700">Escrow Settings</p>

          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">Auto-Release After (days)</label>
            <input
              type="number" value={config.escrow_auto_release_days ?? ""} min={0} max={90}
              onChange={e => set("escrow_auto_release_days", Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400"
            />
            <p className="text-xs text-gray-400 mt-1">
              = {Number(config.escrow_auto_release_days) * 24} hours · Collab-release edge function uses this
            </p>
          </div>

          <div className="space-y-3 pt-2">
            {[
              { key: "auto_release_enabled",       label: "Auto-Release Escrow",           desc: "Automatically release escrow to creator after the delay" },
              { key: "bank_verification_required",  label: "Bank Verification Required",    desc: "Verify creator bank account before allowing withdrawal" },
            ].map(f => (
              <div key={f.key} className="flex items-start gap-3">
                <Toggle checked={!!config[f.key]} onChange={v => set(f.key, v)} />
                <div>
                  <p className="text-sm font-semibold text-gray-800">{f.label}</p>
                  <p className="text-xs text-gray-400">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Contact & Social */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
        <p className="text-sm font-bold text-gray-700 flex items-center gap-2">
          <Globe className="w-4 h-4 text-indigo-500" /> Contact & Social Links
        </p>
        <div className="grid grid-cols-2 gap-4">
          {[
            { key: "support_email",    label: "Support Email" },
            { key: "instagram_url",    label: "Instagram URL" },
            { key: "tiktok_url",       label: "TikTok URL" },
            { key: "twitter_url",      label: "Twitter / X URL" },
            { key: "youtube_url",      label: "YouTube URL" },
          ].map(f => (
            <div key={f.key}>
              <label className="text-xs font-semibold text-gray-500 mb-1 block">{f.label}</label>
              <input
                type="text" value={config[f.key] ?? ""}
                onChange={e => set(f.key, e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Onboarding Stats */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
        <p className="text-sm font-bold text-gray-700">Onboarding Screen Stats</p>
        <p className="text-xs text-gray-400">These display on the mobile app's onboarding screens. Use short display strings (e.g. "5,000+", "₦2.4B+", "4.8").</p>
        <div className="grid grid-cols-3 gap-4">
          {[
            { key: "onboarding_collabs_completed", label: "Collabs Completed" },
            { key: "onboarding_paid_to_creators",  label: "Paid to Creators" },
            { key: "onboarding_avg_rating",        label: "Avg Rating" },
          ].map(f => (
            <div key={f.key}>
              <label className="text-xs font-semibold text-gray-500 mb-1 block">{f.label}</label>
              <input
                type="text" value={config[f.key] ?? ""}
                onChange={e => set(f.key, e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-400"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Brandior fees (brand fee on top, creator commission) and their preview live on Finance → Commission. */}
      <p className="text-xs text-gray-500">
        Brandior fees are set on <span className="font-semibold">Finance → Commission</span>.
      </p>
    </div>
  );
}
