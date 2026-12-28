import { useCallback, useRef, useState } from 'react'
import { LedgerError } from './client'

/**
 * Runs one write at a time for a screen. run() resolves to true only when the
 * write succeeded, so callers close forms and clear drafts on true and keep
 * them on false, with `error` ready to show.
 */
export function useLedgerAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)

  const run = useCallback(async (write: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false
    running.current = true
    setBusy(true)
    setError(null)
    try {
      await write()
      return true
    } catch (e) {
      if (!(e instanceof LedgerError)) console.error(e)
      setError(e instanceof LedgerError ? e.message : 'Operazione non riuscita. Riprova.')
      return false
    } finally {
      running.current = false
      setBusy(false)
    }
  }, [])

  return { busy, error, setError, run }
}
