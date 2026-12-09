import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getMyPrivateProfile } from '../../lib/profile'
import { logout } from '../../lib/logout'
import { cleanName, displayNameError, officialNameError, middleNameError } from '../../lib/creatorNames'

// "Confirm your details" — shown on creator pages until the creator has:
//  • confirmed their display name (set once; afterwards support changes it), and
//  • added their private first name, last name and phone (mandatory contact details; middle name optional).
// Can't be dismissed; Log out is available. Confirming the name goes through the
// confirm_my_creator_names() database function, which enforces the rules and the lock, and gives a
// creator with no profile link a system code (links never contain names — stops spammers).
const purple = '#7c3aed'

// Nigerian mobile number → "+234XXXXXXXXXX" ('' when it isn't one).
function normalisePhone(raw) {
  const d = String(raw ?? '').replace(/[\s()-]/g, '')
  let m = d.match(/^\+?234([789][01]\d{8})$/)
  if (m) return `+234${m[1]}`
  m = d.match(/^0([789][01]\d{8})$/)
  if (m) return `+234${m[1]}`
  return ''
}

const firstWord = (full) => {
  const w = cleanName(full).split(' ').map(x => x.replace(/[^\p{L}\p{M}]/gu, '')).find(x => Array.from(x.replace(/\p{M}/gu, '')).length >= 2) || ''
  return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ''
}

// `preview` (local design previews only): { state, form } shown without reading the database.
// Suggested official name from the name they signed up with: "Fegor Esther Mudiaga" → Fegor / Esther / Mudiaga,
// "Joan Peters" → Joan / – / Peters, "Linda" → Linda. Only a prefill — nothing is saved until they press Confirm.
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
function suggestOfficialName(full) {
  const words = cleanName(full).split(' ')
    .map(w => w.replace(/[^\p{L}\p{M}-]/gu, '').replace(/^-+|-+$/g, ''))
    .filter(Boolean).map(w => w.split('-').map(cap).join('-'))
  if (!words.length) return { first: '', middle: '', last: '' }
  if (words.length === 1) return { first: words[0], middle: '', last: '' }
  return { first: words[0], middle: words.slice(1, -1).join(' '), last: words[words.length - 1] }
}

