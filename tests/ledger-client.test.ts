import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabaseClient', () => ({ createClient: () => ({ rpc }), getLocalUser: vi.fn() }))

import { addMovement } from '../lib/ledger/actions'
import { saveAction } from '../lib/ledger/client'

const action = (title: string) =>
  addMovement({ title, amount: 1, type: 'expense', wallet: 'generale', created_at: '2026-01-01T10:00:00Z' })
const requestId = (call: number) => rpc.mock.calls[call][1].p_request_id

beforeEach(() => {
  rpc.mockReset()
  vi.stubGlobal('window', new EventTarget())
})

describe('ledger client', () => {
  it('sends a double tap once', async () => {
    rpc.mockResolvedValue({ data: [{ id: '1' }], error: null, status: 200 })
    const results = await Promise.all([saveAction(action('a')), saveAction(action('a'))])
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(results[0]).toEqual(results[1])
  })

  it('reuses the request id after a lost answer, then starts fresh', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' }, status: 0 })
    rpc.mockResolvedValue({ data: [], error: null, status: 200 })
    await expect(saveAction(action('b'))).rejects.toMatchObject({ code: 'NO_ANSWER' })
    await saveAction(action('b'))
    await saveAction(action('b'))
    expect(requestId(1)).toBe(requestId(0))
    expect(requestId(2)).not.toBe(requestId(0))
  })

  it('uses a new request id after a definite refusal, with a readable message', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'PT409', message: 'x' }, status: 409 })
    rpc.mockResolvedValue({ data: [], error: null, status: 200 })
    await expect(saveAction(action('c'))).rejects.toThrow('I dati sono cambiati')
    await saveAction(action('c'))
    expect(requestId(1)).not.toBe(requestId(0))
  })
})
