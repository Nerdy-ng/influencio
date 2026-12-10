import { Check } from 'lucide-react'

// Identity-verification tick — separate from the creator badge (different criteria).
// Shown only for creators with profiles.verified_tick: IdentifyOrg verified AND BVN or NIN verified (Rubies).
export default function VerificationTick({ verified, size = 14 }) {
  if (!verified) return null
  return (
    <span title="Identity verified" aria-label="Identity verified" className="inline-flex items-center flex-shrink-0">
      <Check style={{ width: size, height: size, color: '#16a34a' }} strokeWidth={3} />
    </span>
  )
}
