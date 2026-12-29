import { describe, expect, it } from 'vitest'
import { clampLevel, computeLevelRatio } from '@/lib/level'
import { fmt, signed, shortDay } from '@/lib/format'
import type { Transaction } from '@/lib/supabase'

const now = new Date('2026-06-30T12:00:00Z').getTime()
const tx = (daysAgo: number, amount: number, title = 'x [generale]'): Transaction => ({
  id: String(Math.random()), title, amount: Math.abs(amount), type: amount > 0 ? 'income' : 'expense',
  created_at: new Date(now - daysAgo * 86_400_000).toISOString(),
} as Transaction)

describe('level', () => {
  it('is the balance over the highest balance of the last 90 days', () => {
    expect(computeLevelRatio([tx(10, 1000), tx(5, -400)], 'generale', now)).toBeCloseTo(0.6)
  })
  it('counts the balance the window opens with', () => {
    expect(computeLevelRatio([tx(200, 1000), tx(5, -400)], 'generale', now)).toBeCloseTo(0.6)
  })
  it('sees no movement of money in a transfer between two wallets', () => {
    const at = { created_at: new Date(now - 5 * 86_400_000).toISOString() }
    const halves = [{ ...tx(5, 900, 'S [b-transfer]'), ...at }, { ...tx(5, -900, 'S [a-transfer]'), ...at }]
    expect(computeLevelRatio([tx(9, 1000), ...halves], 'generale', now)).toBe(1)
    expect(computeLevelRatio([tx(9, 1000), ...halves.reverse()], 'generale', now)).toBe(1)
  })
  it('counts the half left behind by a deleted wallet, like the wallet balances do', () => {
    expect(computeLevelRatio([tx(9, 1000), tx(5, -400, 'S [generale-transfer]')], 'generale', now)).toBeCloseTo(0.6)
  })
  it('forgets older peaks', () => {
    expect(computeLevelRatio([tx(300, 1000), tx(200, -800), tx(1, -100)], 'generale', now)).toBeCloseTo(0.5)
  })
  it('has no value without movements, and is zero when in the red', () => {
    expect(computeLevelRatio([], 'generale', now)).toBeNull()
    expect(computeLevelRatio([tx(1, -10)], 'generale', now)).toBe(0)
    expect(clampLevel(null)).toBe(0.2)
    expect(clampLevel(1)).toBe(0.7)
  })
})

describe('format', () => {
  it('always shows the direction', () => {
    expect(signed(12)).toBe('+12,00')
    expect(signed(-12.5)).toBe('−12,50')
    expect(signed(0)).toBe('0,00')
    expect(signed(-0.001)).toBe('0,00')
  })
  it('groups thousands from the first one', () => {
    expect(fmt(1234.5)).toBe('1.234,50')
    expect(fmt(1234567)).toBe('1.234.567,00')
  })
  it('names recent days and adds the year to old ones', () => {
    const today = new Date(2026, 0, 1, 9)
    expect(shortDay(new Date(2026, 0, 1), today)).toBe('oggi')
    expect(shortDay(new Date(2025, 11, 31, 23), today)).toBe('ieri')
    expect(shortDay(new Date(2025, 10, 9), today)).toBe('9 nov 2025')
  })
})
