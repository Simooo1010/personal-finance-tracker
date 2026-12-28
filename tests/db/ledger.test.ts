import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Transaction } from '../../lib/supabase'
import { parseTransaction } from '../../lib/transactions'

// Runs against the disposable sandbox only: npm run sandbox && npm run test:db
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ''
if (new URL(url || 'http://unset').hostname !== '127.0.0.1') throw new Error('Database tests only run against the local sandbox.')

type Row = { id: string; title: string; amount: number; type: string; created_at: string }
type User = { id: string; db: SupabaseClient; wallets: Record<string, string> }

const newClient = () => createClient(url, anonKey, { auth: { persistSession: false } })
const at = '2026-03-01T10:00:00+00:00'
const movement = (title: string, amount = 10, type = 'expense') => ({ title, amount, type, created_at: at })
const transfer = (from: string, to: string, amount = 25) => [
  movement(`Spostamento [${from}-transfer]`, amount, 'expense'),
  movement(`Spostamento [${to}-transfer]`, amount, 'income'),
]

async function newUser(): Promise<User> {
  const db = newClient()
  const { data, error } = await db.auth.signUp({ email: `${randomUUID()}@sandbox.test`, password: 'sandbox-password' })
  if (error) throw error
  const id = data.user!.id
  const wallets = await db.from('wallets')
    .insert(['generale', 'busta'].map((slug, position) => ({ user_id: id, slug, name: slug, position })))
    .select('id, slug').throwOnError()
  return { id, db, wallets: Object.fromEntries(wallets.data!.map(w => [w.slug, w.id])) }
}

const write = (user: User, type: string, before: unknown[], after: unknown[], requestId = randomUUID()) =>
  user.db.rpc('ledger_write', { p_request_id: requestId, p_type: type, p_label: type, p_before: before, p_after: after })
async function save(user: User, type: string, before: unknown[], after: unknown[], requestId = randomUUID()): Promise<Row[]> {
  return (await write(user, type, before, after, requestId).throwOnError()).data
}
const rows = async (user: User): Promise<Row[]> =>
  (await user.db.from('transactions').select('id, title, amount, type, created_at').order('title').throwOnError()).data!
const logs = async (user: User) =>
  (await user.db.from('action_logs').select('*').order('created_at').throwOnError()).data!
const restoreTo = (user: User, id: string) => user.db.rpc('ledger_restore_to', { p_action_id: id })
const deleteWallet = (user: User, id: string, requestId = randomUUID()) =>
  user.db.rpc('ledger_delete_wallet', { p_request_id: requestId, p_wallet_id: id })

let anna: User
let bruno: User
beforeAll(async () => { bruno = await newUser() })
beforeEach(async () => { anna = await newUser() })

describe('ledger_write', () => {
  it('adds, edits and deletes a movement with one history entry each', async () => {
    const [added] = await save(anna, 'add_transaction', [], [movement('Spesa [generale]')])
    const [edited] = await save(anna, 'edit_transaction', [added], [{ ...added, amount: 12 }])
    expect(edited).toMatchObject({ id: added.id, amount: 12 })
    expect(await save(anna, 'delete_transaction', [edited], [])).toEqual([])
    expect(await rows(anna)).toEqual([])
    expect((await logs(anna)).map(l => l.type)).toEqual(['add_transaction', 'edit_transaction', 'delete_transaction'])
  })

  it('answers a repeated request with the first result', async () => {
    const id = randomUUID()
    const first = await save(anna, 'add_transfer', [], transfer('generale', 'busta'), id)
    const again = await save(anna, 'add_transfer', [], transfer('generale', 'busta'), id)
    expect(again.map(r => r.id)).toEqual(first.map(r => r.id))
    expect(await rows(anna)).toHaveLength(2)
    expect(await logs(anna)).toHaveLength(1)
  })

  it('saves two simultaneous copies of one request once', async () => {
    const id = randomUUID()
    const results = await Promise.all([1, 2, 3].map(() => write(anna, 'add_transaction', [], [movement('Spesa [generale]')], id)))
    expect(results.map(r => r.error)).toEqual([null, null, null])
    expect(await rows(anna)).toHaveLength(1)
  })

  it('refuses stale rows and leaves nothing behind', async () => {
    const [added] = await save(anna, 'add_transaction', [], [movement('Spesa [generale]')])
    await save(anna, 'edit_transaction', [added], [{ ...added, amount: 12 }])
    for (const [type, after] of [['edit_transaction', [{ ...added, amount: 99 }]], ['delete_transaction', []]] as const) {
      const { error, status } = await write(anna, type, [added], [...after])
      expect([error?.code, status]).toEqual(['PT409', 409])
    }
    expect((await rows(anna))[0].amount).toBe(12)
    expect(await logs(anna)).toHaveLength(2)
  })

  it.each([
    ['one half only', transfer('generale', 'busta').slice(0, 1)],
    ['different amounts', [transfer('generale', 'busta', 1)[0], transfer('generale', 'busta', 2)[1]]],
    ['same wallet', transfer('busta', 'busta')],
    ['no wallet tag', [movement('a'), movement('b', 10, 'income')]],
    ['both expenses', [transfer('generale', 'busta')[0], transfer('busta', 'generale')[0]]],
    ['invalid second half', transfer('generale', 'busta', -5)],
  ])('refuses a transfer with %s and saves nothing', async (_, after) => {
    expect((await write(anna, 'add_transfer', [], after)).error?.code).toBe('PT400')
    expect(await rows(anna)).toEqual([])
    expect(await logs(anna)).toEqual([])
  })

  it.each([
    ['zero amount', 'add_transaction', movement('x', 0)],
    ['NaN amount', 'add_transaction', { ...movement('x'), amount: 'NaN' }],
    ['empty title', 'add_transaction', movement('  ')],
    ['unknown type', 'add_transaction', movement('x', 1, 'gift')],
    ['its own id', 'add_transaction', { ...movement('x'), id: randomUUID() }],
    ['unknown action', 'drop_everything', movement('x')],
  ])('refuses a movement with %s', async (_, type, row) => {
    expect((await write(anna, type, [], [row])).error?.code).toBe('PT400')
    expect(await rows(anna)).toEqual([])
  })
})

