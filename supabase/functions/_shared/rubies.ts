const RUBIES_API_KEY  = Deno.env.get('RUBIES_API_KEY')!
const RUBIES_BASE_URL = Deno.env.get('RUBIES_BASE_URL') ?? 'https://api-sme-dev.rubies.ng'
const RUBIES_STAGE    = Deno.env.get('RUBIES_STAGE') ?? 'dev'

export const RUBIES_ESCROW_ACCOUNT = Deno.env.get('RUBIES_ESCROW_ACCOUNT') ?? '1000001748'

function ref() {
  return `BRD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
}

async function rubiesPost(path: string, body: Record<string, unknown>) {
  const res = await fetch(`${RUBIES_BASE_URL}/${RUBIES_STAGE}/${path}`, {
    method: 'POST',
    headers: { 'Authorization': RUBIES_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Rubies HTTP ${res.status}: ${path}`)
  return res.json()
}

// ── Wallet ────────────────────────────────────────────────────────────────────

export async function createWallet(params: {
  bvn?: string; nin?: string
  firstName: string; lastName: string
  phoneNumber: string; email: string; dob: string
}) {
  return rubiesPost('baas-wallet/create-wallet', { ...params, accountPrefix: false })
}

export async function getBalance(accountNumber: string) {
  return rubiesPost('baas-wallet/balance-enquiry', { accountNumber })
}

export async function getWalletTransactions(accountNumber: string, page = 1) {
  return rubiesPost('baas-wallet/read-wallet-transaction', {
    accountNumber, page,
    startDate: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate:   new Date().toISOString().split('T')[0],
  })
}

// ── Transfers ─────────────────────────────────────────────────────────────────

export async function internalTransfer(params: {
  fromAccount: string; fromName: string
  toAccount:   string; toName:   string
  amount:      number; narration: string
}) {
  return rubiesPost('baas-transaction/fund-transfer', {
    amount:              params.amount.toFixed(2),
    bankCode:            '090175', // Rubies MFB bank code
    creditAccountNumber: params.toAccount,
    creditAccountName:   params.toName,
    debitAccountNumber:  params.fromAccount,
    debitAccountName:    params.fromName,
    narration:           params.narration,
    reference:           ref(),
  })
}

export async function externalTransfer(params: {
  fromAccount: string; fromName: string
  toAccount:   string; toName:   string; bankCode: string
  amount:      number; narration: string
}) {
  return rubiesPost('baas-transaction/fund-transfer', {
    amount:              params.amount.toFixed(2),
    bankCode:            params.bankCode,
    creditAccountNumber: params.toAccount,
    creditAccountName:   params.toName,
    debitAccountNumber:  params.fromAccount,
    debitAccountName:    params.fromName,
    narration:           params.narration,
    reference:           ref(),
  })
}

export async function externalTransferAsync(params: {
  fromAccount: string; fromName: string
  toAccount:   string; toName:   string; bankCode: string
  amount:      number; narration: string
  reference?:  string
}) {
  return rubiesPost('baas-transaction/fund-transfer-async', {
    amount:              params.amount.toFixed(2),
    bankCode:            params.bankCode,
    creditAccountNumber: params.toAccount,
    creditAccountName:   params.toName,
    debitAccountNumber:  params.fromAccount,
    narration:           params.narration,
    reference:           params.reference ?? ref(),
  })
}

export async function nameEnquiry(accountNumber: string, bankCode: string) {
  return rubiesPost('baas-transaction/name-enquiry', { accountNumber, accountBankCode: bankCode })
}

export async function transactionStatus(reference: string) {
  return rubiesPost('baas-transaction/tsq', { reference })
}

export async function getBankList() {
  return rubiesPost('baas-transaction/bank-list', { readAll: 'YES' })
}

// ── Card payment (brand funds wallet) ────────────────────────────────────────

export async function initiateCardPayment(params: {
  amount: number; email: string; wantsLink?: boolean
}) {
  return rubiesPost('baas-card-payment/initiate', {
    reference:     ref(),
    amount:        params.amount.toFixed(2),
    currency:      'NGN',
    customerEmail: params.email,
    wantsLink:     params.wantsLink ?? false,
  })
}

export async function cardPaymentStatus(reference: string) {
  return rubiesPost('baas-card-payment/status', { reference })
}

// ── KYC ──────────────────────────────────────────────────────────────────────

export async function validateBVN(params: {
  bvn: string; firstName: string; lastName: string; dob: string; reference?: string
}) {
  return rubiesPost('baas-kyc/bvn-validation', {
    bvn:       params.bvn,
    firstName: params.firstName,
    lastName:  params.lastName,
    dob:       params.dob,
    reference: params.reference ?? ref(),
  })
}

export async function validateNIN(params: {
  nin: string; firstName: string; lastName: string; reference?: string
}) {
  return rubiesPost('baas-kyc/nin-validation', {
    nin:       params.nin,
    firstName: params.firstName,
    lastName:  params.lastName,
    reference: params.reference ?? ref(),
  })
}

// ── Webhook verification ──────────────────────────────────────────────────────

export async function verifyWebhookSignature(
  rawBody: string, signature: string, secret: string,
): Promise<boolean> {
  const parts = Object.fromEntries(signature.split(',').map(p => p.split('=')))
  const timestamp = parts['t']
  const v1        = parts['v1']
  if (!timestamp || !v1) return false

  // Reject stale webhooks (> 5 min)
  if (Math.abs(Date.now() - Number(timestamp) * 1000) > 5 * 60 * 1000) return false

  const payload = `${timestamp}.${rawBody}`
  const key  = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac  = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  const hex  = Array.from(new Uint8Array(mac)).map(b => b.toString(16).padStart(2, '0')).join('')

  // Constant-time compare prevents timing attacks that could forge signatures
  if (hex.length !== v1.length) return false
  const a = new TextEncoder().encode(hex)
  const b = new TextEncoder().encode(v1)
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}
