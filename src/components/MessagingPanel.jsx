import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Send, MessageSquare, Search, ChevronLeft, Inbox, MailOpen, ShoppingBag, SlidersHorizontal, Star, EyeOff, MoreVertical, Eye, Check, X, ChevronDown, AlertTriangle, Scale, Paperclip } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { getMyPrivateProfile } from '../lib/profile'
import { attachBrandCompanyNames } from '../lib/brandNames'
import { useChatFileUrl } from '../lib/chatFiles'
import { DISPUTABLE_STATUSES, DISPUTE_TEXT_MAX, disputeOptions, hasOpenDispute, collabLabel, disputeErrorMessage, statementErrorMessage } from '../lib/disputes'
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '');
const purple = '#7c3aed'
const darkPurple = '#4c1d95'
const pink = '#F72585'

// Offers are in naira — use ₦ instead of lucide's DollarSign icon. Sized by the w-/h-/text-
// classes passed in, coloured by currentColor like the other icons.
function NairaIcon({ className = '', style }) {
  return <span aria-hidden="true" className={`inline-flex items-center justify-center font-black leading-none ${className}`} style={style}>₦</span>
}

function timeAgo(dateStr) {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor(diff / 3600000)
  const mins = Math.floor(diff / 60000)
  if (days > 6) return new Date(dateStr).toLocaleDateString('en', { day: 'numeric', month: 'short' })
  if (days > 0) return `${days}d`
  if (hours > 0) return `${hours}h`
  if (mins > 0) return `${mins}m`
  return 'now'
}

