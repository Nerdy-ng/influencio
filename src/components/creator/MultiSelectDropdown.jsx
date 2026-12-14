import { useState, useRef, useEffect, useId } from 'react'
import { ChevronDown, Check, X, Search } from 'lucide-react'

const purple = '#7c3aed'
const darkPurple = '#4c1d95'

/**
 * Compact multi-pick dropdown: the closed box shows the picks as removable tags,
 * the list opens below with a tick per option. Optional search and a max pick count.
 */
export default function MultiSelectDropdown({
  options, value = [], onChange, max, placeholder = 'Select…', searchable = false, autoFocus = false,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  const searchRef = useRef(null)
  const listId = useId()

  const maxed = typeof max === 'number' && value.length >= max
  const q = query.trim().toLowerCase()
  const shown = q ? options.filter(o => o.toLowerCase().includes(q)) : options

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return
    const onDown = e => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false) }
    const onKey = e => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => { if (open && searchable) searchRef.current?.focus(); if (!open) setQuery('') }, [open, searchable])

  function toggle(opt) {
    if (value.includes(opt)) onChange(value.filter(v => v !== opt))
    else if (!maxed) onChange([...value, opt])
  }

  return (
    <div ref={rootRef} className="relative">
      {/* Closed box: picks as tags */}
      <div
        role="button" tabIndex={0} autoFocus={autoFocus}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } }}
        className="w-full min-h-[40px] flex items-center gap-2 rounded-xl pl-2 pr-3 py-1.5 border cursor-pointer focus:outline-none"
        style={{ borderColor: open ? purple : '#e9d5ff', backgroundColor: '#fff', boxShadow: open ? '0 0 0 3px rgba(124,58,237,0.12)' : 'none' }}
      >
        <div className="flex-1 min-w-0 flex flex-wrap gap-1.5">
          {value.length === 0
            ? <span className="text-sm px-1 py-0.5" style={{ color: 'rgba(15,0,32,0.35)' }}>{placeholder}</span>
            : value.map(v => (
              <span key={v} className="inline-flex items-center gap-1 text-xs font-medium pl-2.5 pr-1.5 py-1 rounded-full text-white"
                style={{ backgroundColor: darkPurple }}>
                {v}
                <button type="button" aria-label={`Remove ${v}`}
                  onClick={e => { e.stopPropagation(); onChange(value.filter(x => x !== v)) }}
                  className="rounded-full p-0.5 hover:bg-white/20">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
        </div>
        <ChevronDown className="w-4 h-4 flex-shrink-0 transition-transform" style={{ color: 'rgba(15,0,32,0.4)', transform: open ? 'rotate(180deg)' : 'none' }} />
      </div>

      {/* Option list */}
      {open && (
        <div className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl border bg-white overflow-hidden"
          style={{ borderColor: '#e9d5ff', boxShadow: '0 12px 32px rgba(76,29,149,0.14)' }}>
          {searchable && (
            <div className="flex items-center gap-2 px-3 py-2 border-b" style={{ borderColor: '#f3eeff' }}>
              <Search className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'rgba(15,0,32,0.35)' }} />
              <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)}
                placeholder="Search…" className="w-full text-sm bg-transparent focus:outline-none" style={{ color: '#0F0020' }} />
            </div>
          )}
          <ul id={listId} role="listbox" aria-multiselectable="true" className="max-h-60 overflow-y-auto py-1">
            {shown.length === 0 && <li className="px-3 py-2 text-sm italic" style={{ color: 'rgba(15,0,32,0.35)' }}>No matches</li>}
            {shown.map(opt => {
              const selected = value.includes(opt)
              const disabled = !selected && maxed
              return (
                <li key={opt} role="option" aria-selected={selected} aria-disabled={disabled}
                  onClick={() => !disabled && toggle(opt)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-sm ${disabled ? 'cursor-not-allowed opacity-35' : 'cursor-pointer hover:bg-purple-50'}`}
                  style={{ color: selected ? darkPurple : '#0F0020', fontWeight: selected ? 600 : 400 }}>
                  {opt}
                  {selected && <Check className="w-4 h-4 flex-shrink-0" style={{ color: purple }} />}
                </li>
              )
            })}
          </ul>
          {maxed && (
            <p className="px-3 py-2 text-[11px] border-t" style={{ borderColor: '#f3eeff', color: 'rgba(15,0,32,0.45)' }}>
              Maximum of {max} reached. Remove one to pick another.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
