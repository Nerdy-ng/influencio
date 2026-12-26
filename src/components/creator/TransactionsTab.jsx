import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { requestWithdrawal, notEligibleMessage } from '../../lib/withdrawalVerification'
import WithdrawalVerification from './WithdrawalVerification'
import PromoCodeRedeemer from '../PromoCodeRedeemer'
import {
  Wallet, Ticket, Briefcase, Eye, ArrowUpRight, ArrowDownLeft,
  CreditCard, CheckCircle, Loader2, X, Clock, AlertTriangle,
} from 'lucide-react'
import { getMyPrivateProfile } from '../../lib/profile'
import { attachBrandCompanyNames } from '../../lib/brandNames'
import { usePlatformMinimums } from '../../lib/platformMinimums'

const purple = '#7c3aed'
const darkPurple = '#4c1d95'

function mapCollabToTx(c) {
  const brandName = c.brand?.company_name || c.brand?.full_name || 'Brand'
  const label = c.content_type ? `${c.content_type} — ${brandName}` : `Collab — ${brandName}`
  const date = new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const short = c.id.replace(/-/g, '').slice(-6).toUpperCase()
  let status = 'wip'
  if (c.payment_status === 'released' || c.status === 'completed') status = 'available'
  else if (c.status === 'delivered' || c.status === 'revision_requested') status = 'in-review'
  else if (c.status === 'in_progress') status = 'wip'
  else if (c.status === 'cancelled') status = 'withdrawn'
  return { id: `C-${short}`, date, type: 'credit', desc: label, amount: c.creator_payout || 0, status }
}

const TX_STATUS = {
  'wip':       { label: 'Work in Progress', color: '#0a0a0a', bg: '#0a0a0a08', dot: '#0a0a0a' },
  'in-review': { label: 'In Review',        color: '#0a0a0a', bg: '#0a0a0a08', dot: '#0a0a0a' },
  'available': { label: 'Available',        color: '#0a0a0a', bg: '#0a0a0a08', dot: '#0a0a0a' },
  'withdrawn': { label: 'Withdrawn',        color: 'rgba(15,0,32,0.4)', bg: 'rgba(15,0,32,0.4)15', dot: 'rgba(15,0,32,0.4)' },
}

