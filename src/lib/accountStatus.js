// Account status (active / suspended / banned / deleted).
// Changed only through the admin-user-suspend Edge Function, which also blocks or restores sign-in.

export const ACCOUNT_UNAVAILABLE_MESSAGE = 'This account is unavailable right now. Please contact support.'

// The admin-user-suspend action that puts an account into each status.
export const ACTION_FOR_STATUS = { active: 'unsuspend', suspended: 'suspend', banned: 'ban', deleted: 'delete' }

/** A sign-in error that means the account is blocked (Supabase Auth reports it as user_banned). */
export function isAccountBlockedError(error) {
  if (!error) return false
  return error.code === 'user_banned' || error.error_code === 'user_banned' || /\bbanned\b/i.test(String(error.message || ''))
}

/** Google sign-in for a blocked account returns to the site with the error in the query string or the hash. */
export function accountBlockedInUrl(search = '', hash = '') {
  for (const raw of [search, hash]) {
    const p = new URLSearchParams(String(raw).replace(/^[?#]/, ''))
    if (p.get('error_code') === 'user_banned' || /\bbanned\b/i.test(p.get('error_description') || '')) return true
  }
  return false
}

const BLOCKED_KEY = 'brandiór_account_blocked'
// Called once at start-up, before the redirect to /login drops the query string and hash.
export function rememberAccountBlockedFromUrl(loc = window.location) {
  try { if (accountBlockedInUrl(loc.search, loc.hash)) sessionStorage.setItem(BLOCKED_KEY, '1') } catch { /* ignore */ }
}
/** Read once by the login page. */
export function takeAccountBlocked() {
  try {
    const v = sessionStorage.getItem(BLOCKED_KEY)
    sessionStorage.removeItem(BLOCKED_KEY)
    return v === '1'
  } catch { return false }
}

/** Calls admin-user-suspend. Returns { ok: true, status } or { ok: false, message }. */
export async function setAccountStatus(supabase, adminToken, userId, action, reason) {
  const { data, error } = await supabase.functions.invoke('admin-user-suspend', {
    body: reason ? { user_id: userId, action, reason } : { user_id: userId, action },
    headers: { 'x-admin-token': adminToken },
  })
  if (error || !data?.ok) {
    let msg = data?.error
    try { msg = msg || (await error?.context?.json())?.error } catch { /* ignore */ }
    return { ok: false, message: msg || error?.message || 'unknown error' }
  }
  return { ok: true, status: data.status }
}
