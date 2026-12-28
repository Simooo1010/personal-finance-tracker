import { describe, expect, it } from 'vitest'
import type { Transaction } from '../lib/supabase'
import * as ledger from '../lib/ledger/actions'
import { inverseAction, type LedgerAction } from '../lib/ledger/actions'
import { nextPosition, type Wallet } from '../lib/wallets'

const at = '2026-01-01T10:00:00+00:00'
const later = '2026-01-02T10:00:00+00:00'
const names = { generale: 'Generale', busta: 'Busta' }
const row = (id: string, title: string, amount: number, type: Transaction['type'], created_at = at): Transaction =>
  ({ id, title, amount, type, created_at })

const debt = row('d', '[DEBT:{"type":"to_me","person":"Carla","desc":"Cena","status":"completed"}] [busta]', 30, 'expense')
const source = row('s', 'Spostamento Generale ➔ Busta [generale-transfer]', 50, 'expense')
const dest = row('t', 'Spostamento Generale ➔ Busta [busta-transfer]', 50, 'income')

describe('ledger actions', () => {
  it('files a movement under its wallet', () => {
    expect(ledger.addMovement({ title: 'Spesa', amount: 5, type: 'expense', wallet: 'busta', created_at: at })).toMatchObject({
      type: 'add_transaction', before: [], after: [{ title: 'Spesa [busta]', amount: 5, type: 'expense', created_at: at }],
    })
  })

  it('keeps a debt a debt, with its status and person, when edited from the general form', () => {
    const action = ledger.editMovement(debt, { title: 'Pranzo', amount: 40, type: 'income', wallet: 'generale', created_at: later })
    expect(action.type).toBe('edit_debt')
    expect(action.before).toEqual([debt])
    expect(action.after[0]).toMatchObject({ id: 'd', amount: 40, type: 'expense', created_at: later })
    expect(action.after[0].title).toContain('"person":"Carla"')
    expect(action.after[0].title).toContain('"desc":"Pranzo"')
    expect(action.after[0].title).toContain('"status":"completed"')
    expect(action.after[0].title).toMatch(/\[generale\]$/)
  })

  it('toggles only the status of a debt', () => {
    const [toggled] = ledger.toggleDebt(debt, 'generale').after
    expect(toggled).toEqual({ ...debt, title: debt.title.replace('completed', 'active') })
    expect(() => ledger.toggleDebt(source, 'generale')).toThrow()
  })

  it('logs a deleted debt as a debt', () => {
    expect(ledger.deleteMovement(debt).type).toBe('delete_debt')
    expect(ledger.deleteMovement(row('x', 'Spesa [busta]', 1, 'expense')).type).toBe('delete_transaction')
  })

  it('writes both halves of a transfer and keeps the date on edit', () => {
    const input = { source: 'busta', dest: 'generale', amount: 70, names }
    expect(ledger.addTransfer(input).after.map(r => [r.type, r.amount])).toEqual([['expense', 70], ['income', 70]])
    const edited = ledger.editTransfer({ sourceTx: source, destTx: dest }, input)
    expect(edited.after.map(r => [r.id, r.created_at])).toEqual([['s', at], ['t', at]])
    expect(edited.after[0].title).toBe('Spostamento Busta ➔ Generale [busta-transfer]')
  })

  it('recreates the missing half of an old transfer on edit', () => {
    const edited = ledger.editTransfer({ sourceTx: source }, { source: 'generale', dest: 'busta', amount: 50, names })
    expect(edited.before).toEqual([source])
    expect(edited.after).toHaveLength(2)
    expect(edited.after[1].id).toBeUndefined()
  })

  it('pairs transfers saved at the same instant by content, and never guesses', () => {
    const other = { ...dest, id: 'o', amount: 9 }
    expect(ledger.findTransferDestination(source, [other, dest])).toBe(dest)
    expect(ledger.findTransferDestination(source, [other])).toBe(other)
    expect(ledger.findTransferDestination(source, [other, { ...other, id: 'p' }])).toBeUndefined()
  })
})

it('places a new wallet after gaps left by deleted ones', () => {
  expect(nextPosition([])).toBe(0)
  expect(nextPosition([{ position: 0 }, { position: 4 }] as Wallet[])).toBe(5)
})

describe('inverseAction', () => {
  const saved = (id: string, title = 'Caffè [busta]') =>
    ({ id, title, amount: 5, type: 'expense', created_at: '2026-01-01T10:00:00.000Z' }) as Transaction
  const action = (type: LedgerAction['type'], before: Transaction[], after: LedgerAction['after']): LedgerAction => ({ type, label: 'x', before, after })

  it('deletes what was added', () => {
    const inverse = inverseAction(action('add_debt', [], [saved('1')]), [saved('1')])
    expect(inverse).toMatchObject({ type: 'delete_debt', before: [{ id: '1' }], after: [] })
  })
  it('adds back what was deleted, with its date and without the old id', () => {
    const inverse = inverseAction(action('delete_transaction', [saved('1')], []), [])!
    expect(inverse).toMatchObject({ type: 'add_transaction', before: [], after: [{ created_at: saved('1').created_at }] })
    expect(inverse.after[0]).not.toHaveProperty('id')
  })
  it('puts the old values back after an edit, checking against the saved ones', () => {
    const inverse = inverseAction(action('edit_transaction', [saved('1')], []), [saved('1', 'Tè [busta]')])
    expect(inverse).toMatchObject({ type: 'edit_transaction', before: [{ title: 'Tè [busta]' }], after: [{ title: 'Caffè [busta]' }] })
  })
  it('gives up on a transfer that has only one half', () => {
    expect(inverseAction(action('delete_transfer', [saved('1')], []), [])).toBeNull()
  })
})
