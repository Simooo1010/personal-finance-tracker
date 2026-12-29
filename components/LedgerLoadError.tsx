'use client'

import { ToastPill } from '@/components/ToastContext'
import { useTransactions } from '@/components/TransactionsContext'
import { useWallets } from '@/components/WalletContext'

/** Says that what is on screen is missing or old, instead of letting it pass for a zero balance. */
export default function LedgerLoadError() {
  const { error: transactionsError, refetch } = useTransactions()
  const { error: walletsError, refetchWallets } = useWallets()
  if (!transactionsError && !walletsError) return null
  return (
    <div role="alert" className="mb-6 flex justify-center">
      <ToastPill error action={{ label: 'Riprova', run: () => { refetch(); refetchWallets() } }}>
        Dati non aggiornati: caricamento non riuscito.
      </ToastPill>
    </div>
  )
}
