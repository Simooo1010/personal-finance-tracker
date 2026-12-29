'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import AuthScreen, { AuthFields } from '@/components/AuthScreen'
import FormError from '@/components/FormError'
import { createClient } from '@/lib/supabaseClient'
import { ensureDefaultWallet } from '@/lib/wallets'

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const router = useRouter()
  const next = useSearchParams().get('next')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [entering, setEntering] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setError(null)
    setLoading(true)

    const { data, error } = await createClient().auth.signInWithPassword({ email, password })
    if (error) {
      setError(error.message === 'Invalid login credentials' ? 'Email o password non corretti' : error.message)
      setLoading(false)
      return
    }

    // Never blocks the sign-in: the next one tries again.
    if (data.user) await ensureDefaultWallet(data.user.id).catch(console.error)

    // The level rises to the top on the way into Home.
    setEntering(true)
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise(done => setTimeout(done, 600))
    // Only paths of this app: "//host" would leave it.
    router.push(next && /^\/(?![/\\])/.test(next) ? next : '/dashboard')
    router.refresh()
  }

  return (
    <AuthScreen title="Bentornato" full={entering}>
      <form onSubmit={handleLogin} className="space-y-3">
        <AuthFields email={email} password={password} onEmail={setEmail} onPassword={setPassword} />
        <FormError message={error} />
        <button type="submit" disabled={loading} className="pill-main w-full !min-h-14">{loading ? 'Accesso…' : 'Accedi'}</button>
      </form>
      <p className="text-center text-[15px] text-muted">
        Non hai un account? <Link href="/register" className="text-fg font-semibold underline underline-offset-4">Registrati</Link>
      </p>
    </AuthScreen>
  )
}
