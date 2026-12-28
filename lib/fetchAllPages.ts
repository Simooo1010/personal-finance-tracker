// PostgREST caps every response (max-rows, 1000 on Supabase), so a plain
// select silently drops rows past the cap. Page with .range() over a
// deterministic order until a short page.
const PAGE_SIZE = 1000
const MAX_PAGES = 200

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PageResult<T>,
  errorPrefix: string
): Promise<T[]> {
  const all: T[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(`${errorPrefix}: ${error.message}`)
    const rows = data ?? []
    all.push(...rows)
    if (rows.length < PAGE_SIZE) return all
  }
  // Never return a silently partial dataset: totals/balances would be wrong.
  throw new Error(`${errorPrefix}: troppe righe (oltre ${MAX_PAGES * PAGE_SIZE})`)
}
