import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL     = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const API_KEY          = Deno.env.get('IDENTIFYORG_API_KEY')!
const FLOW_ID          = Deno.env.get('IDENTIFYORG_FLOW_ID')!
const IDENTIFYORG_BASE = 'https://api.identifyorg.com'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function errorResponse(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    // ── 1. Authenticate caller ───────────────────────────────────────────────
    const jwt = req.headers.get('Authorization')?.replace('Bearer ', '')
    if (!jwt) return errorResponse('Unauthorized', 401)

    const userClient = createClient(SUPABASE_URL, SUPABASE_SERVICE, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    })
    const { data: { user }, error: authErr } = await userClient.auth.getUser()
    if (authErr || !user) return errorResponse('Unauthorized', 401)

    // ── 2. Load profile ──────────────────────────────────────────────────────
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE)
    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .select('role, full_name, phone, identity_verified, kyc_verified, identifyorg_verified')
      .eq('id', user.id)
      .maybeSingle()

    if (profErr || !profile) return errorResponse('Profile not found', 404)

    // ── 3. Confirm creator ───────────────────────────────────────────────────
    if (profile.role !== 'creator') return errorResponse('Not a creator account', 403)

    // ── 4. Confirm Rubies KYC complete ───────────────────────────────────────
    const rubiesVerified = profile.identity_verified || profile.kyc_verified
    if (!rubiesVerified) return errorResponse('Complete identity verification first', 403)

    // ── 5. Short-circuit if already verified ────────────────────────────────
    if (profile.identifyorg_verified) {
      return new Response(JSON.stringify({ already_verified: true }), {
        headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // ── 6. Create or reuse IdentifyOrg session ───────────────────────────────
    // The API returns the same open session for the same reference, so this is
    // naturally idempotent — no duplicate paid sessions on retry.
    const reference = `brandior-${user.id}`
    const sessionRes = await fetch(`${IDENTIFYORG_BASE}/v1/verification-sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-IdentifyOrg-Key': API_KEY,
      },
      body: JSON.stringify({
        flow_id: FLOW_ID,
        reference,
        applicant: {
          name: profile.full_name ?? '',
          phone: profile.phone ?? '',
        },
      }),
    })

    if (!sessionRes.ok) {
      console.error('IdentifyOrg API returned', sessionRes.status)
      return errorResponse('Could not start verification. Please try again.', 502)
    }

    const session = await sessionRes.json()

    if (!session.url) {
      console.error('IdentifyOrg session missing url field')
      return errorResponse('No verification link returned. Please try again.', 502)
    }

    // Return only what the frontend needs — never expose the API key
    return new Response(JSON.stringify({ applicant_url: session.url }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    })

  } catch (e) {
    console.error('identifyorg-kyc unexpected error:', (e as Error)?.message)
    return errorResponse('Internal server error', 500)
  }
})
