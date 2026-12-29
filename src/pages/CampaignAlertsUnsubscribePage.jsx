import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'

// Opened from the "Stop campaign alert emails" link in new-campaign alert emails.
// Nothing changes on page load (mail scanners open links); the creator presses a button.
// In-app alerts continue; only the emails stop.
const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/campaign-alerts`
const HEADERS = { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY }

export default function CampaignAlertsUnsubscribePage() {
  const [params] = useSearchParams()
  const u = params.get('u') || ''
  const t = params.get('t') || ''
  const [state, setState] = useState('loading') // loading | subscribed | unsubscribed | invalid | error
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!u || !t) { setState('invalid'); return }
    fetch(`${FN_URL}?u=${encodeURIComponent(u)}&t=${encodeURIComponent(t)}`, { headers: HEADERS })
      .then(async r => {
        if (r.status === 403) return setState('invalid')
        if (!r.ok) return setState('error')
        const d = await r.json()
        setState(d.subscribed ? 'subscribed' : 'unsubscribed')
      })
      .catch(() => setState('error'))
  }, [u, t])

  async function change(action) {
    setBusy(true)
    try {
      const r = await fetch(FN_URL, { method: 'POST', headers: HEADERS, body: JSON.stringify({ action, u, t }) })
      if (r.status === 403) { setState('invalid'); return }
      if (!r.ok) { setState('error'); return }
      const d = await r.json()
      setState(d.subscribed ? 'subscribed' : 'unsubscribed')
    } catch {
      setState('error')
    } finally {
      setBusy(false)
    }
  }

  const btn = 'inline-block rounded-full px-7 py-3 text-sm font-bold text-white disabled:opacity-60'

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-16" style={{ background: '#f0ebf8' }}>
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-black tracking-widest mb-6" style={{ color: '#0e0020' }}>BRANDIOR</p>

        {state === 'loading' && <p className="text-sm text-gray-500">Loading…</p>}

        {state === 'subscribed' && (<>
          <h1 className="text-xl font-black mb-3" style={{ color: '#1a0a2e' }}>Stop campaign alert emails?</h1>
          <p className="text-sm text-gray-500 mb-6">
            We email you when a brand posts a campaign in your niche. You'll still see new campaigns in your Brandior notifications.
          </p>
          <button className={btn} style={{ background: '#7c3aed' }} disabled={busy} onClick={() => change('unsubscribe')}>
            {busy ? 'Saving…' : 'Stop these emails'}
          </button>
        </>)}

        {state === 'unsubscribed' && (<>
          <h1 className="text-xl font-black mb-3" style={{ color: '#1a0a2e' }}>You won't get campaign alert emails</h1>
          <p className="text-sm text-gray-500 mb-6">You'll still see new campaigns in your Brandior notifications.</p>
          <button className={btn} style={{ background: '#0e0020' }} disabled={busy} onClick={() => change('resubscribe')}>
            {busy ? 'Saving…' : 'Turn emails back on'}
          </button>
        </>)}

        {state === 'invalid' && (<>
          <h1 className="text-xl font-black mb-3" style={{ color: '#1a0a2e' }}>This link isn't valid</h1>
          <p className="text-sm text-gray-500">
            Please use the link in your most recent email, or contact{' '}
            <a href="mailto:support@brandior.africa" className="font-semibold" style={{ color: '#7c3aed' }}>support@brandior.africa</a>.
          </p>
        </>)}

        {state === 'error' && (<>
          <h1 className="text-xl font-black mb-3" style={{ color: '#1a0a2e' }}>Something went wrong</h1>
          <p className="text-sm text-gray-500">Please try again in a moment.</p>
        </>)}

        <p className="mt-8 text-xs text-gray-400"><Link to="/">brandior.africa</Link></p>
      </div>
    </div>
  )
}
