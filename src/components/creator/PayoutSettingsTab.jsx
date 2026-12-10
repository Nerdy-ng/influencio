import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import IdentityVerificationCard from './IdentityVerificationCard'
import {
  Plus, X, CheckCircle, ChevronDown, ChevronRight, Loader2,
  ShieldCheck, Building2, CreditCard, Lock, Edit3, HelpCircle,
  Clock, Wallet, Mail, Hash, Eye, EyeOff,
} from 'lucide-react'
import { getMyPrivateProfile } from '../../lib/profile'
import { getSupportEmail } from '../../lib/siteSettings'

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '')
const purple = '#7c3aed'
const darkPurple = '#4c1d95'

const NIGERIAN_BANKS_LIST = [
  { name: 'Access Bank',                     code: '044' },
  { name: 'Ecobank',                          code: '050' },
  { name: 'Fidelity Bank',                   code: '070' },
  { name: 'First Bank',                       code: '011' },
  { name: 'First City Monument Bank (FCMB)', code: '214' },
  { name: 'GT Bank',                          code: '058' },
  { name: 'Heritage Bank',                    code: '030' },
  { name: 'Keystone Bank',                   code: '082' },
  { name: 'Kuda Bank',                        code: '090267' },
  { name: 'Moniepoint',                       code: '50515' },
  { name: 'Opay',                             code: '100004' },
  { name: 'Palmpay',                          code: '999991' },
  { name: 'Polaris Bank',                     code: '076' },
  { name: 'Providus Bank',                    code: '101' },
  { name: 'Stanbic IBTC Bank',               code: '221' },
  { name: 'Sterling Bank',                    code: '232' },
  { name: 'Union Bank',                       code: '032' },
  { name: 'United Bank for Africa (UBA)',     code: '033' },
  { name: 'Unity Bank',                       code: '215' },
  { name: 'Wema Bank',                        code: '035' },
  { name: 'Zenith Bank',                      code: '057' },
]

const SECURITY_QUESTIONS_LIST = [
  "What was the name of your first pet?",
  "What is your mother's maiden name?",
  "What was the name of your primary school?",
  "What city were you born in?",
  "What is your oldest sibling's middle name?",
  "What was the make of your first car?",
  "What is the name of the street you grew up on?",
  "What was your childhood nickname?",
]

