import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Identity verification (IdentifyOrg + Rubies BVN/NIN) opens for a creator only after their first completed
// collab (decided 2026-12-10). The server enforces it (creator_can_start_verification in the verification
// Edge Functions); this hook only decides whether to SHOW the verification steps.
// Returns null while loading, then true / false. Errors count as locked (the server would refuse anyway).
export function useVerificationUnlocked() {
  const [unlocked, setUnlocked] = useState(null)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('my_verification_unlocked')
      .then(({ data, error }) => { if (!cancelled) setUnlocked(!error && data === true) })
      .catch(() => { if (!cancelled) setUnlocked(false) })
    return () => { cancelled = true }
  }, [])
  return unlocked
}

export const VERIFICATION_LOCKED_TEXT = 'Identity verification opens after your first completed collab.'
