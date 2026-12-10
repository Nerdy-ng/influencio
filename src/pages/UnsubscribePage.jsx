// /unsubscribe?e=<email>&t=<token> — reached from the "Unsubscribe" link in Brandior marketing email.
// One click on the button adds the address to the "do not email" list (edge function email-unsubscribe,
// which checks the signed token). No login. Account and payment emails keep coming.
// The page never unsubscribes on load: mail scanners open links automatically, so a person must press the button.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const darkPurple = '#4c1d95'
const muted = '#6b7280'

async function call(method, email, token, action) {
  const qs = `e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`
  const res = await fetch(`${SUPABASE_URL}/functions/v1/email-unsubscribe?${qs}`, {
    method,
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    ...(method === 'POST' ? { body: JSON.stringify({ email, token, action }) } : {}),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'failed')
  return body
}

export default function UnsubscribePage() {
  const [params] = useSearchParams()
  const email = (params.get('e') || '').trim().toLowerCase()
  const token = params.get('t') || ''
  // loading | ask | done | resubscribed | invalid | error
  const [state, setState] = useState(email && token ? 'loading' : 'invalid')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!email || !token) return
    call('GET', email, token)
      .then(r => setState(r.unsubscribed ? 'done' : 'ask'))
      .catch(e => setState(e.message === 'invalid_link' ? 'invalid' : 'ask'))
  }, [email, token])

  async function act(action) {
    setBusy(true)
    try {
      const r = await call('POST', email, token, action)
      setState(r.unsubscribed ? 'done' : 'resubscribed')
    } catch (e) {
      setState(e.message === 'invalid_link' ? 'invalid' : 'error')
    } finally {
      setBusy(false)
    }
  }

  const button = (label, onClick, primary = true) => (
    <button onClick={onClick} disabled={busy}
      className="w-full py-3 rounded-xl text-sm font-bold disabled:opacity-60"
      style={primary ? { backgroundColor: darkPurple, color: '#fff' } : { backgroundColor: '#fff', color: darkPurple, border: '1px solid #e9d5ff' }}>
      {busy ? 'Please wait…' : label}
    </button>
  )

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: '#f3eeff' }}>
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-8">
          <img src="/brandior-logo-dark.png" alt="Brandior" className="h-8 object-contain" />
        </div>
        <div className="bg-white rounded-2xl shadow-sm p-8 text-center" style={{ border: '1px solid #e9d5ff' }}>
          {state === 'loading' && (
            <div className="py-4">
              <div className="w-8 h-8 rounded-full border-4 border-purple-200 border-t-purple-600 animate-spin mx-auto" />
            </div>
          )}

          {state === 'ask' && (<>
            <h1 className="text-xl font-black mb-2" style={{ color: darkPurple }}>Unsubscribe from Brandior updates?</h1>
            <p className="text-sm mb-6" style={{ color: muted }}>
              We'll stop sending announcements, newsletters and reminders to <strong className="break-all">{email}</strong>.
              You'll still get emails about your account, collabs and payments.
            </p>
            {button('Unsubscribe', () => act('unsubscribe'))}
          </>)}

          {state === 'done' && (<>
            <h1 className="text-xl font-black mb-2" style={{ color: darkPurple }}>You're unsubscribed</h1>
            <p className="text-sm mb-6" style={{ color: muted }}>
              <strong className="break-all">{email}</strong> won't get Brandior updates any more.
              You'll still get emails about your account, collabs and payments.
            </p>
            {button('Changed your mind? Resubscribe', () => act('resubscribe'), false)}
          </>)}

          {state === 'resubscribed' && (<>
            <h1 className="text-xl font-black mb-2" style={{ color: darkPurple }}>You're subscribed again</h1>
            <p className="text-sm" style={{ color: muted }}>
              <strong className="break-all">{email}</strong> will get Brandior updates again.
            </p>
          </>)}

          {state === 'invalid' && (<>
            <h1 className="text-xl font-black mb-2" style={{ color: darkPurple }}>This link doesn't work</h1>
            <p className="text-sm" style={{ color: muted }}>
              Please use the Unsubscribe link in one of our emails, or write to{' '}
              <a href="mailto:support@brandior.africa" className="font-semibold" style={{ color: darkPurple }}>support@brandior.africa</a>.
            </p>
          </>)}

          {state === 'error' && (<>
            <h1 className="text-xl font-black mb-2" style={{ color: darkPurple }}>Something went wrong</h1>
            <p className="text-sm mb-6" style={{ color: muted }}>
              Please try again in a moment, or write to{' '}
              <a href="mailto:support@brandior.africa" className="font-semibold" style={{ color: darkPurple }}>support@brandior.africa</a>.
            </p>
            {button('Try again', () => act('unsubscribe'))}
          </>)}
        </div>
      </div>
    </div>
  )
}
