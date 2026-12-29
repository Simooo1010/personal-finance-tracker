import { Fragment, type ReactNode } from 'react'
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

const body = (debt: boolean) => debt ? 'bg-[color-mix(in_srgb,var(--debt)_20%,var(--surface))]' : 'bg-elevated'

/** Tank without text: the liquid stands exactly at `share` and follows it as it changes. */
export function LiquidTank({ share, className = '' }: { share: number; className?: string }) {
  return (
    <div className={`tank relative overflow-hidden ${className}`} aria-hidden="true">
      {share > 0 && (
        <div className="gauge-fill absolute inset-x-0 bottom-0" style={{ height: `max(24px, ${Math.min(1, share) * 100}%)` }}>
          <Wave />
          <div className={`absolute inset-x-0 top-6 bottom-0 ${body(false)}`} />
        </div>
      )}
    </div>
  )
}

/**
 * Tall tank with text: the liquid stands at the share of the largest one, moved to the nearest
 * gap between two rows so its line never runs through the text. Purple for debts.
 */
export function TallTank({ share, tone = 'income', className = '', rows, actions }: {
  share: number
  tone?: 'income' | 'debt'
  className?: string
  /** Top to bottom. */
  rows: ReactNode[]
  /** Buttons in the top right corner. */
  actions?: ReactNode
}) {
  // Gap 0 is above the first row (full), the last one below the last row (nearly empty).
  const level = share > 0 ? rows.length - Math.round(Math.min(1, share) * rows.length) : -1
  const gap = (i: number) => (
    <div className={`relative ${i === rows.length ? 'min-h-5 flex-1' : i === 0 ? 'h-6' : 'h-4'}`} aria-hidden="true">
      {level === i && (
        <div className="gauge-fill absolute -inset-x-4 top-1/2 -mt-3 h-[300px]">
          <Wave />
          <div className={`absolute inset-x-0 top-6 bottom-0 ${body(tone === 'debt')}`} />
        </div>
      )}
    </div>
  )
  return (
    <div className={`tank relative overflow-hidden px-4 flex flex-col ${tone === 'debt' ? 'wave-debt' : ''} ${className}`}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {gap(i)}
          <div className={`relative min-w-0 ${actions && i === 0 ? 'pr-[104px]' : ''}`}>{row}</div>
        </Fragment>
      ))}
      {gap(rows.length)}
      {actions && <div className="absolute right-4 top-6 flex gap-2">{actions}</div>}
    </div>
  )
}
