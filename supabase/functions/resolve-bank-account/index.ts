import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

async function resolvePaystack(accountNumber: string, bankCode: string): Promise<string> {
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')!
  const res    = await fetch(
    `https://api.paystack.co/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`,
    { headers: { Authorization: `Bearer ${secret}` } }
  )
  const json = await res.json()
  if (!json.status) throw new Error(json.message ?? 'Paystack: could not verify account')
  return json.data.account_name
}

async function resolveMonnify(accountNumber: string, bankCode: string): Promise<string> {
  const apiKey    = Deno.env.get('MONNIFY_API_KEY')!
  const secretKey = Deno.env.get('MONNIFY_SECRET_KEY')!
  const base      = Deno.env.get('MONNIFY_BASE_URL') ?? 'https://api.monnify.com'

  const authRes  = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${apiKey}:${secretKey}`)}`, 'Content-Type': 'application/json' },
  })
  const authJson = await authRes.json()
  if (!authJson.requestSuccessful) throw new Error('Monnify auth failed')

  const res  = await fetch(
    `${base}/api/v1/disbursements/account/validate?accountNumber=${accountNumber}&bankCode=${bankCode}&currencyCode=NGN`,
    { headers: { Authorization: `Bearer ${authJson.responseBody.accessToken}` } }
  )
  const json = await res.json()
  if (!json.requestSuccessful) throw new Error(json.responseMessage ?? 'Monnify: could not verify account')
  return json.responseBody.accountName
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    // Authenticate caller — derive user_id from JWT, never from client-supplied input.
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    )
    const { data: { user }, error: authErr } = await userClient.auth.getUser()
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    const { account_number, bank_code, bank_name = '', provider = 'paystack' } = await req.json()
    if (!account_number || !bank_code) {
      return new Response(JSON.stringify({ error: 'account_number and bank_code are required' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Perform name enquiry (unchanged logic, unchanged response)
    const account_name = provider === 'monnify'
      ? await resolveMonnify(account_number, bank_code)
      : await resolvePaystack(account_number, bank_code)

    // After successful name enquiry, create the authoritative registration record via
    // service role. registered_at is set by the database (DEFAULT NOW()) — not supplied
    // here. ON CONFLICT (user_id, account_number) DO NOTHING preserves the original
    // registered_at if the same account was already registered (upsert ignoreDuplicates).
    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { error: regErr } = await serviceClient
      .from('payout_account_registrations')
      .upsert(
        {
          user_id:        user.id,
          account_number,
          bank_code,
          bank_name,
          account_name,
          // grandfathered defaults to false — only the migration backfill sets true
          // registered_at is omitted — database DEFAULT NOW() sets it on first insert
        },
        { onConflict: 'user_id,account_number', ignoreDuplicates: true },
      )

    if (regErr) {
      // Log but do not fail the name-enquiry response — a registration failure blocks
      // the eventual payout (rubies-payout checks the table), so the creator will need
      // to retry resolving. This avoids a hard failure during phased migration rollout.
      console.error('[resolve-bank-account] registration upsert error:', regErr.message)
    }

    return new Response(
      JSON.stringify({ account_name }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    )
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 422, headers: { ...CORS, 'Content-Type': 'application/json' },
    })
  }
})
