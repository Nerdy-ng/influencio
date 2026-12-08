import { supabase } from './supabase'

/**
 * Save fields on the signed-in user's OWN profile: update, and insert only when no row exists yet (so saves
 * still work before the row is created). Not an upsert: an upsert needs SELECT permission on every column it
 * writes, and owner-only columns (phone, names, website, pricing, …) are not selectable from the table.
 * Resolves { data: null, error }. (Signed-in user's OWN row only. Admin panels must use adminUpdateProfile.)
 */
export async function saveProfile(userId, fields) {
  const { id: _ignored, ...rest } = fields
  const upd = await supabase.from('profiles').update(rest).eq('id', userId).select('id')
  if (upd.error) return { data: null, error: upd.error }
  if ((upd.data ?? []).length > 0) return { data: null, error: null }
  const ins = await supabase.from('profiles').insert({ ...rest, id: userId })
  if (ins.error?.code === '23505') {           // created in the meantime: update it
    const again = await supabase.from('profiles').update(rest).eq('id', userId)
    return { data: null, error: again.error ?? null }
  }
  return { data: null, error: ins.error ?? null }
}

// ── Profile read boundary (security Phase 1) ──────────────────────────────────────────────────
// profiles is being locked down to a column allowlist (M2). Code that reads ANOTHER user's
// profile may only select these public columns. Never add owner-only fields here (payout
// accounts, wallet, phone, socials, website, referral code, pitch credits, …) or server-only
// ones (push_token, restrictions, status, force_logout_at, referral_*, rubies_escrow_ref).
export const PUBLIC_PROFILE_COLUMNS = [
  'id', 'handle', 'full_name', 'bio', 'location', 'avatar_url', 'creator_avatar_url',
  'professional_title', 'featured_video', 'portfolio', 'portfolio_hidden', 'bio_hidden', 'skills',
  'niches', 'platforms', 'content_types', 'content_styles', 'talent_types', 'hashtags', 'languages',
  'available_for_hire', 'min_price', 'gender', 'age',
  'tier', 'avg_rating', 'review_count', 'completed_campaigns', 'total_followers', 'avg_engagement',
  'identity_verified', 'identifyorg_verified', 'spark_earned', 'verified',
  'has_creator_access', 'has_brand_access', 'role',
  'company_name', 'owner_name', 'industry', 'created_at', 'updated_at',
].join(', ')

// Owner-only fields returned by get_my_private_profile() (M1). Listed here only for the
// deploy-order fallback below — keep in sync with the database function.
const PRIVATE_PROFILE_FIELDS = [
  'id', 'payout_accounts', 'wallet_balance', 'rubies_account_number', 'kyc_verified', 'phone',
  'phone_verified_at', 'first_name', 'last_name', 'socials', 'website', 'referral_code',
  'extra_pitches', 'handle_changed_at', 'wallet_kyc_attempted_at', 'active_workspace', 'pricing',
  'profile_complete', 'phyllo_user_id',
].join(', ')

/**
 * The signed-in user's OWN owner-only profile fields, via get_my_private_profile().
 * The function takes no user id — the database always uses auth.uid() — so it can never
 * return another user's data. Resolves { data, error }; data is null when signed out.
 */
export async function getMyPrivateProfile() {
  const { data, error } = await supabase.rpc('get_my_private_profile')
  if (!error) return { data: data ?? null, error: null }
  // Deploy-order safety: if this database doesn't have the function yet (M1 not applied),
  // fall back to the caller's own row. Disappears naturally once M1 is in place.
  if (error.code === 'PGRST202') {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { data: null, error: null }
    return supabase.from('profiles').select(PRIVATE_PROFILE_FIELDS).eq('id', user.id).maybeSingle()
  }
  return { data: null, error }
}

/**
 * Everything the signed-in user may see about their own profile (public columns + owner-only
 * fields) — used by "Download my data". Server-only fields are intentionally not included.
 */
export async function getMyFullProfile(userId) {
  const [{ data: pub }, { data: priv }] = await Promise.all([
    supabase.from('profiles').select(PUBLIC_PROFILE_COLUMNS).eq('id', userId).maybeSingle(),
    getMyPrivateProfile(),
  ])
  if (!pub && !priv) return null
  return { ...(pub || {}), ...(priv || {}) }
}

/**
 * What sign-in routing needs for the signed-in user: the public capability flags + role from the
 * table, and active_workspace (owner-only) from get_my_private_profile().
 * Resolves the profile object, or null when the user has no profile row — the same contract as the
 * previous direct select, which resolveWorkspaceDestination() relies on.
 */
export async function getMyRoutingProfile(userId) {
  const [{ data: pub }, { data: priv }] = await Promise.all([
    supabase.from('profiles').select('has_brand_access, has_creator_access, role').eq('id', userId).maybeSingle(),
    getMyPrivateProfile(),
  ])
  if (!pub) return null
  return { ...pub, active_workspace: priv?.active_workspace ?? null }
}

/** The signed-in user's referral code, generated by the database on first use (M1). */
export async function getMyReferralCode() {
  const { data, error } = await supabase.rpc('ensure_my_referral_code')
  if (!error) return data ?? null
  // Before M1: show the stored code if there is one; never generate codes in the browser.
  const { data: priv } = await getMyPrivateProfile()
  return priv?.referral_code ?? null
}
