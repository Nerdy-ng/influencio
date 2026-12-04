// monnify-init — RETIRED. Brandior's payment provider is Rubies MFB only.
//
// This endpoint previously created a Monnify checkout (card / bank-transfer collection).
// It is now a fixed stub: every request gets 410 provider_retired. It has no imports, reads no environment
// variable or secret, makes no outbound call and touches no database, so it cannot initiate a payment,
// verify a transaction or credit a wallet, whatever it is sent. Do not restore it; see
// docs/legacy-payment-providers.md (deployment and credential clean-up).

const BODY = JSON.stringify({ error: 'provider_retired', detail: 'Brandior payments are processed by Rubies MFB.' })

export function handler(_req: Request): Response {
  return new Response(BODY, {
    status: 410,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  })
}

if (import.meta.main) {
  Deno.serve(handler)
}
