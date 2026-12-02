import { useEffect, useCallback, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'

// Brand-wide creator shortlist ("Saved Talents" / ☆ Shortlist), stored in brand_saved_creators.
//
// One module-level store shared by every component on the page: the brand's saved creator IDs are
// loaded ONCE (Marketplace / Find Creators render one hook per card), every card reads the same
// set, and a toggle updates all of them immediately. Rows hold IDs only — creator details are read
// live from profiles. Private to the brand (RLS: brand_id = auth.uid()); never touches
// job_applications.status and never notifies the creator.
//
// Interface kept from the old localStorage hook: { favorites, toggle(talent), isFav(id) }.
//   favorites — only filled when called with { withProfiles: true } (Saved Talents)
//   toggle    — async; resolves { ok: true, saved } or { ok: false, reason: 'login' | 'error' }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STALE_MS = 60_000
const PROFILE_FIELDS = 'id, full_name, avatar_url, creator_avatar_url, handle, tier, niches, total_followers, avg_rating, location, min_price'

const store = {
  userId: undefined,   // whose list is loaded (undefined = not resolved yet)
  ids: new Set(),      // saved creator ids
  order: [],           // newest first (for Saved Talents)
  loadedAt: 0,
  loading: null,       // in-flight load promise (dedupes concurrent loads)
  profiles: new Map(), // creator id → display object (Saved Talents only)
  profilesLoading: null,
  desired: new Map(),  // creator id → wanted state while a save/remove is in flight
  inflight: new Map(), // creator id → sync promise (one per creator at a time)
  version: 0,
  listeners: new Set(),
}
const emit = () => { store.version++; store.listeners.forEach(l => l()) }
const subscribe = (l) => { store.listeners.add(l); return () => store.listeners.delete(l) }
const getVersion = () => store.version

async function currentUserId() {
  try { const { data } = await supabase.auth.getSession(); return data?.session?.user?.id || null }
  catch { return null }
}

function reset(userId) {
  store.userId = userId
  store.ids = new Set(); store.order = []; store.loadedAt = 0; store.loading = null
  store.profiles = new Map(); store.profilesLoading = null; store.desired.clear()
  emit()
}

// Logging out / switching accounts must never show the previous user's list
supabase.auth.onAuthStateChange((_event, session) => {
  const uid = session?.user?.id || null
  if (store.userId !== undefined && uid !== store.userId) {
    reset(uid)
    if (uid && store.listeners.size) ensureLoaded(true)
  }
})

function applyLocal(id, saved) {
  if (saved) { store.ids.add(id); store.order = [id, ...store.order.filter(x => x !== id)] }
  else { store.ids.delete(id); store.order = store.order.filter(x => x !== id) }
}

async function ensureLoaded(force = false) {
  const uid = await currentUserId()
  if (uid !== store.userId) reset(uid)
  if (!uid) return
  if (store.loading) return store.loading
  if (!force && store.loadedAt && Date.now() - store.loadedAt < STALE_MS) return
  store.loading = (async () => {
    const { data, error } = await supabase
      .from('brand_saved_creators')
      .select('creator_id, created_at')
      .order('created_at', { ascending: false })
    if (!error && store.userId === uid) {
      store.ids = new Set((data || []).map(r => r.creator_id))
      store.order = (data || []).map(r => r.creator_id)
      for (const [id, want] of store.desired) applyLocal(id, want)   // keep in-flight changes
      store.loadedAt = Date.now()
    }
    store.loading = null
    emit()
  })()
  return store.loading
}

// Bring the server in line with the LATEST wanted state for one creator (handles rapid clicks).
async function sync(id) {
  try {
    while (store.desired.has(id)) {
      const want = store.desired.get(id)
      const { error } = want
        ? await supabase.from('brand_saved_creators').insert({ creator_id: id })   // brand_id = auth.uid() (default + RLS)
        : await supabase.from('brand_saved_creators').delete().eq('creator_id', id)
      if (error && !(want && error.code === '23505')) {   // 23505 = already saved → fine
        store.desired.delete(id)
        await ensureLoaded(true)                          // fall back to the server's truth
        break
      }
      if (store.desired.get(id) === want) store.desired.delete(id)   // nothing newer was queued
    }
  } finally {
    store.inflight.delete(id)
    emit()
  }
}

async function toggleId(id) {
  if (!id || !UUID_RE.test(id)) return { ok: false, reason: 'error' }
  const uid = await currentUserId()
  if (!uid) return { ok: false, reason: 'login' }
  if (uid !== store.userId || !store.loadedAt) await ensureLoaded(true)
  const want = !store.ids.has(id)
  applyLocal(id, want)
  store.desired.set(id, want)
  if (!store.inflight.has(id)) store.inflight.set(id, sync(id))
  emit()
  return { ok: true, saved: want }
}

// Saved Talents: current profile data for the saved ids (fetches only ones not loaded yet)
async function loadProfiles() {
  const missing = store.order.filter(id => !store.profiles.has(id))
  if (!missing.length || store.profilesLoading) return store.profilesLoading
  store.profilesLoading = (async () => {
    const { data } = await supabase.from('profiles').select(PROFILE_FIELDS).in('id', missing)
    for (const id of missing) store.profiles.set(id, null)   // not returned → skip, don't refetch forever
    for (const p of data || []) {
      const avatar = p.creator_avatar_url || p.avatar_url || null
      store.profiles.set(p.id, {
        _id: p.id, id: p.id, name: p.full_name?.trim() || 'Creator', handle: p.handle || '',
        avatar, avatar_url: avatar, tier: p.tier || null, niches: p.niches || [],
        totalFollowers: p.total_followers || 0, avgRating: Number(p.avg_rating) || 0,
        location: p.location || '', minPrice: Number(p.min_price) || 0,
      })
    }
    store.profilesLoading = null
    emit()
  })()
  return store.profilesLoading
}

export function useFavorites({ withProfiles = false } = {}) {
  const version = useSyncExternalStore(subscribe, getVersion)

  useEffect(() => { ensureLoaded() }, [])
  useEffect(() => { if (withProfiles) loadProfiles() }, [withProfiles, version])

  const toggle = useCallback((talent) => toggleId(talent?._id || talent?.id), [])
  const isFav = useCallback((id) => store.ids.has(id), [version])   // eslint-disable-line react-hooks/exhaustive-deps

  const favorites = withProfiles
    ? store.order.filter(id => store.ids.has(id)).map(id => store.profiles.get(id)).filter(Boolean)
    : []

  return { favorites, toggle, isFav, loaded: !!store.loadedAt, savedCount: store.ids.size }
}

// ── One-time import of the old browser-only favourites ─────────────────────────────────────────
// localStorage `brandior_favorites` held whole objects, shared by every account on the browser,
// and mixed brands' saved creators with creators' saved campaigns. Import is therefore opt-in,
// only for the signed-in brand, and only for IDs that are real creator profiles (campaign IDs and
// deleted/malformed entries never match). The browser data is left untouched.
const LEGACY_KEY = 'brandior_favorites'
const importFlagKey = (uid) => `brandior_shortlist_import_done_${uid}`

export async function findImportableCreators() {
  const uid = await currentUserId()
  if (!uid) return { uid: null, ids: [] }
  try { if (localStorage.getItem(importFlagKey(uid))) return { uid, ids: [] } } catch { return { uid, ids: [] } }
  let raw = []
  try { raw = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]') } catch { raw = [] }
  if (!Array.isArray(raw)) return { uid, ids: [] }
  const candidates = [...new Set(raw
    .filter(e => e && typeof e === 'object')
    .map(e => String(e._id || e.id || ''))
    .filter(id => UUID_RE.test(id) && id !== uid))]
  if (!candidates.length) return { uid, ids: [] }
  await ensureLoaded()
  const { data } = await supabase.from('profiles').select('id').in('id', candidates).eq('has_creator_access', true)
  const ids = (data || []).map(p => p.id).filter(id => !store.ids.has(id))
  return { uid, ids }
}

export async function importCreators(ids) {
  const uid = await currentUserId()
  if (!uid) return { ok: false, imported: 0 }
  let imported = 0
  for (const id of ids) {
    if (!UUID_RE.test(id) || store.ids.has(id)) continue
    const { error } = await supabase.from('brand_saved_creators').insert({ creator_id: id })
    if (!error || error.code === '23505') imported++
  }
  markImportDone(uid)
  await ensureLoaded(true)
  return { ok: true, imported }
}

export function markImportDone(uid) {
  try { if (uid) localStorage.setItem(importFlagKey(uid), new Date().toISOString()) } catch { /* ignore */ }
}
