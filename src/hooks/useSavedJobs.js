import { useState, useCallback } from 'react'

// Creator → saved campaigns on Find Work (browser-only, unchanged behaviour).
// This used to live in useFavorites, which shared the `brandior_favorites` key with brands' saved
// creators. Saved creators now live in the database (brand_saved_creators); saved campaigns stay
// here under the same key so nobody's existing saved jobs are lost.
const KEY = 'brandior_favorites'

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] }
}

export function useSavedJobs() {
  const [saved, setSaved] = useState(load)

  const toggle = useCallback((job) => {
    setSaved(prev => {
      const id = job._id || job.id
      const exists = prev.some(f => (f._id || f.id) === id)
      const next = exists ? prev.filter(f => (f._id || f.id) !== id) : [...prev, job]
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const isFav = useCallback((id) => {
    return saved.some(f => (f._id || f.id) === id)
  }, [saved])

  return { favorites: saved, toggle, isFav }
}
