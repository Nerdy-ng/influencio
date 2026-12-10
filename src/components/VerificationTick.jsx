import { Check } from 'lucide-react'
import { useFeatureEnabled } from '../lib/siteSettings'

// Identity-verification tick — separate from the creator badge (different criteria).
// Shown only for creators with profiles.verified_tick: IdentifyOrg verified AND BVN or NIN verified (Rubies),
// and only while the admin switch "Show Verification Badge" (feature_verification_badge) is on. The switch is
// display-only: verification and verified_tick keep working the same when it's off.
export default function VerificationTick({ verified, size = 14 }) {
  const showBadge = useFeatureEnabled('featureVerificationBadge')
  if (!verified || !showBadge) return null
  return (
    <span title="Identity verified" aria-label="Identity verified" className="inline-flex items-center flex-shrink-0">
      <Check style={{ width: size, height: size, color: '#16a34a' }} strokeWidth={3} />
    </span>
  )
}
