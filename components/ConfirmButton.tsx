'use client'

import { Trash2 } from 'lucide-react'
import { useArmed } from '@/lib/useArmed'

/** Destructive button: the first tap arms it for three seconds, the second one acts. */
export default function ConfirmButton({ onConfirm, disabled, label = 'Elimina', className = '' }: {
  onConfirm: () => void
  disabled?: boolean
  label?: string
  className?: string
}) {
  const { armed, arm, disarm } = useArmed()
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => { if (armed) { disarm(); onConfirm() } else arm() }}
      className={`${armed ? 'pill-danger' : 'pill !text-expense'} ${className}`}
    >
      <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
      <span aria-live="polite">{armed ? 'Tocca ancora per eliminare' : label}</span>
    </button>
  )
}
