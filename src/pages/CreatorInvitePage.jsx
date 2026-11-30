import CreatorPageLayout from '../components/creator/CreatorPageLayout'
import InviteTab from '../components/InviteTab'

export default function CreatorInvitePage() {
  return (
    <CreatorPageLayout maxWidth="max-w-2xl">
      <InviteTab userType="talent" />
    </CreatorPageLayout>
  )
}
