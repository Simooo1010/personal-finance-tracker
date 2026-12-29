import { useCallback } from 'react'
import { useToast } from '@/components/ToastContext'
import { useTransactions } from '@/components/TransactionsContext'
import { getTransactionEffect } from '@/lib/transactions'
import { inverseAction, type LedgerAction } from './actions'
import { LedgerError, saveAction } from './client'

/** Tells the liquid on Home that money came in or went out. */
export const SPLASH_EVENT = 'livello_splash'

/**
 * Saves an action, shows its rows in every open screen and offers to undo it.
 * Throws like saveAction() when nothing was saved, so call it inside useLedgerAction().run().
 */
export function useCommit() {
  const toast = useToast()
  const { applyRows } = useTransactions()

  return useCallback(async (action: LedgerAction, message: string) => {
    const save = async (next: LedgerAction) => {
      const saved = await saveAction(next)
      applyRows(next.before.map(t => t.id), saved)
      return saved
    }

    const saved = await save(action)
    if (action.type.startsWith('add_') && !action.type.endsWith('_transfer')) {
      const incoming = getTransactionEffect(saved[0]).income > 0
      window.dispatchEvent(new CustomEvent(SPLASH_EVENT, { detail: incoming ? 'in' : 'out' }))
    }

    const inverse = inverseAction(action, saved)
    const undo = async () => {
      try {
        await save(inverse!)
        toast({ text: 'Operazione annullata' })
      } catch (e) {
        toast({ text: e instanceof LedgerError ? e.message : 'Annullamento non riuscito.', error: true })
      }
    }
    toast({ text: message, action: inverse ? { label: 'Annulla', run: undo } : undefined })
    return saved
  }, [applyRows, toast])
}
