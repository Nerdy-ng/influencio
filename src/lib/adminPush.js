import { supabase } from './supabase'
import { getAdminToken } from './adminAuth'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Sends an admin notification through the admin-send-push edge function (push + in-app + history).
// Browsers cannot call Expo's push API directly (no CORS), so the panels must not send it themselves.
//   audience: 'all' | 'creator' | 'brand' | 'user'
//   recipient (audience 'user'): a user id or an email address
// → { ok: true, recipients, push_sent, push_failed, no_token, in_app, errors } | { ok: false, error }
export async function sendAdminPush({ audience, recipient, niche, city, title, body }) {
  const payload = { audience, title, body, niche: niche || undefined, city: city || undefined }
  if (audience === 'user') {
    const r = String(recipient || '').trim()
    if (UUID_RE.test(r)) payload.user_id = r
    else payload.email = r
  }
  const { data, error } = await supabase.functions.invoke('admin-send-push', {
    body: payload,
    headers: { 'x-admin-token': getAdminToken() },
  })
  if (!error && data?.ok) return data
  let msg = data?.error
  try { msg = msg || (await error?.context?.json())?.error } catch { /* ignore */ }
  return { ok: false, error: msg || error?.message || 'send_failed' }
}

const ERROR_TEXT = {
  user_not_found: 'No user found with that email or ID.',
  user_not_active: 'That account is suspended, banned or deleted.',
  forbidden: 'Only admins can send notifications.',
  unauthorized: 'Your admin session has expired. Sign in again.',
  session_expired: 'Your admin session has expired. Sign in again.',
}
export const pushErrorText = (code) => ERROR_TEXT[code] || `Could not send: ${code}`

export function pushResultText(r) {
  if (!r.recipients) return 'No matching users.'
  const parts = [`${r.recipients} user${r.recipients !== 1 ? 's' : ''}`, `${r.push_sent} push delivered`]
  if (r.push_failed) parts.push(`${r.push_failed} push failed`)
  if (r.no_token) parts.push(`${r.no_token} without push (in-app only)`)
  return parts.join(' · ')
}