function Avatar({ name, src, size = 40 }) {
  const initials = (name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  return src ? (
    <img src={src} alt={name} className="rounded-full object-cover flex-shrink-0"
      style={{ width: size, height: size }} />
  ) : (
    <div className="rounded-full flex items-center justify-center flex-shrink-0 text-white font-bold text-sm"
      style={{ width: size, height: size, backgroundColor: darkPurple, fontSize: size < 36 ? 11 : 13 }}>
      {initials}
    </div>
  )
}

// ── Conversation list item ────────────────────────────────────────────────────
function ConvItem({ conv, active, userType, onClick, isFav, isHidden, onToggleFav, onToggleHide }) {
  const unread = userType === 'brand' ? conv.unreadBrand : conv.unreadTalent
  const otherName = userType === 'brand' ? conv.talentName : conv.brandName
  const avatar = userType === 'brand' ? conv.talentAvatar : null
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    function handleClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  return (
    <div
      className="relative flex items-center gap-3 pr-4 py-3.5 transition-colors group"
      style={{
        backgroundColor: active ? 'rgba(124,58,237,0.12)' : 'transparent',
        borderLeft: active ? '3px solid #7c3aed' : '3px solid transparent',
        paddingLeft: active ? '13px' : '16px',
      }}
    >
      {/* Clickable area */}
      <button onClick={onClick} className="flex items-center gap-3 flex-1 min-w-0 text-left focus:outline-none focus-visible:outline-none">
        <div className="relative flex-shrink-0">
          <Avatar name={otherName} src={avatar} size={44} />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
              style={{ backgroundColor: pink }}>{unread > 9 ? '9+' : unread}</span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <p className="text-sm font-semibold truncate" style={{ color: '#0F0020' }}>{otherName}</p>
            {isFav && <Star className="w-3 h-3 flex-shrink-0" style={{ color: '#D4AF37' }} fill="#D4AF37" />}
            {isHidden && <EyeOff className="w-3 h-3 flex-shrink-0" style={{ color: 'rgba(15,0,32,0.2)' }} />}
          </div>
          {conv.orderTitle && (
            <p className="text-[10px] font-medium mb-0.5 truncate" style={{ color: purple }}>
              {conv.orderTitle}
            </p>
          )}
          <p className={`text-xs truncate ${unread > 0 ? 'font-semibold' : ''}`}
            style={{ color: unread > 0 ? '#0F0020' : 'rgba(15,0,32,0.4)' }}>
            {conv.lastMessage || 'No messages yet'}
          </p>
        </div>
        <span className="text-[11px] flex-shrink-0 ml-1" style={{ color: 'rgba(15,0,32,0.4)' }}>{timeAgo(conv.lastMessageAt)}</span>
      </button>

      {/* Three-dot menu */}
      <div ref={menuRef} className="flex-shrink-0">
        <button
          onClick={e => { e.stopPropagation(); setMenuOpen(v => !v) }}
          aria-label="Conversation options"
          className="opacity-100 md:opacity-0 md:group-hover:opacity-100 w-9 h-9 md:w-6 md:h-6 flex items-center justify-center rounded-lg transition-all"
          style={{ color: 'rgba(15,0,32,0.4)' }}
          onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.08)' }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
        {menuOpen && (
          <div className="absolute right-3 top-10 z-50 w-36 rounded-xl shadow-lg overflow-hidden"
            style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <button
              onClick={() => { onToggleFav(conv.id); setMenuOpen(false) }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-left transition-colors"
              style={{ color: '#0F0020' }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.04)' }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}
            >
              <Star className="w-3.5 h-3.5" style={{ color: '#D4AF37' }} fill={isFav ? '#D4AF37' : 'none'} />
              {isFav ? 'Unfavorite' : 'Favorite'}
            </button>
            <button
              onClick={() => { onToggleHide(conv.id); setMenuOpen(false) }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-left transition-colors"
              style={{ color: '#0F0020' }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.04)' }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}
            >
              {isHidden
                ? <Eye className="w-3.5 h-3.5" style={{ color: 'rgba(15,0,32,0.4)' }} />
                : <EyeOff className="w-3.5 h-3.5" style={{ color: 'rgba(15,0,32,0.4)' }} />
              }
              {isHidden ? 'Unhide' : 'Hide'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Message bubble ────────────────────────────────────────────────────────────
function MessageBubble({ msg, isMine }) {
  const isFile  = msg.type === 'file'
  // Chat attachments are private: show them through a short-lived signed link.
  const fileHref = useChatFileUrl(isFile ? msg.fileUrl : null)
  const isImage = isFile && msg.fileUrl && /\.(jpg|jpeg|png|webp|gif)$/i.test(msg.fileName || '')

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} mb-2`}>
      <div className="max-w-[72%]">
        {isFile ? (
          isImage ? (
            <a href={fileHref || undefined} target="_blank" rel="noreferrer">
              <img src={fileHref || undefined} alt={msg.fileName}
                className="rounded-2xl max-w-[240px] max-h-[240px] object-cover cursor-pointer"
                style={{ borderBottomRightRadius: isMine ? 4 : 16, borderBottomLeftRadius: isMine ? 16 : 4 }} />
            </a>
          ) : (
            <a href={fileHref || undefined} target="_blank" rel="noreferrer"
              className="flex items-center gap-3 px-4 py-3 rounded-2xl no-underline"
              style={{
                backgroundColor: isMine ? darkPurple : 'rgba(124,58,237,0.06)',
                borderBottomRightRadius: isMine ? 4 : 16,
                borderBottomLeftRadius: isMine ? 16 : 4,
              }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: isMine ? 'rgba(255,255,255,0.15)' : '#ede9fe' }}>
                <Paperclip className="w-4 h-4" style={{ color: isMine ? 'white' : purple }} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate" style={{ color: isMine ? 'white' : '#0F0020' }}>{msg.fileName}</p>
                <p className="text-xs" style={{ color: isMine ? 'rgba(255,255,255,0.6)' : 'rgba(15,0,32,0.4)' }}>{msg.fileSize}</p>
              </div>
            </a>
          )
        ) : (
          <div className="px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap"
            style={{
              overflowWrap: 'anywhere',
              backgroundColor: isMine ? darkPurple : 'rgba(124,58,237,0.06)',
              color: isMine ? 'white' : '#0F0020',
              borderBottomRightRadius: isMine ? 4 : 16,
              borderBottomLeftRadius: isMine ? 16 : 4,
            }}>
            {msg.body}
          </div>
        )}
        <p className={`text-[10px] mt-1 ${isMine ? 'text-right' : 'text-left'}`}
          style={{ color: 'rgba(15,0,32,0.4)' }}>
          {timeAgo(msg.createdAt)}
          {isMine && <span className="ml-1">{msg.read ? '✓✓' : '✓'}</span>}
        </p>
      </div>
    </div>
  )
}

// ── Offer card bubble ─────────────────────────────────────────────────────────
function OfferBubble({ msg, isMine, onRespond }) {
  const offer = msg.offerData || {}
  const status = offer.status || 'pending'

  const statusConfig = {
    pending: { label: 'Awaiting response', bg: 'rgba(124,58,237,0.06)', border: '#e9d5ff', color: purple },
    accepted: { label: 'Offer accepted', bg: '#f0fdf4', border: '#86efac', color: '#16a34a' },
    declined: { label: 'Offer declined', bg: '#fef2f2', border: '#fca5a5', color: '#dc2626' },
  }
  const sc = statusConfig[status] || statusConfig.pending

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} mb-3`}>
      <div className="max-w-[80%] w-80">
        <div className="rounded-2xl overflow-hidden shadow-sm" style={{ border: `1px solid ${sc.border}`, backgroundColor: sc.bg }}>
          {/* Header */}
          <div className="flex items-center gap-2 px-4 py-3" style={{ backgroundColor: darkPurple }}>
            <NairaIcon className="w-4 h-4 text-[13px] text-orange-300 flex-shrink-0" />
            <span className="text-sm font-bold text-white">Custom Offer</span>
            {status !== 'pending' && (
              <span className="ml-auto text-xs font-semibold px-2 py-0.5 rounded-full text-white"
                style={{ backgroundColor: status === 'accepted' ? '#16a34a' : '#dc2626' }}>
                {status === 'accepted' ? '✓ Accepted' : '✗ Declined'}
              </span>
            )}
          </div>

          {/* Amount */}
          {offer.amount && (
            <div className="px-4 pt-3">
              <p className="text-xs font-medium uppercase tracking-wide" style={{ color: 'rgba(15,0,32,0.4)' }}>Proposed Budget</p>
              <p className="text-2xl font-extrabold mt-0.5" style={{ color: pink }}>
                ₦{Number(offer.amount).toLocaleString('en')}
              </p>
            </div>
          )}

          {/* Note */}
          <div className="px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: 'rgba(15,0,32,0.4)' }}>Project Brief</p>
            <p className="text-sm leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>{msg.body}</p>
          </div>

          {/* Status / Actions */}
          <div className="px-4 pb-3">
            {status === 'pending' && !isMine ? (
              <div className="flex gap-2 mt-1">
                <button
                  onClick={() => onRespond(msg.id, 'accepted')}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-white transition-colors"
                  style={{ backgroundColor: '#16a34a' }}
                >
                  <Check className="w-3.5 h-3.5" /> Accept
                </button>
                <button
                  onClick={() => onRespond(msg.id, 'declined')}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-colors"
                  style={{ backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fca5a5' }}
                >
                  <X className="w-3.5 h-3.5" /> Decline
                </button>
              </div>
            ) : status === 'pending' && isMine ? (
              <p className="text-xs text-center py-1" style={{ color: purple }}>Waiting for response…</p>
            ) : (
              <p className="text-xs text-center py-1 font-medium" style={{ color: sc.color }}>{sc.label}</p>
            )}
          </div>
        </div>
        <p className={`text-[10px] mt-1 ${isMine ? 'text-right' : 'text-left'}`}
          style={{ color: 'rgba(15,0,32,0.4)' }}>
          {timeAgo(msg.createdAt)}
        </p>
      </div>
    </div>
  )
}

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyThread({ otherName }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
      <div className="w-14 h-14 rounded-full flex items-center justify-center mb-4"
        style={{ backgroundColor: 'rgba(124,58,237,0.1)' }}>
        <MessageSquare className="w-7 h-7" style={{ color: purple }} />
      </div>
      <p className="font-semibold mb-1" style={{ color: '#0F0020' }}>Start a conversation</p>
      <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>
        Send your first message to {otherName || 'this user'}.
      </p>
    </div>
  )
}

// ── Main MessagingPanel ───────────────────────────────────────────────────────
// targetCreatorId / targetCampaignId (brand only): open the conversation with that creator — or, when
// none exists yet, a draft thread showing the creator. The conversation row is created only when the
// brand presses Send (same one-per-brand/creator upsert as elsewhere), so no empty conversations.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function MessagingPanel({ userId, userType: userTypeProp, initialConvId, onUnreadChange, targetCreatorId, targetCampaignId }) {
  const [conversations, setConversations] = useState([])
  const [activeConvId, setActiveConvId] = useState(initialConvId || null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [search, setSearch] = useState('')
  const [msgFilter, setMsgFilter] = useState('all') // 'all' | 'unread' | 'orders' | 'favorites' | 'hidden'
  const [showFilters, setShowFilters] = useState(false)
  const [favConvs, setFavConvs] = useState({})   // { convId: true }
  const [hiddenConvs, setHiddenConvs] = useState({}) // { convId: true }
  const [mobileView, setMobileView] = useState(initialConvId ? 'thread' : 'list') // 'list' | 'thread'
  const [showOfferPanel, setShowOfferPanel] = useState(false)
  const [offerAmount, setOfferAmount] = useState('')
  const [welcomeDismissed, setWelcomeDismissed] = useState(() =>
    userId ? !!localStorage.getItem(`brandior_welcome_msg_${userId}`) : false
  )
  const [showDisputeModal, setShowDisputeModal] = useState(false)
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeStatement, setDisputeStatement] = useState('')
  const [submittingDispute, setSubmittingDispute] = useState(false)
  const [disputeFeedback, setDisputeFeedback] = useState(null) // { type: 'success' | 'error', message, note? }
  const [pairCollabs, setPairCollabs] = useState([])            // this brand + creator's collabs that are open or disputed
  const [disputeCollabId, setDisputeCollabId] = useState('')    // collab the dispute is about
  const [draftConv, setDraftConv] = useState(null)   // { talentId, talentName, talentAvatar } while activeConvId === 'draft'
  const autoDraftRef = useRef('')                     // the pre-filled text, to clear it if the brand switches away unedited
  const appliedTargetRef = useRef('')                 // target already handled (don't re-prefill over the brand's typing)

  const bottomRef = useRef(null)
  const pollRef = useRef(null)
  const filterRef = useRef(null)
  const rootRef = useRef(null)

  // Lock the page so only the message list / conversation list scroll — the
  // top bar, chat header and typing box stay put. On desktop the panel is
  // sized to fill exactly from its top down to the bottom of the window
  // (measured, so it works under both the brand dashboard and the creator
  // page, whatever padding each adds); on mobile the CSS height is used.
  useLayoutEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prevHtml = html.style.overflow
    const prevBody = body.style.overflow
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    const fit = () => {
      const el = rootRef.current
      if (!el) return
      if (window.innerWidth >= 768) {
        const top = el.getBoundingClientRect().top
        el.style.height = Math.max(420, Math.round(window.innerHeight - top)) + 'px'
      } else {
        el.style.height = ''
      }
    }
    fit()
    const raf = requestAnimationFrame(fit)
    window.addEventListener('resize', fit)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
      html.style.overflow = prevHtml
      body.style.overflow = prevBody
      if (rootRef.current) rootRef.current.style.height = ''
    }
  }, [])

  // Resolve the effective userType from the server-authoritative active_workspace.
  // This prevents a wrongly routed workspace from making an existing inbox appear empty.
  // Initialises from the prop so the UI renders immediately; updates once the profile fetch lands.
  const [userType, setUserType] = useState(userTypeProp)
  useEffect(() => {
    if (!userId) return
    // active_workspace is owner-only: the signed-in user's own value via get_my_private_profile()
    getMyPrivateProfile()
      .then(({ data }) => {
        const ws = data?.active_workspace
        if (ws === 'brand')   setUserType('brand')
        if (ws === 'creator') setUserType('talent')
      })
  }, [userId])

  // Close filter dropdown on outside click
  useEffect(() => {
    function handleClick(e) {
      if (filterRef.current && !filterRef.current.contains(e.target)) {
        setShowFilters(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const WELCOME_BODY = userType === 'brand'
    ? `Hi there 👋\n\nWelcome to Brandior — Africa's marketplace for creator collabs.\n\nHere's how it works:\n\n1. Browse the marketplace to find creators by niche, platform, and budget.\n2. Review their rate card to see exactly what they charge before booking.\n3. Set up a collab — your payment goes into escrow and is only released when you approve the delivered content.\n\nIf you have any questions, reach us at support@brandior.africa.\n\n— The Brandior Team`
    : `Hi there 👋\n\nWelcome to Brandior — Africa's platform connecting creators with brands.\n\nHere's how to get started:\n\n1. Complete your profile — add a bio, social handles, and portfolio samples. Brands browse profiles before reaching out.\n2. Set your rate card — this tells brands what you charge for different content types and platforms.\n3. Browse campaigns — explore open briefs and pitch to brands that match your niche.\n\nIf you have any questions, reach us at support@brandior.africa.\n\n— The Brandior Team`

  function dismissWelcome() {
    if (userId) localStorage.setItem(`brandior_welcome_msg_${userId}`, '1')
    setWelcomeDismissed(true)
    if (activeConvId === 'welcome') setActiveConvId(null)
  }

  const activeConv = activeConvId === 'draft' && draftConv
    ? { id: 'draft', talentId: draftConv.talentId, talentName: draftConv.talentName, talentAvatar: draftConv.talentAvatar }
    : conversations.find(c => c.id === activeConvId)
  const otherName = activeConvId === 'welcome'
    ? 'Brandior'
    : activeConv
      ? (userType === 'brand' ? activeConv.talentName : activeConv.brandName)
      : ''
  const otherAvatar = activeConv && userType === 'brand' ? activeConv.talentAvatar : null

  // ── Map Supabase snake_case → camelCase ──────────────────────────────────────
  function mapConv(c) {
    return {
      id: c.id,
      brandId: c.brand_id,
      talentId: c.talent_id,
      brandName: c.brand_name,
      talentName: c.talent_name,
      talentAvatar: c.talent_avatar,
      lastMessage: c.last_message,
      lastMessageAt: c.last_message_at,
      unreadBrand: c.unread_brand ?? 0,
      unreadTalent: c.unread_talent ?? 0,
      orderId: c.order_id,
      orderTitle: c.order_title,
      collabId: c.collab_id,
    }
  }

  function mapMsg(m) {
    return {
      id: m.id,
      conversationId: m.conversation_id,
      senderId: m.sender_id,
      senderType: m.sender_type,
      body: m.body,
      type: m.type || 'text',
      offerData: m.offer_data,
      fileUrl:   m.file_url  ?? null,
      fileName:  m.file_name ?? null,
      fileSize:  m.file_size ?? null,
      createdAt: m.created_at,
      read: m.read ?? false,
    }
  }

  // ── Fetch conversations ──────────────────────────────────────────────────────
  const fetchConversations = useCallback(async () => {
    if (!userId) return
    const col = userType === 'brand' ? 'brand_id' : 'talent_id'
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .eq(col, userId)
      .not('last_message', 'is', null)
      .order('last_message_at', { ascending: false })
    if (!error && data) {
      // For creator-side views: show the brand owner's name (profiles.full_name); the company name only once the
      // brand has paid this creator (lib/brandNames). Never the denormalized conversations.brand_name.
      if (userType !== 'brand') {
        const brandIds = [...new Set(data.map(c => c.brand_id).filter(Boolean))]
        if (brandIds.length > 0) {
          const { data: brandProfiles } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', brandIds)
          if (brandProfiles) {
            await attachBrandCompanyNames(brandProfiles)
            const ownerNameMap = Object.fromEntries(
              brandProfiles.map(p => [p.id, p.company_name || p.full_name || null])
            )
            setConversations(data.map(c => mapConv({ ...c, brand_name: ownerNameMap[c.brand_id] ?? 'Brand' })))
            return
          }
        }
      }
      setConversations(data.map(mapConv))
    }
  }, [userId, userType])

  useEffect(() => {
    fetchConversations()
    if (!userId) return
    // User-scoped channel so we only receive changes relevant to this user
    const col = userType === 'brand' ? 'brand_id' : 'talent_id'
    const channel = supabase
      .channel(`conv_inbox_${userId}_${userType}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'conversations',
        filter: `${col}=eq.${userId}`,
      }, fetchConversations)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [fetchConversations, userId, userType])

  // ── Open a targeted creator (Message from an applicant card / creator profile) ──────────────
  useEffect(() => {
    if (userType !== 'brand' || !userId || !targetCreatorId || !UUID_RE.test(targetCreatorId)) return
    const key = `${targetCreatorId}:${targetCampaignId || ''}`
    if (appliedTargetRef.current === key) return
    let cancelled = false
    ;(async () => {
      const campaignQ = targetCampaignId && UUID_RE.test(targetCampaignId)
        ? supabase.from('public_jobs').select('campaign_name').eq('id', targetCampaignId).maybeSingle()
        : Promise.resolve({ data: null })
      const [{ data: existing }, { data: creator }, { data: campaign }] = await Promise.all([
        supabase.from('conversations').select('*').eq('brand_id', userId).eq('talent_id', targetCreatorId).maybeSingle(),
        supabase.from('profiles').select('id, full_name, avatar_url, creator_avatar_url').eq('id', targetCreatorId).maybeSingle(),
        campaignQ,
      ])
      if (cancelled) return
      appliedTargetRef.current = key   // mark handled only once applied (a cancelled run must not block the re-run)
      const name = creator?.full_name?.trim() || existing?.talent_name || 'Creator'
      const firstName = name.split(/\s+/)[0]
      const draft = campaign?.campaign_name ? `Hi ${firstName}, regarding your pitch for "${campaign.campaign_name}" — ` : ''
      if (existing?.last_message) {
        // Existing conversation: open it. (An existing row with no messages yet is handled as a
        // draft below — the inbox list hides message-less conversations, and Send upserts into it.)
        setConversations(prev => prev.some(c => c.id === existing.id) ? prev : [mapConv(existing), ...prev])
        setDraftConv(null)
        setActiveConvId(existing.id)
      } else {
        setDraftConv({ talentId: targetCreatorId, talentName: name, talentAvatar: creator?.creator_avatar_url || creator?.avatar_url || null })
        setActiveConvId('draft')
        setMessages([])
      }
      setMobileView('thread')
      if (draft) { autoDraftRef.current = draft; setInput(draft) }
    })()
    return () => { cancelled = true }
  }, [userType, userId, targetCreatorId, targetCampaignId])

  // ── Fetch messages in active conv ────────────────────────────────────────────
  const fetchMessages = useCallback(async (convId) => {
    if (!convId) return
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true })
    // Merge with any realtime messages that arrived during the fetch to avoid
    // the race where setMessages(mapped) would overwrite a just-received message.
    if (!error && data) {
      const mapped = data.map(mapMsg)
      setMessages(prev => {
        const known = new Set(mapped.map(m => m.id))
        const extra = prev.filter(
          m => !known.has(m.id) && !String(m.id).startsWith('opt_') && !String(m.id).startsWith('scan_')
        )
        if (extra.length === 0) return mapped
        return [...mapped, ...extra].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      })
    }

    // Mark as read
    const unreadCol = userType === 'brand' ? 'unread_brand' : 'unread_talent'
    await supabase.from('conversations').update({ [unreadCol]: 0 }).eq('id', convId)
    setConversations(prev => prev.map(c =>
      c.id === convId ? { ...c, [userType === 'brand' ? 'unreadBrand' : 'unreadTalent']: 0 } : c
    ))
  }, [userId, userType])

  useEffect(() => {
    if (!activeConvId || activeConvId === 'draft') return
    fetchMessages(activeConvId)
    // Real-time messages in active conv
    const channel = supabase
      .channel(`messages_${activeConvId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'messages',
        filter: `conversation_id=eq.${activeConvId}`,
      }, payload => {
        const newMsg = mapMsg(payload.new)
        setMessages(prev => {
          // Dedup by real ID (handles reconnect replays)
          if (prev.some(m => m.id === newMsg.id)) return prev
          // Replace matching optimistic with the confirmed message (port of mobile pattern)
          const optIdx = prev.findIndex(m =>
            String(m.id).startsWith('opt_') && m.senderId === newMsg.senderId && m.body === newMsg.body
          )
          if (optIdx !== -1) {
            const next = [...prev]
            next[optIdx] = newMsg
            return next
          }
          return [...prev, newMsg]
        })
        // reset unread if from other party
        if (newMsg.senderType !== userType) {
          supabase.from('conversations').update({
            [userType === 'brand' ? 'unread_brand' : 'unread_talent']: 0,
          }).eq('id', activeConvId)
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [activeConvId, fetchMessages, userType])

  // Scroll to bottom on new messages — scroll only the message list, never
  // the page itself (scrollIntoView would drag the whole document).
  useEffect(() => {
    const el = bottomRef.current
    if (!el) return
    const sc = el.closest('.msg-scroll')
    if (sc) sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' })
    else el.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── Select conversation ───────────────────────────────────────────────────────
  function openConv(convId) {
    if (autoDraftRef.current && input === autoDraftRef.current) setInput('')   // never carry an unedited draft to another person
    autoDraftRef.current = ''
    if (convId !== 'draft') setDraftConv(null)
    setActiveConvId(convId)
    setMobileView('thread')
  }

  // ── Send message ─────────────────────────────────────────────────────────────
  async function sendMessage(e) {
    e.preventDefault()
    if (!input.trim() || !activeConvId || sending) return
    const body = input.trim()
    setInput('')
    setSending(true)

    // Draft thread (no conversation yet): create it now, on Send — one per brand/creator pair
    if (activeConvId === 'draft') {
      if (!draftConv) { setSending(false); return }
      const { data: conv, error: convErr } = await supabase
        .from('conversations')
        .upsert(
          { brand_id: userId, talent_id: draftConv.talentId, talent_name: draftConv.talentName, talent_avatar: draftConv.talentAvatar },
          { onConflict: 'brand_id,talent_id', ignoreDuplicates: false }
        )
        .select('*')
        .single()
      if (convErr || !conv) {
        setInput(body)
        setSending(false)
        alert('Could not start this conversation. Please try again.')
        return
      }
      const { error: msgErr } = await supabase.from('messages').insert({
        conversation_id: conv.id, sender_id: userId, sender_type: userType, body, type: 'text',
      })
      if (msgErr) {
        setInput(body)
        setSending(false)
        alert('Could not send your message. Please try again.')
        return
      }
      autoDraftRef.current = ''
      setConversations(prev => [mapConv({ ...conv, last_message: body, last_message_at: new Date().toISOString() }), ...prev.filter(c => c.id !== conv.id)])
      setDraftConv(null)
      setActiveConvId(conv.id)   // loads the thread (incl. the message just sent) via the normal path
      setSending(false)
      return
    }

    const now = new Date().toISOString()
    const optimistic = {
      id: `opt_${Date.now()}`,
      conversationId: activeConvId,
      senderId: userId,
      senderType: userType,
      body,
      type: 'text',
      createdAt: now,
      read: false,
    }
    setMessages(prev => [...prev, optimistic])
    setConversations(prev => prev.map(c =>
      c.id === activeConvId ? { ...c, lastMessage: body, lastMessageAt: now } : c
    ))

    const otherUnread = userType === 'brand' ? 'unread_talent' : 'unread_brand'

    await Promise.all([
      supabase.from('messages').insert({
        conversation_id: activeConvId,
        sender_id: userId,
        sender_type: userType,
        body,
        type: 'text',
      }),
      supabase.from('conversations').update({
        last_message: body,
        last_message_at: now,
        [otherUnread]: supabase.rpc ? undefined : undefined,
      }).eq('id', activeConvId),
    ])

    // New-message emails can't be sent from the browser: profiles has no email/username columns
    // (that lookup always failed), other users' addresses live in auth.users, and send-email only
    // accepts welcome emails from clients. They belong server-side (planned, with an admin toggle).

    setSending(false)
  }

  // ── Send file attachment ──────────────────────────────────────────────────────
  async function sendFile(e) {
    const file = e.target.files?.[0]
    if (!file || !activeConvId) return
    e.target.value = ''

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
    if (!allowed.includes(file.type)) {
      alert('Only images (JPG, PNG, WebP) and PDF files are allowed.')
      return
    }

    setSending(true)

    // Optimistic scanning bubble
    const scanId = `scan_${Date.now()}`
    setMessages(prev => [...prev, {
      id: scanId, conversationId: activeConvId, senderId: userId,
      senderType: userType, body: '🔍 Scanning file for safety…',
      type: 'text', createdAt: new Date().toISOString(), read: false,
    }])

    try {
      const path    = `${userId}/${activeConvId}/${Date.now()}-${file.name}`
      const sizeStr = file.size < 1024 * 1024
        ? `${(file.size / 1024).toFixed(1)} KB`
        : `${(file.size / (1024 * 1024)).toFixed(1)} MB`

      const { error: upErr } = await supabase.storage.from('chat-files').upload(path, file, { contentType: file.type })
      if (upErr) throw upErr

      const { data: { publicUrl } } = supabase.storage.from('chat-files').getPublicUrl(path)

      // Virus scan
      const { data: scanResult } = await supabase.functions.invoke('scan-attachment', {
        body: { fileUrl: publicUrl, storagePath: path, bucket: 'chat-files' },
      })

      setMessages(prev => prev.filter(m => m.id !== scanId))

      if (!scanResult?.safe) {
        alert('File blocked — potential security risk detected.')
        setSending(false)
        return
      }

      const now = new Date().toISOString()
      const otherUnread = userType === 'brand' ? 'unread_talent' : 'unread_brand'
      await Promise.all([
        supabase.from('messages').insert({
          conversation_id: activeConvId,
          sender_id: userId,
          sender_type: userType,
          body: null,
          type: 'file',
          file_url:  publicUrl,
          file_name: file.name,
          file_size: sizeStr,
        }),
        supabase.from('conversations').update({
          last_message: `📎 ${file.name}`,
          last_message_at: now,
          [otherUnread]: supabase.rpc ? undefined : undefined,
        }).eq('id', activeConvId),
      ])
    } catch (err) {
      setMessages(prev => prev.filter(m => m.id !== scanId))
      alert(err?.message || 'Could not upload file. Please try again.')
    } finally {
      setSending(false)
    }
  }

  // ── Send offer ────────────────────────────────────────────────────────────────
  async function sendOffer(e) {
    e.preventDefault()
    if (!input.trim() || !activeConvId || sending) return
    const body = input.trim()
    const amount = offerAmount.replace(/[^0-9]/g, '')
    setInput('')
    setOfferAmount('')
    setShowOfferPanel(false)
    setSending(true)

    const now = new Date().toISOString()
    const optimistic = {
      id: `opt_offer_${Date.now()}`,
      conversationId: activeConvId,
      senderId: userId,
      senderType: userType,
      body,
      type: 'offer',
      offerData: { amount, status: 'pending' },
      createdAt: now,
      read: false,
    }
    setMessages(prev => [...prev, optimistic])
    setConversations(prev => prev.map(c =>
      c.id === activeConvId ? { ...c, lastMessage: '💰 Offer sent', lastMessageAt: now } : c
    ))

    await Promise.all([
      supabase.from('messages').insert({
        conversation_id: activeConvId,
        sender_id: userId,
        sender_type: userType,
        body,
        type: 'offer',
        offer_data: { amount, status: 'pending' },
      }),
      supabase.from('conversations').update({
        last_message: '💰 Offer sent',
        last_message_at: now,
      }).eq('id', activeConvId),
    ])
    setSending(false)
  }

  // ── Respond to offer (talent side) ───────────────────────────────────────────
  async function respondToOffer(msgId, status) {
    // Skip optimistic rows
    if (String(msgId).startsWith('opt_')) return
    setMessages(prev => prev.map(m =>
      m.id === msgId ? { ...m, offerData: { ...m.offerData, status } } : m
    ))
    await supabase.from('messages')
      .update({ offer_data: { ...(messages.find(m => m.id === msgId)?.offerData || {}), status } })
      .eq('id', msgId)
  }

  // ── Raise a dispute ───────────────────────────────────────────────────────────
  // Same server path as the app: collab-dispute (collab_id + reason), then submit-dispute-statement when the
  // member typed more detail. The button appears only when this brand and creator have a collab in a status
  // a dispute can be raised from; the server still makes the final check.
  const disputeConvKey = activeConv && activeConv.id !== 'draft' ? `${activeConv.id}|${activeConv.brandId}|${activeConv.talentId}|${activeConv.collabId || ''}` : ''
  useEffect(() => {
    setPairCollabs([])
    setDisputeCollabId('')
    if (!disputeConvKey || !activeConv?.brandId || !activeConv?.talentId) return
    let cancelled = false
    supabase.from('collabs')
      .select('id, status, brief, content_type, created_at')
      .eq('brand_id', activeConv.brandId)
      .eq('creator_id', activeConv.talentId)
      .in('status', [...DISPUTABLE_STATUSES, 'disputed'])
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (cancelled || error || !Array.isArray(data)) return
        setPairCollabs(data)
        setDisputeCollabId(disputeOptions(data, activeConv.collabId)[0]?.id || '')
      })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disputeConvKey])
  const disputeChoices = disputeOptions(pairCollabs, activeConv?.collabId)
  const disputeAlreadyOpen = disputeChoices.length === 0 && hasOpenDispute(pairCollabs)

  // Edge Function refusals arrive as a non-2xx response; the JSON body is on error.context.
  async function readFnReply(data, error) {
    if (!error) return { body: data || {}, status: 200 }
    let body = data && typeof data === 'object' ? data : null
    if (!body?.error) { try { body = await error.context?.json?.() } catch { body = null } }
    return { body: body || {}, status: error.context?.status }
  }

  async function submitDispute(e) {
    e.preventDefault()
    const reason = disputeReason.trim()
    const statement = disputeStatement.trim()
    if (!activeConv || !reason || !disputeCollabId || submittingDispute) return
    setSubmittingDispute(true)
    setDisputeFeedback(null)

    const r1 = await supabase.functions.invoke('collab-dispute', {
      body: { collab_id: disputeCollabId, reason },
    })
    const raised = await readFnReply(r1.data, r1.error)
    if (!raised.body?.ok || !raised.body?.dispute_id) {
      setSubmittingDispute(false)
      setDisputeFeedback({ type: 'error', message: disputeErrorMessage(raised.body, raised.status) })
      return
    }

    let note = null
    if (statement) {
      const r2 = await supabase.functions.invoke('submit-dispute-statement', {
        body: { dispute_id: raised.body.dispute_id, statement },
      })
      const saved = await readFnReply(r2.data, r2.error)
      if (!saved.body?.ok) note = statementErrorMessage(saved.body)
    }

    setSubmittingDispute(false)
    setPairCollabs(prev => prev.map(c => (c.id === disputeCollabId ? { ...c, status: 'disputed' } : c)))
    setDisputeFeedback({ type: 'success', message: 'Dispute raised. Our team will review your case and get back to you within 24 hours.', note })
    setDisputeReason('')
    setDisputeStatement('')
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────
  function toggleFav(convId) {
    setFavConvs(prev => ({ ...prev, [convId]: !prev[convId] }))
  }
  function toggleHide(convId) {
    setHiddenConvs(prev => ({ ...prev, [convId]: !prev[convId] }))
  }

  // ── Filter conversations ──────────────────────────────────────────────────────
  const filtered = conversations.filter(c => {
    const name = userType === 'brand' ? c.talentName : c.brandName
    const nameMatch = name.toLowerCase().includes(search.toLowerCase())
    const unread = userType === 'brand' ? c.unreadBrand : c.unreadTalent
    if (msgFilter === 'hidden') return nameMatch && !!hiddenConvs[c.id]
    if (msgFilter === 'favorites') return nameMatch && !!favConvs[c.id] && !hiddenConvs[c.id]
    // default filters skip hidden
    if (hiddenConvs[c.id] && msgFilter !== 'hidden') return false
    const unreadMatch = msgFilter !== 'unread' || unread > 0
    const orderMatch = msgFilter !== 'orders' || !!c.orderId
    return nameMatch && unreadMatch && orderMatch
  })

  const totalUnread = conversations.reduce((sum, c) =>
    sum + (userType === 'brand' ? c.unreadBrand : c.unreadTalent), 0)

  useEffect(() => {
    onUnreadChange?.(totalUnread)
  }, [totalUnread, onUnreadChange])

  // On phones an open thread takes over the screen below the navbar (like a native chat app),
  // so lock the page behind it — otherwise iOS scrolls the page instead of the thread.
  const mobileThreadOpen = mobileView === 'thread'
  useEffect(() => {
    if (!mobileThreadOpen || window.matchMedia('(min-width: 768px)').matches) return
    const scrollY = window.scrollY
    const body = document.body
    const prev = { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, overflow: body.style.overflow }
    Object.assign(body.style, { position: 'fixed', top: `-${scrollY}px`, left: '0', right: '0', overflow: 'hidden' })
    body.classList.add('chat-thread-open') // hides the brand bottom tab bar (index.css) so it can't cover the message box
    return () => { Object.assign(body.style, prev); body.classList.remove('chat-thread-open'); window.scrollTo(0, scrollY) }
  }, [mobileThreadOpen])

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div ref={rootRef} className={`flex overflow-hidden md:min-h-[500px]
        h-[calc(100vh-9rem)] supports-[height:100dvh]:h-[calc(100dvh-9rem)]
        md:h-[calc(100vh-8rem)] md:supports-[height:100dvh]:h-[calc(100dvh-8rem)] min-h-[420px]
        ${mobileThreadOpen ? 'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-16 max-md:z-40 max-md:h-auto max-md:min-h-0 max-md:supports-[height:100dvh]:h-auto' : ''}`}>

      {/* ── Conversation list ── */}
      <div className={`flex flex-col bg-white ${mobileView === 'thread' ? 'hidden md:flex' : 'flex'} w-full md:w-80 flex-shrink-0`}
        style={{ borderRight: '1px solid #e9d5ff' }}>

        {/* Header */}
        <div className="px-4 pt-5 pb-3" style={{ borderBottom: '1px solid #e9d5ff' }}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-base" style={{ color: '#0F0020' }}>Messages</h2>
            {totalUnread > 0 && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full text-white"
                style={{ backgroundColor: pink }}>{totalUnread} new</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 rounded-xl transition-shadow"
              style={{ backgroundColor: '#fff', border: '1.5px solid #e9d5ff', boxShadow: '0 2px 8px rgba(124,58,237,0.06)' }}
              onFocusCapture={e => { e.currentTarget.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.12), 0 2px 8px rgba(124,58,237,0.06)' }}
              onBlurCapture={e => { e.currentTarget.style.boxShadow = '0 2px 8px rgba(124,58,237,0.06)' }}
            >
              <Search className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'rgba(124,58,237,0.45)' }} />
              <input
                value={search}
                onChange={e => setSearch(stripInjection(e.target.value))}
                placeholder="Search conversations…"
                className="flex-1 min-w-0 text-base md:text-sm bg-transparent outline-none"
                style={{ color: '#0F0020' }}
              />
            </div>
            <div className="relative flex-shrink-0" ref={filterRef}>
              <button
                onClick={() => setShowFilters(v => !v)}
                title="Filter"
                className="w-9 h-9 flex items-center justify-center rounded-xl flex-shrink-0 transition-colors"
                style={{
                  backgroundColor: showFilters || msgFilter !== 'all' ? darkPurple : 'rgba(124,58,237,0.08)',
                  color: showFilters || msgFilter !== 'all' ? 'white' : purple,
                }}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              {/* Dropdown */}
              {showFilters && (
                <div
                  className="absolute right-0 top-11 z-50 w-44 rounded-2xl shadow-lg overflow-hidden"
                  style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}
                >
                  {[
                    { value: 'all',       icon: Inbox,       title: 'All Messages' },
                    { value: 'unread',    icon: MailOpen,    title: 'Unread' },
                    { value: 'orders',    icon: ShoppingBag, title: 'With Orders' },
                    { value: 'favorites', icon: Star,        title: 'Favorites' },
                    { value: 'hidden',    icon: EyeOff,      title: 'Hidden' },
                  ].map(({ value, icon: Icon, title }) => (
                    <button
                      key={value}
                      onClick={() => { setMsgFilter(value); setShowFilters(false) }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors text-left"
                      style={{
                        backgroundColor: msgFilter === value ? 'rgba(124,58,237,0.06)' : 'transparent',
                        color: msgFilter === value ? darkPurple : '#0F0020',
                        fontWeight: msgFilter === value ? 600 : 400,
                      }}
                    >
                      <Icon className="w-4 h-4 flex-shrink-0" style={{ color: msgFilter === value ? darkPurple : 'rgba(15,0,32,0.4)' }} />
                      {title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto msg-scroll">
          {/* ── Welcome pinned thread ── */}
          {!welcomeDismissed && (
            <div
              className="flex items-center gap-3 px-4 py-3.5 cursor-pointer border-b transition-colors"
              style={{ borderColor: '#e9d5ff', backgroundColor: activeConvId === 'welcome' ? 'rgba(124,58,237,0.06)' : undefined }}
              onMouseEnter={e => { if (activeConvId !== 'welcome') e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.03)' }}
              onMouseLeave={e => { if (activeConvId !== 'welcome') e.currentTarget.style.backgroundColor = '' }}
              onClick={() => { setActiveConvId('welcome'); setMobileView('thread') }}
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-white border border-purple-100">
                <img src="/brandior-mark.png" alt="Brandior" className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <p className="text-sm font-bold" style={{ color: '#0F0020' }}>Brandior</p>
                  <p className="text-[11px]" style={{ color: 'rgba(15,0,32,0.4)' }}>just now</p>
                </div>
                <p className="text-xs truncate" style={{ color: 'rgba(15,0,32,0.4)' }}>👋 Welcome to Brandior! Here's how to get started…</p>
              </div>
              <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: purple }} />
            </div>
          )}

          {filtered.length === 0 && welcomeDismissed ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3"
                style={{ backgroundColor: 'rgba(124,58,237,0.1)' }}>
                <MessageSquare className="w-6 h-6" style={{ color: 'rgba(124,58,237,0.5)' }} />
              </div>
              <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No conversations yet</p>
              {userType === 'brand' && (
                <Link
                  to="/brand/find-creators"
                  className="text-sm font-bold underline mt-3"
                  style={{ color: purple }}>
                  Find a creator to hire
                </Link>
              )}
            </div>
          ) : (
            filtered.map(conv => (
              <ConvItem
                key={conv.id}
                conv={conv}
                active={conv.id === activeConvId}
                userType={userType}
                onClick={() => openConv(conv.id)}
                isFav={!!favConvs[conv.id]}
                isHidden={!!hiddenConvs[conv.id]}
                onToggleFav={toggleFav}
                onToggleHide={toggleHide}
              />
            ))
          )}
        </div>
      </div>

      {/* ── Thread panel ── */}
      {/* min-w-0: without it a long subtitle/link forces the panel wider than the phone screen */}
      <div className={`flex-1 min-w-0 flex flex-col bg-white ${mobileView === 'list' ? 'hidden md:flex' : 'flex'}`}>
        {activeConvId === 'welcome' ? (
          // ── Welcome thread (read-only) ──────────────────────────────
          <div className="flex-1 flex flex-col">
            <div className="flex items-center gap-2 md:gap-3 px-3 md:px-5 py-3 md:py-4" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <button aria-label="Back to conversations" className="md:hidden p-2 -ml-1 rounded-lg transition-colors"
                style={{ color: 'rgba(15,0,32,0.4)' }}
                onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.08)' }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}
                onClick={() => setMobileView('list')}>
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-white border border-purple-100">
                <img src="/brandior-mark.png" alt="Brandior" className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm" style={{ color: '#0F0020' }}>Brandior</p>
                <p className="text-xs" style={{ color: purple }}>Platform team</p>
              </div>
              <button onClick={dismissWelcome}
                className="p-1.5 rounded-lg text-xs transition-colors"
                style={{ color: 'rgba(15,0,32,0.4)' }}
                onMouseEnter={e => { e.currentTarget.style.color = '#0F0020'; e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.06)' }}
                onMouseLeave={e => { e.currentTarget.style.color = 'rgba(15,0,32,0.4)'; e.currentTarget.style.backgroundColor = 'transparent' }}>
                Dismiss
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain msg-scroll px-3 py-4 md:px-5 md:py-6">
              <div className="flex gap-3 max-w-lg">
                <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center bg-white border border-purple-100">
                  <img src="/brandior-mark.png" alt="Brandior" className="w-5 h-5" />
                </div>
                <div className="rounded-2xl rounded-tl-none px-4 py-3 max-w-sm"
                  style={{ backgroundColor: 'rgba(124,58,237,0.06)', border: '1px solid #e9d5ff' }}>
                  {WELCOME_BODY.split('\n').map((line, i) => (
                    <p key={i} className={`text-sm ${line === '' ? 'mt-2' : ''}`}
                      style={{ color: 'rgba(15,0,32,0.6)' }}>{line || ' '}</p>
                  ))}
                  <p className="text-[10px] mt-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Just now</p>
                </div>
              </div>
            </div>
          </div>
        ) : !activeConvId ? (
          // No conversation selected
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mb-5"
              style={{ backgroundColor: 'rgba(124,58,237,0.1)' }}>
              <MessageSquare className="w-8 h-8" style={{ color: purple }} />
            </div>
            <p className="font-bold text-lg mb-2" style={{ color: '#0F0020' }}>Your messages</p>
            <p className="text-sm max-w-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
              Select a conversation from the list to read and reply to messages.
            </p>
          </div>
        ) : (
          <>
            {/* Thread header */}
            <div className="flex items-center gap-2 md:gap-3 px-3 md:px-5 py-3 md:py-4" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <button aria-label="Back to conversations" className="md:hidden p-2 -ml-1 rounded-lg transition-colors"
                style={{ color: 'rgba(15,0,32,0.4)' }}
                onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.08)' }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}
                onClick={() => setMobileView('list')}>
                <ChevronLeft className="w-5 h-5" />
              </button>
              <Avatar name={otherName} src={otherAvatar} size={40} />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm truncate" style={{ color: '#0F0020' }}>{otherName}</p>
                {activeConv?.orderTitle && (
                  <p className="text-xs truncate" style={{ color: purple }}>
                    Re: {activeConv.orderTitle}
                  </p>
                )}
              </div>
              {activeConvId !== 'draft' && disputeChoices.length > 0 && <button
                onClick={() => { setShowDisputeModal(true); setDisputeFeedback(null); if (!disputeChoices.some(c => c.id === disputeCollabId)) setDisputeCollabId(disputeChoices[0].id) }}
                title="Raise a dispute about a collaboration with this member"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-50 transition-colors flex-shrink-0">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Raise a dispute</span>
              </button>}
              {activeConvId !== 'draft' && disputeAlreadyOpen && (
                <span className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex-shrink-0"
                  style={{ color: '#b45309', backgroundColor: '#fffbeb' }}
                  title="Our team is reviewing a dispute on a collaboration with this member">
                  <Scale className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Dispute open</span>
                </span>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto overscroll-contain msg-scroll px-3 py-4 md:px-5 md:py-5">
              <div className="max-w-3xl mx-auto w-full">
              {messages.length === 0 ? (
                <EmptyThread otherName={otherName} />
              ) : (
                messages.map(msg =>
                  msg.type === 'offer' ? (
                    <OfferBubble
                      key={msg.id}
                      msg={msg}
                      isMine={msg.senderId === userId}
                      onRespond={respondToOffer}
                    />
                  ) : (
                    <MessageBubble
                      key={msg.id}
                      msg={msg}
                      isMine={msg.senderId === userId}
                    />
                  )
                )
              )}
              <div ref={bottomRef} />
              </div>
            </div>

            {/* Offer panel */}
            {showOfferPanel && (
              <form onSubmit={sendOffer}
                className="px-4 pt-3 pb-1"
                style={{ borderTop: '1px solid #e9d5ff', backgroundColor: 'rgba(124,58,237,0.04)' }}>
                <div className="max-w-3xl mx-auto w-full">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'rgba(15,0,32,0.6)' }}>
                    <NairaIcon className="w-3.5 h-3.5 text-[12px]" style={{ color: purple }} />
                    Make an Offer
                  </p>
                  <button type="button" onClick={() => setShowOfferPanel(false)}
                    style={{ color: 'rgba(15,0,32,0.4)' }}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>₦</span>
                  <input
                    value={offerAmount}
                    onChange={e => setOfferAmount(stripInjection(e.target.value))}
                    placeholder="Proposed budget (optional)"
                    className="flex-1 min-w-0 text-base md:text-sm rounded-xl outline-none transition-shadow"
                    style={{ backgroundColor: '#fff', border: '1.5px solid #e9d5ff', color: '#0F0020', padding: '0.5rem 0.75rem', boxShadow: '0 2px 8px rgba(124,58,237,0.06)' }}
                    onFocus={e => { e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.12), 0 2px 8px rgba(124,58,237,0.06)' }}
                    onBlur={e => { e.target.style.boxShadow = '0 2px 8px rgba(124,58,237,0.06)' }}
                  />
                </div>
                <div className="flex items-end gap-2">
                  <textarea
                    value={input}
                    onChange={e => setInput(stripInjection(e.target.value))}
                    placeholder="Describe your project, deliverables, timeline…"
                    rows={2}
                    className="flex-1 min-w-0 text-base md:text-sm rounded-xl outline-none resize-none transition-shadow"
                    style={{ backgroundColor: '#fff', border: '1.5px solid #e9d5ff', color: '#0F0020', padding: '0.5rem 0.75rem', boxShadow: '0 2px 8px rgba(124,58,237,0.06)', maxHeight: 100 }}
                    onFocus={e => { e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.12), 0 2px 8px rgba(124,58,237,0.06)' }}
                    onBlur={e => { e.target.style.boxShadow = '0 2px 8px rgba(124,58,237,0.06)' }}
                  />
                  <button type="submit" disabled={!input.trim() || sending}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-40"
                    style={{ backgroundColor: darkPurple }}>
                    Send
                  </button>
                </div>
                </div>
              </form>
            )}

            {/* Input */}
            {!showOfferPanel && (
              <form onSubmit={sendMessage}
                className="px-3 md:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                style={{ borderTop: '1px solid #e9d5ff' }}>
                <div className="flex items-end gap-2 max-w-3xl mx-auto w-full">
                {/* File attachment — not in a draft: needs a real conversation */}
                {activeConvId !== 'draft' && <label title="Attach file (image or PDF)" className="w-9 h-9 flex items-center justify-center rounded-xl flex-shrink-0 cursor-pointer transition-colors"
                  style={{ color: 'rgba(124,58,237,0.45)' }}
                  onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.08)' }}
                  onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}>
                  <Paperclip className="w-4 h-4" />
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                    className="hidden" onChange={sendFile} disabled={sending} />
                </label>}
                {/* Offer trigger — brand only */}
                {userType === 'brand' && activeConvId !== 'draft' && (
                  <button
                    type="button"
                    onClick={() => setShowOfferPanel(true)}
                    title="Make an Offer"
                    className="w-9 h-9 flex items-center justify-center rounded-xl flex-shrink-0 transition-colors"
                    style={{ backgroundColor: 'rgba(124,58,237,0.08)', color: purple }}
                  >
                    <NairaIcon className="w-4 h-4 text-[15px]" />
                  </button>
                )}
                <div className="flex-1 flex items-end rounded-2xl overflow-hidden px-4 py-2.5"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', minHeight: 46, boxShadow: '0 2px 12px rgba(124,58,237,0.08)' }}>
                  <textarea
                    value={input}
                    onChange={e => setInput(stripInjection(e.target.value))}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) sendMessage(e)
                    }}
                    placeholder="Type a message…"
                    rows={1}
                    className="flex-1 min-w-0 text-base md:text-sm bg-transparent outline-none resize-none leading-relaxed"
                    style={{ color: '#0F0020', maxHeight: 120 }}
                  />
                </div>
                <button type="submit" disabled={!input.trim() || sending}
                  className="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0 transition-opacity disabled:opacity-40"
                  style={{ backgroundColor: darkPurple }}>
                  <Send className="w-4 h-4 text-white" />
                </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>

      {/* ── Raise a dispute modal ── */}
      {showDisputeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(15,23,42,0.5)' }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 max-h-[90vh] overflow-y-auto" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-bold text-base flex items-center gap-2" style={{ color: '#0F0020' }}>
                <Scale className="w-4 h-4 text-red-500" /> Raise a Dispute
              </h3>
              <button onClick={() => setShowDisputeModal(false)}
                style={{ color: 'rgba(15,0,32,0.4)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>
              About your collaboration with {otherName}. Our team will review your evidence and the conversation history before deciding.
            </p>

            {disputeFeedback?.type === 'success' ? (
              <div className="space-y-2">
                <div className="rounded-xl p-4 text-sm text-green-700" style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                  {disputeFeedback.message}
                </div>
                {disputeFeedback.note && (
                  <div className="rounded-xl p-3 text-xs text-amber-800" style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
                    {disputeFeedback.note}
                  </div>
                )}
              </div>
            ) : disputeChoices.length === 0 ? (
              <div className="rounded-xl p-4 text-sm" style={{ color: 'rgba(15,0,32,0.7)', backgroundColor: '#faf5ff', border: '1px solid #e9d5ff' }}>
                A dispute can only be raised while a collaboration is in progress, delivered or waiting on a revision.
              </div>
            ) : (
              <form onSubmit={submitDispute} className="space-y-3">
                {disputeChoices.length > 1 && (
                  <div>
                    <label className="text-xs font-semibold mb-1 block" style={{ color: 'rgba(15,0,32,0.6)' }}>Which collaboration? <span className="text-red-500">*</span></label>
                    <select
                      value={disputeCollabId}
                      onChange={e => setDisputeCollabId(e.target.value)}
                      className="w-full rounded-xl text-base md:text-sm outline-none bg-white"
                      style={{ padding: '0.625rem 0.875rem', border: '1.5px solid #e9d5ff', color: '#0F0020' }}>
                      {disputeChoices.map(c => <option key={c.id} value={c.id}>{collabLabel(c)}</option>)}
                    </select>
                  </div>
                )}
                {disputeChoices.length === 1 && (
                  <p className="text-xs" style={{ color: 'rgba(15,0,32,0.6)' }}>
                    Collaboration: <span className="font-semibold">{collabLabel(disputeChoices[0])}</span>
                  </p>
                )}
                <div>
                  <label className="text-xs font-semibold mb-1 block" style={{ color: 'rgba(15,0,32,0.6)' }}>What's the issue? <span className="text-red-500">*</span></label>
                  <input
                    value={disputeReason}
                    onChange={e => setDisputeReason(stripInjection(e.target.value))}
                    maxLength={DISPUTE_TEXT_MAX}
                    placeholder="e.g. Delivered content doesn't match the brief"
                    className="w-full rounded-xl text-base md:text-sm outline-none transition-shadow"
                    style={{ padding: '0.625rem 0.875rem', border: '1.5px solid #e9d5ff', color: '#0F0020', boxShadow: '0 2px 8px rgba(124,58,237,0.06)' }}
                    onFocus={e => { e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.12), 0 2px 8px rgba(124,58,237,0.06)' }}
                    onBlur={e => { e.target.style.boxShadow = '0 2px 8px rgba(124,58,237,0.06)' }}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold mb-1 block" style={{ color: 'rgba(15,0,32,0.6)' }}>Tell us more</label>
                  <textarea
                    value={disputeStatement}
                    onChange={e => setDisputeStatement(stripInjection(e.target.value))}
                    maxLength={DISPUTE_TEXT_MAX}
                    rows={4}
                    placeholder="Explain what happened, with as much detail as possible…"
                    className="w-full rounded-xl text-base md:text-sm outline-none resize-none transition-shadow"
                    style={{ padding: '0.625rem 0.875rem', border: '1.5px solid #e9d5ff', color: '#0F0020', boxShadow: '0 2px 8px rgba(124,58,237,0.06)' }}
                    onFocus={e => { e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.12), 0 2px 8px rgba(124,58,237,0.06)' }}
                    onBlur={e => { e.target.style.boxShadow = '0 2px 8px rgba(124,58,237,0.06)' }}
                  />
                </div>
                {disputeFeedback?.type === 'error' && (
                  <p className="text-xs text-red-500">{disputeFeedback.message}</p>
                )}
                <button type="submit" disabled={!disputeReason.trim() || !disputeCollabId || submittingDispute}
                  className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity disabled:opacity-40"
                  style={{ backgroundColor: '#ef4444' }}>
                  {submittingDispute ? 'Submitting…' : 'Submit Dispute'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
