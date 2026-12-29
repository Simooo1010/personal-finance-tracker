import { useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabaseClient'

export function useSignOut() {
  const router = useRouter()
  return useCallback(async () => {
    await createClient().auth.signOut()
    router.push('/login')
    router.refresh()
  }, [router])
}
