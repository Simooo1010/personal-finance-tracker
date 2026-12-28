'use client'

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import { createClient, getLocalUser } from '@/lib/supabaseClient'
import { fetchAllPages } from '@/lib/fetchAllPages'
import { Transaction } from '@/lib/supabase'

interface TransactionsContextType {
  transactions: Transaction[]
  loading: boolean
  /** The last load failed: `transactions` is what was loaded before, or empty. */
  error: boolean
  refetch: () => Promise<void>
  /** Shows a saved change without a reload: takes `removed` out and puts `saved` in. */
  applyRows: (removed: string[], saved: Transaction[]) => void
}

const TransactionsContext = createContext<TransactionsContextType>({
  transactions: [],
  loading: true,
  error: false,
  refetch: async () => {},
  applyRows: () => {},
})

export function TransactionsProvider({ children }: { children: ReactNode }) {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const fetchTransactions = useCallback(async () => {
    const supabase = createClient()
    const user = await getLocalUser(supabase)
    if (!user) { setLoading(false); return }
    try {
      setTransactions(await fetchAllPages<Transaction>(
        (from, to) =>
          supabase
            .from('transactions')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to),
        'Errore nel caricamento delle transazioni'
      ))
      setError(false)
    } catch (e) {
      console.error(e)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {

    fetchTransactions()
    window.addEventListener('finance_db_changed', fetchTransactions)
    return () => window.removeEventListener('finance_db_changed', fetchTransactions)
  }, [fetchTransactions])

  const applyRows = useCallback((removed: string[], saved: Transaction[]) => {
    const replaced = new Set([...removed, ...saved.map(t => t.id)])
    setTransactions(prev => [...saved, ...prev.filter(t => !replaced.has(t.id))]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()))
  }, [])

  return (
    <TransactionsContext.Provider value={{
      transactions,
      loading,
      error,
      refetch: fetchTransactions,
      applyRows,
    }}>
      {children}
    </TransactionsContext.Provider>
  )
}

export function useTransactions() {
  return useContext(TransactionsContext)
}
