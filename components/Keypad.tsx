'use client'

import { useEffect } from 'react'
import { Delete } from 'lucide-react'
import { pressKey } from '@/lib/calc'

const KEYS = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', ',', '0', '⌫', '=']
const LABELS: Record<string, string> = {
  C: 'Cancella tutto', '⌫': 'Cancella', '÷': 'Diviso', '×': 'Per', '-': 'Meno', '+': 'Più', '=': 'Uguale', ',': 'Virgola',
}
const FROM_KEYBOARD: Record<string, string> = { '.': ',', '*': '×', '/': '÷', Backspace: '⌫' }

/** Amount keypad with the four operations. A physical keyboard works too while it is on screen. */
export default function Keypad({ formula, onChange }: { formula: string; onChange: (formula: string) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return
      const key = FROM_KEYBOARD[e.key] ?? e.key
      if (key === 'C' || !KEYS.includes(key)) return
      e.preventDefault()
      onChange(pressKey(formula, key))
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [formula, onChange])

  return (
    <div className="grid grid-cols-4 gap-2 justify-items-center max-w-[320px] mx-auto" role="group" aria-label="Tastierino">
      {KEYS.map(key => (
        <button
          key={key}
          type="button"
          aria-label={LABELS[key]}
          onClick={() => onChange(pressKey(formula, key))}
          className={`w-16 h-16 [@media(max-height:760px)]:h-13 [@media(max-height:680px)]:h-11 rounded-full border border-outline flex items-center justify-center text-xl active:bg-fg active:text-bg cursor-pointer ${
            /\d|,/.test(key) ? 'bg-surface font-display font-medium' : 'text-muted font-normal'
          }`}
        >
          {key === '⌫' ? <Delete className="w-5 h-5" strokeWidth={1.5} /> : key === '-' ? '−' : key}
        </button>
      ))}
    </div>
  )
}