describe('ledger_delete_wallet', () => {
  it('removes the wallet with its movements, keeps the others, and can be undone', async () => {
    const [kept] = await save(anna, 'add_transaction', [], [movement('Senza etichetta')])
    await save(anna, 'add_transaction', [], [movement('Nella busta [busta]')])
    await save(anna, 'add_transfer', [], transfer('generale', 'busta'))
    const before = await rows(anna)
    const lastEntry = (await logs(anna)).at(-1)!.id

    const id = randomUUID()
    expect((await deleteWallet(anna, anna.wallets.busta, id)).data).toBe(2)
    expect((await deleteWallet(anna, anna.wallets.busta, id)).data).toBe(2)
    expect((await rows(anna)).map(r => r.title)).toEqual([kept.title, 'Spostamento [generale-transfer]'])

    expect((await restoreTo(anna, lastEntry)).data).toBe(1)
    expect(await rows(anna)).toEqual(before)
    const { data } = await anna.db.from('wallets').select('id').order('position')
    expect(data!.map(w => w.id)).toEqual([anna.wallets.generale, anna.wallets.busta])
  })

  it('counts untagged movements as the default wallet', async () => {
    await save(anna, 'add_transaction', [], [movement('Senza etichetta')])
    expect((await deleteWallet(anna, anna.wallets.generale)).data).toBe(1)
  })

  it('reads wallet tags exactly as the app does', async () => {
    const titles = ['a [busta]', 'b [busta-transfer]', 'c [busta-transfer-transfer]', 'd [-transfer]', 'e [busta] coda', 'f [bu sta]', 'g[busta]', '[DEBT:{"desc":"[busta]"}]']
    for (const title of titles) await save(anna, 'add_transaction', [], [movement(title)])
    const expected = (await rows(anna)).filter(r => parseTransaction(r as Transaction, 'generale').wallet !== 'busta')
    await deleteWallet(anna, anna.wallets.busta).throwOnError()
    expect(await rows(anna)).toEqual(expected)
  })

  it('never deletes the last wallet, even with two requests at once', async () => {
    const results = await Promise.all([deleteWallet(anna, anna.wallets.busta), deleteWallet(anna, anna.wallets.generale)])
    expect(results.map(r => r.error?.code).sort()).toEqual(['PT400', undefined])
    expect((await anna.db.from('wallets').select('id')).data).toHaveLength(1)
  })
})

