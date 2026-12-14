import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { getAdminToken } from './adminAuth'

// Chat attachments live in the PRIVATE `chat-files` bucket (2026-12-10). Messages store the file's storage URL
// (messages.file_url); it isn't directly viewable any more, so it's swapped for a short-lived signed link:
//  • chat participants → supabase.storage createSignedUrl (storage policy: uploader or a participant of that thread)
//  • admin panel       → the `admin-chat-file-url` Edge Function (admin session token)

const BUCKET = 'chat-files'
const MARKERS = [`/object/public/${BUCKET}/`, `/object/sign/${BUCKET}/`, `/object/authenticated/${BUCKET}/`, `/object/${BUCKET}/`]

// "https://…/storage/v1/object/public/chat-files/<uid>/<thread>/<file>?…" → "<uid>/<thread>/<file>" (null if not a chat file)
export function chatFilePath(url) {
  if (typeof url !== 'string' || !url) return null
  for (const m of MARKERS) {
    const i = url.indexOf(m)
    if (i !== -1) {
      const raw = url.slice(i + m.length).split('?')[0]
      try { return decodeURIComponent(raw) } catch { return raw }
    }
  }
  return null
}

// Signed link for a chat participant (1 hour). Non-chat URLs are returned unchanged.
export function useChatFileUrl(url) {
  const path = chatFilePath(url)
  const [signed, setSigned] = useState(path ? null : url || null)
  useEffect(() => {
    let cancelled = false
    if (!path) { setSigned(url || null); return }
    setSigned(null)
    supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
      .then(({ data }) => { if (!cancelled) setSigned(data?.signedUrl ?? null) })
      .catch(() => { if (!cancelled) setSigned(null) })
    return () => { cancelled = true }
  }, [url, path])
  return signed
}

// Admin panel: open a chat attachment via a signed link from the admin-only Edge Function.
export async function openChatFileAsAdmin(url) {
  const path = chatFilePath(url)
  if (!path) { window.open(url, '_blank', 'noopener,noreferrer'); return }
  const win = window.open('', '_blank')   // open synchronously so pop-up blockers allow it
  const { data, error } = await supabase.functions.invoke('admin-chat-file-url', {
    body: { path },
    headers: { 'x-admin-token': getAdminToken() || '' },
  })
  if (error || !data?.url) { if (win) win.close(); alert('Could not open this attachment.'); return }
  if (win) { win.opener = null; win.location.href = data.url } else window.open(data.url, '_blank', 'noopener,noreferrer')
}