export default function PayoutSettingsTab() {
  const [accounts, setAccounts] = useState([])
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  // Payout accounts are saved as a whole list, so never write unless they were read successfully —
  // otherwise a failed read would look like an empty list and a save would overwrite the real ones.
  const [accountsLoaded, setAccountsLoaded] = useState(false)
  const [accountsLoadError, setAccountsLoadError] = useState('')
  const [saving, setSaving] = useState(false)

  const [showAddModal, setShowAddModal] = useState(false)
  const [bankSearch, setBankSearch] = useState('')
  const [showBankPicker, setShowBankPicker] = useState(false)
  const [newBank, setNewBank] = useState(null)
  const [newAccNum, setNewAccNum] = useState('')
  const [newAccName, setNewAccName] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
  const [verifyError, setVerifyError] = useState('')

  const [secQuestion, setSecQuestion] = useState(null)
  const [showSecModal, setShowSecModal] = useState(false)
  const [showQPicker, setShowQPicker] = useState(false)
  const [secStep, setSecStep] = useState('set')
  const [draftQuestion, setDraftQuestion] = useState('')
  const [draftAnswer, setDraftAnswer] = useState('')
  const [confirmAnswer, setConfirmAnswer] = useState('')
  const [showAnswer, setShowAnswer] = useState(false)
  const [secError, setSecError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)

  async function loadAccounts() {
    setLoadingAccounts(true); setAccountsLoadError('')
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoadingAccounts(false); return }
    const { data, error } = await getMyPrivateProfile()  // own payout accounts (owner-only) via RPC
    if (error) {
      setAccountsLoaded(false)
      setAccountsLoadError("Couldn't load your bank accounts.")
    } else {
      setAccountsLoaded(true)
      if (data?.payout_accounts) setAccounts(data.payout_accounts)
    }
    setLoadingAccounts(false)
  }

  useEffect(() => { loadAccounts() }, [])

  async function persistAccounts(next) {
    if (!accountsLoaded) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    // Targeted update of the caller's own row. (An upsert sends ON CONFLICT DO UPDATE, which needs
    // read access to payout_accounts — not available to clients once profiles is locked down.)
    await supabase.from('profiles').update({ payout_accounts: next }).eq('id', user.id)
  }

  function resetForm() {
    setNewBank(null); setNewAccNum(''); setNewAccName(''); setVerified(false); setVerifying(false); setVerifyError(''); setBankSearch('')
  }

  function handleAccNumChange(val) {
    const digits = val.replace(/\D/g, '').slice(0, 10)
    setNewAccNum(digits); setVerified(false); setNewAccName(''); setVerifyError('')
    if (digits.length === 10 && newBank) resolveAccount(digits, newBank)
  }

  function handleSelectBank(bank) {
    setNewBank(bank); setShowBankPicker(false); setBankSearch('')
    setVerified(false); setNewAccName(''); setVerifyError('')
    if (newAccNum.length === 10) resolveAccount(newAccNum, bank)
  }

  async function resolveAccount(accNum, bank) {
    setVerifying(true); setVerifyError('')
    try {
      const { data, error } = await supabase.functions.invoke('resolve-bank-account', {
        body: { account_number: accNum, bank_code: bank.code, bank_name: bank.name },
      })
      if (error || !data?.account_name) throw new Error(data?.error || 'Could not verify this account. Check the details and try again.')
      setNewAccName(data.account_name)
      setVerified(true)
    } catch (e) {
      setVerifyError(e.message || 'Verification failed. Please check the account number and try again.')
    } finally {
      setVerifying(false)
    }
  }

  async function handleSaveAccount() {
    if (!verified || !newBank || saving) return
    if (!accountsLoaded) return
    setSaving(true)
    const isFirst = accounts.length === 0
    const next = [
      ...accounts.map(a => ({ ...a, isDefault: false })),
      { id: Date.now().toString(), bankName: newBank.name, bankCode: newBank.code, accountNumber: newAccNum, accountName: newAccName, isDefault: isFirst, added_at: new Date().toISOString() },
    ]
    await persistAccounts(next)
    setAccounts(next)
    setSaving(false); setShowAddModal(false); resetForm()
  }

  async function setDefault(id) {
    if (!accountsLoaded) return
    const next = accounts.map(a => ({ ...a, isDefault: a.id === id }))
    setAccounts(next)
    await persistAccounts(next)
  }

  async function removeAccount(id) {
    if (!accountsLoaded) return
    const next = accounts.filter(a => a.id !== id)
    if (next.length > 0 && !next.some(a => a.isDefault)) next[0].isDefault = true
    setAccounts(next)
    await persistAccounts(next)
    setDeleteTarget(null)
  }

  function openSecModal() {
    setDraftQuestion(secQuestion ?? ''); setDraftAnswer(''); setConfirmAnswer('')
    setSecError(''); setShowAnswer(false); setSecStep('set'); setShowSecModal(true)
  }

  function handleSecNext() {
    if (!draftQuestion) { setSecError('Please select a question'); return }
    if (draftAnswer.trim().length < 2) { setSecError('Answer is too short'); return }
    setSecError(''); setSecStep('confirm')
  }

  function handleSecSave() {
    if (confirmAnswer.trim().toLowerCase() !== draftAnswer.trim().toLowerCase()) {
      setSecError("Answers don't match. Try again."); setConfirmAnswer(''); return
    }
    setSecQuestion(draftQuestion); setShowSecModal(false)
  }

  function isRestricted(acc) {
    if (!acc.added_at) return false
    return Date.now() - new Date(acc.added_at).getTime() < 24 * 60 * 60 * 1000
  }
  function hoursLeft(acc) {
    if (!acc.added_at) return 0
    const ms = 24 * 60 * 60 * 1000 - (Date.now() - new Date(acc.added_at).getTime())
    return Math.max(1, Math.ceil(ms / (60 * 60 * 1000)))
  }
  const filteredBanks = NIGERIAN_BANKS_LIST.filter(b => b.name.toLowerCase().includes(bankSearch.toLowerCase()))
  const canSave = verified && !saving && !!newBank

  return (
    <div className="space-y-6">

      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black" style={{ color: darkPurple }}>Payout Settings</h2>
          <p className="text-sm mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Verify your identity, then manage your bank accounts and withdrawal security</p>
        </div>
      </div>

      {/* Info banner */}
      <div className="flex items-start gap-3 rounded-2xl p-4" style={{ backgroundColor: `${darkPurple}10`, border: `1px solid ${purple}30` }}>
        <ShieldCheck className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: darkPurple }} />
        <p className="text-sm text-brand-dark/70">Your bank details are encrypted and never shared with brands. Withdrawals are processed within 1–3 business days.</p>
      </div>

      {/* 1. Identity verification — BVN/NIN activates the Brandior wallet; must come before withdrawals */}
      <div>
        <p className="font-black text-brand-dark mb-3">1. Identity verification</p>
        <IdentityVerificationCard />
      </div>

      {/* Desktop 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">

      {/* Left column: Linked accounts */}
      <div>
        <p className="font-black text-brand-dark mb-3">2. Bank account</p>
        {loadingAccounts ? (
          <div className="flex items-center gap-2 py-6 text-brand-dark/30 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : accountsLoadError ? (
          <div className="rounded-2xl p-6 text-center" style={{ border: '1.5px dashed #e9d5ff' }}>
            <p className="text-xs font-semibold text-red-500 mb-3">{accountsLoadError}</p>
            <button onClick={loadAccounts} className="text-xs font-bold px-4 py-2 rounded-lg" style={{ border: '1.5px solid #e9d5ff', color: darkPurple }}>
              Try again
            </button>
          </div>
        ) : accounts.length === 0 ? (
          <div className="rounded-2xl p-8 text-center" style={{ border: '1.5px dashed #e9d5ff' }}>
            <CreditCard className="w-10 h-10 mx-auto mb-3 text-brand-dark/20" />
            <p className="font-bold text-brand-dark text-sm mb-1">No bank account linked</p>
            <p className="text-brand-dark/40 text-xs">Add a bank account to receive your payouts</p>
          </div>
        ) : (
          <div className="rounded-2xl overflow-hidden bg-white" style={{ border: '1px solid #e9d5ff' }}>
            {accounts.map((acc, i) => (
              <div key={acc.id} className="flex items-center gap-4 p-4"
                style={{ borderBottom: i < accounts.length - 1 ? '1px solid #f3eeff' : 'none' }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${darkPurple}12` }}>
                  <Building2 className="w-5 h-5" style={{ color: darkPurple }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-bold text-brand-dark text-sm">{acc.bankName}</span>
                    {acc.isDefault && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: '#22c55e18', color: '#22c55e' }}>Default</span>
                    )}
                  </div>
                  <p className="text-brand-dark/40 text-xs tracking-widest">•••• •••• {acc.accountNumber.slice(-4)}</p>
                  <p className="text-brand-dark/60 text-xs font-medium mt-0.5">{acc.accountName}</p>
                </div>
                <div className="flex items-center gap-2">
                  {!acc.isDefault && (
                    <button onClick={() => setDefault(acc.id)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg transition-colors hover:bg-[rgba(124,58,237,0.06)]"
                      style={{ color: darkPurple }}>
                      Set default
                    </button>
                  )}
                  <button onClick={() => setDeleteTarget(acc.id)}
                    className="p-1.5 rounded-lg hover:bg-red-50 transition-colors text-red-400">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button disabled={!accountsLoaded} onClick={() => { resetForm(); setShowAddModal(true) }}
          className="w-full mt-3 flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold transition-colors hover:bg-[rgba(124,58,237,0.06)]"
          style={{ border: '1.5px dashed #c084fc', color: darkPurple , opacity: accountsLoaded ? 1 : 0.4 }}>
          <Plus className="w-4 h-4" /> Add bank account
        </button>
      </div>

      {/* Right column: Security + Payout info */}
      <div className="space-y-6">

      {/* Withdrawal security */}
      <div>
        <p className="font-black text-brand-dark mb-3">3. Withdrawal security</p>
        {secQuestion ? (
          <div className="rounded-2xl p-4 bg-white" style={{ border: '1px solid #10b98130' }}>
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#10b98118' }}>
                <ShieldCheck className="w-5 h-5" style={{ color: '#10b981' }} />
              </div>
              <div>
                <p className="text-xs font-bold mb-1" style={{ color: '#10b981' }}>Security question set</p>
                <p className="text-sm text-brand-dark/70">{secQuestion}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={openSecModal}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-colors hover:bg-[rgba(124,58,237,0.06)]"
                style={{ border: `1px solid ${purple}40`, color: darkPurple }}>
                <Edit3 className="w-3.5 h-3.5" /> Change
              </button>
              <button onClick={() => setSecQuestion(null)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition-colors"
                style={{ border: '1px solid #ef444430' }}>
                <X className="w-3.5 h-3.5" /> Remove
              </button>
            </div>
          </div>
        ) : (
          <button onClick={openSecModal}
            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-white text-left hover:bg-[rgba(124,58,237,0.04)] transition-colors"
            style={{ border: '1.5px dashed #e9d5ff' }}>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${darkPurple}10` }}>
              <Lock className="w-5 h-5" style={{ color: darkPurple }} />
            </div>
            <div className="flex-1">
              <p className="font-bold text-brand-dark text-sm">Set a security question</p>
              <p className="text-brand-dark/40 text-xs mt-0.5">Required to authorise every withdrawal</p>
            </div>
            <ChevronRight className="w-4 h-4 text-brand-dark/30" />
          </button>
        )}
      </div>

      {/* Payout info */}
      <div>
        <p className="font-black text-brand-dark mb-3">Payout info</p>
        <div className="rounded-2xl overflow-hidden bg-white" style={{ border: '1px solid #e9d5ff' }}>
          {[
            { icon: Clock,    label: 'Processing time',    value: '1–3 business days' },
            { icon: Wallet,   label: 'Minimum withdrawal', value: '₦5,000' },
            { icon: Mail,     label: 'Support',            value: getSupportEmail() },
          ].map(({ icon: Icon, label, value }, i, arr) => (
            <div key={label} className="flex items-center gap-3 px-4 sm:px-5 py-3.5"
              style={{ borderBottom: i < arr.length - 1 ? '1px solid #f3eeff' : 'none' }}>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${darkPurple}10` }}>
                <Icon className="w-4 h-4" style={{ color: darkPurple }} />
              </div>
              <span className="flex-1 min-w-0 text-sm text-brand-dark/60 font-medium">{label}</span>
              <span className="text-sm font-bold text-brand-dark text-right min-w-0" style={{ overflowWrap: 'anywhere' }}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      </div>
      </div>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl" style={{ border: '1px solid #e9d5ff' }}>
            <p className="font-black text-brand-dark text-base mb-2">Remove account?</p>
            <p className="text-brand-dark/50 text-sm mb-5">This bank account will be removed from your payout settings.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)}
                className="flex-1 py-3 rounded-xl text-sm font-semibold transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                Cancel
              </button>
              <button onClick={() => removeAccount(deleteTarget)}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-white transition-colors"
                style={{ backgroundColor: '#ef4444' }}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Account Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Add bank account</p>
              <button onClick={() => { setShowAddModal(false); resetForm() }} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Bank *</label>
                <button onClick={() => setShowBankPicker(true)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm outline-none text-left"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  <span className={newBank ? 'text-brand-dark font-semibold' : 'text-brand-dark/40'}>{newBank?.name || 'Select your bank'}</span>
                  <ChevronDown className="w-4 h-4 text-brand-dark/40" />
                </button>
              </div>
              <div>
                <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Account Number *</label>
                <div className="flex items-center px-4 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  <input
                    type="text" inputMode="numeric" maxLength={10}
                    value={newAccNum}
                    onChange={e => handleAccNumChange(stripInjection(e.target.value))}
                    placeholder="10-digit account number"
                    className="flex-1 py-3 text-sm text-brand-dark bg-transparent outline-none font-mono tracking-widest"
                  />
                  {verifying && <Loader2 className="w-4 h-4 animate-spin text-brand-dark/30" />}
                  {verified && <CheckCircle className="w-5 h-5 text-green-500" />}
                </div>
                {verified && (
                  <div className="flex items-center gap-2 mt-2 p-3 rounded-xl" style={{ backgroundColor: '#22c55e12', border: '1px solid #22c55e30' }}>
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span className="text-sm font-bold text-green-600">{newAccName}</span>
                  </div>
                )}
                {verifyError && (
                  <p className="text-xs font-semibold text-red-500 mt-2">{verifyError}</p>
                )}
              </div>
              <button onClick={handleSaveAccount} disabled={!canSave}
                className="w-full py-3.5 rounded-xl font-bold text-white text-sm disabled:opacity-40"
                style={{ backgroundColor: darkPurple }}>
                {saving ? 'Saving…' : 'Save account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bank Picker Sheet */}
      {showBankPicker && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff', maxHeight: '80vh' }}>
            <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Select bank</p>
              <button onClick={() => setShowBankPicker(false)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="px-6 py-3" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <div className="flex items-center gap-2 px-3 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                <Hash className="w-4 h-4 text-brand-dark/30" />
                <input type="text" placeholder="Search banks…" value={bankSearch} onChange={e => setBankSearch(stripInjection(e.target.value))}
                  autoFocus className="flex-1 py-2.5 text-sm text-brand-dark bg-transparent outline-none" />
              </div>
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: '50vh' }}>
              {filteredBanks.map((bank, i) => (
                <button key={bank.code} onClick={() => handleSelectBank(bank)}
                  className="w-full flex items-center justify-between px-6 py-3.5 text-sm hover:bg-[rgba(124,58,237,0.04)] transition-colors text-left"
                  style={{ borderBottom: i < filteredBanks.length - 1 ? '1px solid #f3eeff' : 'none' }}>
                  <span className={`font-medium ${newBank?.code === bank.code ? 'font-bold' : ''}`} style={{ color: newBank?.code === bank.code ? darkPurple : '#0F0020' }}>{bank.name}</span>
                  {newBank?.code === bank.code && <CheckCircle className="w-4 h-4" style={{ color: darkPurple }} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Security Question Modal */}
      {showSecModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">
                {secStep === 'set' ? (secQuestion ? 'Change security question' : 'Set security question') : 'Confirm your answer'}
              </p>
              <button onClick={() => setShowSecModal(false)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {secStep === 'set' ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Choose a question *</label>
                    <button onClick={() => setShowQPicker(true)}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm outline-none text-left"
                      style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                      <span className={draftQuestion ? 'text-brand-dark font-medium text-xs' : 'text-brand-dark/40'}>{draftQuestion || 'Select a security question'}</span>
                      <ChevronDown className="w-4 h-4 text-brand-dark/40 flex-shrink-0" />
                    </button>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Your answer *</label>
                    <div className="flex items-center px-4 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                      <input type={showAnswer ? 'text' : 'password'} value={draftAnswer}
                        onChange={e => { setDraftAnswer(stripInjection(e.target.value)); setSecError('') }}
                        placeholder="Enter your answer" autoComplete="off"
                        className="flex-1 py-3 text-sm text-brand-dark bg-transparent outline-none" />
                      <button onClick={() => setShowAnswer(v => !v)} className="p-1">
                        {showAnswer ? <EyeOff className="w-4 h-4 text-brand-dark/30" /> : <Eye className="w-4 h-4 text-brand-dark/30" />}
                      </button>
                    </div>
                  </div>
                  {secError && <p className="text-xs text-red-500 font-medium">{secError}</p>}
                  <p className="text-xs text-brand-dark/40">Remember this exactly — you'll need it to authorise withdrawals. Not case-sensitive.</p>
                  <button onClick={handleSecNext} disabled={!draftQuestion || draftAnswer.length < 2}
                    className="w-full py-3.5 rounded-xl font-bold text-white text-sm disabled:opacity-40"
                    style={{ backgroundColor: darkPurple }}>
                    Next →
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2 p-3 rounded-xl" style={{ backgroundColor: `${darkPurple}08`, border: `1px solid ${purple}25` }}>
                    <HelpCircle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: darkPurple }} />
                    <p className="text-xs text-brand-dark/70 font-medium">{draftQuestion}</p>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Re-enter your answer *</label>
                    <div className="flex items-center px-4 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                      <input type={showAnswer ? 'text' : 'password'} value={confirmAnswer}
                        onChange={e => { setConfirmAnswer(stripInjection(e.target.value)); setSecError('') }}
                        placeholder="Re-enter your answer" autoFocus autoComplete="off"
                        className="flex-1 py-3 text-sm text-brand-dark bg-transparent outline-none" />
                      <button onClick={() => setShowAnswer(v => !v)} className="p-1">
                        {showAnswer ? <EyeOff className="w-4 h-4 text-brand-dark/30" /> : <Eye className="w-4 h-4 text-brand-dark/30" />}
                      </button>
                    </div>
                  </div>
                  {secError && <p className="text-xs text-red-500 font-medium">{secError}</p>}
                  <div className="flex gap-3">
                    <button onClick={() => { setSecStep('set'); setSecError('') }}
                      className="px-5 py-3 rounded-xl text-sm font-semibold transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                      ← Back
                    </button>
                    <button onClick={handleSecSave} disabled={confirmAnswer.length < 2}
                      className="flex-1 py-3 rounded-xl font-bold text-white text-sm disabled:opacity-40"
                      style={{ backgroundColor: darkPurple }}>
                      Save question
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Question Picker Sheet */}
      {showQPicker && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff', maxHeight: '75vh' }}>
            <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Choose a question</p>
              <button onClick={() => setShowQPicker(false)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: '60vh' }}>
              {SECURITY_QUESTIONS_LIST.map((q, i) => (
                <button key={q} onClick={() => { setDraftQuestion(q); setShowQPicker(false); setSecError('') }}
                  className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-[rgba(124,58,237,0.04)] transition-colors"
                  style={{ borderBottom: i < SECURITY_QUESTIONS_LIST.length - 1 ? '1px solid #f3eeff' : 'none' }}>
                  <span className="text-sm font-medium text-brand-dark pr-4">{q}</span>
                  {draftQuestion === q && <CheckCircle className="w-4 h-4 flex-shrink-0" style={{ color: darkPurple }} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
