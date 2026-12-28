import { describe, expect, it } from 'vitest'
import { fetchAllPages } from '../lib/fetchAllPages'

const all = Array.from({ length: 2500 }, (_, id) => ({ id }))
const page = (from: number, to: number) => Promise.resolve({ data: all.slice(from, to + 1), error: null })

describe('fetchAllPages', () => {
  it('returns every row above the server page size', async () => {
    expect(await fetchAllPages(page, 'x')).toEqual(all)
  })

  it('throws instead of returning a partial list', async () => {
    const failing = (from: number, to: number) =>
      from === 0 ? page(from, to) : Promise.resolve({ data: null, error: { message: 'down' } })
    await expect(fetchAllPages(failing as typeof page, 'Errore')).rejects.toThrow()
  })
})
