// "Minimum amounts" admin screen: pure helpers (no React, no network) so they can be tested on their own.
// Owner rule (2026-12-16): ONE setting, the minimum for a new collab (a first or direct booking). An admin can change
// it at any time, to any amount, effective immediately. The creator-rate minimum (the lowest price on a rate card) is
// tied to it: always the same number. The withdrawal minimum is fixed. The only checks are a typo guard: whole naira
// of at least ₦1, and a change of more than 10 times (up or down) must be typed a second time. The server
// (admin-platform-minimums → admin_set_platform_minimum) applies the same checks again.

export const SETTING_LABEL = 'Minimum for a new collab';
export const SETTING_NOTE =
  'The smallest first or direct booking of a collaboration. Creators’ lowest rate card price follows the same amount. ' +
  'Collabs already agreed keep the minimum they were made under.';
export const WITHDRAWAL_LABEL = 'Minimum withdrawal';
export const WITHDRAWAL_NOTE = 'Fixed at ₦5,000.';

export const BIG_CHANGE_FACTOR = 10;

export const formatNaira = (n) => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)))
  ? '—' : '₦' + Number(n).toLocaleString('en-NG');

/** Reads what the admin typed: "₦25,000", "25000" and " 25 000 " all mean 25000. Returns { amount } or { error }. */
export function parseAmount(raw) {
  const s = String(raw ?? '').replace(/[₦,\s]/g, '');
  if (s === '') return { error: 'Enter an amount in naira.' };
  if (!/^\d+(\.\d+)?$/.test(s)) return { error: 'Enter an amount in naira, using numbers only.' };
  const amount = Number(s);
  if (!Number.isInteger(amount)) return { error: 'Use whole naira (no kobo).' };
  if (amount < 1) return { error: 'The minimum must be at least ₦1.' };
  if (!Number.isSafeInteger(amount)) return { error: 'That amount is too large.' };
  return { amount };
}

/** True when the new amount is more than 10 times the current one, or less than a tenth of it. */
export function isBigChange(current, amount) {
  const c = Number(current);
  if (!Number.isFinite(c) || c <= 0) return false;
  return amount > c * BIG_CHANGE_FACTOR || amount * BIG_CHANGE_FACTOR < c;
}

/**
 * Checks one change before it is sent. `confirmRaw` is the second box, shown only for a big change.
 * Returns { amount, confirm_amount } ready to send, or { error }, or { needsConfirm: true } when the second box is
 * still empty.
 */
export function checkChange({ current, raw, confirmRaw }) {
  const parsed = parseAmount(raw);
  if (parsed.error) return parsed;
  const { amount } = parsed;
  if (Number(current) === amount) return { error: `It is already ${formatNaira(amount)}.` };
  if (!isBigChange(current, amount)) return { amount, confirm_amount: null };
  if (String(confirmRaw ?? '').trim() === '') return { needsConfirm: true, amount };
  const again = parseAmount(confirmRaw);
  if (again.error || again.amount !== amount) {
    return { error: 'The two amounts don’t match. Type the new amount again exactly.' };
  }
  return { amount, confirm_amount: amount };
}

/** A refusal from the server, in plain English. */
export function messageFor(reply) {
  switch (reply?.error) {
    case 'unauthorized':
    case 'session_expired':  return 'Your admin session has ended. Please sign in again.';
    case 'not_admin':
    case 'forbidden':        return 'Only admins can change the minimum for a new collab.';
    case 'invalid_amount':   return 'The minimum must be a whole naira amount of at least ₦1.';
    case 'confirm_required': return `That is more than ${BIG_CHANGE_FACTOR} times the current amount (${formatNaira(reply.current)} → ${formatNaira(reply.amount)}). Type the new amount a second time to confirm.`;
    case 'confirm_mismatch': return 'The two amounts don’t match. Type the new amount again exactly.';
    case 'unchanged':        return 'That is already the current amount. Nothing was changed.';
    case 'unexpected_fields':
    case 'invalid_request':  return 'The request was not accepted. Refresh the page and try again.';
    default:                 return reply?.message || 'Something went wrong. Nothing was changed. Please try again.';
  }
}

// What pages show until the server answers, or if it can't be reached (the server enforces the real amounts).
export const FALLBACK_MINIMUMS = { booking: 20000, creator_rate: 20000, withdrawal: 5000 };

/**
 * Turns public_platform_minimums rows into { booking, creator_rate, withdrawal }; anything missing or invalid keeps the
 * fallback. The creator-rate minimum is tied to the collab minimum, so it always equals `booking` here.
 */
export function minimumsFromRows(rows) {
  const out = { ...FALLBACK_MINIMUMS };
  for (const r of Array.isArray(rows) ? rows : []) {
    const n = Number(r?.amount);
    if (r && (r.kind === 'booking' || r.kind === 'withdrawal') && Number.isSafeInteger(n) && n >= 1) out[r.kind] = n;
  }
  out.creator_rate = out.booking;
  return out;
}
