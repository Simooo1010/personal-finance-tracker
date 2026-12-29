'use client'

import { useState } from 'react'
import type { Period, Unit } from '@/lib/analytics'
import { toInputDate } from '@/lib/format'

const UNITS: [Unit, string][] = [['days', 'Giorni'], ['weeks', 'Settimane'], ['months', 'Mesi'], ['years', 'Anni']]

/** Custom period: the last N units, or two dates; and how the bars are grouped. */
export default function PeriodForm({ period, unit, onApply }: {
  period: Period
  unit?: Unit
  onApply: (period: Period, unit?: Unit) => void
}) {
  const [byDates, setByDates] = useState(period.kind === 'dates')
  const [count, setCount] = useState(period.kind === 'last' ? String(period.count) : '3')
  const [lastUnit, setLastUnit] = useState<Unit>(period.kind === 'last' ? period.unit : 'months')
  const [from, setFrom] = useState(() => period.kind === 'dates' ? period.from : toInputDate(new Date(Date.now() - 29 * 86_400_000)).slice(0, 10))
  const [to, setTo] = useState(() => period.kind === 'dates' ? period.to : toInputDate().slice(0, 10))
  const [grouping, setGrouping] = useState<Unit | undefined>(unit)

  const n = Number(count)
  const valid = byDates ? from !== '' && to !== '' && from <= to : Number.isInteger(n) && n >= 1 && n <= 999
  const apply = (e: React.FormEvent) => {
    e.preventDefault()
    if (valid) onApply(byDates ? { kind: 'dates', from, to } : { kind: 'last', count: n, unit: lastUnit }, grouping)
  }
  const pills = <T,>(options: readonly (readonly [T, string])[], value: T, pick: (v: T) => void, label: string) => (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={text} type="button" className="pill" aria-pressed={v === value} onClick={() => pick(v)}>{text}</button>)}
    </div>
  )

  return (
    <form onSubmit={apply} className="space-y-6">
      {pills([[false, 'Ultimi'], [true, 'Date precise']] as const, byDates, setByDates, 'Tipo di periodo')}
      {byDates ? (
        <div className="grid grid-cols-2 gap-3">
          {([['Da data', from, setFrom], ['A data', to, setTo]] as const).map(([label, value, change]) => (
            <label key={label} className="text-[13px] text-muted space-y-1.5 min-w-0">{label}
              <input type="date" required className="field !px-4 !text-[15px]" value={value} max="9999-12-31" onChange={e => change(e.target.value)} />
            </label>
          ))}
          {!valid && from && to && <p role="alert" className="col-span-2 text-[13px] text-expense">La data finale viene prima di quella iniziale.</p>}
        </div>
      ) : (
        <div className="space-y-3">
          <input type="number" inputMode="numeric" min={1} max={999} className="field" aria-label="Quanti" value={count} onChange={e => setCount(e.target.value)} />
          {pills(UNITS, lastUnit, setLastUnit, 'Unità')}
        </div>
      )}
      <div className="space-y-2.5">
        <p className="caps text-muted">Raggruppa per</p>
        {pills<Unit | undefined>([[undefined, 'Automatico'], ...UNITS], grouping, setGrouping, 'Raggruppa per')}
      </div>
      <button type="submit" className="pill-main w-full" disabled={!valid}>Applica</button>
    </form>
  )
}
