import { useState, useRef, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { Plus, X, Star, Upload, Briefcase, ImagePlus, FileText, Loader2 } from 'lucide-react'
import { getYouTubeId } from '../../utils/youtube'

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '')
const purple = '#7c3aed'
const darkPurple = '#4c1d95'

export default function CreatorPortfolioContent() {
  const [portfolio, setPortfolio] = useState([])
  const [featuredVideo, setFeaturedVideoState] = useState('')
  const [loading, setLoading] = useState(true)

  const [showAddWork, setShowAddWork] = useState(false)
  const [newWork, setNewWork] = useState({ title: '', brand: '', type: 'video', url: '', desc: '' })
  const [uploadPreview, setUploadPreview] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [portfolioFile, setPortfolioFile] = useState(null)
  const [uploadingPortfolio, setUploadingPortfolio] = useState(false)
  const [portfolioUploadError, setPortfolioUploadError] = useState('')
  const portfolioFileRef = useRef(null)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      const { data } = await supabase.from('profiles').select('portfolio, featured_video').eq('id', user.id).maybeSingle()
      if (data?.portfolio) setPortfolio(data.portfolio)
      if (data?.featured_video) setFeaturedVideoState(data.featured_video)
      setLoading(false)
    })()
  }, [])

  function handlePortfolioFile(file) {
    if (!file) return
    const isVideo = file.type.startsWith('video/')
    const isImage = file.type.startsWith('image/')
    if (!isVideo && !isImage) return
    const url = URL.createObjectURL(file)
    setUploadPreview({ url, name: file.name, size: (file.size / (1024 * 1024)).toFixed(1), mime: file.type })
    setPortfolioFile(file)
    setPortfolioUploadError('')
    setNewWork(w => ({ ...w, type: isVideo ? 'video' : 'photo' }))
  }

  function resetAddWork() {
    setNewWork({ title: '', brand: '', type: 'video', url: '', desc: '' })
    setUploadPreview(null)
    setPortfolioFile(null)
    setPortfolioUploadError('')
    setShowAddWork(false)
  }

  async function addPortfolioItem(e) {
    e.preventDefault()
    if (!newWork.title.trim()) return
    if (newWork.type === 'video' && !getYouTubeId(newWork.url)) {
      setPortfolioUploadError('Please enter a valid YouTube URL.'); return
    }
    if (newWork.type !== 'video' && !portfolioFile) {
      setPortfolioUploadError('Please select a photo to upload.'); return
    }
    setPortfolioUploadError('')
    setUploadingPortfolio(true)
    try {
      let finalUrl = ''
      if (newWork.type === 'video') {
        finalUrl = newWork.url
      } else if (portfolioFile) {
        const { data: { user } } = await supabase.auth.getUser()
        const path = `${user.id}/${Date.now()}-${portfolioFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        const { error } = await supabase.storage.from('portfolio').upload(path, portfolioFile)
        if (error) { setPortfolioUploadError('Upload failed: ' + (error.message || 'Please try again.')); return }
        const { data: { publicUrl } } = supabase.storage.from('portfolio').getPublicUrl(path)
        finalUrl = publicUrl
      } else {
        setPortfolioUploadError('Please select a photo to upload.'); return
      }
      const item = {
        id: String(Date.now()), url: finalUrl,
        type: newWork.type === 'video' ? 'video' : 'image',
        title: newWork.title, brand: newWork.brand, desc: newWork.desc, visible: true,
      }
      const updated = [...portfolio, item]
      setPortfolio(updated)
      const { data: { user } } = await supabase.auth.getUser()
      if (user) await supabase.from('profiles').upsert({ id: user.id, portfolio: updated, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      resetAddWork()
    } finally {
      setUploadingPortfolio(false)
    }
  }

  async function removePortfolioItem(id) {
    const removed = portfolio.find(x => x.id === id)
    const updated = portfolio.filter(x => x.id !== id)
    setPortfolio(updated)
    const wasFeatured = !!removed?.url && removed.url === featuredVideo
    if (wasFeatured) setFeaturedVideoState('')
    const { data: { user } } = await supabase.auth.getUser()
    if (user) await supabase.from('profiles').upsert({
      id: user.id, portfolio: updated, updated_at: new Date().toISOString(),
      ...(wasFeatured ? { featured_video: null } : {}),   // don't leave a deleted video featured
    }, { onConflict: 'id' })
  }

  // Saved to profiles.featured_video — shown on the creator's marketplace card and the
  // landing-page talent showcase. Tapping the featured video again un-features it.
  async function setFeaturedVideo(item) {
    const previous = featuredVideo
    const next = featuredVideo === item.url ? '' : item.url
    setFeaturedVideoState(next)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setFeaturedVideoState(previous); return }
    const { error } = await supabase.from('profiles')
      .update({ featured_video: next || null, updated_at: new Date().toISOString() })
      .eq('id', user.id)
    if (error) {
      setFeaturedVideoState(previous)
      alert('Could not update your featured video. Please try again.')
    }
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" /></div>

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-brand-dark text-base">My Portfolio</h2>
          <p className="text-xs text-brand-dark/40 mt-0.5">Showcase your best video &amp; photo work to attract brands</p>
        </div>
        <div className="flex items-center gap-3">
          {featuredVideo && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-3 py-1.5 rounded-full" style={{ backgroundColor: 'rgba(124,58,237,0.08)', color: '#7c3aed' }}>
              <Star className="w-3 h-3 fill-violet-500" /> Featured video set
            </span>
          )}
          <button onClick={() => setShowAddWork(true)}
            className="flex items-center gap-1.5 text-sm font-semibold px-5 py-2.5 rounded-full text-white"
            style={{ backgroundColor: darkPurple }}>
            <Plus className="w-4 h-4" /> Add Work
          </button>
        </div>
      </div>

      {/* Empty state */}
      {portfolio.length === 0 ? (
        <div className="rounded-2xl p-16 text-center" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '2px dashed #e9d5ff' }}>
          <div className="flex justify-center gap-4 mb-4 opacity-20">
            <Briefcase className="w-10 h-10" style={{ color: purple }} />
            <ImagePlus className="w-10 h-10" style={{ color: purple }} />
          </div>
          <p className="font-bold text-brand-dark/40 text-base mb-1">No portfolio items yet</p>
          <p className="text-brand-dark/25 text-sm mb-6 max-w-sm mx-auto">Upload video or photo samples of your past brand collaborations and campaigns.</p>
          <button onClick={() => setShowAddWork(true)}
            className="text-sm font-semibold px-6 py-3 rounded-full text-white inline-flex items-center gap-2"
            style={{ backgroundColor: darkPurple }}>
            <Plus className="w-4 h-4" /> Add your first sample
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {portfolio.map(item => {
            const isFeatured = item.type === 'video' && item.url && featuredVideo === item.url
            return (
              <div key={item.id} className="rounded-2xl overflow-hidden group relative bg-white"
                style={{ border: isFeatured ? '2px solid #c084fc' : '1px solid #e9d5ff', boxShadow: isFeatured ? '0 4px 20px rgba(192,132,252,0.15)' : '0 1px 6px rgba(124,58,237,0.05)' }}>
                <div className="h-44 flex items-center justify-center relative" style={{ backgroundColor: item.url ? '#000' : `${darkPurple}12` }}>
                  {item.url ? (
                    item.type === 'video' && getYouTubeId(item.url)
                      ? <iframe
                          src={`https://www.youtube.com/embed/${getYouTubeId(item.url)}`}
                          referrerPolicy="strict-origin-when-cross-origin"
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          title={item.title}
                        />
                      : item.type === 'video'
                        ? <video src={item.url} className="w-full h-full object-cover opacity-85" />
                        : <img src={item.url} alt={item.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 opacity-25">
                      {item.type === 'video' ? <FileText className="w-10 h-10" style={{ color: purple }} /> : <ImagePlus className="w-10 h-10" style={{ color: purple }} />}
                      <span className="text-xs font-medium text-brand-dark/40 capitalize">{item.type}</span>
                    </div>
                  )}
                  <span className="absolute top-3 left-3 text-[10px] font-bold px-2.5 py-1 rounded-full capitalize"
                    style={{ backgroundColor: item.type === 'video' ? `${darkPurple}cc` : '#F72585cc', color: 'white' }}>
                    {item.type === 'video' ? '🎬' : '📷'} {item.type}
                  </span>
                  {isFeatured && (
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(192,132,252,0.92)', color: 'white' }}>
                      <Star className="w-2.5 h-2.5 fill-white" /> Featured on card
                    </span>
                  )}
                  <button onClick={() => removePortfolioItem(item.id)}
                    className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}>
                    <X className="w-3.5 h-3.5 text-white" />
                  </button>
                </div>
                <div className="p-4">
                  <p className="font-semibold text-brand-dark text-sm truncate">{item.title}</p>
                  {item.brand && <p className="text-xs mt-0.5 font-medium" style={{ color: purple }}>{item.brand}</p>}
                  {item.desc && <p className="text-[11px] text-brand-dark/35 mt-1 line-clamp-2">{item.desc}</p>}
                  {item.type === 'video' && getYouTubeId(item.url) && (
                    <button onClick={() => setFeaturedVideo(item)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-colors"
                      style={isFeatured
                        ? { backgroundColor: '#ede9fe', color: '#6d28d9', border: '1px solid #c4b5fd' }
                        : { backgroundColor: 'rgba(124,58,237,0.04)', color: '#7c3aed', border: '1px solid #e9d5ff' }}>
                      <Star className={`w-3.5 h-3.5 ${isFeatured ? 'fill-violet-500 text-violet-600' : ''}`} />
                      {isFeatured ? 'Featured on marketplace card' : 'Set as Featured video'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add Work Modal */}
      {showAddWork && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-bold text-brand-dark">Add Portfolio Sample</p>
              <button onClick={resetAddWork} className="p-1.5 rounded-lg transition-colors" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <form onSubmit={addPortfolioItem} className="px-6 py-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                {newWork.type === 'video' ? (
                  /* Video: YouTube URL input */
                  <div>
                    <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-2 block">YouTube URL</label>
                    <input
                      type="url"
                      value={newWork.url}
                      onChange={e => setNewWork(w => ({ ...w, url: e.target.value }))}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none transition-colors"
                      style={{ border: '1px solid #e9d5ff', backgroundColor: 'rgba(124,58,237,0.03)' }}
                    />
                    <p className="text-xs text-brand-dark/45 mt-1.5 leading-relaxed">
                      Upload your video to YouTube as <strong>Public</strong> or <strong>Unlisted</strong> (not Private), tap <strong>Share → Copy link</strong>, then paste it here. Shorts links work too.
                    </p>
                    {getYouTubeId(newWork.url) ? (
                      <div className="mt-3 rounded-2xl overflow-hidden" style={{ border: '2px solid #c084fc', aspectRatio: '16/9' }}>
                        <iframe
                          src={`https://www.youtube.com/embed/${getYouTubeId(newWork.url)}`}
                          referrerPolicy="strict-origin-when-cross-origin"
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          title="YouTube preview"
                        />
                      </div>
                    ) : newWork.url ? (
                      <p className="mt-2 text-xs" style={{ color: '#dc2626' }}>Please enter a valid YouTube URL</p>
                    ) : null}
                  </div>
                ) : (
                  /* Photo: file upload */
                  <div>
                    <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-2 block">Upload File</label>
                    <input ref={portfolioFileRef} type="file" accept="image/jpeg,image/png,image/webp,image/jpg" className="hidden"
                      onChange={e => handlePortfolioFile(e.target.files?.[0])} />
                    {uploadPreview ? (
                      <div className="rounded-2xl overflow-hidden relative" style={{ border: '2px solid #c084fc' }}>
                        <img src={uploadPreview.url} alt="preview" className="w-full max-h-48 object-cover" />
                        <div className="flex items-center justify-between px-3 py-2" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm">📷</span>
                            <p className="text-xs font-medium text-brand-dark truncate">{uploadPreview.name}</p>
                            <p className="text-[10px] text-brand-dark/35 flex-shrink-0">{uploadPreview.size} MB</p>
                          </div>
                          <button type="button" onClick={() => { setUploadPreview(null); setPortfolioFile(null); setNewWork(w => ({ ...w, url: '' })) }}
                            className="ml-2 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#fee2e2' }}>
                            <X className="w-3 h-3 text-red-500" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div onClick={() => portfolioFileRef.current?.click()}
                        onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={e => { e.preventDefault(); setDragOver(false); handlePortfolioFile(e.dataTransfer.files?.[0]) }}
                        className="cursor-pointer rounded-2xl flex flex-col items-center justify-center gap-2 py-10 transition-colors"
                        style={{ border: `2px dashed ${dragOver ? '#c084fc' : '#e9d5ff'}`, backgroundColor: dragOver ? 'rgba(124,58,237,0.08)' : 'rgba(124,58,237,0.04)' }}>
                        <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: '#ede9fe' }}>
                          <Upload className="w-5 h-5" style={{ color: purple }} />
                        </div>
                        <div className="text-center">
                          <p className="text-sm font-semibold text-brand-dark">Click to upload or drag & drop</p>
                          <p className="text-xs text-brand-dark/35 mt-0.5">JPG, PNG, WebP — up to 10 MB</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-2 block">Type</label>
                <div className="flex rounded-xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
                  {['video', 'photo'].map(t => (
                    <button key={t} type="button"
                      onClick={() => { setNewWork(w => ({ ...w, type: t, url: '' })); setUploadPreview(null) }}
                      className="flex-1 py-2.5 text-sm font-semibold capitalize transition-all"
                      style={{ backgroundColor: newWork.type === t ? darkPurple : 'white', color: newWork.type === t ? 'white' : 'rgba(15,0,32,0.4)' }}>
                      {t === 'video' ? '🎬' : '📷'} {t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Title *</label>
                <input required value={newWork.title} onChange={e => setNewWork(w => ({ ...w, title: stripInjection(e.target.value) }))}
                  placeholder="e.g. GlowSerum Instagram Reel"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }} />
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Brand / Client</label>
                <input value={newWork.brand} onChange={e => setNewWork(w => ({ ...w, brand: stripInjection(e.target.value) }))}
                  placeholder="e.g. GlowLab Skincare"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }} />
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Description</label>
                <textarea value={newWork.desc} onChange={e => setNewWork(w => ({ ...w, desc: stripInjection(e.target.value) }))}
                  placeholder="Brief description of the campaign…" rows={2}
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none resize-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }} />
              </div>
              {portfolioUploadError && <p className="text-sm text-red-600 font-medium px-1">{portfolioUploadError}</p>}
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={resetAddWork}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                  Cancel
                </button>
                <button type="submit" disabled={uploadingPortfolio}
                  className="flex-1 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-60 flex items-center justify-center gap-2"
                  style={{ backgroundColor: darkPurple }}>
                  {uploadingPortfolio ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</> : 'Add to Portfolio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
