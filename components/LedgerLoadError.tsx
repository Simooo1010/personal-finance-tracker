'use client'

import { useTransactions } from '@/components/TransactionsContext'
import { useWallets } from '@/components/WalletContext'

/** Says that what is on screen is missing or old, instead of letting it pass for a zero balance. */
export default function LedgerLoadError() {
  const { error: transactionsError, refetch } = useTransactions()
  const { error: walletsError, refetchWallets } = useWallets()
  if (!transactionsError && !walletsError) return null
  return (
    <div role="alert" className="mb-6 flex items-center justify-between gap-4 rounded-3xl bg-expense/10 px-5 py-3 text-xs text-expense">
      <span>Dati non aggiornati: caricamento non riuscito.</span>
      <button
        onClick={() => { refetch(); refetchWallets() }}
        className="shrink-0 rounded-full bg-expense px-4 py-2 font-medium text-bg t cursor-pointer"
      >
        Riprova
      </button>
    </div>
  )
}
