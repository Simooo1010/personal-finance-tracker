'use client'

import { useState } from 'react'
import Link from 'next/link'
import AuthScreen, { AuthFields } from '@/components/AuthScreen'
import FormError from '@/components/FormError'
import { createClient } from '@/lib/supabaseClient'
import { ensureDefaultWallet } from '@/lib/wallets'

export default function RegisterPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (password.length < 6) {
      setError('La password deve contenere almeno 6 caratteri')
      return
    }
    setError(null)
    setLoading(true)

    const { data, error } = await createClient().auth.signUp({ email, password })
    if (error || !data.user) {
      setError(error?.message === 'User already registered' ? 'Utente già registrato' : error?.message ?? 'Registrazione non riuscita. Riprova.')
      setLoading(false)
      return
    }
    // Without a session (email still to confirm) the first sign-in creates the wallet.
    if (data.session) await ensureDefaultWallet(data.user.id).catch(console.error)
    setDone(true)
  }

  if (done) {
    return (
      <AuthScreen title="Controlla la tua email">
        <p className="text-[15px] text-muted">Ti abbiamo inviato un’email di conferma. Apri il link al suo interno per attivare il conto.</p>
        <Link href="/login" className="pill-main w-full !min-h-14">Vai all’accesso</Link>
      </AuthScreen>
    )
  }

  return (
    <AuthScreen title="Crea il tuo conto">
      <form onSubmit={handleRegister} className="space-y-3">
        <AuthFields newPassword email={email} password={password} onEmail={setEmail} onPassword={setPassword} />
        <FormError message={error} />
        <button type="submit" disabled={loading} className="pill-main w-full !min-h-14">{loading ? 'Registrazione…' : 'Registrati'}</button>
      </form>
      <p className="text-center text-[15px] text-muted">
        Hai già un account? <Link href="/login" className="text-fg font-semibold underline underline-offset-4">Accedi</Link>
      </p>
    </AuthScreen>
  )
}
