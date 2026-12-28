import type { ReactNode } from 'react'
import Money from '@/components/Money'
import Wave from '@/components/Wave'

const percent = (value: number, largest: number) => `${Math.round((Math.max(0, value) / Math.max(largest, 0.01)) * 100)}%`

/** Largest wallet balance, the full mark of every gauge. */
export const largestBalance = (balances: Record<string, number>, slugs: string[]) =>
  Math.max(0.01, ...slugs.map(slug => balances[slug] ?? 0))

/** Small tank: gauge on the left, name and amount. Home and the wallet pickers. */
export function MiniTank({ name, amount, largest, selected, onSelect, className = '', delay }: {
  name: string
  amount: number
  largest: number
  selected: boolean
  onSelect: () => void
  className?: string
  /** Set to make the tank float, with this phase in seconds. */
  delay?: number
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={delay === undefined ? undefined : { animationDelay: `${delay}s` }}
      className={`tank flex items-stretch gap-3 p-3 text-left cursor-pointer min-w-0 ${selected ? '!border-fg' : ''} ${delay === undefined ? '' : 'tank-bob'} ${className}`}
    >
      <span className="w-2.5 rounded-full border-[1.5px] border-fg relative overflow-hidden shrink-0" aria-hidden="true">
        <span className="gauge-fill absolute inset-x-0 bottom-0 bg-income" style={{ height: percent(amount, largest) }} />
      </span>
      <span className="min-w-0 flex-1 flex flex-col justify-center gap-1.5">
        <span className="text-[13px] font-medium text-muted truncate">{name}</span>
        <Money amount={amount} intWeight={600} euroScale={0.75} centsScale={0.75} className={`${amount < 0 ? 'text-expense' : ''} text-[clamp(13px,4vw,17px)] leading-none`} />
      </span>
    </button>
  )
}

/** Tall tank: the liquid inside stands at the share of the largest one. Purple for debts. */
export function TallTank({ share, tone = 'income', className = '', children }: {
  share: number
  tone?: 'income' | 'debt'
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`tank relative overflow-hidden min-h-[120px] ${tone === 'debt' ? 'wave-debt' : ''} ${className}`}>
      {share > 0 && (
        <div
          className="gauge-fill absolute inset-x-0 bottom-0 pointer-events-none"
          style={{ height: `${Math.max(16, Math.min(1, share) * 100)}%` }}
          aria-hidden="true"
        >
          <Wave />
          <div className={`absolute inset-x-0 top-6 bottom-0 ${tone === 'debt' ? 'bg-[color-mix(in_srgb,var(--debt)_20%,var(--surface))]' : 'bg-elevated'}`} />
        </div>
      )}
      <div className="relative h-full">{children}</div>
    </div>
  )
}
