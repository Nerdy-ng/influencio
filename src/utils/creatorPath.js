// Public profile URL for a creator: /creators/<handle> (handles are unique — profiles_handle_key),
// falling back to the profile ID when there is no handle or it has characters that don't belong in a URL.
const CLEAN_HANDLE = /^[A-Za-z0-9_.-]+$/

export function cleanHandle(handle) {
  const h = String(handle ?? '').trim().replace(/^@+/, '')
  return h && CLEAN_HANDLE.test(h) ? h : null
}

export function creatorPath(c) {
  const h = cleanHandle(c?.handle ?? c?.username)
  if (h) return `/creators/${h}`
  const id = c?._id || c?.id
  return id ? `/creators/${id}` : '/creators/me'
}
