import { supabase } from './supabase'

// Brand names are PUBLIC (owner decision 2026-12-12, reversing the 2026-12-10 "only once paid" rule):
//  • A brand's public name is its brand (company) name, for everyone. get_brand_company_names() returns it for
//    every brand (migration 20261212120000), and the database keeps profiles.full_name = company_name for brands.
//  • The owner's personal name (owner_name / first_name / last_name) stays private.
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
