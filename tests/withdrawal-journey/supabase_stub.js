// Stands in for src/lib/supabase.js: forwards to the per-user isolated PostgREST client set by the test.
export const supabase = new Proxy({}, { get: (_, k) => { const c = globalThis.__sb; const v = c[k]; return typeof v === 'function' ? v.bind(c) : v } })
