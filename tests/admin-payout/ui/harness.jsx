// Test-only entry: the real Payout Queue component with toast / audit capture. Never imported by the app.
import React from 'react'
import { createRoot } from 'react-dom/client'
import PayoutApprovalPanel from '../../../src/components/admin/PayoutApprovalPanel'
window.__toasts = []; window.__audit = []
createRoot(document.getElementById('root')).render(
  <PayoutApprovalPanel showToast={(m, t) => window.__toasts.push({ m, t })} auditLog={(a, d) => window.__audit.push({ a, d })} />,
)
