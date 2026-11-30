import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import MessagingPanel from '../MessagingPanel'

export default function MessagesTab() {
  const [searchParams] = useSearchParams()
  const initialConvId = searchParams.get('conv')
  const [, setUnreadMessages] = useState(0)
  const userId = localStorage.getItem('brandiór_user') || ''

  return (
    <MessagingPanel
      userId={userId}
      userType="talent"
      initialConvId={initialConvId}
      onUnreadChange={setUnreadMessages}
    />
  )
}
