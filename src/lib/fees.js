// Brandior fees as shown to a brand: the creator's price plus the Brandior fee. The server prices every payment
// (public.fee_quote, configured on the admin Commission page); this only displays the brand's own quote
// (my_brand_fee_quote) so what the brand sees is what it is charged. The payment functions refuse a total that
// does not match their own quote.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { formatFeeRate, SERVICE_FEE_LABEL, SERVICE_FEE_NOTE, serviceFeeFor, allInPrice } from './feeFormat.js'

export { formatFeeRate, SERVICE_FEE_LABEL, SERVICE_FEE_NOTE, serviceFeeFor, allInPrice }

export async function fetchBrandFeeQuote(subtotal) {
  const amount = Number(subtotal)
  if (!(amount > 0)) return null
  const { data, error } = await supabase.rpc('my_brand_fee_quote', { p_subtotal: amount })
  if (error || !data?.ok) throw new Error(data?.error || error?.message || 'fee_quote_unavailable')
  return {
    subtotal: Number(data.subtotal), brandFee: Number(data.brand_fee), total: Number(data.total),
    rate: data.brand_rate, rateLabel: formatFeeRate(data.brand_rate),
  }
}

// { quote, loading, error } for a price; re-quotes when the price changes, ignores stale answers.
export function useBrandFeeQuote(subtotal) {
  const [state, setState] = useState({ quote: null, loading: Number(subtotal) > 0, error: null })
  useEffect(() => {
    let live = true
    if (!(Number(subtotal) > 0)) { setState({ quote: null, loading: false, error: null }); return }
    setState(s => ({ ...s, loading: true, error: null }))
    fetchBrandFeeQuote(subtotal)
      .then(quote => { if (live) setState({ quote, loading: false, error: null }) })
      .catch(e => { if (live) setState({ quote: null, loading: false, error: e }) })
    return () => { live = false }
  }, [subtotal])
  return state
}

// The signed-in brand's own service-fee rate ({ type, value }), fetched once per page load and shared, so price
// lists can show all-in "From" prices without one request per card. null until known (or when unavailable).
let ratePromise = null
export function fetchBrandFeeRate() {
  if (!ratePromise) {
    ratePromise = supabase.rpc('my_brand_fee_quote', { p_subtotal: 100000 })
      .then(({ data, error }) => (error || !data?.ok ? null : data.brand_rate || null))
      .catch(() => null)
    ratePromise.then(r => { if (!r) ratePromise = null })   // retry later if it failed
  }
  return ratePromise
}
export function useBrandFeeRate() {
  const [rate, setRate] = useState(null)
  useEffect(() => { let live = true; fetchBrandFeeRate().then(r => { if (live) setRate(r) }); return () => { live = false } }, [])
  return rate
}
