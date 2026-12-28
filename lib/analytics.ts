import type { Transaction } from '@/lib/supabase'
import { findTransferDestination } from '@/lib/ledger/actions'
import { getTransactionEffect, parseTransaction } from '@/lib/transactions'

/** The numbers behind Analisi. Pure functions: no I/O, `now` is always a parameter. */

export type Unit = 'days' | 'weeks' | 'months' | 'years'
export type Period =
  | { kind: 'last'; count: number; unit: Unit }
  | { kind: 'dates'; from: string; to: string }
  | { kind: 'all' }
export interface Range { start: Date; end: Date }
export interface Bucket { label: string; income: number; expense: number }

const UNITS: Unit[] = ['days', 'weeks', 'months', 'years']
const MAX_BUCKETS = 120
const DAY = 86_400_000

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const isTransfer = (t: Transaction) => t.title.endsWith('-transfer]')

/** Same day some months earlier; 31 March minus one month is the last day of February. */
function monthsBack(d: Date, n: number): Date {
  const lastDay = new Date(d.getFullYear(), d.getMonth() - n + 1, 0).getDate()
  return new Date(d.getFullYear(), d.getMonth() - n, Math.min(d.getDate(), lastDay))
}

/** Whole days, today included: the last 7 days are today and the six before it. */
export function periodRange(period: Period, transactions: Transaction[], now = new Date()): Range {
  if (period.kind === 'dates') {
    // Midnight local time: new Date('2026-01-31') alone would be UTC.
    return { start: new Date(`${period.from}T00:00`), end: endOfDay(new Date(`${period.to}T00:00`)) }
  }
  const end = endOfDay(now)
  if (period.kind === 'all') {
    const first = transactions.reduce((min, t) => Math.min(min, new Date(t.created_at).getTime()), now.getTime())
    return { start: startOfDay(new Date(first)), end }
  }
  const { count, unit } = period
  if (unit === 'days' || unit === 'weeks') return { start: addDays(now, 1 - count * (unit === 'weeks' ? 7 : 1)), end }
  return { start: addDays(monthsBack(now, count * (unit === 'years' ? 12 : 1)), 1), end }
}

const UNIT_LABELS: Record<Unit, [string, string]> = {
  days: ['Ultimo giorno', 'Ultimi # giorni'], weeks: ['Ultima settimana', 'Ultime # settimane'],
  months: ['Ultimo mese', 'Ultimi # mesi'], years: ['Ultimo anno', 'Ultimi # anni'],
}

export function periodLabel(period: Period): string {
  if (period.kind === 'all') return 'Tutto'
  if (period.kind === 'last') return UNIT_LABELS[period.unit][period.count === 1 ? 0 : 1].replace('#', String(period.count))
  const day = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: '2-digit' })
  return `${day(period.from)} – ${day(period.to)}`
}

export const dayCount = ({ start, end }: Range) => Math.round((endOfDay(end).getTime() - startOfDay(start).getTime()) / DAY)

function bucketStart(d: Date, unit: Unit): Date {
  if (unit === 'days') return startOfDay(d)
  if (unit === 'weeks') return addDays(d, -((d.getDay() + 6) % 7)) // Monday
  return new Date(d.getFullYear(), unit === 'months' ? d.getMonth() : 0, 1)
}

function nextBucket(d: Date, unit: Unit): Date {
  if (unit === 'days') return addDays(d, 1)
  if (unit === 'weeks') return addDays(d, 7)
  return new Date(d.getFullYear() + (unit === 'years' ? 1 : 0), d.getMonth() + (unit === 'months' ? 1 : 0), 1)
}

function bucketLabel(start: Date, end: Date, unit: Unit): string {
  if (unit === 'years') return String(start.getFullYear())
  if (unit === 'months') return start.toLocaleDateString('it-IT', { month: 'short', year: '2-digit' })
  const last = end.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
  if (unit === 'days' || start.toDateString() === end.toDateString()) return last
  return start.getMonth() === end.getMonth() ? `${start.getDate()}–${last}` : `${start.getDate()}/${start.getMonth() + 1}–${end.getDate()}/${end.getMonth() + 1}`
}

/** Days for two weeks, weeks for two months, then months, then years. */
export function autoUnit(range: Range): Unit {
  const days = dayCount(range)
  return days <= 14 ? 'days' : days <= 65 ? 'weeks' : days <= 1100 ? 'months' : 'years'
}

