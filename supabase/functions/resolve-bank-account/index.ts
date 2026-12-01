import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { nameEnquiry } from '../_shared/rubies.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    const { account_number, bank_code, bank_name = '' } = await req.json()
    if (!account_number || !bank_code) {
      return new Response(JSON.stringify({ error: 'account_number and bank_code are required' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Perform Rubies name enquiry — the same path used by rubies-payout before transfer.
    // responseCode '00' = success; anything else = Rubies declined the lookup.
    const enquiry = await nameEnquiry(account_number, bank_code)
    if (enquiry?.responseCode !== '00') {
      return new Response(JSON.stringify({ error: 'Could not verify bank account. Please check the details and try again.' }), {
        status: 422, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }
    const account_name: string = enquiry.accountName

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
