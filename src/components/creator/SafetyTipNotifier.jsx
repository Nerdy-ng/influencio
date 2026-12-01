import { useEffect } from 'react'
import { supabase } from '../../lib/supabase'

// Sends each creator a one-time "Stay safe" notification (it replaced the long safety-tips
// list that used to sit in Profile Settings). Renders nothing. Runs on creator pages; the
// DB check makes it once per account across devices, localStorage avoids re-checking.
const TYPE = 'safety_tip'
const TITLE = 'Stay safe on Brandior'
const BODY = 'Brandior will never ask for your password or PIN. Keep payments on Brandior, report anyone asking to pay you outside it, and only trust emails from @brandior.africa.'

export default function SafetyTipNotifier() {
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user || cancelled) return
        const key = `brandior_safety_tip_${user.id}`
        if (localStorage.getItem(key)) return
        const { data: existing, error } = await supabase.from('notifications')
          .select('id').eq('user_id', user.id).eq('type', TYPE).limit(1)
        if (error || cancelled) return
        if (!existing?.length) {
          const { error: insertError } = await supabase.from('notifications')
            .insert({ user_id: user.id, type: TYPE, title: TITLE, body: BODY, read: false })
          if (insertError) return
        }
        localStorage.setItem(key, '1')
      } catch { /* optional — never block the page */ }
    })()
    return () => { cancelled = true }
  }, [])
  return null
}
