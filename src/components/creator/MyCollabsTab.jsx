import { useState, useRef, useEffect } from 'react'
import { filledSocialCount } from '../../lib/socials'
import { formatDeadline, isPastDeadline } from '../../lib/deadline'
import { useNavigate } from 'react-router-dom'
import {
  Inbox, Upload, CheckCircle, AlertCircle, X, Star, Loader2,
  Clock, Mail, FileText, ChevronRight,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { attachBrandCompanyNames } from '../../lib/brandNames'
import HireRequestsInbox from './HireRequestsInbox'

const pink       = '#F72585'
const purple     = '#7c3aed'
const darkPurple = '#4c1d95'

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '')

const COLLAB_STATUS = {
  pending:             { label: 'New Request',  bg: '#fef9c3', color: '#854d0e', icon: Clock },
  in_progress:         { label: 'In Progress',  bg: '#dbeafe', color: '#1d4ed8', icon: Loader2 },
  delivered:           { label: 'Delivered',    bg: '#ede9fe', color: '#6d28d9', icon: Upload },
  revision_requested:  { label: 'Revision Requested', bg: '#fee2e2', color: '#b91c1c', icon: AlertCircle },
  completed:           { label: 'Completed',    bg: '#dcfce7', color: '#166534', icon: CheckCircle },
  cancellation_requested: { label: 'Cancellation pending', bg: '#f3f4f6', color: 'rgba(15,0,32,0.55)', icon: Clock },
  cancelled:           { label: 'Cancelled',    bg: '#f3f4f6', color: 'rgba(15,0,32,0.4)', icon: X },
}

function NewUserWelcomeBanner({ completion }) {
  const navigate = useNavigate()
  if (completion >= 40) return null
  return (
    <div className="rounded-2xl p-5 mb-2" style={{ background: 'linear-gradient(135deg, #1a0035 0%, #3d0080 100%)', border: '1px solid rgba(192,132,252,0.25)' }}>
      <p className="text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={{ color: '#c4b5fd' }}>Getting Started</p>
      <h3 className="text-white font-bold text-base mb-4">Complete your profile to get hired and apply for campaigns</h3>
      <button onClick={() => navigate('/creator/settings')}
        className="px-5 py-2 rounded-full text-xs font-bold text-white transition-opacity hover:opacity-80"
        style={{ backgroundColor: '#7c3aed' }}>
        Complete Profile →
      </button>
    </div>
  )
}

