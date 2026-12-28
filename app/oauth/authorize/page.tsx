'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check } from 'lucide-react'
import FormError from '@/components/FormError'
import { createClient } from '@/lib/supabaseClient'

/** Everything the connector's tools can read (app/api/mcp/route.ts). Keep the two in step. */
const PERMISSIONS = [
  'Portafogli e saldi',
  'Movimenti, spostamenti e debiti',
  'Registro attività',
  'Chat e memoria dell’assistente',
]

export default function OAuthAuthorizePage() {
  return (
    <Suspense fallback={null}>
      <Consent />
    </Suspense>
  )
}

function Consent() {
  const router = useRouter()
  const params = useSearchParams()
  const [status, setStatus] = useState<'checking' | 'ready' | 'submitting' | 'error'>('checking')
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')

  const clientId = params.get('client_id') || ''
  const redirectUri = params.get('redirect_uri') || ''
  const state = params.get('state') || ''
  const codeChallenge = params.get('code_challenge') || ''
  const codeChallengeMethod = params.get('code_challenge_method') || 'S256'

  useEffect(() => {
    if (!clientId || !redirectUri || !codeChallenge) {
      setError('Richiesta di autorizzazione non valida: parametri mancanti.')
      setStatus('error')
      return
    }

    const supabase = createClient()
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        const next = `/oauth/authorize?${params.toString()}`
        router.replace(`/login?next=${encodeURIComponent(next)}`)
        return
      }
      setEmail(data.session.user.email ?? '')
      setStatus('ready')
    })
  }, [clientId, redirectUri, codeChallenge])

  async function handleDecision(allow: boolean) {
    setError('')
    setStatus('submitting')
    try {
      const supabase = createClient()
      const { data } = await supabase.auth.getSession()
      if (!data.session) {
        router.replace(`/login?next=${encodeURIComponent(`/oauth/authorize?${params.toString()}`)}`)
        return
      }

      const res = await fetch('/api/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          decision: allow ? 'allow' : 'deny',
          supabase_access_token: data.session.access_token,
        }),
      })
      const body = await res.json()
      if (res.ok && typeof body.redirect_url === 'string') {
        window.location.assign(body.redirect_url)
        return
      }
      setError(body.error_description || 'Richiesta non completata. Riprova.')
    } catch {
      setError('Richiesta non completata. Riprova.')
    }

    setStatus('ready')
  }

  let redirectHost = redirectUri
  try {
    redirectHost = new URL(redirectUri).hostname
  } catch {
    // leave as-is
  }

  const submitting = status === 'submitting'
  return (
    // Neutral on purpose: no liquid on the screen where trust is decided.
    <main className="min-h-dvh flex items-center justify-center px-6 py-10">
      <div className="card !border-outline w-full max-w-sm p-6 space-y-6">
        <header className="space-y-3">
          <p className="text-sm font-light uppercase tracking-[0.3em]">Finance</p>
          <h1 className="text-xl font-semibold leading-snug [overflow-wrap:anywhere]">
            {status === 'error' ? 'Richiesta non valida' : <>{redirectHost} chiede di leggere i tuoi dati</>}
          </h1>
        </header>

        {status === 'checking' && <p className="text-[15px] text-muted" role="status">Verifica della sessione…</p>}

        {(status === 'ready' || submitting) && (
          <ul className="rows">
            {PERMISSIONS.map(permission => (
              <li key={permission} className="flex items-center gap-3 min-h-[52px] text-[15px]">
                <Check className="w-4 h-4 text-income shrink-0" strokeWidth={2} aria-hidden="true" /> {permission}
              </li>
            ))}
          </ul>
        )}
        <FormError message={error || null} />

        {(status === 'ready' || submitting) && (
          <>
            <p className="text-[13px] text-muted">Solo lettura: non potrà modificare nulla. {email && <>Account: <span className="text-fg font-medium [overflow-wrap:anywhere]">{email}</span></>}</p>
            <div className="grid gap-1">
              <button type="button" className="pill-main" disabled={submitting} onClick={() => handleDecision(true)}>{submitting ? 'Invio…' : 'Autorizza'}</button>
              <button type="button" className="min-h-11 text-[15px] font-semibold text-muted hover:text-fg cursor-pointer disabled:opacity-40" disabled={submitting} onClick={() => handleDecision(false)}>Rifiuta</button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
