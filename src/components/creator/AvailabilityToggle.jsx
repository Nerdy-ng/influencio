import { useState } from 'react'
import { supabase } from '../../lib/supabase'

// "Open to new campaigns" switch (profiles.available_for_hire).
// Turning it OFF asks for confirmation first — when it's off, brands see "Unavailable" on the
// creator's profile and the creator is hidden from the "Available only" filter on Find Creators.
// Saves straight to the profile; if the save fails the switch goes back to where it was.
export default function AvailabilityToggle({ value, onChange }) {
  const on = value !== false
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(next) {
    setConfirming(false); setError(''); setSaving(true)
    onChange(next)
    const { data: { user } } = await supabase.auth.getUser()
    const { error: err } = user
      ? await supabase.from('profiles').update({ available_for_hire: next }).eq('id', user.id)
      : { error: true }
    setSaving(false)
    if (err) { onChange(!next); setError("Couldn't save — please try again.") }
  }

  return (
    <div className="py-4 px-5 rounded-2xl"
      style={{ backgroundColor: '#0d0020', border: `1px solid ${on ? 'rgba(34,197,94,0.25)' : 'rgba(255,255,255,0.08)'}` }}>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-white">Open to new campaigns</p>
          <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.45)' }}>
            {on ? 'On — brands see you as Available for hire.' : 'Off — brands see you as Unavailable.'}
          </p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label="Open to new campaigns"
          disabled={saving}
          onClick={() => (on ? setConfirming(true) : save(true))}
          className="flex items-center gap-2 flex-shrink-0 disabled:opacity-60">
          <span className="text-xs font-bold w-6 text-right" style={{ color: on ? '#22c55e' : 'rgba(255,255,255,0.4)' }}>{on ? 'On' : 'Off'}</span>
          <span className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
            style={{ backgroundColor: on ? '#22c55e' : 'rgba(255,255,255,0.15)', boxShadow: on ? '0 0 12px rgba(34,197,94,0.35)' : 'none' }}>
            <span className="inline-block h-5 w-5 rounded-full bg-white shadow transition-transform"
              style={{ transform: on ? 'translateX(22px)' : 'translateX(2px)' }} />
          </span>
        </button>
      </div>

      {confirming && (
        <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <p className="text-sm font-semibold text-white mb-1">Turn off new campaigns?</p>
          <p className="text-xs mb-3" style={{ color: 'rgba(255,255,255,0.55)' }}>
            Brands will see you as <b className="text-white">Unavailable</b>, and you won't appear when they filter for available creators. You can turn it back on any time.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirming(false)}
              className="flex-1 py-2 rounded-lg text-xs font-bold text-white" style={{ backgroundColor: '#22c55e' }}>
              Keep me available
            </button>
            <button type="button" onClick={() => save(false)}
              className="flex-1 py-2 rounded-lg text-xs font-bold" style={{ color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.2)' }}>
              Turn off
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-xs mt-2" style={{ color: '#f87171' }}>{error}</p>}
    </div>
  )
}
