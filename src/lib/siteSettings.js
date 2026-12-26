import { useState, useEffect } from 'react'
import { supabase } from './supabase'

export const KEYS = {
  platformName:       'setting_platformName',
  tagline:            'setting_tagline',
  maintenanceMode:    'setting_maintenanceMode',
  emailNotifications: 'setting_emailNotifications',
  platformFee:        'setting_platformFee',
  countries:          'setting_countries',
  heroVideo:          'setting_heroVideo',
  loginIllustration:  'setting_loginIllustration',
  tiktokPixelId:      'setting_tiktok_pixel_id',
  featureMarketplace:   'feature_marketplace',
  featureJobBoard:      'feature_job_board',
  featureCreatorSignup: 'feature_creator_signup',
  featureBrandSignup:   'feature_brand_signup',
  featureMessaging:     'feature_messaging',
  featureWallet:        'feature_wallet',
  featureReferrals:     'feature_referrals',
  featureReviews:       'feature_reviews',
  featureProposals:     'feature_proposals',
  featureAI:            'feature_ai',
  featureVerificationBadge: 'feature_verification_badge',
  featureCampaignCardPay:   'feature_campaign_card_pay',
}

const DEFAULTS = {
  platformName:       'Brandior',
  tagline:            'Connect. Create. Convert.',
  maintenanceMode:    false,
  emailNotifications: true,
  platformFee:        '10',
  countries:          ['Nigeria', 'South Africa', 'Kenya'],
  heroVideo:          '',
  loginIllustration:  '',
  tiktokPixelId:      'D866IKRC77UA4I5TEJ60',
  featureMarketplace:   true,
  featureJobBoard:      true,
  featureCreatorSignup: true,
  featureBrandSignup:   true,
  featureMessaging:     true,
  featureWallet:        true,
  featureReferrals:     true,
  featureReviews:       true,
  featureProposals:     true,
  featureAI:            true,
  // Display only: shows the green verified tick. Verification itself works the same either way. Off until launch.
  featureVerificationBadge: false,
  // Pay a campaign hire by card (top up + pay in one step). Off for everyone until live-tested.
  featureCampaignCardPay: false,
}

const CACHE_PREFIX = 'brandior_setting_'

// Feature flags use extended format: { enabled: bool, platforms: { web: bool, ios: bool, android: bool } }
// All older boolean values are treated as global-on / global-off for all platforms.
export function isFeatureEnabled(key, platform = 'web') {
  const raw = getSetting(key)
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'object' && raw !== null) {
    if (!raw.enabled) return false
    return raw.platforms?.[platform] !== false
  }
  return DEFAULTS[key] !== false
}

// Reactive isFeatureEnabled: re-reads when loadSettingsFromDB() / setSetting()
// fire 'brandior:settings-updated' for this key.
export function useFeatureEnabled(key, platform = 'web') {
  const [on, setOn] = useState(() => isFeatureEnabled(key, platform))
  useEffect(() => {
    const onUpdate = (e) => { if (e.detail?.key === key) setOn(isFeatureEnabled(key, platform)) }
    window.addEventListener('brandior:settings-updated', onUpdate)
    setOn(isFeatureEnabled(key, platform))
    return () => window.removeEventListener('brandior:settings-updated', onUpdate)
  }, [key, platform])
  return on
}

// Campaign-hire card payment gate. Off for everyone by default.
// During the beta, only the account ids in the setting's `allowlist` see it;
// once `enabled` is true it shows for all brands on web. The allowlist (the
// owner's own account id, for the live test) is stored in the private database,
// never in this public repo.
export function isCampaignCardPayEnabled(uid, platform = 'web') {
  const raw = getSetting('featureCampaignCardPay')
  if (raw === true) return true
  if (typeof raw === 'object' && raw !== null) {
    if (uid && Array.isArray(raw.allowlist) && raw.allowlist.includes(uid)) return true
    if (raw.enabled && raw.platforms?.[platform] !== false) return true
  }
  return false
}

export function useCampaignCardPay(uid, platform = 'web') {
  const [on, setOn] = useState(() => isCampaignCardPayEnabled(uid, platform))
  useEffect(() => {
    const onUpdate = (e) => { if (e.detail?.key === 'featureCampaignCardPay') setOn(isCampaignCardPayEnabled(uid, platform)) }
    window.addEventListener('brandior:settings-updated', onUpdate)
    setOn(isCampaignCardPayEnabled(uid, platform))
    return () => window.removeEventListener('brandior:settings-updated', onUpdate)
  }, [uid, platform])
  return on
}

// Default platform override object for a new feature flag value
export function makeFeatureValue(enabled, platformOverrides = {}) {
  return {
    enabled,
    platforms: {
      web:     platformOverrides.web     !== undefined ? platformOverrides.web     : enabled,
      ios:     platformOverrides.ios     !== undefined ? platformOverrides.ios     : enabled,
      android: platformOverrides.android !== undefined ? platformOverrides.android : enabled,
    },
  }
}

// Synchronous read from localStorage cache (instant)
export function getSetting(key) {
  const raw = localStorage.getItem(CACHE_PREFIX + key)
  if (raw === null) return DEFAULTS[key]
  try { return JSON.parse(raw) } catch { return raw }
}

// Fire event so components update
function dispatch(key, value) {
  window.dispatchEvent(new CustomEvent('brandior:settings-updated', { detail: { key, value } }))
}

// Save one setting to Supabase + localStorage
export async function setSetting(key, value) {
  const dbKey = KEYS[key]
  if (!dbKey) return
  const serialised = JSON.stringify(value)
  localStorage.setItem(CACHE_PREFIX + key, serialised)
  dispatch(key, value)
  await supabase
    .from('site_settings')
    .upsert({ key: dbKey, value: serialised, updated_at: new Date().toISOString() })
}

// Fetch all settings from Supabase → update localStorage cache → fire events
export async function loadSettingsFromDB() {
  const dbKeys = Object.values(KEYS)
  const { data, error } = await supabase
    .from('site_settings')
    .select('key, value')
    .in('key', dbKeys)
  if (error || !data) return

  const dbToAppKey = Object.fromEntries(
    Object.entries(KEYS).map(([appKey, dbKey]) => [dbKey, appKey])
  )
  data.forEach(({ key, value }) => {
    const appKey = dbToAppKey[key]
    if (!appKey || value === null) return
    localStorage.setItem(CACHE_PREFIX + appKey, value)
    try { dispatch(appKey, JSON.parse(value)) } catch { dispatch(appKey, value) }
  })
}

export function getAllSettings() {
  return Object.fromEntries(Object.keys(KEYS).map(k => [k, getSetting(k)]))
}

export async function saveAllSettings(settingsObj) {
  await Promise.all(
    Object.entries(settingsObj)
      .filter(([k]) => KEYS[k])
      .map(([k, v]) => setSetting(k, v))
  )
}
