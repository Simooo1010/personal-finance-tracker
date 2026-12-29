'use client'

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import { createClient, getLocalUser } from '@/lib/supabaseClient'
import { type Wallet, getUserWallets } from '@/lib/wallets'

interface WalletContextType {
  wallets: Wallet[]
  walletMap: Record<string, string> // slug -> display name
  /** Name to show for any slug, also one whose wallet no longer exists. */
  nameOf: (slug: string) => string
  /** The slug is of a wallet that no longer exists. False until the wallets are loaded. */
  isOrphan: (slug: string) => boolean
  walletSlugs: string[]
  defaultWallet: string
  hasMultipleWallets: boolean
  loading: boolean
  /** The last load failed: until a retry works, new movements could land in the wrong wallet. */
  error: boolean
  refetchWallets: () => Promise<void>
}

/** Movements whose wallet no longer exists: they still count in the total, so they must be visible. */
export const NO_WALLET = 'Senza portafoglio'

const WalletContext = createContext<WalletContextType>({
  wallets: [],
  walletMap: {},
  nameOf: slug => slug,
  isOrphan: () => false,
  walletSlugs: [],
  defaultWallet: 'generale',
  hasMultipleWallets: false,
  loading: true,
  error: false,
  refetchWallets: async () => {},
})

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    getLocalUser(supabase).then((user) => {
      if (user) setUserId(user.id)
      else setLoading(false)
    })
  }, [])

  const fetchWallets = useCallback(async () => {
    if (!userId) return
    try {
      setWallets(await getUserWallets(userId))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
     
    if (userId) fetchWallets()
  }, [userId, fetchWallets])

  const walletMap: Record<string, string> = {}
  wallets.forEach(w => { walletMap[w.slug] = w.name })

  const walletSlugs = wallets.map(w => w.slug)
  const isOrphan = (slug: string) => wallets.length > 0 && !(slug in walletMap)
  const nameOf = (slug: string) => walletMap[slug] ?? (isOrphan(slug) ? NO_WALLET : slug)
  const defaultWallet = wallets.length > 0 ? wallets[0].slug : 'generale'
  const hasMultipleWallets = wallets.length > 1

  return (
    <WalletContext.Provider value={{
      wallets,
      walletMap,
      nameOf,
      isOrphan,
      walletSlugs,
      defaultWallet,
      hasMultipleWallets,
      loading,
      error,
      refetchWallets: fetchWallets,
    }}>
      {children}
    </WalletContext.Provider>
  )
}

export function useWallets() {
  return useContext(WalletContext)
}
