'use client'

import { useEffect, useRef } from 'react'
import { NotEnoughData } from '@/components/Flow'
import type { Bucket } from '@/lib/analytics'
import { fmt, signed } from '@/lib/format'

const HEIGHT = 140

/** Income next to spending for each step, with the savings rate as a line over them. */
export default function PairedBars({ buckets }: { buckets: Bucket[] }) {
  const scroller = useRef<HTMLDivElement>(null)
  // Long periods scroll: start from today's end.
  useEffect(() => { scroller.current?.scrollTo({ left: scroller.current.scrollWidth }) }, [buckets])

  const max = Math.max(...buckets.map(b => Math.max(b.income, b.expense)))
  if (!(max > 0)) return <NotEnoughData />

  // Steps without income have no rate: the line skips them.
  const rates = buckets.flatMap((b, i) => b.income > 0
    ? [{ x: ((i + 0.5) / buckets.length) * 100, y: 100 - Math.min(100, Math.max(0, (1 - b.expense / b.income) * 100)) }] : [])

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto scrollbar-none">
        <div className="relative" style={{ minWidth: buckets.length * 48 }}>
          <div className="flex">
            {buckets.map((b, i) => (
              <div key={i} className="flex-1 min-w-0 text-center" role="img"
                aria-label={`${b.label}: entrate ${fmt(b.income)}, uscite ${fmt(b.expense)}, netto ${signed(b.income - b.expense)}`}>
                <div className="flex items-end justify-center gap-1 border-b border-outline" style={{ height: HEIGHT }}>
                  {([[b.income, 'bg-income'], [b.expense, 'hatched']] as const).map(([value, fill]) => (
                    <span key={fill} className={`bar-grow w-4 rounded-t-[5px] ${fill}`}
                      style={{ height: value > 0 ? Math.max(3, (value / max) * HEIGHT) : 0, animationDelay: `${Math.min(i, 10) * 80}ms` }} />
                  ))}
                </div>
                <p className="text-[11px] text-muted mt-2 px-0.5 whitespace-nowrap">{b.label}</p>
                <p className={`font-display text-[10px] font-medium tabular-nums whitespace-nowrap mt-0.5 ${b.income - b.expense < 0 ? 'text-expense' : b.income + b.expense === 0 ? 'text-muted' : 'text-income'}`}>
                  {signed(Math.round(b.income - b.expense)).slice(0, -3)}
                </p>
              </div>
            ))}
          </div>
          {rates.length > 1 && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 top-0 w-full pointer-events-none overflow-visible" style={{ height: HEIGHT }} aria-hidden="true">
              <polyline points={rates.map(p => `${p.x},${p.y}`).join(' ')} fill="none" className="stroke-fg" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-[3px] bg-income" />Entrate</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-[3px] hatched" />Uscite</span>
        {rates.length > 1 && <span className="flex items-center gap-1.5"><span className="w-4 h-[1.5px] bg-fg" />Tasso di risparmio, da 0 a 100%</span>}
      </p>
    </div>
  )
}