export default function TransactionsTab() {
  const minWithdraw = Number(usePlatformMinimums().withdrawal) || 5000
  const minWithdrawLabel = `₦${minWithdraw.toLocaleString()}`
  const [showWithdraw, setShowWithdraw] = useState(false)
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [withdrawStep, setWithdrawStep] = useState('account')
  const [processing, setProcessing] = useState(false)
  const [filter, setFilter] = useState('all')
  const [transactions, setTransactions] = useState([])
  const [txLoading, setTxLoading] = useState(true)
  const [rubiesBalance, setRubiesBalance] = useState(null)
  const [rubiesLoading, setRubiesLoading] = useState(true)
  const [withdrawError, setWithdrawError] = useState('')
  const [txUser, setTxUser] = useState(null)
  const [txProfile, setTxProfile] = useState(null)
  const [payoutAccounts, setPayoutAccounts] = useState([])
  const [selectedAccountId, setSelectedAccountId] = useState(null)
  const [identityVerified, setIdentityVerified] = useState(null)
  // Withdrawal journey: Withdraw → request_withdrawal() decides (server-side) what happens next.
  const [gate, setGate] = useState(null)          // null | result of request_withdrawal() | { state: 'no_wallet' | 'min' }
  const [gateBusy, setGateBusy] = useState(false)

  function isAccountRestricted(acc) {
    if (!acc.added_at) return false
    return Date.now() - new Date(acc.added_at).getTime() < 24 * 60 * 60 * 1000
  }
  function accountHoursLeft(acc) {
    if (!acc.added_at) return 0
    const ms = 24 * 60 * 60 * 1000 - (Date.now() - new Date(acc.added_at).getTime())
    return Math.max(1, Math.ceil(ms / (60 * 60 * 1000)))
  }

  async function loadData(uid) {
    const [collabsRes, payoutsRes] = await Promise.all([
      supabase.from('collabs')
        .select('id, creator_payout, status, payment_status, content_type, created_at, brand:profiles!brand_id(id, full_name)')
        .eq('creator_id', uid)
        .neq('payment_status', 'unpaid')
        .order('created_at', { ascending: false }),
      supabase.from('rubies_transactions')
        .select('id, amount, destination, status, created_at')
        .eq('user_id', uid)
        .eq('type', 'payout')
        .order('created_at', { ascending: false }),
    ])
    await attachBrandCompanyNames((collabsRes.data || []).map(c => c.brand))   // company name only once paid
    const collabTxs = (collabsRes.data || []).map(mapCollabToTx)
    const payoutTxs = (payoutsRes.data || []).map(p => ({
      id: 'payout-' + p.id,
      desc: `Withdrawal to ${p.destination || 'Bank'}`,
      amount: p.amount,
      date: new Date(p.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }),
      status: 'withdrawn',
      type: 'debit',
    }))
    const all = [...collabTxs, ...payoutTxs].sort((a, b) => new Date(b.date) - new Date(a.date))
    setTransactions(all)
    setTxLoading(false)
  }

  useEffect(() => {
    let channel = null
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setTxLoading(false); setRubiesLoading(false); return }
      setTxUser(user)
      // Public fields from the table; payout accounts (owner-only) via get_my_private_profile()
      const [{ data: pub }, { data: priv }] = await Promise.all([
        supabase.from('profiles').select('full_name, role').eq('id', user.id).maybeSingle(),
        getMyPrivateProfile(),
      ])
      // KYC status is owner-only too: from get_my_private_profile()
      const prof = pub ? { ...pub, payout_accounts: priv?.payout_accounts ?? null, identity_verified: priv?.identity_verified ?? false } : null
      setTxProfile(prof)
      setIdentityVerified(prof?.identity_verified ?? false)
      if (prof?.payout_accounts) {
        setPayoutAccounts(prof.payout_accounts)
        const def = prof.payout_accounts.find(a => a.isDefault && !isAccountRestricted(a))
        if (def) setSelectedAccountId(def.id)
      }
      await loadData(user.id)
      const { data: rb } = await supabase.functions.invoke('rubies-balance')
      if (rb?.ok) setRubiesBalance(rb.balance)
      setRubiesLoading(false)
      channel = supabase
        .channel('creator-txns-' + user.id)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'collabs', filter: `creator_id=eq.${user.id}` }, () => loadData(user.id))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rubies_transactions', filter: `user_id=eq.${user.id}` }, () => {
          loadData(user.id)
          supabase.functions.invoke('rubies-balance').then(({ data: rb }) => { if (rb?.ok) setRubiesBalance(rb.balance) })
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` }, (payload) => {
          if (payload.new?.identity_verified !== undefined) setIdentityVerified(!!payload.new.identity_verified)
        })
        .subscribe()
    })()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [])

  const wipTotal       = transactions.filter(t => t.status === 'wip').reduce((s, t) => s + t.amount, 0)
  const reviewTotal    = transactions.filter(t => t.status === 'in-review').reduce((s, t) => s + t.amount, 0)
  const availableTotal = rubiesBalance !== null ? rubiesBalance : transactions.filter(t => t.status === 'available').reduce((s, t) => s + t.amount, 0)
  const selectedAccount = payoutAccounts.find(a => a.id === selectedAccountId)

  async function confirmWithdraw() {
    if (!selectedAccount) { setWithdrawError('Please select a payout account.'); return }
    const amount = Number(withdrawAmount)
    if (!amount || amount < minWithdraw) { setWithdrawError(`Minimum withdrawal is ${minWithdrawLabel}.`); return }
    setProcessing(true)
    setWithdrawError('')
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setWithdrawError('Session expired. Please log in again.'); setProcessing(false); return }
    const { data: existing } = await supabase.from('payout_requests').select('id').eq('user_id', user.id).eq('status', 'pending').maybeSingle()
    if (existing) { setWithdrawError('You already have a pending withdrawal request awaiting admin approval.'); setProcessing(false); return }
    const { data: prof } = await supabase.from('profiles').select('full_name, handle').eq('id', user.id).maybeSingle()
    const { error } = await supabase.from('payout_requests').insert({
      user_id: user.id, creator_name: prof?.full_name || user.email || '', creator_handle: prof?.handle || '',
      amount, bank_name: selectedAccount.bankName, account_number: selectedAccount.accountNumber,
      account_name: selectedAccount.accountName, status: 'pending',
    })
    if (error) { setWithdrawError('Failed to submit request. Please try again.'); setProcessing(false); return }
    setProcessing(false)
    setWithdrawStep('success')
  }

  // The ONLY place identity verification can start: the creator pressed Withdraw. The server records the
  // request and decides — no earnings ready → explain; ready but unverified → verify here; verified → withdraw.
  async function startWithdraw() {
    if (gateBusy) return
    setGateBusy(true)
    const res = await requestWithdrawal()
    setGateBusy(false)
    if (res.state === 'verified') { setIdentityVerified(true); await openWithdrawForm(); return }
    setGate(res)
  }

  async function openWithdrawForm() {
    let balance = rubiesBalance
    if (balance === null) {   // the wallet may have just been opened during verification
      const { data: rb } = await supabase.functions.invoke('rubies-balance')
      if (rb?.ok) { balance = rb.balance; setRubiesBalance(rb.balance) }
    }
    if (balance === null) { setGate({ state: 'no_wallet' }); return }
    if (balance < minWithdraw) { setGate({ state: 'min' }); return }
    setGate(null)
    setShowWithdraw(true)
  }

  function resetWithdraw() {
    setShowWithdraw(false)
    setWithdrawStep('account')
    setWithdrawAmount('')
    setWithdrawError('')
  }

  const filtered = filter === 'all' ? transactions : transactions.filter(t => t.status === filter)

  return (
    <div className="space-y-5">

      {/* Page header */}
      <div>
        <h2 className="text-xl font-black" style={{ color: '#4c1d95' }}>Transactions</h2>
        <p className="text-sm mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Track your earnings, wallet balance and payouts</p>
      </div>

      {/* Wallet Balance */}
      <div className="rounded-2xl p-5 text-white" style={{ background: 'linear-gradient(135deg, #4c1d95 0%, #7c3aed 100%)' }}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: 'rgba(255,255,255,0.6)' }}>Wallet Balance</p>
            {rubiesLoading ? (
              <div className="h-8 w-32 rounded-lg animate-pulse" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} />
            ) : rubiesBalance !== null ? (
              <p className="text-3xl font-black">₦{rubiesBalance.toLocaleString()}</p>
            ) : (
              // No wallet yet: just show the balance. The wallet is set up when the creator first withdraws.
              <p className="text-3xl font-black">₦0</p>
            )}
          </div>
          <Wallet className="w-8 h-8 opacity-30" />
        </div>
      </div>

      {/* Promo code redeemer */}
      {txUser && (
        <div className="rounded-2xl border bg-white p-5" style={{ borderColor: '#e9d5ff' }}>
          <div className="flex items-center gap-2 mb-3">
            <Ticket className="w-4 h-4 text-purple-600" />
            <p className="text-sm font-bold" style={{ color: '#0F0020' }}>Redeem Promo Code</p>
          </div>
          <PromoCodeRedeemer
            userId={txUser.id}
            userRole={txProfile?.role || 'creator'}
            userName={txProfile?.full_name || ''}
            onSuccess={() => { setRubiesLoading(true); supabase.functions.invoke('rubies-balance').then(({ data: rb }) => { if (rb?.ok) setRubiesBalance(rb.balance); setRubiesLoading(false) }) }}
          />
        </div>
      )}

      {/* Pipeline stage cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { key: 'wip',       label: 'Work in Progress', sub: 'Brand has funded your campaign',  value: wipTotal,       icon: Briefcase,   color: '#0a0a0a', bg: '#0a0a0a08', border: '#ddd6fe', muted: false },
          { key: 'in-review', label: 'In Review',        sub: 'Security hold — awaiting approval', value: reviewTotal, icon: Eye,         color: '#0a0a0a', bg: '#0a0a0a08', border: '#ddd6fe', muted: false },
          { key: 'available', label: 'Available',        sub: 'Ready to withdraw now',           value: availableTotal, icon: Wallet,      color: '#0a0a0a', bg: '#0a0a0a08', border: '#ddd6fe', muted: false },
          { key: 'withdrawn', label: 'Withdrawn',        sub: 'Already paid out',
            value: transactions.filter(t => t.status === 'withdrawn').reduce((s, t) => s + t.amount, 0),
            icon: ArrowUpRight, color: 'rgba(15,0,32,0.4)', bg: 'rgba(15,0,32,0.4)0d', border: '#e5e7eb', muted: true },
        ].map(({ key, label, sub, value, icon: Icon, color, bg, border, muted }) => (
          <button key={key} onClick={() => setFilter(key === filter ? 'all' : key)}
            className="rounded-2xl p-5 bg-white shadow-sm text-left transition-all"
            style={{ border: `1px solid ${filter === key ? color : border}`, boxShadow: filter === key ? `0 0 0 3px ${color}20` : undefined, opacity: muted ? 0.75 : 1 }}>
            <div className="flex items-center justify-between mb-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: bg }}>
                <Icon className="w-4 h-4" style={{ color }} />
              </div>
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
            </div>
            <p className={`${muted ? 'text-xl' : 'text-2xl'} font-black mb-0.5`} style={{ color }}>₦{value.toLocaleString()}</p>
            <p className="font-semibold text-brand-dark text-xs">{label}</p>
            <p className="text-brand-dark/35 text-[10px] mt-0.5">{sub}</p>
          </button>
        ))}
      </div>

      {/* Pipeline explanation */}
      <div className="rounded-2xl px-5 py-4 flex items-center gap-3 flex-wrap" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
        {[
          { label: 'Work in Progress', color: '#0a0a0a' }, { label: '→', color: '#c4b5fd' },
          { label: 'In Review', color: '#0a0a0a' }, { label: '→', color: '#c4b5fd' },
          { label: 'Available', color: '#0a0a0a' }, { label: '→', color: '#c4b5fd' },
          { label: 'Withdrawn', color: 'rgba(15,0,32,0.4)' },
        ].map((s, i) => <span key={i} className="text-xs font-semibold" style={{ color: s.color }}>{s.label}</span>)}
        <span className="text-[10px] text-brand-dark/30 ml-auto">Funds move through these stages automatically</span>
      </div>

      {/* Withdraw card */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center justify-between mb-1">
          <div>
            <p className="font-bold text-brand-dark">Withdraw Available Funds</p>
            <p className="text-brand-dark/40 text-xs mt-0.5">
              {availableTotal >= minWithdraw ? `₦${availableTotal.toLocaleString()} ready · Min ${minWithdrawLabel} · Processed within 24h` : `You need at least ${minWithdrawLabel} available to withdraw`}
            </p>
          </div>
          <button onClick={startWithdraw} disabled={gateBusy}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-sm font-bold disabled:opacity-40"
            style={{ backgroundColor: '#22c55e' }}>
            {gateBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUpRight className="w-4 h-4" />} Withdraw
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          {['Bank Transfer', 'All Major Nigerian Banks'].map(m => (
            <span key={m} className="flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full"
              style={{ backgroundColor: `${purple}10`, color: darkPurple, border: `1px solid ${purple}25` }}>
              <CreditCard className="w-3 h-3" /> {m}
            </span>
          ))}
        </div>
      </div>

      {/* Transaction history */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <p className="font-bold text-brand-dark text-sm">Transaction History</p>
          <div className="flex gap-1 flex-wrap">
            {['all', 'wip', 'in-review', 'available', 'withdrawn'].map(f => {
              const s = TX_STATUS[f]
              return (
                <button key={f} onClick={() => setFilter(f)}
                  className="px-3 py-1 rounded-full text-[11px] font-semibold transition-all"
                  style={{
                    backgroundColor: filter === f ? (s?.color ?? darkPurple) : 'rgba(124,58,237,0.04)',
                    color: filter === f ? 'white' : 'rgba(15,0,32,0.4)',
                    border: filter === f ? 'none' : '1px solid #e9d5ff',
                  }}>
                  {f === 'all' ? 'All' : s.label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="space-y-2">
          {txLoading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-brand-dark/30">
              <Loader2 className="w-4 h-4 animate-spin" /><span className="text-sm">Loading transactions…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 text-brand-dark/30 text-sm">
              {transactions.length === 0 ? 'No transactions yet — complete a collab to earn.' : 'No transactions in this category.'}
            </div>
          ) : filtered.map(tx => {
            const s = TX_STATUS[tx.status]
            return (
              <div key={tx.id} className="flex items-center gap-4 p-4 rounded-2xl transition-colors"
                onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}
                style={{ border: '1px solid #f3eeff' }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: s.bg }}>
                  {tx.type === 'debit'
                    ? <ArrowUpRight className="w-4 h-4" style={{ color: s.color }} />
                    : <ArrowDownLeft className="w-4 h-4" style={{ color: s.color }} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-brand-dark truncate">{tx.desc}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] text-brand-dark/30">{tx.date}</span>
                    <span className="text-[10px] text-brand-dark/25">·</span>
                    <span className="text-[10px] text-brand-dark/30 font-mono">{tx.id}</span>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="font-bold text-sm mb-1" style={{ color: tx.type === 'debit' ? 'rgba(15,0,32,0.4)' : s.color }}>
                    {tx.type === 'debit' ? '−' : '+'}₦{tx.amount.toLocaleString()}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: s.bg, color: s.color }}>
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.dot }} />
                    {s.label}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Withdrawal journey: eligibility answer / identity verification (server-decided) */}
      {gate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          onClick={() => setGate(null)}>
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl p-6" style={{ border: '1px solid #e9d5ff' }}
            onClick={e => e.stopPropagation()}>
            {gate.state === 'verification_required' ? (
              <WithdrawalVerification request={gate} onVerified={openWithdrawForm} onClose={() => setGate(null)} />
            ) : (
              <div className="text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto" style={{ backgroundColor: '#f5f3ff' }}>
                  {gate.state === 'not_eligible' ? <Clock className="w-6 h-6" style={{ color: purple }} /> : <AlertTriangle className="w-6 h-6" style={{ color: '#d97706' }} />}
                </div>
                <p className="font-black text-lg" style={{ color: '#0F0020' }}>
                  {gate.state === 'not_eligible' ? 'Nothing to withdraw yet' : gate.state === 'min' ? 'Below the minimum' : 'Withdrawal unavailable'}
                </p>
                <p className="text-sm text-brand-dark/60 leading-relaxed">
                  {gate.state === 'not_eligible' ? notEligibleMessage(gate)
                    : gate.state === 'restricted' ? 'Withdrawals are paused on your account. Please contact support.'
                    : gate.state === 'min' ? `You need at least ${minWithdrawLabel} available to withdraw.`
                    : gate.state === 'no_wallet' ? "We couldn't open your wallet yet. Please try again shortly or contact support."
                    : 'We could not check your withdrawal right now. Please try again.'}
                </p>
                <button onClick={() => setGate(null)} className="px-6 py-2.5 rounded-full text-sm font-bold text-white" style={{ backgroundColor: darkPurple }}>OK</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Withdraw Modal */}
      {showWithdraw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${darkPurple}15` }}>
                  <Wallet className="w-4 h-4" style={{ color: darkPurple }} />
                </div>
                <div>
                  <p className="font-bold text-brand-dark text-sm">Withdraw Funds</p>
                  <p className="text-brand-dark/40 text-[11px]">Available: ₦{availableTotal.toLocaleString()}</p>
                </div>
              </div>
              <button onClick={resetWithdraw} className="p-1.5 rounded-lg transition-colors" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="px-6 py-5">
              {withdrawStep === 'account' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Amount (₦)</label>
                    <input type="number" inputMode="numeric" min={minWithdraw} max={availableTotal} value={withdrawAmount}
                      onChange={e => setWithdrawAmount(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="e.g. 10000"
                      className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none"
                      style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} />
                    <p className="text-[10px] text-brand-dark/30 mt-1">Min {minWithdrawLabel} · Available: ₦{availableTotal.toLocaleString()}</p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-2 block">Payout account</label>
                    {payoutAccounts.length === 0 ? (
                      <p className="text-sm text-brand-dark/40 py-2">No bank account linked. Add one in Payout Settings.</p>
                    ) : (
                      <div className="space-y-2">
                        {payoutAccounts.map(acc => {
                          const restricted = isAccountRestricted(acc)
                          const selected = selectedAccountId === acc.id
                          return (
                            <button key={acc.id} onClick={() => !restricted && setSelectedAccountId(acc.id)} disabled={restricted}
                              className="w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all disabled:opacity-50"
                              style={{ border: `1.5px solid ${selected ? darkPurple : '#e9d5ff'}`, backgroundColor: selected ? `${darkPurple}08` : '#fff' }}>
                              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${purple}12` }}>
                                <CreditCard className="w-4 h-4" style={{ color: purple }} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-brand-dark truncate">{acc.bankName}</p>
                                <p className="text-xs text-brand-dark/50">•••• {acc.accountNumber?.slice(-4)} · {acc.accountName}</p>
                                {restricted && <p className="text-[10px] text-amber-500 font-semibold mt-0.5">Available in {accountHoursLeft(acc)}h (new account)</p>}
                              </div>
                              {selected && !restricted && <CheckCircle className="w-4 h-4 flex-shrink-0" style={{ color: darkPurple }} />}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  {withdrawError && <p className="text-xs font-semibold text-red-500">{withdrawError}</p>}
                  <button onClick={() => { setWithdrawError(''); const amount = Number(withdrawAmount); if (!amount || amount < minWithdraw) { setWithdrawError(`Minimum withdrawal is ${minWithdrawLabel}.`); return } if (!selectedAccount) { setWithdrawError('Please select a payout account.'); return } setWithdrawStep('confirm') }}
                    disabled={!withdrawAmount || !selectedAccountId}
                    className="w-full py-3.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                    style={{ backgroundColor: darkPurple }}>
                    <ArrowUpRight className="w-4 h-4" /> Continue
                  </button>
                </div>
              )}
              {withdrawStep === 'confirm' && (
                <div className="space-y-4">
                  <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
                    {[
                      { label: 'Amount',         value: `₦${Number(withdrawAmount).toLocaleString()}` },
                      { label: 'Bank',           value: selectedAccount?.bankName },
                      { label: 'Account Number', value: selectedAccount?.accountNumber },
                      { label: 'Account Name',   value: selectedAccount?.accountName },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex items-center justify-between">
                        <span className="text-xs text-brand-dark/40">{label}</span>
                        <span className="text-sm font-semibold text-brand-dark">{value}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-brand-dark/40 text-center">Please confirm the details above are correct before proceeding.</p>
                  {withdrawError && <div className="rounded-xl px-4 py-3 text-xs font-medium text-red-700" style={{ backgroundColor: '#fee2e2', border: '1px solid #fecaca' }}>{withdrawError}</div>}
                  <div className="flex gap-3">
                    <button onClick={() => { setWithdrawStep('account'); setWithdrawError('') }}
                      className="flex-1 py-3 rounded-xl font-semibold text-sm transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                      Edit
                    </button>
                    <button onClick={confirmWithdraw} disabled={processing}
                      className="flex-1 py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-70"
                      style={{ backgroundColor: darkPurple }}>
                      {processing ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : <><CheckCircle className="w-4 h-4" /> Confirm Withdrawal</>}
                    </button>
                  </div>
                </div>
              )}
              {withdrawStep === 'success' && (
                <div className="text-center py-6">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ backgroundColor: '#7c3aed18' }}>
                    <Clock className="w-8 h-8" style={{ color: '#7c3aed' }} />
                  </div>
                  <p className="font-black text-brand-dark text-lg mb-1">Request Submitted!</p>
                  <p className="text-brand-dark/60 text-sm mb-1">₦{Number(withdrawAmount).toLocaleString()} withdrawal is pending admin approval.</p>
                  <p className="text-brand-dark/30 text-xs mb-1">{selectedAccount?.bankName} · {selectedAccount?.accountNumber}</p>
                  <p className="text-brand-dark/30 text-xs mb-6">You'll be notified once approved (1–2 business days).</p>
                  <button onClick={resetWithdraw} className="px-6 py-2.5 rounded-full font-bold text-white text-sm" style={{ backgroundColor: darkPurple }}>Done</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
