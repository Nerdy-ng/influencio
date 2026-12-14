// Minimum amounts are locked in the admin panel (owner decision 2026-12-14). The old app_config.min_* keys were never
// read by the server, which enforces amounts fixed in code; they will be replaced by the admin-only "Minimum amounts"
// screen. Any save of app_config from the admin panel must carry these keys over exactly as stored.
export const MINIMUM_KEYS = ['min_collab_amount', 'min_creator_rate', 'min_withdrawal'];

/**
 * Returns a copy of `next` (the app_config about to be saved) whose minimum keys are exactly those in `stored` (the
 * app_config currently in the database): same value if stored, absent if not stored. Nothing else is changed.
 */
export function keepStoredMinimums(next, stored) {
  const out = { ...(next || {}) };
  const s = stored && typeof stored === 'object' ? stored : {};
  for (const k of MINIMUM_KEYS) {
    if (Object.prototype.hasOwnProperty.call(s, k)) out[k] = s[k];
    else delete out[k];
  }
  return out;
}
