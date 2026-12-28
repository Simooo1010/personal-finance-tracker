/** Italian money text without the euro sign: 1.234,50 */
export const fmt = (n: number) =>
  n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Money with an explicit direction, never colour alone: +12,00 or −12,00 */
export const signed = (n: number) => `${n < 0 ? '−' : '+'}${fmt(Math.abs(n))}`

/** oggi, ieri, or 9 nov (with the year when it is not the current one) */
export function shortDay(date: string | Date, now = new Date()): string {
  const d = new Date(date)
  if (d.toDateString() === now.toDateString()) return 'oggi'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return 'ieri'
  return d.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}

/** Local date and time for a datetime-local input. */
export function toInputDate(date: string | Date = new Date()): string {
  const d = new Date(date)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
