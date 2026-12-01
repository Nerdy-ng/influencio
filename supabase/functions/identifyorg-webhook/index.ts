import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL       = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE   = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const WEBHOOK_SECRET     = Deno.env.get('IDENTIFYORG_WEBHOOK_SECRET')!
const BRANDIOR_REFERENCE = 'brandior-'
const REPLAY_TOLERANCE   = 300 // seconds

// ── Signature verification ────────────────────────────────────────────────────
// Official format: X-IdentifyOrg-Signature: t=<timestamp>,v1=<hmac_sha256_hex>
// Signed payload:  "<timestamp>.<raw_body_string>"
// Algorithm:       HMAC-SHA256 with the webhook secret
// Replay guard:    reject if |now - timestamp| > 300 s
async function verifySignature(
  rawBody: string,
  sigHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!sigHeader) return false

  const tMatch  = sigHeader.match(/(?:^|,)t=([^,]+)/)
  const v1Match = sigHeader.match(/(?:^|,)v1=([^,]+)/)
  if (!tMatch || !v1Match) return false

  const timestamp = tMatch[1]
  const received  = v1Match[1]

  // Replay guard
  const now = Math.floor(Date.now() / 1000)
  const ts  = parseInt(timestamp, 10)
  if (isNaN(ts) || Math.abs(now - ts) > REPLAY_TOLERANCE) return false

  // Compute expected signature
  const signedContent = `${timestamp}.${rawBody}`
  const enc           = new TextEncoder()
  const key           = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sigBytes = await crypto.subtle.sign('HMAC', key, enc.encode(signedContent))
  const expected = Array.from(new Uint8Array(sigBytes))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')

  // Constant-time compare — normalize to lowercase to handle any case differences
  return timingSafeEqual(expected, received.toLowerCase())
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

// ── Main handler ──────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  // Read raw body before any parsing (required for signature verification)
  const rawBody = await req.text()

  // Validate signature
  const sigHeader = req.headers.get('X-IdentifyOrg-Signature')
  const valid = await verifySignature(rawBody, sigHeader, WEBHOOK_SECRET)
  if (!valid) {
    return new Response('Unauthorized', { status: 401 })
  }

  // Delivery ID for idempotency — IdentifyOrg keeps the same ID on retries
  const deliveryId = req.headers.get('X-IdentifyOrg-Delivery') ?? ''

  let event: { event?: string; data?: Record<string, unknown> }
  try {
    event = JSON.parse(rawBody)
  } catch {
    return new Response('Bad Request', { status: 400 })
  }

  const eventType = event?.event
  const data      = event?.data ?? {}

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE)

  try {
    switch (eventType) {

      case 'verification_session.completed': {
        // Only mark verified when the status is genuinely "verified"
        const status    = data.status as string | undefined
        const reference = data.reference as string | undefined

        if (status !== 'verified') {
          // Completed but not verified (e.g. review, failed) — no action
          break
        }

        if (!reference?.startsWith(BRANDIOR_REFERENCE)) {
          console.error('webhook: unexpected reference prefix')
          break
        }

        const userId = reference.slice(BRANDIOR_REFERENCE.length)
        if (!userId) {
          console.error('webhook: empty user id in reference')
          break
        }

        // Verify the user is a real Brandior creator before updating
        const { data: profile, error: profErr } = await admin
          .from('profiles')
          .select('id, role')
          .eq('id', userId)
          .maybeSingle()

        if (profErr || !profile) {
          console.error('webhook: profile not found for reference')
          break
        }

        if (profile.role !== 'creator') {
          console.error('webhook: reference maps to non-creator')
          break
        }

        // Idempotent update — harmless if already true
        const { error: updateErr } = await admin
          .from('profiles')
          .update({ identifyorg_verified: true })
          .eq('id', userId)

        if (updateErr) {
          console.error('webhook: DB update failed')
          // Return 500 so IdentifyOrg retries delivery
          return new Response('Internal Server Error', { status: 500 })
        }

        break
      }

      case 'verification_session.failed': {
        // Log without sensitive data; no DB change
        console.log('identifyorg webhook: session failed, delivery', deliveryId)
        break
      }

      case 'verification_session.awaiting_funds': {
        // Session paused pending payment — no verification status change
        console.log('identifyorg webhook: awaiting_funds, delivery', deliveryId)
        break
      }

      case 'verification_session.started':
      default:
        // Acknowledged but no action required
        break
    }
  } catch (e) {
    console.error('identifyorg-webhook processing error:', (e as Error)?.message)
    return new Response('Internal Server Error', { status: 500 })
  }

  return new Response('ok', { status: 200 })
})
