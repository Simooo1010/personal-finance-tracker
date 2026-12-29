import { describe, expect, it } from 'vitest'
import { balanceHistory, bucketFlows, dayCount, debtSummary, periodLabel, periodRange, summarise } from '@/lib/analytics'
import { formatDebtTitle } from '@/lib/transactions'
import type { Transaction } from '@/lib/supabase'

const now = new Date(2026, 2, 31, 15)
let id = 0
const tx = (date: Date, amount: number, title = 'x [main]'): Transaction => ({
  id: String(++id), title, amount: Math.abs(amount), type: amount > 0 ? 'income' : 'expense', created_at: date.toISOString(),
} as Transaction)
const march = (day: number) => new Date(2026, 2, day, 12)
const last = (count: number, unit: 'days' | 'weeks' | 'months' | 'years') => periodRange({ kind: 'last', count, unit }, [], now)
const sum = (buckets: { income: number; expense: number }[]) => buckets.reduce((s, b) => [s[0] + b.income, s[1] + b.expense], [0, 0])

describe('periods', () => {
  it('counts whole days, today included', () => {
    expect(dayCount(last(7, 'days'))).toBe(7)
    expect(dayCount(last(30, 'days'))).toBe(30)
    expect(dayCount(last(1, 'years'))).toBe(365)
  })
  it('does not spill over short months', () => {
    expect(last(1, 'months').start).toEqual(new Date(2026, 2, 1))
  })
  it('includes both ends of a date range, in local time', () => {
    const range = periodRange({ kind: 'dates', from: '2026-03-01', to: '2026-03-31' }, [], now)
    expect(range.start).toEqual(new Date(2026, 2, 1))
    expect(range.end.getDate()).toBe(31)
    expect(dayCount(range)).toBe(31)
  })
  it('starts "Tutto" at the first movement', () => {
    expect(periodRange({ kind: 'all' }, [tx(march(9), 1)], now).start).toEqual(new Date(2026, 2, 9))
    expect(dayCount(periodRange({ kind: 'all' }, [], now))).toBe(1)
  })
  it('has readable names', () => {
    expect(periodLabel({ kind: 'last', count: 30, unit: 'days' })).toBe('Ultimi 30 giorni')
    expect(periodLabel({ kind: 'last', count: 1, unit: 'years' })).toBe('Ultimo anno')
  })
})

describe('flows', () => {
  const rows = [tx(march(2), 100), tx(march(31), -40), tx(march(20), -500, 'Spostamento [main-transfer]'), tx(new Date(2026, 1, 28), 999)]
  it('puts every movement of the range in one step, whatever the grouping', () => {
    for (const unit of [undefined, 'days', 'weeks', 'months', 'years'] as const) {
      expect(sum(bucketFlows(rows, 'main', last(30, 'days'), unit)), unit).toEqual([100, 40])
    }
  })
  it('keeps empty steps and cuts the first and last week to the range', () => {
    const weeks = bucketFlows(rows, 'main', last(30, 'days'))
    expect(weeks).toHaveLength(5)
    expect(weeks[0].label).toBe('2–8 mar')
    expect(weeks.at(-1)!.label).toBe('30–31 mar')
  })
  it('never draws thousands of bars', () => {
    const range = periodRange({ kind: 'last', count: 10, unit: 'years' }, [], now)
    expect(bucketFlows([], 'main', range, 'days').length).toBeLessThanOrEqual(122)
  })
})

describe('balance history', () => {
  const rows = [tx(new Date(2025, 0, 1), 100), tx(march(30), -30), tx(march(29), -20, 'S [main-transfer]'), tx(march(29), 20, 'S [out-transfer]')]
  it('carries the earlier balance in and ends on the current one', () => {
    const total = balanceHistory(rows, 'main', last(7, 'days'), null)
    expect(total.map(p => p.value)).toEqual([100, 100, 100, 100, 100, 70, 70])
    expect(balanceHistory(rows, 'main', last(7, 'days'), 'out').at(-1)!.value).toBe(20)
    expect(balanceHistory(rows, 'main', last(7, 'days'), 'main').at(-1)!.value).toBe(50)
  })
  it('equals the wallets left after one is deleted with its half of a transfer', () => {
    const left = rows.filter(t => !t.title.endsWith('[out-transfer]'))
    expect(balanceHistory(left, 'main', last(7, 'days'), null).at(-1)!.value).toBe(50)
  })
  it('thins out long ranges but keeps the last day', () => {
    const points = balanceHistory(rows, 'main', last(3, 'years'), null)
    expect(points.length).toBeLessThanOrEqual(180)
    expect(points.at(-1)!.value).toBe(70)
    expect(points.at(-1)!.date.getDate()).toBe(31)
  })
})

describe('summary', () => {
  const at = march(20)
  const rows = [
    tx(march(10), 300), tx(march(15), -60, 'cena [out]'), tx(march(16), -10),
    tx(at, -120, 'Spostamento A ➔ B [main-transfer]'), tx(at, 120, 'Spostamento A ➔ B [out-transfer]'),
    tx(march(11), -50, formatDebtTitle({ type: 'to_me', person: 'Anna', desc: 'cena', status: 'active' }, 'main')),
    tx(march(12), 70, formatDebtTitle({ type: 'by_me', person: 'Bruno', desc: 'treno', status: 'completed' }, 'main')),
  ]
  const summary = summarise(rows, 'main', last(30, 'days'))
  it('counts open debts, not settled ones, and never transfers', () => {
    expect([summary.income, summary.expense]).toEqual([300, 120])
    expect(summary.topExpenses.map(t => Number(t.amount))).toEqual([60, 50, 10])
  })
  it('describes transfers and spending outside the main wallet', () => {
    expect(summary.transfers).toMatchObject({ count: 1, average: 120, max: 120, routes: [{ from: 'main', to: 'out', amount: 120, count: 1 }] })
    expect(summary.outsideExpense).toBe(60)
    expect(summary.coverageDays).toBe(30) // 60 left, 2 a day
  })
  it('has no coverage estimate without spending', () => {
    expect(summarise([], 'main', last(7, 'days')).coverageDays).toBeNull()
  })
  it('groups open debts by person', () => {
    const { credits, debts } = debtSummary(rows, 'main')
    expect(credits).toMatchObject({ total: 50, count: 1, people: [{ name: 'Anna', amount: 50 }] })
    expect(debts.count).toBe(0)
  })
})
