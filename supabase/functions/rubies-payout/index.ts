import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getBalance, externalTransferAsync, nameEnquiry, getBankList } from '../_shared/rubies.ts'
import { triggerEmail } from '../_shared/triggerEmail.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token',
}

function ref() {
  return `BRD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
}

async function resolveBankCode(bankCode: string | undefined, bankName: string | undefined): Promise<string | null> {
  if (bankCode && bankCode.length >= 5) return bankCode
  if (!bankName) return null

  const listResult = await getBankList()
  const banks: any[] = listResult?.data ?? []
  const nameLower = bankName.toLowerCase().trim()

  const match = banks.find((b: any) => {
    const bn  = (b.bankName       ?? '').toLowerCase()
    const bsn = (b.bankShortName  ?? '').toLowerCase()
    return bn.includes(nameLower) || nameLower.includes(bn) ||
           bsn.includes(nameLower.split(' ')[0]) || nameLower.includes(bsn)
  })
  return match?.bankCode ?? null
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const adminToken = req.headers.get('x-admin-token')
    let resolvedUserId = ''

    if (adminToken) {
      // Admin-initiated payout: validate session via admin_sessions
      const IDLE_MS = 8 * 60 * 60 * 1000
      const { data: session, error: sessionErr } = await supabase
        .from('admin_sessions')
        .select('role, revoked_at, last_active_at')
        .eq('id', adminToken)
        .single()
      if (sessionErr || !session || session.revoked_at) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS })
      }
      if (Date.now() - new Date(session.last_active_at).getTime() > IDLE_MS) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS })
      }
      const role = (session.role ?? '').toLowerCase().trim()
      if (!['admin', 'manager'].includes(role)) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: CORS })
      }
      supabase.from('admin_sessions').update({ last_active_at: new Date().toISOString() }).eq('id', adminToken).then(null, () => {})
    } else {
      // Creator self-service payout is disabled.
      // Payouts require admin approval; the admin executes via x-admin-token.
      return new Response(JSON.stringify({ error: 'approval_required' }), {
        status: 403,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    const { bankCode, bankName, bankAccountNumber, amount, target_user_id } = await req.json()

    if (adminToken) {
      if (!target_user_id) {
        return new Response(JSON.stringify({ error: 'target_user_id is required' }), {
          status: 400, headers: CORS,
        })
      }
      resolvedUserId = target_user_id
    }

    if (!bankAccountNumber || !amount) {
      return new Response(JSON.stringify({ error: 'bankAccountNumber and amount are required' }), {
        status: 400, headers: CORS,
      })
    }

    // Verify the payout account was registered server-side via resolve-bank-account and
    // meets the 24-hour cooling-off period. Grandfathered accounts (pre-existing before
    // this security feature) are exempt from the cooling-off period.
    // This check runs before any external API calls and before the serialization lock insert.
    const { data: reg } = await supabase
      .from('payout_account_registrations')
      .select('registered_at, grandfathered')
      .eq('user_id', resolvedUserId)
      .eq('account_number', bankAccountNumber)
      .maybeSingle()

    if (!reg) {
      return new Response(JSON.stringify({ error: 'account_not_registered' }), {
        status: 403, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    if (!reg.grandfathered) {
      const ageMs = Date.now() - new Date(reg.registered_at).getTime()
      if (ageMs < 24 * 60 * 60 * 1000) {
        const hoursRemaining = Math.ceil((24 * 60 * 60 * 1000 - ageMs) / (60 * 60 * 1000))
        return new Response(JSON.stringify({ error: 'account_restricted', hours_remaining: hoursRemaining }), {
          status: 403, headers: { ...CORS, 'Content-Type': 'application/json' },
        })
      }
    }

    // Resolve Rubies CBN NIPS bank code from name if not supplied or if it's a Paystack 3-digit code
    const resolvedCode = await resolveBankCode(bankCode, bankName)
    if (!resolvedCode) {
      return new Response(JSON.stringify({ error: `Could not resolve bank code for "${bankName ?? bankCode}"` }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Load creator's Rubies account
    const { data: profile } = await supabase
      .from('profiles')
      .select('rubies_account_number, full_name, identity_verified')
      .eq('id', resolvedUserId)
      .single()

    if (!profile?.rubies_account_number) {
      return new Response(JSON.stringify({ error: 'No wallet found. Please complete KYC first.' }), {
        status: 404, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    if (!profile?.identity_verified) {
      return new Response(JSON.stringify({ error: 'kyc_required' }), {
        status: 403,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Generate the payout reference on the Brandior side before any Rubies I/O.
    // This reference is forwarded to Rubies and stored in rubies_transactions so
    // the webhook can settle the exact row by matching on reference.
    const payoutRef = ref()

    // Serialization lock: pre-insert a pending payout row before calling Rubies.
    //
    // uq_rubies_payout_pending (partial UNIQUE on user_id WHERE type='payout'
    // AND status='pending') means only one payout can be in-flight per creator.
    // A concurrent second request's INSERT fails here and exits without ever
    // reaching the Rubies API.
    const { error: insertError } = await supabase
      .from('rubies_transactions')
      .insert({
        user_id:   resolvedUserId,
        type:      'payout',
        amount,
        reference: payoutRef,
        status:    'pending',
      })

    if (insertError) {
      if (insertError.code === '23505') {
        // Distinguish which unique constraint fired.
        // uq_rubies_payout_pending: expected concurrent-call conflict.
        // rubies_transactions.reference UNIQUE: astronomically unlikely ref() collision.
        if (insertError.message?.includes('uq_rubies_payout_pending')) {
          return new Response(JSON.stringify({ error: 'payout_already_in_progress' }), {
            status: 409, headers: { ...CORS, 'Content-Type': 'application/json' },
          })
        }
      }
      console.error('[rubies-payout] pending row insert failed:', insertError)
      return new Response(JSON.stringify({ error: 'Internal error' }), {
        status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Mark the pending row failed and release the serialization lock.
    // Only called when the failure is definitive: the Rubies transfer was never
    // submitted (pre-submission checks) or Rubies explicitly rejected it.
    // NOT called on network errors after submission — the outcome is ambiguous there.
    async function markPayoutFailed(): Promise<void> {
      const { error: updateErr } = await supabase
        .from('rubies_transactions')
        .update({ status: 'failed' })
        .eq('reference', payoutRef)
      if (updateErr) {
        console.error('[rubies-payout] failed to mark payout failed (ref:', payoutRef, '):', updateErr)
      }
    }

    // Check Rubies wallet balance
    let balanceResult: any
    try {
      balanceResult = await getBalance(profile.rubies_account_number)
    } catch (e) {
      await markPayoutFailed()
      return new Response(JSON.stringify({ error: 'Could not read wallet balance. Please try again.' }), {
        status: 503, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    const available = Number(balanceResult?.availableBalance ?? 0)
    if (available < amount) {
      await markPayoutFailed()
      return new Response(JSON.stringify({ error: 'Insufficient balance', available }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Verify destination account
    let enquiry: any
    try {
      enquiry = await nameEnquiry(bankAccountNumber, resolvedCode)
    } catch (e) {
      await markPayoutFailed()
      return new Response(JSON.stringify({ error: 'Could not verify bank account. Please try again.' }), {
        status: 503, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    if (enquiry?.responseCode !== '00') {
      await markPayoutFailed()
      console.error('[rubies-payout] name enquiry declined:', enquiry?.responseCode, enquiry?.responseMessage)
      return new Response(JSON.stringify({ error: 'Could not verify bank account. Please check the details and try again.' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Execute payout from creator's Rubies wallet to their bank account.
    // payoutRef is forwarded to Rubies so that when the transfer.completed
    // webhook fires, it matches this exact rubies_transactions row by reference.
    let transfer: any
    try {
      transfer = await externalTransferAsync({
        fromAccount: profile.rubies_account_number,
        fromName:    profile.full_name ?? 'Creator',
        toAccount:   bankAccountNumber,
        toName:      enquiry.accountName,
        bankCode:    resolvedCode,
        amount,
        narration:   'Brandior creator payout',
        reference:   payoutRef,
      })
    } catch (e) {
      // Network error or connection failure after the HTTP request may have
      // reached Rubies. The transfer outcome is ambiguous — we cannot safely
      // mark this payout failed because Rubies may have accepted and processed
      // it. Leave the row as 'pending'. The webhook will settle it if the
      // transfer went through. The creator will see payout_already_in_progress
      // on retry, which is the correct behavior until the outcome is known.
      console.error('[rubies-payout] externalTransfer threw after submission window:', e)
      return new Response(JSON.stringify({
        error: 'Payout submission failed. If your balance does not update shortly, please contact support.',
      }), {
        status: 503, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // fund-transfer-async response codes (per Rubies docs):
    //   00        → completed immediately (uncommon but valid)
    //   09/90/99  → accepted, in progress; do NOT retry; webhook will settle
    //   anything else → Rubies definitively rejected the transfer
    const RUBIES_ASYNC_PENDING = new Set(['09', '90', '99'])

    if (transfer?.responseCode !== '00' && !RUBIES_ASYNC_PENDING.has(transfer?.responseCode)) {
      // Rubies explicitly rejected — transfer was never submitted.
      // Safe to mark failed and release the serialization lock.
      await markPayoutFailed()
      console.error('[rubies-payout] transfer declined:', transfer?.responseCode, transfer?.responseMessage)
      return new Response(JSON.stringify({ error: 'Could not process this payout right now. Please try again later.' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    // Transfer accepted by Rubies (responseCode is '00' or a pending code). Record the destination on the pending row.
    // Status deliberately stays 'pending' — the webhook (transfer.completed /
    // transaction.successful) is the authoritative settlement signal and will
    // flip it to 'completed'. The webhook matches on reference = payoutRef.
    //
    // Defensive: if Rubies assigned a different reference in its response,
    // update the stored row to use it so the webhook can match it.
    // UNVERIFIED ASSUMPTION: Rubies echoes back our supplied reference in
    // transfer.completed events — confirm in sandbox before relying on this.
    const rubiesRef: string | undefined = transfer?.reference
    let swapSucceeded = false
    if (rubiesRef && rubiesRef !== payoutRef) {
      console.warn('[rubies-payout] reference mismatch: supplied', payoutRef, '— Rubies responded', rubiesRef)
      const { error: swapErr } = await supabase
        .from('rubies_transactions')
        .update({ reference: rubiesRef })
        .eq('reference', payoutRef)
        .eq('type', 'payout')
        .eq('status', 'pending')
      if (swapErr) {
        // The DB row still holds payoutRef but the external transfer carries rubiesRef.
        // The transfer.completed webhook will arrive with rubiesRef, match 0 rows, and
        // leave this row permanently pending. Do NOT mark failed — the transfer succeeded.
        // Manual reconciliation required: in Supabase dashboard, update
        // rubies_transactions.reference from payoutRef → rubiesRef, then replay the webhook.
        console.error(
          '[rubies-payout] CRITICAL: reference swap failed —',
          'user:', resolvedUserId,
          'payoutRef:', payoutRef,
          'rubiesRef:', rubiesRef,
          'db error:', swapErr.message,
        )
      } else {
        swapSucceeded = true
      }
    }

    // Use whichever reference the DB row currently holds for subsequent updates.
    // Swap succeeded (or was not needed): row has rubiesRef (or unchanged payoutRef).
    // Swap failed: row still has payoutRef — use that so the destination update lands.
    const effectiveRef = (rubiesRef && rubiesRef !== payoutRef && swapSucceeded) ? rubiesRef : payoutRef
    await supabase
      .from('rubies_transactions')
      .update({ destination: `${enquiry.accountName} · ${bankAccountNumber}` })
      .eq('reference', effectiveRef)

    // profiles has no email column — the address lives on the auth user (fire-and-forget, as before)
    supabase.auth.admin.getUserById(resolvedUserId).then(({ data: authData }) => {
      const payoutEmail = authData?.user?.email
      if (!payoutEmail) return
      return triggerEmail('payout_sent', payoutEmail, {
        creatorName:  profile.full_name || 'Creator',
        amount:       Number(amount).toLocaleString(),
        bankName:     bankName ?? resolvedCode,
        accountName:  enquiry.accountName,
        reference:    payoutRef,
        dashboardUrl: 'https://app.brandior.africa/creator-dashboard',
      })
    }).catch(() => {})

    return new Response(JSON.stringify({
      ok:          true,
      reference:   payoutRef,
      destination: enquiry.accountName,
      amount,
    }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('[rubies-payout] unexpected error:', e instanceof Error ? e.message : String(e))
    return new Response(JSON.stringify({ error: 'Could not process this payout right now. Please try again later.' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
    })
  }
})
