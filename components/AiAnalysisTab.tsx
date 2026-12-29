'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import FormError from '@/components/FormError'
import ListSkeleton from '@/components/ListSkeleton'
import { Markdown } from '@/components/Markdown'
import { shortDay } from '@/lib/format'

type Analysis = { analysis_text: string; last_generation_time: string }

/** Resolves to the report, or throws an error whose message can be shown. */
async function loadAnalysis(forceRefresh: boolean): Promise<Analysis> {
  const res = await fetch('/api/ai/analysis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forceRefresh }),
  }).catch(() => { throw new Error('Errore di rete o server non raggiungibile') })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.error) throw new Error(json.message || json.error || 'Errore di connessione')
  if (!json.enabled) throw new Error('Funzionalità AI non abilitata')
  return json
}

export function AiAnalysisTab({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<Analysis | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback((forceRefresh: boolean) => loadAnalysis(forceRefresh)
    .then(next => { setData(next); setError(null) }, (e: Error) => setError(e.message))
    .finally(() => setBusy(false)), [])

  useEffect(() => { load(false) }, [load])

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" className="circle" onClick={onBack} aria-label="Torna ai grafici"><ArrowLeft className="w-5 h-5" strokeWidth={1.5} /></button>
          <h1 className="page-title max-[380px]:!text-2xl">Analisi AI</h1>
        </div>
        <button type="button" className="pill" disabled={busy} onClick={() => { setBusy(true); load(true) }}>
          <RefreshCw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> {busy && data ? 'In corso…' : 'Rigenera'}
        </button>
      </header>
      <FormError message={error} />
      {data ? (
        <>
          <p className="w-fit min-h-9 px-4 rounded-full border border-outline flex items-center text-[13px] text-muted">
            Report settimanale · {shortDay(data.last_generation_time)}
          </p>
          <Markdown>{data.analysis_text}</Markdown>
        </>
      ) : busy && <ListSkeleton rows={6} />}
    </div>
  )
}
