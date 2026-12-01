import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

// Masked number field with a show/hide (eye) toggle — used for BVN / NIN.
// Hidden by default; the eye lets the user check what they typed.
// No maxLength on the <input>: callers strip non-digits and slice to 11 in onChange, and a
// browser cap would cut a pasted "1234 5678 901" before the spaces are removed.
export default function SecretNumberInput({ value, onChange, label = 'number', placeholder, className = '', style }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input value={value} onChange={onChange} placeholder={placeholder}
        type={visible ? 'text' : 'password'} inputMode="numeric" autoComplete="off" spellCheck={false}
        className={`${className} pr-11 text-base md:text-sm`} style={style} />
      <button type="button" onClick={() => setVisible(v => !v)}
        aria-label={visible ? `Hide ${label}` : `Show ${label}`} aria-pressed={visible}
        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center rounded-r-xl transition-colors"
        style={{ color: visible ? '#7c3aed' : 'rgba(15,0,32,0.4)' }}>
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  )
}
