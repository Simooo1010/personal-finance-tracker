import { describe, expect, it } from 'vitest'
import { formulaAmount, isCalculation, pressKey, toFormula } from '@/lib/calc'

const type = (keys: string, from = '') => [...keys].reduce(pressKey, from)

describe('keypad formula', () => {
  it('reads what was typed as an amount', () => {
    expect(formulaAmount(type('12,50'))).toBe(12.5)
    expect(formulaAmount(toFormula(1234.5))).toBe(1234.5)
  })
  it('respects precedence and brackets', () => {
    expect(formulaAmount(type('2+3×4'))).toBe(14)
    expect(formulaAmount(type('(2+3)×4'))).toBe(20)
    expect(formulaAmount(type('10÷4'))).toBe(2.5)
  })
  it('rounds to cents', () => expect(formulaAmount(type('10÷3'))).toBe(3.33))
  it('gives no amount for zero, negatives, division by zero or nothing', () => {
    for (const keys of ['', '0', '1-5', '5÷0', '0,001']) expect(formulaAmount(type(keys)), keys).toBeNull()
  })
  it('clears, deletes and resolves', () => {
    expect(type('12⌫')).toBe('1')
    expect(type('12C')).toBe('')
    expect(formulaAmount(type('2+3='))).toBe(5)
    expect(isCalculation(type('2+3='))).toBe(false)
    expect(isCalculation(type('2+3'))).toBe(true)
  })
})