/** Income and expense per step of the range, empty steps included. Too fine a unit is made coarser. */
export function bucketFlows(transactions: Transaction[], defaultWallet: string, range: Range, wanted?: Unit): Bucket[] {
  let unit = wanted ?? autoUnit(range)
  const spans: Record<Unit, number> = { days: 1, weeks: 7, months: 30, years: 365 }
  while (unit !== 'years' && dayCount(range) / spans[unit] > MAX_BUCKETS) unit = UNITS[UNITS.indexOf(unit) + 1]

  const buckets = new Map<number, Bucket>()
  for (let at = bucketStart(range.start, unit); at <= range.end; at = nextBucket(at, unit)) {
    const from = at < range.start ? range.start : at
    const last = addDays(nextBucket(at, unit), -1)
    buckets.set(at.getTime(), { label: bucketLabel(from, last > range.end ? range.end : last, unit), income: 0, expense: 0 })
  }
  for (const t of transactions) {
    const date = new Date(t.created_at)
    if (isTransfer(t) || date < range.start || date > range.end) continue
    const bucket = buckets.get(bucketStart(date, unit).getTime())!
    const effect = getTransactionEffect(t, defaultWallet)
    bucket.income += effect.income
    bucket.expense += effect.expense
  }
  return [...buckets.values()]
}

/** Balance at the end of each day (at most `points` of them): of one wallet, or of everything. */
export function balanceHistory(transactions: Transaction[], defaultWallet: string, range: Range, wallet: string | null, points = 180) {
  const moves = transactions
    .filter(t => (wallet ? parseTransaction(t, defaultWallet).wallet === wallet : !isTransfer(t)))
    .map(t => {
      const effect = getTransactionEffect(t, defaultWallet)
      return { at: new Date(t.created_at).getTime(), delta: effect.income - effect.expense }
    })
    .sort((a, b) => a.at - b.at)
  const days = dayCount(range)
  const step = Math.max(1, Math.ceil(days / points))
  const result: { date: Date; value: number }[] = []
  let next = 0
  let value = 0
  for (let i = (days - 1) % step; i < days; i += step) {
    const date = addDays(range.start, i)
    const until = endOfDay(date).getTime()
    while (next < moves.length && moves[next].at <= until) value += moves[next++].delta
    result.push({ date, value })
  }
  return result
}

export function summarise(transactions: Transaction[], defaultWallet: string, range: Range) {
  const inRange = transactions.filter(t => {
    const date = new Date(t.created_at)
    return date >= range.start && date <= range.end
  })
  let income = 0
  let expense = 0
  let outsideExpense = 0
  let outsideBalance = 0
  for (const t of inRange) {
    if (isTransfer(t)) continue
    const effect = getTransactionEffect(t, defaultWallet)
    income += effect.income
    expense += effect.expense
    if (parseTransaction(t, defaultWallet).wallet !== defaultWallet) outsideExpense += effect.expense
  }
  // Money outside the main wallet when the range ends: what the coverage estimate runs on.
  for (const t of transactions) {
    if (new Date(t.created_at) > range.end || parseTransaction(t, defaultWallet).wallet === defaultWallet) continue
    const effect = getTransactionEffect(t, defaultWallet)
    outsideBalance += effect.income - effect.expense
  }

  const topExpenses = inRange
    .filter(t => !isTransfer(t) && getTransactionEffect(t, defaultWallet).expense > 0)
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, 5)

  const routes = new Map<string, { from: string; to: string | null; amount: number; count: number }>()
  const sources = inRange.filter(t => isTransfer(t) && t.type === 'expense')
  for (const source of sources) {
    const dest = findTransferDestination(source, transactions)
    const from = parseTransaction(source, defaultWallet).wallet
    const to = dest ? parseTransaction(dest, defaultWallet).wallet : null
    const route = routes.get(`${from}>${to}`) ?? { from, to, amount: 0, count: 0 }
    route.amount += Number(source.amount)
    route.count++
    routes.set(`${from}>${to}`, route)
  }
  const moved = sources.map(t => Number(t.amount))
  const dailyOutside = outsideExpense / dayCount(range)

  return {
    income,
    expense,
    dailyExpense: expense / dayCount(range),
    outsideExpense,
    /** Days the money outside the main wallet lasts at this pace. Null when nothing is spent there. */
    coverageDays: dailyOutside > 0 ? Math.max(0, Math.floor(outsideBalance / dailyOutside)) : null,
    topExpenses,
    transfers: {
      count: moved.length,
      average: moved.length ? moved.reduce((s, n) => s + n, 0) / moved.length : 0,
      max: Math.max(0, ...moved),
      routes: [...routes.values()].sort((a, b) => b.amount - a.amount),
    },
  }
}

/** Open debts as of now, whatever the period: a debt stays open until it is settled. */
export function debtSummary(transactions: Transaction[], defaultWallet: string) {
  const side = (type: 'to_me' | 'by_me') => {
    const open = transactions.map(t => parseTransaction(t, defaultWallet))
      .filter(p => p.debtInfo?.status === 'active' && p.debtInfo.type === type)
    const group = (key: (p: (typeof open)[number]) => string) => {
      const sums = new Map<string, number>()
      for (const p of open) sums.set(key(p), (sums.get(key(p)) ?? 0) + Number(p.transaction.amount))
      return [...sums].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
    }
    return {
      total: open.reduce((s, p) => s + Number(p.transaction.amount), 0),
      count: open.length,
      people: group(p => p.debtInfo!.person),
      wallets: group(p => p.wallet),
    }
  }
  return { credits: side('to_me'), debts: side('by_me') }
}
