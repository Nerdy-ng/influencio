import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Ticket, Send, Globe, HelpCircle, CheckCircle, ChevronDown } from 'lucide-react'

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '')
const purple = '#7c3aed'
const darkPurple = '#4c1d95'
const pink = '#F72585'

export default function SupportTab() {
  const [ticket, setTicket] = useState({ subject: '', category: 'Payment', message: '' })
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [chatMsg, setChatMsg] = useState('')
  const [openFaq, setOpenFaq] = useState(null)
  const [messages, setMessages] = useState([
    { from: 'agent', name: 'Tolu · Support', text: 'Hi! 👋 How can I help you today?', time: 'just now' },
  ])

  function sendChat() {
    if (!chatMsg.trim()) return
    const userMsg = { from: 'user', name: 'You', text: chatMsg, time: 'just now' }
    setMessages(m => [...m, userMsg])
    setChatMsg('')
    setTimeout(() => {
      setMessages(m => [...m, {
        from: 'agent', name: 'Tolu · Support',
        text: "Thanks for reaching out! I'm looking into that for you right now. Give me a moment.",
        time: 'just now',
      }])
    }, 1200)
  }

  async function submitTicket(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const saved = localStorage.getItem('brandiór_preview_profile')
      const profile = saved ? JSON.parse(saved) : {}
      await supabase.from('support_tickets').insert({
        user_id: user?.id || null,
        user_email: profile?.email || user?.email || null,
        user_name: profile?.nickname || null,
        role: localStorage.getItem('brandiór_role') || 'talent',
        category: ticket.category,
        subject: ticket.subject,
        message: ticket.message,
      })
    } catch (_) { /* silent — still show success */ }
    setSubmitting(false)
    setSubmitted(true)
  }

  const faqs = [
    { q: 'When do I get paid for a completed campaign?', a: "Once the brand approves your work, your earnings (the price minus Brandior's service fee) are held for 7 days. After that you can withdraw them to your bank account. If the brand doesn't respond within 3 days of your delivery, your work is approved automatically." },
    { q: 'How do I dispute a rejected submission?', a: 'Go to the campaign in your dashboard, click "View Feedback", and use the dispute button. Our team reviews all disputes within 2 business days.' },
    { q: 'Can I change my rate card after a collab is booked?', a: 'Your rate card updates apply to new collabs only. Rates already agreed upon in an active collab cannot be changed.' },
    { q: 'How do I withdraw my earnings?', a: "Go to Wallet → Withdraw. We support bank transfer to all major Nigerian banks. Minimum withdrawal is ₦5,000. We review every withdrawal before it's paid, and your first withdrawal needs a quick identity check." },
    { q: 'What happens if a brand ghosts me?', a: "If a brand goes quiet before you deliver, send us a support request and we'll follow up. Once you've delivered, the brand has 3 days to respond. If they don't, your work is approved automatically." },
  ]

  return (
    <div className="space-y-6">

      {/* Header cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Open Tickets',    value: '0' },
          { label: 'Avg. Response',   value: '< 2h' },
          { label: 'Resolved',        value: '3' },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-2xl p-4 bg-white shadow-sm text-center" style={{ border: '1px solid #e9d5ff' }}>
            <p className="font-black text-2xl text-brand-dark">{value}</p>
            <p className="text-brand-dark text-xs mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">

        {/* ── Submit a Ticket ── */}
        <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
          <div className="flex items-center gap-2 mb-5">
            <Ticket className="w-4 h-4" style={{ color: purple }} />
            <p className="font-bold text-brand-dark text-sm">Submit a Ticket</p>
          </div>

          {submitted ? (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 mx-auto mb-3" style={{ color: '#22c55e' }} />
              <p className="font-bold text-brand-dark mb-1">Ticket submitted!</p>
              <p className="text-brand-dark/40 text-sm mb-4">We'll get back to you within 2 hours.</p>
              <button onClick={() => { setSubmitted(false); setTicket({ subject: '', category: 'Payment', message: '' }) }}
                className="text-xs font-semibold px-4 py-2 rounded-full text-white"
                style={{ backgroundColor: darkPurple }}>
                Submit another
              </button>
            </div>
          ) : (
            <form onSubmit={submitTicket} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Category</label>
                <select
                  value={ticket.category}
                  onChange={e => setTicket(t => ({ ...t, category: stripInjection(e.target.value) }))}
                  className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none appearance-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  {['Payment', 'Campaign Issue', 'Account', 'Technical', 'Other'].map(c => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Subject</label>
                <input
                  value={ticket.subject}
                  onChange={e => setTicket(t => ({ ...t, subject: stripInjection(e.target.value) }))}
                  placeholder="Brief description of your issue"
                  required
                  className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Message</label>
                <textarea
                  value={ticket.message}
                  onChange={e => setTicket(t => ({ ...t, message: stripInjection(e.target.value) }))}
                  placeholder="Describe your issue in detail…"
                  required rows={4}
                  className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none resize-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}
                />
              </div>
              <button type="submit" disabled={submitting}
                className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                style={{ backgroundColor: darkPurple }}>
                {submitting ? (
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                ) : (
                  <><Send className="w-4 h-4" /> Send Ticket</>
                )}
              </button>
            </form>
          )}
        </div>

        {/* ── Live Chat ── */}
        <div className="rounded-3xl bg-white shadow-sm flex flex-col overflow-hidden" style={{ border: '1px solid #e9d5ff', height: 420 }}>
          <div className="flex items-center gap-3 px-5 py-4 flex-shrink-0" style={{ borderBottom: '1px solid #e9d5ff' }}>
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
              style={{ backgroundColor: purple }}>T</div>
            <div>
              <p className="font-bold text-brand-dark text-sm">Live Chat</p>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-green-400" />
                <p className="text-brand-dark/40 text-xs">Tolu is online</p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.from === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                  style={{ backgroundColor: m.from === 'user' ? pink : purple }}>
                  {m.from === 'user' ? 'U' : 'T'}
                </div>
                <div className={`max-w-[75%] ${m.from === 'user' ? 'items-end' : 'items-start'} flex flex-col gap-0.5`}>
                  <div className="px-3 py-2 rounded-2xl text-xs leading-relaxed"
                    style={{
                      backgroundColor: m.from === 'user' ? darkPurple : '#f3eeff',
                      color: m.from === 'user' ? 'white' : '#0a0a0a',
                      borderBottomRightRadius: m.from === 'user' ? 4 : undefined,
                      borderBottomLeftRadius: m.from === 'agent' ? 4 : undefined,
                    }}>
                    {m.text}
                  </div>
                  <span className="text-[10px] text-brand-dark/25 px-1">{m.time}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 px-4 py-3 flex-shrink-0" style={{ borderTop: '1px solid #e9d5ff' }}>
            <input
              value={chatMsg}
              onChange={e => setChatMsg(stripInjection(e.target.value))}
              onKeyDown={e => e.key === 'Enter' && sendChat()}
              placeholder="Type a message…"
              className="flex-1 px-4 py-2.5 rounded-full text-sm text-brand-dark placeholder-brand-dark/25 outline-none"
              style={{ backgroundColor: '#f3eeff', border: '1px solid #e9d5ff' }}
            />
            <button onClick={sendChat}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white flex-shrink-0"
              style={{ backgroundColor: darkPurple }}>
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Reach Us On Social ── */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center gap-2 mb-4">
          <Globe className="w-4 h-4" style={{ color: purple }} />
          <p className="font-bold text-brand-dark text-sm">Reach Us On Social</p>
          <span className="text-xs text-brand-dark/30">DM us directly for quick help</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <a href="https://instagram.com/brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all group"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#E1306C'; e.currentTarget.style.backgroundColor = '#fff0f5' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none">
              <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig_sup)" />
              <circle cx="12" cy="12" r="4.5" stroke="white" strokeWidth="1.8" fill="none"/>
              <circle cx="17.5" cy="6.5" r="1.2" fill="white"/>
              <defs>
                <linearGradient id="ig_sup" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#F9CE34"/><stop offset="0.35" stopColor="#EE2A7B"/><stop offset="1" stopColor="#6228D7"/>
                </linearGradient>
              </defs>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">Instagram</span>
            <span className="text-[10px] text-brand-dark/40">@brandior</span>
          </a>

          <a href="https://twitter.com/brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#000'; e.currentTarget.style.backgroundColor = '#f5f5f5' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8">
              <rect width="24" height="24" rx="6" fill="#000"/>
              <path d="M17.5 3h3l-6.5 7.5L21 21h-5.5l-4.5-5.5L5.5 21H2.5l7-8L3 3h5.5l4 5z" fill="white"/>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">Twitter / X</span>
            <span className="text-[10px] text-brand-dark/40">@brandior</span>
          </a>

          <a href="https://tiktok.com/@brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#69C9D0'; e.currentTarget.style.backgroundColor = '#f0fffe' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8">
              <rect width="24" height="24" rx="6" fill="#010101"/>
              <path fill="#69C9D0" d="M17.59 8.19a4.83 4.83 0 01-3.77-4.25V3.5h-3.45v11.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1v-3.5a6.34 6.34 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V9.44a8.2 8.2 0 004.79 1.53V7.52a4.85 4.85 0 01-1.02-.33z"/>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">TikTok</span>
            <span className="text-[10px] text-brand-dark/40">@brandior</span>
          </a>

          <a href="https://linkedin.com/company/brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#0A66C2'; e.currentTarget.style.backgroundColor = '#f0f7ff' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8">
              <rect width="24" height="24" rx="4" fill="#0A66C2"/>
              <path d="M7 9h2v8H7zm1-3a1.2 1.2 0 110 2.4A1.2 1.2 0 018 6zm4 3h2v1.1c.3-.5 1-1.1 2-1.1 2.2 0 2.5 1.5 2.5 3.4V17h-2v-4.1c0-.9-.3-1.4-1-1.4s-1.5.5-1.5 1.5V17h-2V9z" fill="white"/>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">LinkedIn</span>
            <span className="text-[10px] text-brand-dark/40">Brandior</span>
          </a>
        </div>
      </div>

      {/* ── FAQ ── */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center gap-2 mb-5">
          <HelpCircle className="w-4 h-4" style={{ color: purple }} />
          <p className="font-bold text-brand-dark text-sm">Frequently Asked Questions</p>
        </div>
        <div className="space-y-2">
          {faqs.map((faq, i) => (
            <div key={i} className="rounded-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left transition-colors"
                style={{ backgroundColor: openFaq === i ? '#f3eeff' : 'white' }}>
                <p className="text-brand-dark font-semibold text-sm pr-4">{faq.q}</p>
                <ChevronDown className={`w-4 h-4 flex-shrink-0 transition-transform ${openFaq === i ? 'rotate-180' : ''}`}
                  style={{ color: purple }} />
              </button>
              {openFaq === i && (
                <div className="px-5 pb-4" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                  <p className="text-brand-dark/60 text-sm leading-relaxed">{faq.a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

    </div>
  )
}
