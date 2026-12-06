import { useEffect, useRef } from 'react'
import { ADMIN_WRITE_FAILED } from './adminDb'

// Shows every failed admin-db write as an error toast, and reports whether a "success" toast that
// follows it should be dropped (the handler ignored the error and would otherwise cover it up).
//
//   const suppressSuccess = useAdminWriteFailures(setToast)
//   const showToast = (message, type = "success") => { if (suppressSuccess(type)) return; ... }
const SUPPRESS_MS = 4000
const SHOW_MS = 6000

export function useAdminWriteFailures(setToast) {
  const lastFailure = useRef(0)
  useEffect(() => {
    const onFail = (e) => {
      lastFailure.current = Date.now()
      const { table, message } = e.detail || {}
      setToast({ message: `Not saved (${table}): ${message}`, type: 'error' })
      setTimeout(() => setToast(t => (t?.type === 'error' ? null : t)), SHOW_MS)
    }
    window.addEventListener(ADMIN_WRITE_FAILED, onFail)
    return () => window.removeEventListener(ADMIN_WRITE_FAILED, onFail)
  }, [setToast])
  return (type) => type !== 'error' && Date.now() - lastFailure.current < SUPPRESS_MS
}