function CustomOffersInbox() {
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)
  const [acting, setActing] = useState(null)
  const actingRef = useRef(false)                      // blocks double submits before re-render
  const [offerError, setOfferError] = useState(null)   // { id, message }
  const [acceptedMsg, setAcceptedMsg] = useState('')

  async function loadOffers() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoading(false); return }
    const { data } = await supabase
      .from('custom_offers')
      .select('*, brand:profiles!brand_id(id, full_name, avatar_url)')
      .eq('creator_id', user.id)
      .eq('status', 'offer_pending')
      .order('created_at', { ascending: false })
    await attachBrandCompanyNames((data || []).map(o => o.brand))   // company name only once paid
    setOffers(data || [])
    setLoading(false)
  }

  useEffect(() => { loadOffers() }, [])

  // Accept goes through the same server-side accept_offer() RPC as the mobile app
  // (CreatorOfferDetailScreen): it locks the offer, checks it is still pending and belongs to
  // this creator, creates the collab and marks the offer accepted in one transaction.
  // Offers cannot be set to 'accepted' directly — the prevent_offer_tampering trigger rejects it.
  async function acceptOffer(offer) {
    if (actingRef.current) return
    actingRef.current = true
    setActing(offer.id)
    setOfferError(null)
    setAcceptedMsg('')
    try {
      const { data: result, error } = await supabase.rpc('accept_offer', { p_offer_id: offer.id })
      if (error || !result?.ok) {
        console.error('[CustomOffer] accept_offer failed', {
          offerId: offer.id, code: error?.code ?? null, reason: result?.error ?? error?.message ?? 'unknown',
        })
        const message =
          result?.error === 'offer_not_pending'     ? 'This offer is no longer available.' :
          result?.error === 'offer_being_processed' ? 'This offer is being processed. Please try again in a moment.' :
          result?.error === 'offer_not_found'       ? 'Offer not found.' :
          'Could not accept this offer. Please try again.'
        setOfferError({ id: offer.id, message })
        // The offer's real status changed (e.g. the brand withdrew it): reload so the list
        // reflects the database. Otherwise the offer stays visible as pending.
        if (result?.error === 'offer_not_pending') await loadOffers()
        return
      }
      // Notify the brand — same notification the mobile app sends on acceptance.
      if (offer.brand_id) {
        supabase.from('notifications').insert({
          user_id:  offer.brand_id,
          type:     'offer_accepted',
          title:    'Offer Accepted',
          body:     'Creator accepted your custom offer. Tap to complete payment.',
          metadata: { screen: 'CustomOfferDetail', offerId: offer.id },
        }).then(({ error: nErr }) => { if (nErr) console.warn('[CustomOffer] brand notification failed', nErr.code) })
      }
      setOffers(prev => prev.filter(o => o.id !== offer.id))
      const brandName = offer.brand?.company_name || offer.brand?.full_name || 'The brand'
      setAcceptedMsg(`Offer accepted. ${brandName} has been asked to complete payment.`)
    } finally {
      actingRef.current = false
      setActing(null)
    }
  }

  // Decline is unchanged (a direct status update to 'declined' is permitted for the creator).
  async function respondToOffer(id, action) {
    setActing(id)
    await supabase.from('custom_offers').update({ status: action }).eq('id', id)
    setOffers(prev => prev.filter(o => o.id !== id))
    setActing(null)
  }

  if (loading) return null
  if (offers.length === 0) {
    return acceptedMsg ? (
      <div className="mb-5 rounded-2xl p-4 text-sm font-semibold flex items-center gap-2" style={{ backgroundColor: '#dcfce7', color: '#166534' }}>
        <CheckCircle className="w-4 h-4 flex-shrink-0" /> {acceptedMsg}
      </div>
    ) : null
  }

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: pink }} />
        <p className="font-black text-brand-dark text-sm">Custom Offers ({offers.length})</p>
      </div>
      {acceptedMsg && (
        <div className="mb-3 rounded-2xl p-4 text-sm font-semibold flex items-center gap-2" style={{ backgroundColor: '#dcfce7', color: '#166534' }}>
          <CheckCircle className="w-4 h-4 flex-shrink-0" /> {acceptedMsg}
        </div>
      )}
      <div className="space-y-3">
        {offers.map(o => {
          const brandName = o.brand?.company_name || o.brand?.full_name || 'Brand'
          const isOpen = expanded === o.id
          const isActing = acting === o.id
          return (
            <div key={o.id} className="rounded-2xl bg-white overflow-hidden" style={{ border: `1px solid ${pink}40` }}>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-brand-dark text-sm truncate">{o.title}</p>
                    <p className="text-xs text-brand-dark/40 mt-0.5">From {brandName} · {new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
                  </div>
                  <p className="font-black text-sm flex-shrink-0" style={{ color: '#22c55e' }}>₦{Number(o.budget).toLocaleString()}</p>
                </div>
                {o.timeline && (
                  <p className="text-xs text-brand-dark/50 mb-2 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {o.timeline}
                  </p>
                )}
                <button onClick={() => setExpanded(isOpen ? null : o.id)}
                  className="text-xs font-semibold flex items-center gap-1 mb-3" style={{ color: purple }}>
                  {isOpen ? 'Hide details' : 'See brief'}
                  <ChevronRight className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                </button>
                {isOpen && (
                  <div className="mb-3 space-y-2">
                    <p className="text-xs text-brand-dark/70 leading-relaxed">{o.brief}</p>
                    {o.deliverables?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {o.deliverables.map(d => (
                          <span key={d} className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: `${darkPurple}10`, color: darkPurple }}>{d}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {offerError?.id === o.id && (
                  <p className="text-xs text-red-500 mb-2" role="alert">{offerError.message}</p>
                )}
                <div className="flex gap-2">
                  <button onClick={() => acceptOffer(o)} disabled={!!acting}
                    className="flex-1 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60 transition-opacity"
                    style={{ backgroundColor: '#22c55e' }}>
                    {isActing ? '…' : 'Accept'}
                  </button>
                  <button onClick={() => respondToOffer(o.id, 'declined')} disabled={isActing}
                    className="flex-1 py-2 rounded-xl text-xs font-bold text-red-500 disabled:opacity-60 transition-opacity"
                    style={{ border: '1px solid #ef444440', backgroundColor: '#fef2f2' }}>
                    {isActing ? '…' : 'Decline'}
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function MyCollabsTab() {
  const navigate = useNavigate()
  const [completion, setCompletion] = useState(100)
  const [collabs, setCollabs] = useState([])
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)   // bumped when a hire request is accepted
  const [expanded, setExpanded] = useState(null)
  const [deliverCollab, setDeliverCollab] = useState(null)
  const [deliverFile, setDeliverFile] = useState(null)
  const [deliverLink, setDeliverLink] = useState('')
  const [deliverNote, setDeliverNote] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadDone, setUploadDone] = useState(false)
  const deliverFileRef = useRef(null)
  const [reviewCollab, setReviewCollab] = useState(null)
  const [reviewRating, setReviewRating] = useState(0)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [reviewDone, setReviewDone] = useState(false)
  const [cancelFor, setCancelFor] = useState(null)      // collab id whose cancel confirm is open
  const [cancelReason, setCancelReason] = useState('')
  const [cancelBusy, setCancelBusy] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [respondBusy, setRespondBusy] = useState('')    // `${collabId}:${action}` while busy

  // Mutual cancellation (quiet). Request asks the brand to agree; respond =
  // accept/decline a request the brand made. The refund (to the brand) is
  // handled server-side; the creator keeps nothing from a cancelled collab.
  async function requestCancel(collabId, reason) {
    setCancelBusy(true); setCancelError('')
    const { data, error } = await supabase.functions.invoke('collab-cancel', {
      body: { action: 'request', collab_id: collabId, reason },
    })
    setCancelBusy(false)
    if (error || !data?.ok) { setCancelError('Could not send the request. Please try again.'); return }
    setCancelFor(null); setCancelReason('')
    setReloadKey(k => k + 1)
  }
  async function respondCancel(collabId, action) {
    setRespondBusy(`${collabId}:${action}`)
    const { data, error } = await supabase.functions.invoke('collab-cancel', {
      body: { action, collab_id: collabId },
    })
    setRespondBusy('')
    if (error || !data?.ok) { setCancelError('Could not complete that. Please try again.'); return }
    setReloadKey(k => k + 1)
  }

  // Compute profile completion for the welcome banner
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      const m = user.user_metadata || {}
      const fields = [m.full_name || m.nickname, m.handle, m.location, m.bio, m.website]
      const filled = fields.filter(Boolean).length
      const niches = m.niches || []
      const socialCount = filledSocialCount(m.socials)
      const hashtags = m.hashtags || []
      const talentTypes = m.talentTypes || []
      const score = filled + Math.min(socialCount, 2) + (hashtags.length > 0 ? 1 : 0) + (talentTypes.length > 0 ? 1 : 0) + (niches.length > 0 ? 1 : 0)
      setCompletion(Math.round((score / 11) * 100))
    })
  }, [])

  useEffect(() => {
    let realtimeSub = null

    async function fetchCollabs() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        const { data: rows } = await supabase
          .from('collabs')
          .select('*')
          .eq('creator_id', user.id)
          .order('created_at', { ascending: false })

        const brandIds = [...new Set((rows || []).map(c => c.brand_id))]
        let brandMap = {}
        if (brandIds.length > 0) {
          const { data: brands } = await supabase
            .from('profiles')
            .select('id, full_name, avatar_url')
            .in('id', brandIds)
          await attachBrandCompanyNames(brands || [])   // company name only once paid
          ;(brands || []).forEach(b => { brandMap[b.id] = b })
        }

        setCollabs((rows || []).map(c => ({ ...c, brand: brandMap[c.brand_id] || null })))

        realtimeSub = supabase
          .channel(`creator_collabs_${user.id}`)
          .on('postgres_changes', {
            event: 'UPDATE',
            schema: 'public',
            table: 'collabs',
            filter: `creator_id=eq.${user.id}`,
          }, payload => {
            setCollabs(prev => prev.map(c =>
              c.id === payload.new.id ? { ...c, ...payload.new } : c
            ))
          })
          .subscribe()
      } catch {
        setCollabs([])
      } finally {
        setLoading(false)
      }
    }
    fetchCollabs()
    return () => { if (realtimeSub) supabase.removeChannel(realtimeSub) }
  }, [reloadKey])

  async function uploadDeliverable() {
    if (!deliverCollab) return
    const hasFile = !!deliverFile
    const hasLink = deliverLink.trim().length > 0
    if (!hasFile && !hasLink) return
    setUploading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      let deliverableFile
      if (hasFile) {
        const safeName = deliverFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
        const storagePath = `${user.id}/${deliverCollab.id}/${Date.now()}-${safeName}`
        const { error: uploadErr } = await supabase.storage
          .from('deliverables')
          .upload(storagePath, deliverFile, { contentType: deliverFile.type || 'application/octet-stream', upsert: false })
        if (uploadErr) throw uploadErr
        const sizeStr = deliverFile.size < 1024 * 1024
          ? `${(deliverFile.size / 1024).toFixed(1)} KB`
          : `${(deliverFile.size / (1024 * 1024)).toFixed(1)} MB`
        deliverableFile = {
          id: 'main',
          label: deliverCollab.content_type || 'Deliverable',
          storagePath,
          mimeType: deliverFile.type || 'application/octet-stream',
          size: sizeStr,
          note: deliverNote.trim(),
        }
      } else {
        deliverableFile = {
          id: 'main',
          label: deliverCollab.content_type || 'Deliverable',
          storagePath: '',
          mimeType: 'text/uri-list',
          size: '',
          note: deliverLink.trim(),
        }
      }

      const { data, error } = await supabase.functions.invoke('collab-deliver', {
        body: { collab_id: deliverCollab.id, files: [deliverableFile] },
      })
      if (error || !data?.ok) {
        const code = data?.error ?? ''
        if (code === 'invalid_state_for_delivery' || code === 'collab_not_found') {
          alert('This collab is no longer accepting deliveries. Please refresh.')
        } else {
          alert('Could not submit work. Please try again.')
        }
        return
      }

      setCollabs(prev => prev.map(c =>
        c.id === deliverCollab.id
          ? { ...c, delivered_files: [deliverableFile], status: 'delivered' }
          : c
      ))
      setUploadDone(true)
      setDeliverFile(null)
      setDeliverLink('')
      setDeliverNote('')
      setTimeout(() => { setDeliverCollab(null); setUploadDone(false) }, 2000)
    } catch {
      alert('Could not submit work. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  async function submitBrandReview() {
    if (!reviewCollab || reviewRating === 0 || reviewComment.trim().length < 20) return
    setReviewSubmitting(true)
    const { data: { user: rUser } } = await supabase.auth.getUser()
    const { error: collabErr } = await supabase.from('collabs').update({
      creator_review_rating: reviewRating,
      creator_review_comment: reviewComment.trim(),
      creator_reviewed_at: new Date().toISOString(),
    }).eq('id', reviewCollab.id)
    if (!collabErr && rUser) {
      await supabase.from('collab_ratings').insert({
        collab_id:   reviewCollab.id,
        reviewer_id: rUser.id,
        role:        'creator',
        rating:      reviewRating,
        comment:     reviewComment.trim(),
      })
    }
    setCollabs(prev => prev.map(c => c.id === reviewCollab.id ? { ...c, creator_review_rating: reviewRating } : c))
    setReviewSubmitting(false)
    setReviewDone(true)
    setTimeout(() => { setReviewCollab(null); setReviewDone(false); setReviewRating(0); setReviewComment('') }, 2000)
  }

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" />
    </div>
  )

  if (collabs.length === 0) return (
    <div className="space-y-5">
      <NewUserWelcomeBanner completion={completion} />
      {/* A creator's first booking arrives here before they have any collabs */}
      <HireRequestsInbox onAccepted={() => setReloadKey(k => k + 1)} />
      <div className="text-center py-16">
        <Inbox className="w-12 h-12 mx-auto mb-4 opacity-30" style={{ color: purple }} />
        <p className="font-semibold mb-1" style={{ color: darkPurple }}>No collabs yet</p>
        <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>Brands will be able to hire you directly once your rate card is set up.</p>
      </div>
    </div>
  )

  return (
    <div className="max-w-2xl mx-auto">
      <NewUserWelcomeBanner completion={completion} />

      {/* Paid rate-card bookings awaiting accept/decline */}
      <HireRequestsInbox onAccepted={() => setReloadKey(k => k + 1)} />

      {/* Incoming custom offers */}
      <CustomOffersInbox />

      {/* Deliverable upload modal */}
      {deliverCollab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-black text-lg" style={{ color: '#0F0020' }}>
                {deliverCollab.status === 'revision_requested' ? 'Resubmit Work' : 'Submit Deliverable'}
              </h3>
              <button onClick={() => setDeliverCollab(null)} style={{ color: 'rgba(15,0,32,0.4)' }} onMouseEnter={e => e.currentTarget.style.color='rgba(15,0,32,0.7)'} onMouseLeave={e => e.currentTarget.style.color='rgba(15,0,32,0.4)'}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>
              For: <span className="font-semibold" style={{ color: '#0F0020' }}>{deliverCollab.content_type} — {deliverCollab.brand?.company_name || deliverCollab.brand?.full_name || 'Brand'}</span>
            </p>

            {deliverCollab.status === 'revision_requested' && deliverCollab.revision_reason && (
              <div className="flex gap-3 rounded-xl p-3 mb-4" style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa' }}>
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: '#ea580c' }} />
                <div>
                  <p className="text-xs font-bold mb-0.5" style={{ color: '#ea580c' }}>Brand's revision feedback</p>
                  <p className="text-xs leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>{deliverCollab.revision_reason}</p>
                </div>
              </div>
            )}

            {uploadDone ? (
              <div className="text-center py-8">
                <CheckCircle className="w-12 h-12 mx-auto mb-3" style={{ color: '#16a34a' }} />
                <p className="font-bold" style={{ color: '#0F0020' }}>{deliverCollab.status === 'revision_requested' ? 'Resubmission sent!' : 'Deliverable uploaded!'}</p>
              </div>
            ) : (
              <>
                <input ref={deliverFileRef} type="file" className="hidden"
                  onChange={e => { setDeliverFile(e.target.files?.[0]); setDeliverLink('') }} />

                {deliverFile ? (
                  <div className="flex items-center justify-between p-3 rounded-xl mb-3"
                    style={{ backgroundColor: 'rgba(124,58,237,0.06)', border: '1px solid #e9d5ff' }}>
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 flex-shrink-0" style={{ color: purple }} />
                      <p className="text-sm font-medium truncate" style={{ color: '#0F0020' }}>{deliverFile.name}</p>
                      <p className="text-xs flex-shrink-0" style={{ color: 'rgba(15,0,32,0.4)' }}>{(deliverFile.size / (1024*1024)).toFixed(1)} MB</p>
                    </div>
                    <button onClick={() => setDeliverFile(null)} className="ml-2" style={{ color: 'rgba(15,0,32,0.4)' }} onMouseEnter={e => e.currentTarget.style.color='#ef4444'} onMouseLeave={e => e.currentTarget.style.color='rgba(15,0,32,0.4)'}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div onClick={() => deliverFileRef.current?.click()}
                    className="cursor-pointer rounded-2xl flex flex-col items-center justify-center gap-2 py-6 mb-3 transition-colors"
                    style={{ border: '2px dashed #e9d5ff', backgroundColor: 'rgba(124,58,237,0.04)' }}>
                    <Upload className="w-7 h-7" style={{ color: purple }} />
                    <p className="text-sm font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>Click to upload file</p>
                    <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>Images, videos, PDFs, ZIP — any format</p>
                  </div>
                )}

                <div className="flex items-center gap-2 my-3">
                  <div className="flex-1 h-px" style={{ backgroundColor: '#e9d5ff' }} />
                  <span className="text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.4)' }}>or paste a link</span>
                  <div className="flex-1 h-px" style={{ backgroundColor: '#e9d5ff' }} />
                </div>

                <input type="url" value={deliverLink} disabled={!!deliverFile}
                  onChange={e => setDeliverLink(stripInjection(e.target.value))}
                  placeholder="Instagram, TikTok, YouTube, Drive…"
                  className="w-full rounded-xl px-3 py-2.5 text-sm focus:outline-none mb-3 disabled:opacity-40"
                  style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }} />

                <textarea value={deliverNote} onChange={e => setDeliverNote(stripInjection(e.target.value))}
                  placeholder="Add a note for the brand (optional)..."
                  rows={2} className="w-full rounded-xl p-3 text-sm resize-none focus:outline-none mb-4" style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }} />

                <button onClick={uploadDeliverable} disabled={(!deliverFile && !deliverLink.trim()) || uploading}
                  className="w-full py-3 rounded-2xl font-bold text-white text-sm disabled:opacity-50 flex items-center justify-center gap-2"
                  style={{ backgroundColor: darkPurple }}>
                  {uploading
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</>
                    : deliverCollab.status === 'revision_requested' ? 'Resubmit for Review' : 'Submit Deliverable'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Brand review modal ── */}
      {reviewCollab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Rate the Brand</p>
              <button onClick={() => setReviewCollab(null)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}><X className="w-4 h-4 text-brand-dark/40" /></button>
            </div>
            {reviewDone ? (
              <div className="text-center py-10 px-6">
                <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-500" />
                <p className="font-black text-brand-dark text-lg">Review Submitted!</p>
                <p className="text-sm text-brand-dark/40 mt-1">Your feedback helps the community.</p>
              </div>
            ) : (
              <div className="px-6 py-5 space-y-5">
                <div>
                  <p className="text-sm font-bold text-brand-dark mb-3">How was working with {reviewCollab.brand?.company_name || reviewCollab.brand?.full_name || 'this brand'}?</p>
                  <div className="flex gap-3 justify-center">
                    {[1,2,3,4,5].map(n => (
                      <button key={n} onClick={() => setReviewRating(n)}
                        className="text-3xl transition-transform hover:scale-110"
                        style={{ color: n <= reviewRating ? '#f59e0b' : '#d1d5db' }}>
                        ★
                      </button>
                    ))}
                  </div>
                  {reviewRating > 0 && (
                    <p className="text-center text-sm font-bold mt-2" style={{ color: '#f59e0b' }}>
                      {['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent!'][reviewRating]}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Your review * <span className="normal-case font-normal text-brand-dark/30">(min 20 chars)</span></label>
                  <textarea rows={4} value={reviewComment} onChange={e => setReviewComment(stripInjection(e.target.value))}
                    placeholder="Describe your experience working with this brand. Was communication clear? Did they provide a detailed brief?"
                    className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark resize-none outline-none"
                    style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} />
                  <p className={`text-[10px] mt-0.5 ${reviewComment.length > 0 && reviewComment.length < 20 ? 'text-red-500' : 'text-brand-dark/20'}`}>{reviewComment.length} / 20 min</p>
                </div>
                <button onClick={submitBrandReview} disabled={reviewRating === 0 || reviewComment.trim().length < 20 || reviewSubmitting}
                  className="w-full py-3.5 rounded-xl font-bold text-white text-sm disabled:opacity-40 flex items-center justify-center gap-2"
                  style={{ backgroundColor: darkPurple }}>
                  {reviewSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting…</> : <><Star className="w-4 h-4" /> Submit Review</>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mb-6">
        <h2 className="text-xl font-black" style={{ color: darkPurple }}>My Collabs</h2>
        <p className="text-sm mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>{collabs.length} collab{collabs.length !== 1 ? 's' : ''}</p>
      </div>
      <div className="space-y-3">
        {collabs.map(c => {
          const sc = COLLAB_STATUS[c.status] || COLLAB_STATUS.pending
          const StatusIcon = sc.icon
          const isOpen = expanded === c.id
          const brandName = c.brand?.company_name || c.brand?.full_name || 'Brand'
          const canDeliver = ['pending', 'in_progress', 'revision_requested'].includes(c.status)
          return (
            <div key={c.id} className="bg-white rounded-2xl shadow-sm overflow-hidden"
              style={{ border: '1.5px solid #e9d5ff' }}>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="font-bold" style={{ color: '#0F0020' }}>{c.content_type}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>{brandName} · {new Date(c.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0"
                    style={{ backgroundColor: sc.bg, color: sc.color }}>
                    <StatusIcon className="w-3 h-3" />
                    {sc.label}
                  </span>
                </div>
                <p className="text-xs font-semibold mb-2" style={{ color: '#16a34a' }}>
                  Payout: ₦{Number(c.creator_payout || 0).toLocaleString('en')}
                </p>
                {canDeliver && c.brief?.deadline && (
                  <p className="flex items-center gap-1.5 text-xs font-semibold mb-2"
                    style={{ color: isPastDeadline(c.brief.deadline) ? '#b45309' : 'rgba(15,0,32,0.6)' }}>
                    <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                    Deliver by {formatDeadline(c.brief.deadline)}
                    {isPastDeadline(c.brief.deadline) && <span style={{ color: '#b45309' }}>· overdue</span>}
                  </p>
                )}
                <button onClick={() => setExpanded(isOpen ? null : c.id)}
                  className="text-xs font-semibold flex items-center gap-1"
                  style={{ color: purple }}>
                  {isOpen ? 'Hide details' : 'View details'}
                  <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                </button>
                {isOpen && (
                  <div className="mt-3 p-3 rounded-xl text-sm leading-relaxed space-y-1"
                    style={{ color: 'rgba(15,0,32,0.6)', backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
                    <p><span className="font-semibold">Duration:</span> {c.duration_label}</p>
                    {c.brief?.productName && <p><span className="font-semibold">Product:</span> {c.brief.productName}</p>}
                    {c.brief?.goal && <p><span className="font-semibold">Goal:</span> {c.brief.goal}</p>}
                    {c.brief?.instructions && <p><span className="font-semibold">Instructions:</span> {c.brief.instructions}</p>}
                    {c.brief?.deadline && <p><span className="font-semibold">Deadline:</span> {formatDeadline(c.brief.deadline)}</p>}
                    {c.revision_reason && <p><span className="font-semibold">Revision note:</span> {c.revision_reason}</p>}
                  </div>
                )}
              </div>
              {c.status === 'revision_requested' && c.revision_reason && (
                <div className="mx-4 mb-3 flex gap-2 rounded-xl p-3"
                  style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa' }}>
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: '#ea580c' }} />
                  <p className="text-xs leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>
                    <span className="font-bold" style={{ color: '#ea580c' }}>Revision requested: </span>
                    {c.revision_reason}
                  </p>
                </div>
              )}
              {/* The brand asked to cancel — the creator agrees (brand refunded) or declines */}
              {c.status === 'cancellation_requested' && c.cancellation_requested_by === c.brand_id && (
                <div className="mx-4 mb-3 p-3 rounded-xl" style={{ backgroundColor: 'rgba(15,0,32,0.03)', border: '1px solid rgba(15,0,32,0.08)' }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: '#0F0020' }}>{brandName} asked to cancel this collab</p>
                  {c.cancellation_reason && <p className="text-xs leading-relaxed mb-1.5" style={{ color: 'rgba(15,0,32,0.6)' }}>“{c.cancellation_reason}”</p>}
                  <p className="text-xs leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>If you agree, the collab ends and the brand's payment is refunded to them.</p>
                  <div className="flex items-center gap-2 mt-2.5">
                    <button disabled={!!respondBusy} onClick={() => respondCancel(c.id, 'decline')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                      style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.6)', backgroundColor: '#fff' }}>
                      {respondBusy === `${c.id}:decline` ? 'Declining…' : 'Decline'}
                    </button>
                    <button disabled={!!respondBusy} onClick={() => respondCancel(c.id, 'accept')}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                      style={{ backgroundColor: darkPurple }}>
                      {respondBusy === `${c.id}:accept` ? 'Cancelling…' : 'Agree to cancel'}
                    </button>
                  </div>
                  {cancelError && <p className="text-xs mt-1.5" style={{ color: '#b91c1c' }}>{cancelError}</p>}
                </div>
              )}
              {/* The creator asked to cancel — waiting for the brand */}
              {c.status === 'cancellation_requested' && c.cancellation_requested_by === c.creator_id && (
                <div className="mx-4 mb-3 p-3 rounded-xl text-xs leading-relaxed" style={{ backgroundColor: 'rgba(15,0,32,0.03)', border: '1px solid rgba(15,0,32,0.08)', color: 'rgba(15,0,32,0.6)' }}>
                  You've asked to cancel this collab — waiting for {brandName} to respond.
                </div>
              )}

              <div className="px-4 pb-3 flex gap-2 flex-wrap">
                <button onClick={() => navigate('/dashboard?tab=messages')}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold"
                  style={{ backgroundColor: darkPurple, color: 'white' }}>
                  <Mail className="w-4 h-4" /> Messages
                </button>
                {canDeliver && (
                  <button onClick={() => { setDeliverCollab(c); setDeliverFile(null); setDeliverLink(''); setDeliverNote(''); setUploadDone(false) }}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold"
                    style={{ backgroundColor: c.status === 'revision_requested' ? '#fff7ed' : 'rgba(124,58,237,0.06)', color: c.status === 'revision_requested' ? '#ea580c' : purple, border: c.status === 'revision_requested' ? '1px solid #fed7aa' : '1px solid rgba(124,58,237,0.12)' }}>
                    <Upload className="w-4 h-4" />
                    {c.status === 'revision_requested' ? 'Resubmit' : 'Deliverables'}
                  </button>
                )}
                {c.status === 'completed' && !c.creator_review_rating && (
                  <button onClick={() => { setReviewCollab(c); setReviewRating(0); setReviewComment(''); setReviewDone(false) }}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold"
                    style={{ backgroundColor: '#fef9c3', color: '#854d0e', border: '1px solid #fde68a' }}>
                    <Star className="w-4 h-4" /> Rate Brand
                  </button>
                )}
                {c.status === 'completed' && c.creator_review_rating > 0 && (
                  <div className="flex-1 flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-amber-600">
                    {'★'.repeat(c.creator_review_rating)}{'☆'.repeat(5 - c.creator_review_rating)} Reviewed
                  </div>
                )}
              </div>

              {/* Quiet mutual-cancel entry — one low-key link, never a loud button */}
              {['in_progress', 'delivered', 'revision_requested'].includes(c.status) && cancelFor !== c.id && (
                <div className="px-4 pb-3 -mt-1">
                  <button onClick={() => { setCancelFor(c.id); setCancelReason(''); setCancelError('') }}
                    className="text-xs transition-opacity hover:opacity-70"
                    style={{ color: 'rgba(15,0,32,0.4)', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    Cancel collab
                  </button>
                </div>
              )}
              {cancelFor === c.id && (
                <div className="mx-4 mb-3 p-3 rounded-xl" style={{ backgroundColor: 'rgba(15,0,32,0.03)', border: '1px solid rgba(15,0,32,0.08)' }}>
                  <p className="text-xs leading-relaxed mb-2" style={{ color: 'rgba(15,0,32,0.6)' }}>
                    Ask {brandName} to cancel this collab? It ends only if they agree — then their payment is refunded to them.
                  </p>
                  <textarea value={cancelReason} onChange={e => setCancelReason(stripInjection(e.target.value))} rows={2} maxLength={300}
                    placeholder="Add a short reason (the brand will see this)"
                    className="w-full text-xs rounded-lg px-3 py-2 outline-none resize-none"
                    style={{ border: '1px solid #e9d5ff', color: '#0F0020' }} />
                  {cancelError && <p className="text-xs mt-1" style={{ color: '#b91c1c' }}>{cancelError}</p>}
                  <div className="flex items-center gap-2 mt-2">
                    <button disabled={cancelBusy} onClick={() => { setCancelFor(null); setCancelReason(''); setCancelError('') }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                      style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.6)', backgroundColor: '#fff' }}>
                      Not now
                    </button>
                    <button disabled={cancelBusy || !cancelReason.trim()} onClick={() => requestCancel(c.id, cancelReason.trim())}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                      style={{ backgroundColor: darkPurple }}>
                      {cancelBusy ? 'Sending…' : 'Send request'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
