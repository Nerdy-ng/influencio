// Brandior fees as shown to a brand: the creator's price plus the Brandior fee. The server prices every payment
// (public.fee_quote, configured on the admin Commission page); this only displays the brand's own quote
// (my_brand_fee_quote) so what the brand sees is what it is charged. The payment functions refuse a total that
// does not match their own quote.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { formatFeeRate } from './feeFormat.js'

export { formatFeeRate }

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
