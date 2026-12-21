// Hiring a creator from a campaign pitch: the brand pays the price the creator applied with (the pitch's rate).
// Pure helpers (no React, no network) so they can be tested on their own. The server (collab-hire) applies the
// same rules again and has the final say.

const naira = (n) => '₦' + Number(n).toLocaleString('en-NG')

/**
 * What the hire screen can do with this pitch.
 *   { kind: 'ok', rate }           hire at `rate`
 *   { kind: 'no_price' }           the pitch has no price (older pitches): use a custom offer instead
 *   { kind: 'below_minimum', rate, minimum }
 */
export function hireState(app, minimum) {
  const rate = Number(app?.rate)
  if (!Number.isSafeInteger(rate) || rate <= 0) return { kind: 'no_price' }
  const min = Number(minimum)
  if (Number.isFinite(min) && min > 0 && rate < min) return { kind: 'below_minimum', rate, minimum: min }
  return { kind: 'ok', rate }
}

/** The line under the price on the hire screen. */
export function hireNote(state, creatorName) {
  const who = creatorName || 'the creator'
  if (state.kind === 'no_price') {
    return `This pitch has no price, so it can't be hired from the campaign. Send ${who} a custom offer instead.`
  }
  if (state.kind === 'below_minimum') {
    return `This pitch's price is below the minimum of ${naira(state.minimum)}, so it can't be hired. Ask ${who} for a new offer.`
  }
  return `You pay the price ${who} applied with, plus the service fee. To agree a different price, send ${who} a custom offer: they accept it before you pay.`
}

/** Where a brand sends a custom offer to this creator (the offer button in Messages). */
export function customOfferPath(creatorId, campaignId) {
  const q = new URLSearchParams({ tab: 'messages', to: creatorId || '' })
  if (campaignId) q.set('campaign', campaignId)
  return `/brand-dashboard?${q.toString()}`
}

/** The message to show when collab-hire refuses: the server's own wording when it sent one. */
export async function hireErrorMessage(data, error) {
  let body = data
  if (!body?.message && error?.context?.json) {
    try { body = await error.context.json() } catch { /* no readable body */ }
  }
  if (body?.message) return body.message
  if (body?.error === 'application_already_hired') return 'This creator has already been hired for this campaign.'
  return 'Could not hire this creator. Please try again.'
}

export const formatHirePrice = naira
