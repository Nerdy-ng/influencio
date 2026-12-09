import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { rankCreators, loadAlgoConfig, rankingFieldsFromProfile } from '../lib/algoRanking'
import { PAGE_SIZE } from '../lib/creatorFilters'
import { applyCreatorFilters, buildFilterOptions } from '../lib/creatorFilterLogic'

export { PAGE_SIZE }

// All creators are loaded once; search, filters and sort then run in the browser (see
// lib/creatorFilterLogic). Typing or ticking a filter never triggers a database round-trip, and the
// filter options are built from the values creators actually saved.

// Everything the Find Creators cards, filters and ranking read — public profile columns only.
// Social accounts are not included: brands must contact creators through Brandior.
const CREATOR_SEARCH_COLUMNS = 'id, full_name, handle, location, bio, avatar_url, creator_avatar_url, '
  + 'niches, platforms, content_types, languages, tier, avg_rating, total_followers, avg_engagement, '
  + 'completed_campaigns, identity_verified, identifyorg_verified, spark_earned, updated_at, created_at, min_price, '
  + 'available_for_hire, gender, age, featured_video, portfolio'

export function useCreatorSearch() {
  const [allTalents, setAllTalents] = useState([])
  const [algoConfig, setAlgoConfig] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [search, setSearch] = useState('')
  const [selectedNiches, setSelectedNiches] = useState([])
  const [selectedPlatforms, setSelectedPlatforms] = useState([])
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [selectedTiers, setSelectedTiers] = useState([])
  const [availableOnly, setAvailableOnly] = useState(false)
  const [selectedLocations, setSelectedLocations] = useState([])
  const [selectedGenders, setSelectedGenders] = useState([])
  const [selectedAgeRanges, setSelectedAgeRanges] = useState([])
  const [selectedFollowerRanges, setSelectedFollowerRanges] = useState([])
  const [selectedContentTypes, setSelectedContentTypes] = useState([])
  const [selectedLanguages, setSelectedLanguages] = useState([])
  const [sort, setSort] = useState('relevant')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const sentinelRef = useRef(null)

  // Only the newest request may update state, so a slow earlier response can't overwrite a newer one.
  const latestRequest = useRef(0)

  const fetchTalents = useCallback(async () => {
    const requestId = ++latestRequest.current
    setLoading(true)
    setError(null)
    try {
      // Ranking settings from Admin → Algorithm Control (cached after the first load). Awaited so
      // the first page load already uses them instead of racing the defaults.
      const config = await loadAlgoConfig(supabase)
      // Public columns only (security Phase 1) — never select('*') on another user's profile.
      const { data, error: err } = await supabase.from('profiles')
        .select(CREATOR_SEARCH_COLUMNS).eq('has_creator_access', true)
      if (err) throw err

      const creatorIds = (data || []).map(p => p.id)
      let cheapestByCreator = {}
      if (creatorIds.length > 0) {
        const { data: rateCards } = await supabase
          .from('rate_cards')
          .select('creator_id, durations')
          .in('creator_id', creatorIds)
        ;(rateCards || []).forEach(rc => {
          const prices = (rc.durations || []).map(d => Number(d?.price)).filter(p => p > 0)   // blank (₦0) prices aren't real rates
          if (prices.length) cheapestByCreator[rc.creator_id] = Math.min(...prices)
        })
      }

      const mapped = (data || []).map(p => ({
        ...rankingFieldsFromProfile(p, p.id in cheapestByCreator),
        _id: p.id,
        name: p.full_name,
        handle: p.handle,
        location: p.location,
        bio: p.bio,
        avatar_url: p.avatar_url,
        niches: p.niches || [],
        platforms: p.platforms || [],
        contentTypes: p.content_types || [],
        languages: p.languages || [],
        tier: p.tier || null,
        avgRating: p.avg_rating || 0,
        totalFollowers: p.total_followers || 0,
        avgEngagement: p.avg_engagement || 0,
        completedCampaigns: p.completed_campaigns || 0,
        identityVerified: p.identity_verified || false,
        // Verified badge: only creators who completed IdentifyOrg verification (prompted after their first collab).
        identifyorgVerified: !!p.identifyorg_verified,
        sparkEarned: p.spark_earned || false,
        updatedAt: p.updated_at || null,
        createdAt: p.created_at || null,
        minPrice: cheapestByCreator[p.id] ?? (p.min_price || 0),
        availableForHire: p.available_for_hire,
        gender: p.gender,
        age: p.age,
        featuredVideo: p.featured_video,
      }))

      // No demo/mock fallback: an empty result means a real "No creators found".
      if (requestId === latestRequest.current) { setAlgoConfig(config); setAllTalents(mapped) }
    } catch {
      if (requestId === latestRequest.current) setError(true)
    } finally {
      if (requestId === latestRequest.current) setLoading(false)
    }
  }, [])

  useEffect(() => { fetchTalents() }, [fetchTalents])

  const filterOptions = useMemo(() => buildFilterOptions(allTalents), [allTalents])

  const talents = useMemo(() => {
    const list = applyCreatorFilters(allTalents, {
      search, availableOnly, minPrice, maxPrice,
      niches: selectedNiches, platforms: selectedPlatforms, contentTypes: selectedContentTypes,
      languages: selectedLanguages, tiers: selectedTiers, genders: selectedGenders,
      locations: selectedLocations, followerRanges: selectedFollowerRanges, ageRanges: selectedAgeRanges,
    })
    if (sort === 'relevant')       return rankCreators(list, algoConfig)
    if (sort === 'highest-rated')  return [...list].sort((a, b) => b.avgRating - a.avgRating)
    if (sort === 'lowest-price')   return [...list].sort((a, b) => (a.minPrice || Infinity) - (b.minPrice || Infinity))   // unpriced last
    if (sort === 'most-campaigns') return [...list].sort((a, b) => b.completedCampaigns - a.completedCampaigns)
    return list
  }, [
    allTalents, algoConfig, search, availableOnly, minPrice, maxPrice, selectedNiches, selectedPlatforms,
    selectedContentTypes, selectedLanguages, selectedTiers, selectedGenders, selectedLocations,
    selectedFollowerRanges, selectedAgeRanges, sort,
  ])
  const total = talents.length

  useEffect(() => { setVisibleCount(PAGE_SIZE) }, [
    search, selectedNiches, selectedPlatforms, minPrice, maxPrice,
    selectedTiers, availableOnly, selectedLocations, selectedGenders,
    selectedAgeRanges, selectedFollowerRanges, selectedContentTypes, selectedLanguages, sort,
  ])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !loading && visibleCount < talents.length) {
        setVisibleCount(c => c + PAGE_SIZE)
      }
    }, { threshold: 0.1 })
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [loading, visibleCount, talents.length])

  const toggleNiche    = n => setSelectedNiches(prev => prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n])
  const toggleTier     = t => setSelectedTiers(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t])
  const togglePlatform = p => setSelectedPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p])
  const toggleLocation = l => setSelectedLocations(prev => prev.includes(l) ? prev.filter(x => x !== l) : [...prev, l])
  const toggleGender   = g => setSelectedGenders(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g])
  const toggleAge      = a => setSelectedAgeRanges(prev => prev.some(r => r.label === a.label) ? prev.filter(r => r.label !== a.label) : [...prev, a])
  const toggleFollower = f => setSelectedFollowerRanges(prev => prev.some(r => r.label === f.label) ? prev.filter(r => r.label !== f.label) : [...prev, f])
  const toggleContent  = c => setSelectedContentTypes(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c])
  const toggleLanguage = l => setSelectedLanguages(prev => prev.includes(l) ? prev.filter(x => x !== l) : [...prev, l])

  const resetFilters = () => {
    setSelectedNiches([])
    setSelectedPlatforms([])
    setMinPrice('')
    setMaxPrice('')
    setSelectedTiers([])
    setAvailableOnly(false)
    setSelectedLocations([])
    setSelectedGenders([])
    setSelectedAgeRanges([])
    setSelectedFollowerRanges([])
    setSelectedContentTypes([])
    setSelectedLanguages([])
    setVisibleCount(PAGE_SIZE)
  }

  // Empty-state "Clear filters": also clears the search text, otherwise the page stays empty.
  const clearAll = () => { setSearch(''); resetFilters() }

  const activeFilterCount =
    selectedNiches.length + selectedPlatforms.length + selectedTiers.length + selectedLocations.length +
    selectedGenders.length + selectedAgeRanges.length + selectedFollowerRanges.length +
    selectedContentTypes.length + selectedLanguages.length + (availableOnly ? 1 : 0)

  return {
    talents, total, loading, error,
    search, setSearch,
    selectedNiches, selectedPlatforms, minPrice, setMinPrice, maxPrice, setMaxPrice,
    selectedTiers, availableOnly, setAvailableOnly,
    selectedLocations, selectedGenders, selectedAgeRanges, selectedFollowerRanges,
    selectedContentTypes, selectedLanguages,
    sort, setSort,
    visibleCount, setVisibleCount,
    mobileFiltersOpen, setMobileFiltersOpen,
    sentinelRef,
    toggleNiche, toggleTier, togglePlatform, toggleLocation, toggleGender,
    toggleAge, toggleFollower, toggleContent, toggleLanguage,
    resetFilters, clearAll, fetchTalents,
    activeFilterCount, filterOptions,
  }
}
