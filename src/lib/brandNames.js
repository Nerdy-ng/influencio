import { supabase } from './supabase'

// Brand privacy (decided 2026-12-10):
//  • A brand's company name is private. Creators see it only once the brand has PAID them for a collab;
//    the database function get_brand_company_names() returns it only in that case (and to the brand itself).
//  • Otherwise creators see the brand owner's name (profiles.full_name) — and only for brands they're allowed
//    to see (contacted them, they applied to its post, or it has an open public post). Others: "Brand".
// Screens load brand rows WITHOUT company_name, then call attachBrandCompanyNames() so the usual
// `brand.company_name || brand.full_name || 'Brand'` display keeps working.

// { brandId: companyName } for the brands whose company name this user may see. {} on any error
// (e.g. before the database function exists), so screens fall back to the owner's name.
export async function fetchBrandCompanyNames(brandIds) {
  const ids = [...new Set((brandIds || []).filter(Boolean))]
  if (!ids.length) return {}
  try {
    const { data, error } = await supabase.rpc('get_brand_company_names', { p_brand_ids: ids })
    if (error || !Array.isArray(data)) return {}
    return Object.fromEntries(data.filter(r => r?.company_name).map(r => [r.brand_id, r.company_name]))
  } catch {
    return {}
  }
}

// Sets `company_name` on each brand object (with an `id`) the user may see it for; clears it otherwise.
// Mutates and returns the same objects.
export async function attachBrandCompanyNames(brands) {
  const list = (brands || []).filter(b => b && b.id)
  const names = await fetchBrandCompanyNames(list.map(b => b.id))
  for (const b of list) b.company_name = names[b.id] || null
  return brands
}