export default function CreatorDetailsGate({ preview } = {}) {
  const [state, setState] = useState(preview?.state ?? null)   // null = hidden / not needed
  const [form, setForm] = useState(preview?.form ?? { name: '', first: '', middle: '', last: '', phone: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (preview) return
    let cancelled = false
    ;(async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user || cancelled) return
        const { data: row, error } = await supabase.from('profiles')
          .select('role, full_name, names_confirmed_at').eq('id', user.id).maybeSingle()
        // Any read problem (e.g. the database change isn't live yet) → never block the page.
        if (error || !row || cancelled) return
        if (String(row.role || '').toLowerCase() !== 'talent') return
        const { data: priv, error: privErr } = await getMyPrivateProfile()
        if (privErr || cancelled) return
        const needsNames = !row.names_confirmed_at
        const needsContact = !cleanName(priv?.first_name) || !cleanName(priv?.last_name) || !normalisePhone(priv?.phone)
        if (!needsNames && !needsContact) return
        const name = displayNameError(row.full_name) ? firstWord(row.full_name) : cleanName(row.full_name)
        // Prefill the official name only when none is saved yet — from the sign-up name (account metadata),
        // falling back to the current display name.
        const hasOfficial = cleanName(priv?.first_name) || cleanName(priv?.last_name)
        const guess = hasOfficial ? null : suggestOfficialName(user.user_metadata?.full_name || row.full_name)
        setForm({
          name,
          first: hasOfficial ? cleanName(priv?.first_name) : guess.first,
          middle: hasOfficial ? cleanName(priv?.middle_name) : guess.middle,
          last: hasOfficial ? cleanName(priv?.last_name) : guess.last,
          phone: priv?.phone || '',
        })
        setState({ userId: user.id, needsNames, needsContact })
      } catch { /* never block the page on an unexpected error */ }
    })()
    return () => { cancelled = true }
  }, [preview])

  if (!state) return null

  const set = (k) => (e) => {
    const v = e.target.value
    setForm(f => ({ ...f, [k]: v })); setErrors(er => ({ ...er, [k]: '', form: '' }))
  }

  async function confirm() {
    const er = {}
    if (state.needsNames) {
      er.name = displayNameError(form.name)
    }
    const phone = normalisePhone(form.phone)
    if (state.needsContact) {
      er.first = !cleanName(form.first) || !cleanName(form.last) ? 'Add your first and last name.' : (officialNameError(form.first, form.last) || middleNameError(form.middle))
      er.phone = phone ? '' : 'Enter a valid Nigerian phone number.'
    }
    if (Object.values(er).some(Boolean)) { setErrors(er); return }
    setSaving(true)
    try {
      if (state.needsNames) {
        const { error } = await supabase.rpc('confirm_my_creator_names', { p_display_name: cleanName(form.name) })
        if (error && !String(error.message).includes('already_confirmed')) {
          const msg = String(error.message || '')
          if (msg.includes('invalid_display_name')) setErrors({ name: displayNameError(form.name) || 'Display name can only contain letters and spaces.' })
          else setErrors({ form: 'Could not save. Please try again.' })
          return
        }
        setState(s => ({ ...s, needsNames: false }))
      }
      if (state.needsContact) {
        const { error } = await supabase.from('profiles')
          .update({ first_name: cleanName(form.first), middle_name: cleanName(form.middle) || null, last_name: cleanName(form.last), phone, updated_at: new Date().toISOString() })
          .eq('id', state.userId)
        if (error) { setErrors({ form: 'Could not save. Please try again.' }); return }
      }
      setState(null)
      // Pages that already loaded the old name / link pick up the confirmed values.
      if (state.needsNames) window.location.reload()
    } finally {
      setSaving(false)
    }
  }

  const label = 'block text-xs font-medium uppercase tracking-widest mb-1.5'
  const input = 'w-full px-3 py-2.5 rounded-xl text-base md:text-sm text-[#0F0020] outline-none bg-white'
  const box = (bad) => ({ border: `1.5px solid ${bad ? '#fca5a5' : '#e9d5ff'}` })
  const hint = (msg, text) => (
    <p className="text-[11px] mt-1 leading-snug" style={{ color: msg ? '#dc2626' : 'rgba(15,0,32,0.45)', fontWeight: msg ? 600 : 400 }}>{msg || text}</p>
  )

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(15,0,32,0.55)' }}
      role="dialog" aria-modal="true" aria-labelledby="confirm-details-title">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <h2 id="confirm-details-title" className="text-lg font-bold text-[#0F0020] mb-5">Confirm your details</h2>

        {state.needsNames && (
          <>
            <div className="mb-4">
              <label className={label} style={{ color: 'rgba(15,0,32,0.4)' }}>Display name</label>
              <input className={input} style={box(errors.name)} value={form.name} onChange={set('name')} placeholder="Display name" />
              {hint(errors.name, 'Letters and spaces only. You can’t change this later.')}
            </div>
          </>
        )}

        {state.needsContact && (
          <>
            <div className="space-y-3 mb-1">
              <div>
                <label className={label} style={{ color: 'rgba(15,0,32,0.4)' }}>First name</label>
                <input className={input} style={box(errors.first)} value={form.first} onChange={set('first')} />
              </div>
              <div>
                <label className={label} style={{ color: 'rgba(15,0,32,0.4)' }}>Middle name (optional)</label>
                <input className={input} style={box(false)} value={form.middle} onChange={set('middle')} />
              </div>
              <div>
                <label className={label} style={{ color: 'rgba(15,0,32,0.4)' }}>Last name</label>
                <input className={input} style={box(errors.first)} value={form.last} onChange={set('last')} />
              </div>
            </div>
            <div className="mb-4">{hint(errors.first, 'Private. Not shown to brands.')}</div>
            <div className="mb-4">
              <label className={label} style={{ color: 'rgba(15,0,32,0.4)' }}>Phone number</label>
              <input className={input} style={box(errors.phone)} value={form.phone} onChange={set('phone')} inputMode="tel" placeholder="080 0000 0000" />
              {hint(errors.phone, 'Private. Not shown to brands.')}
            </div>
          </>
        )}

        {errors.form && <p className="text-xs font-semibold text-red-600 mb-3">{errors.form}</p>}
        <button type="button" onClick={confirm} disabled={saving}
          className="w-full py-3 rounded-full text-sm font-bold text-white disabled:opacity-60" style={{ backgroundColor: purple }}>
          {saving ? 'Saving…' : 'Confirm'}
        </button>
        <button type="button" onClick={() => logout().then(() => { window.location.href = '/login' })}
          className="w-full mt-3 text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.5)' }}>
          Log out
        </button>
      </div>
    </div>
  )
}
