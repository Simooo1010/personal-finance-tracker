'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeftRight, HandCoins, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import FormError from '@/components/FormError'
import ListSkeleton from '@/components/ListSkeleton'
import { useOperation } from '@/components/OperationContext'
import Sheet from '@/components/Sheet'
import { ToastPill, useToast } from '@/components/ToastContext'
import { useTransactions } from '@/components/TransactionsContext'
import { useWallets } from '@/components/WalletContext'
import { shortDay } from '@/lib/format'
import { getHistory, restoreTo, type HistoryEntry } from '@/lib/ledger/client'
import { useLedgerAction } from '@/lib/ledger/useLedgerAction'
import { useIncrementalList } from '@/lib/useIncrementalList'

function iconFor(type: string) {
  if (type.includes('delete')) return Trash2
  if (type.includes('transfer')) return ArrowLeftRight
  if (type.includes('debt')) return HandCoins
  return type.includes('add') ? Plus : Pencil
}

export default function LogPage() {
  const { transactions } = useTransactions()
  const { refetchWallets } = useWallets()
  const { busy, error, setError, run } = useLedgerAction()
  const openOperation = useOperation()
  const toast = useToast()
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<{ entry: HistoryEntry; newer: number } | null>(null)

  const load = useCallback(() => getHistory()
    .then(next => { setHistory(next); setLoadFailed(false) }, e => { console.error(e); setLoadFailed(true) })
    .finally(() => setLoading(false)), [])

  useEffect(() => {
    load()
    window.addEventListener('finance_history_change', load)
    return () => window.removeEventListener('finance_history_change', load)
  }, [load])

  const { visible, hasMore, sentinelRef } = useIncrementalList(history, 'log', 40)

  // The movement an entry is about, as it is now. Editing the copy stored in the
  // history could bring back old values, and transfers have their own form.
  const editable = (entry: HistoryEntry) => {
    const [redo, undo] = [entry.redo_data, entry.undo_data].map(data => (data as { id?: string } | null)?.id)
    const found = transactions.find(t => t.id === (redo ?? undo))
    return found?.title.endsWith('-transfer]') ? undefined : found
  }

  const restore = async () => {
    if (!confirming || !await run(() => restoreTo(confirming.entry.id))) return
    // A deleted wallet may have come back.
    refetchWallets()
    setConfirming(null)
    setSelected(null)
    toast({ text: confirming.newer === 1 ? '1 azione annullata' : `${confirming.newer} azioni annullate` })
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <header>
        <h1 className="page-title">Registro attività</h1>
        <p className="text-[15px] text-muted mt-1.5">Tocca un’azione per modificarla o per tornare a quel momento.</p>
      </header>
      {loadFailed && (
        <div role="alert" className="flex justify-center">
          <ToastPill error action={{ label: 'Riprova', run: load }}>Registro non aggiornato: caricamento non riuscito.</ToastPill>
        </div>
      )}
      {loading ? <ListSkeleton rows={7} /> : history.length === 0 ? !loadFailed && (
        <p className="py-14 text-center text-[15px] text-muted">Nessuna attività registrata</p>
      ) : (
        <ol className="relative">
          <span className="absolute left-[19px] top-6 bottom-6 w-px bg-outline" aria-hidden="true" />
          {visible.map((entry, i) => {
            const Icon = iconFor(entry.type)
            const undone = entry.is_cancelled
            const open = selected === entry.id
            const newer = history.slice(0, i).filter(e => !e.is_cancelled).length
            const movement = open ? editable(entry) : undefined
            return (
              <li key={entry.id} className="relative">
                <button type="button" disabled={undone} aria-expanded={undone ? undefined : open} onClick={() => setSelected(open ? null : entry.id)}
                  className="flex items-center gap-4 w-full min-h-[60px] py-2 text-left enabled:cursor-pointer">
                  <span className={`w-10 h-10 rounded-full border bg-bg flex items-center justify-center shrink-0 ${open ? 'border-fg' : 'border-outline'} ${undone ? 'text-muted' : ''}`}>
                    <Icon className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[15px] font-light [overflow-wrap:anywhere] ${undone ? 'line-through text-muted' : ''}`}>{entry.label}</span>
                    <span className="block text-xs text-muted">
                      {shortDay(entry.created_at)}, {new Date(entry.created_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}{undone && ' · annullata'}
                    </span>
                  </span>
                </button>
                {open && (
                  <div className="flex flex-wrap gap-2 pl-14 pb-3">
                    {newer > 0 && (
                      <button type="button" className="pill" onClick={() => { setError(null); setConfirming({ entry, newer }) }}>
                        <RotateCcw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Annulla fino a qui
                      </button>
                    )}
                    {movement && (
                      <button type="button" className="pill" onClick={() => openOperation({ mode: 'edit', movement })}>
                        <Pencil className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Modifica
                      </button>
                    )}
                    {newer === 0 && !movement && <p className="text-[13px] text-muted">È l’azione più recente: non c’è nulla da annullare dopo.</p>}
                  </div>
                )}
              </li>
            )
          })}
          {hasMore && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
        </ol>
      )}

      <Sheet open={confirming !== null} onClose={() => setConfirming(null)} title="Annulla fino a qui">
        {confirming && (
          <div className="space-y-5">
            <p className="text-[15px]">
              {confirming.newer === 1 ? 'L’azione più recente verrà annullata' : `Le ${confirming.newer} azioni più recenti verranno annullate`}. Tornerai a subito dopo: <span className="font-medium">{confirming.entry.label}</span>
            </p>
            <FormError message={error} />
            <div className="flex gap-2">
              <button type="button" className="pill !min-h-[52px]" onClick={() => setConfirming(null)}>Lascia così</button>
              <button type="button" className="pill-main flex-1" disabled={busy} onClick={restore}>{busy ? 'Ripristino…' : 'Annulla azioni'}</button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
