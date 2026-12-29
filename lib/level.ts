import { Transaction } from './supabase'
import { getTransactionEffect } from './transactions'

const DAY = 86_400_000

/**
 * "The balance is a level" (Livello spec): current balance divided by the highest running
 * balance over the last 90 days. Returns null when there is nothing to measure.
 * Every row counts, so the total always equals the sum of the wallets: the two halves of a
 * transfer cancel out, and a half whose other wallet was deleted still weighs on the one left.
 */
export function computeLevelRatio(transactions: Transaction[], defaultWallet: string, now = Date.now()): number | null {
  if (transactions.length === 0) return null
  const sorted = [...transactions].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  const since = now - 90 * DAY
  let running = 0
  let peak = Number.NEGATIVE_INFINITY
  for (const [i, t] of sorted.entries()) {
    const inWindow = new Date(t.created_at).getTime() >= since
    // The balance the window opens with counts too, or spending from it would read as 100%.
    if (inWindow && peak === Number.NEGATIVE_INFINITY) peak = running
    const e = getTransactionEffect(t, defaultWallet)
    running += e.income - e.expense
    // Not between the halves of a transfer, which share the same instant.
    const settled = sorted[i + 1]?.created_at !== t.created_at
    if (inWindow && settled) peak = Math.max(peak, running)
  }
  if (peak === Number.NEGATIVE_INFINITY) peak = running
  if (peak <= 0) return 0
  return Math.min(1, Math.max(0, running / peak))
}

/** Phone clamp from the spec so content stays readable. */
export function clampLevel(ratio: number | null): number {
  if (ratio === null) return 0.2
  return Math.min(0.7, Math.max(0.2, ratio))
}
