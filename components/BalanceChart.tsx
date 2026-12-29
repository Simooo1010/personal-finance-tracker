'use client'

import { useMemo, useState } from 'react'
import { NotEnoughData } from '@/components/Flow'
import Money from '@/components/Money'
import { useWallets } from '@/components/WalletContext'
import { balanceHistory, type Range } from '@/lib/analytics'
import type { Transaction } from '@/lib/supabase'

/** The level over time: one line, of everything or of one wallet. Drag along it to read a day. */
export default function BalanceChart({ transactions, range }: { transactions: Transaction[]; range: Range }) {
  const { wallets, defaultWallet, hasMultipleWallets } = useWallets()
  const [wallet, setWallet] = useState<string | null>(null)
  const [at, setAt] = useState<number | null>(null)
  const points = useMemo(() => balanceHistory(transactions, defaultWallet, range, wallet), [transactions, defaultWallet, range, wallet])

  if (points.length < 2) return <NotEnoughData />
  const min = Math.min(0, ...points.map(p => p.value))
  const max = Math.max(min + 1, ...points.map(p => p.value))
  const x = (i: number) => (i / (points.length - 1)) * 100
  const y = (value: number) => 4 + (1 - (value - min) / (max - min)) * 92
  const line = points.map((p, i) => `${x(i).toFixed(2)},${y(p.value).toFixed(2)}`).join(' ')
  const index = Math.min(at ?? points.length - 1, points.length - 1)
  const current = points[index]

  return (
    <div>
      {hasMultipleWallets && (
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-4 lg:flex-wrap" role="group" aria-label="Portafoglio">
          <button type="button" className="pill" aria-pressed={wallet === null} onClick={() => setWallet(null)}>Totale</button>
          {wallets.map(w => <button key={w.slug} type="button" className="pill" aria-pressed={wallet === w.slug} onClick={() => setWallet(w.slug)}>{w.name}</button>)}
        </div>
      )}
      <Money amount={current.value} intWeight={600} className="text-xl" />
      <p className="text-xs text-muted mt-1 mb-3">{current.date.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      {/* A range input under the finger gives touch, mouse and keyboard scrubbing at once. */}
      <div className="relative h-[150px] focus-within:outline-2 outline-fg outline-offset-4 rounded-lg">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <polygon points={`0,100 ${line} 100,100`} className="fill-elevated" />
          <polyline points={line} fill="none" className="stroke-income" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {min < 0 && <line x1="0" x2="100" y1={y(0)} y2={y(0)} className="stroke-outline" vectorEffect="non-scaling-stroke" />}
          {at !== null && <line x1={x(index)} x2={x(index)} y1="0" y2="100" className="stroke-fg" vectorEffect="non-scaling-stroke" />}
        </svg>
        <input type="range" min={0} max={points.length - 1} value={index} onChange={e => setAt(Number(e.target.value))}
          aria-label="Giorno" aria-valuetext={`${current.date.toLocaleDateString('it-IT')}: € ${current.value.toFixed(2)}`}
          className="absolute inset-0 w-full h-full opacity-0 cursor-crosshair touch-pan-y" />
      </div>
    </div>
  )
}