describe('ledger_restore_to', () => {
  it('undoes every newer action, once', async () => {
    const [first] = await save(anna, 'add_transaction', [], [movement('A [generale]')])
    const target = (await logs(anna))[0].id
    const pair = await save(anna, 'add_transfer', [], transfer('generale', 'busta'))
    const moved = await save(anna, 'edit_transfer', pair, transfer('busta', 'generale', 40).map((r, i) => ({ ...r, id: pair[i].id })))
    await save(anna, 'delete_transfer', moved, [])
    await save(anna, 'edit_transaction', [first], [{ ...first, amount: 77 }])

    const results = await Promise.all([restoreTo(anna, target), restoreTo(anna, target)])
    expect(results.map(r => r.data).sort()).toEqual([0, 4])
    expect(await rows(anna)).toMatchObject([{ id: first.id, amount: 10 }])
    expect((await logs(anna)).map(l => l.is_cancelled)).toEqual([false, true, true, true, true])
  })

  it('removes the half that an edit had recreated', async () => {
    const [half] = await save(anna, 'add_transaction', [], [transfer('generale', 'busta')[0]])
    const target = (await logs(anna))[0].id
    await save(anna, 'edit_transfer', [half], transfer('generale', 'busta', 30).map((r, i) => (i ? r : { ...r, id: half.id })))
    await restoreTo(anna, target).throwOnError()
    expect(await rows(anna)).toMatchObject([{ id: half.id, amount: 25 }])
  })

  it('understands entries written by older versions of the app', async () => {
    const legacy = (type: string, minute: number, undo_data: unknown) =>
      ({ user_id: anna.id, type, label: type, undo_data, redo_data: {}, is_cancelled: false, created_at: `2026-02-01T10:0${minute}:00Z` })
    const lost = { id: randomUUID(), user_id: anna.id, ...movement('Persa [generale]') }
    const { data } = await anna.db.from('action_logs').insert([
      legacy('add_transaction', 0, { id: randomUUID() }),
      legacy('redeem_debt', 1, lost),
      legacy('add_transfer', 2, { sourceId: randomUUID(), destId: null }),
    ]).select('id').throwOnError()
    expect((await restoreTo(anna, data![0].id)).data).toBe(2)
    expect((await rows(anna)).map(r => r.id)).toEqual([lost.id])
  })

  it('changes nothing when one entry cannot be undone', async () => {
    const [first] = await save(anna, 'add_transaction', [], [movement('A [generale]')])
    const target = (await logs(anna))[0].id
    await anna.db.from('action_logs').insert({ user_id: anna.id, type: 'mystery', label: 'x', is_cancelled: false }).throwOnError()
    await save(anna, 'edit_transaction', [first], [{ ...first, amount: 77 }])
    expect((await restoreTo(anna, target)).error?.code).toBe('PT400')
    expect((await rows(anna))[0].amount).toBe(77)
  })
})

describe('ownership', () => {
  it('keeps each user out of the other one’s ledger', async () => {
    const [mine] = await save(anna, 'add_transaction', [], [movement('Privata [generale]')])
    const [entry] = await logs(anna)
    expect(await rows(bruno)).toEqual([])
    expect((await write(bruno, 'edit_transaction', [mine], [{ ...mine, amount: 1 }])).error?.code).toBe('PT409')
    expect((await write(bruno, 'delete_transaction', [mine], [])).error?.code).toBe('PT409')
    expect((await write(bruno, 'add_transaction', [], [movement('x')], entry.id)).error?.code).toBe('PT409')
    expect((await restoreTo(bruno, entry.id)).error?.code).toBe('PT404')
    expect((await deleteWallet(bruno, anna.wallets.busta)).error?.code).toBe('PT404')
    expect((await bruno.db.from('transactions').insert({ ...movement('x'), user_id: anna.id })).error?.code).toBe('42501')
    expect(await rows(anna)).toHaveLength(1)
  })

  it('cannot overwrite another user’s row through a forged history entry', async () => {
    const [mine] = await save(anna, 'add_transaction', [], [movement('Privata [generale]')])
    const { data } = await bruno.db.from('action_logs').insert([
      { user_id: bruno.id, type: 'add_transaction', label: 'x', undo_data: { id: randomUUID() }, is_cancelled: false, created_at: '2026-01-01T00:00:00Z' },
      { user_id: bruno.id, type: 'edit_transaction', label: 'x', undo_data: { ...mine, amount: 1 }, is_cancelled: false, created_at: '2026-01-02T00:00:00Z' },
    ]).select('id').throwOnError()
    expect((await restoreTo(bruno, data![0].id)).error?.code).toBe('42501')
    expect((await rows(anna))[0].amount).toBe(10)
  })

  it('gives signed-out visitors no access', async () => {
    const visitor = newClient()
    for (const table of ['transactions', 'wallets', 'action_logs', 'chat_messages', 'oauth_tokens']) {
      expect((await visitor.from(table).select('*')).error?.code, table).toBe('42501')
    }
    expect((await visitor.rpc('ledger_restore_to', { p_action_id: randomUUID() })).error?.code).toBe('42501')
  })

  it('keeps signed-in users away from OAuth tables and the retired AI write functions', async () => {
    expect((await anna.db.from('oauth_tokens').select('*')).error?.code).toBe('42501')
    expect((await anna.db.rpc('execute_ai_write_once', { p_request_id: randomUUID(), p_command: {} })).error?.code).toBe('42501')
  })
})
