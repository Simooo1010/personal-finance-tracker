'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import ConfirmButton from '@/components/ConfirmButton'
import FormError from '@/components/FormError'
import ListSkeleton from '@/components/ListSkeleton'
import { MovementRow } from '@/components/MovementRow'
import { useOperation } from '@/components/OperationContext'
import { useToast } from '@/components/ToastContext'
import { useTransactions } from '@/components/TransactionsContext'
import { NO_WALLET, useWallets } from '@/components/WalletContext'
import { shortDay, signed } from '@/lib/format'
import { deleteMovement } from '@/lib/ledger/actions'
import { saveAction } from '@/lib/ledger/client'
import { useCommit } from '@/lib/ledger/useCommit'
import { useLedgerAction } from '@/lib/ledger/useLedgerAction'
import type { Transaction } from '@/lib/supabase'
import { getTransactionEffect, parseTransaction } from '@/lib/transactions'
import { useIncrementalList } from '@/lib/useIncrementalList'

const TYPES = [['all', 'Tutte'], ['income', 'Entrate'], ['expense', 'Uscite']] as const
/** Filter value for the wallets that no longer exist. Not a possible slug. */
const ORPHANS = '?'
const dayOf = (t: Transaction) => new Date(t.created_at).toDateString()

export default function TransactionsPage() {
  const { wallets, isOrphan, defaultWallet, hasMultipleWallets } = useWallets()
  const { transactions, loading, applyRows } = useTransactions()
  const { busy, error, run } = useLedgerAction()
  const openOperation = useOperation()
  const commit = useCommit()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all')
  const [wallet, setWallet] = useState('all')
  // null when the list is not in selection mode.
  const [picked, setPicked] = useState<Set<string> | null>(null)

  const filtered = useMemo(() => transactions.filter(t => {
    if (t.title.endsWith('-transfer]')) return false
    const parsed = parseTransaction(t, defaultWallet)
    return parsed.cleanTitle.toLowerCase().includes(search.trim().toLowerCase())
      && (type === 'all' || t.type === type)
      && (wallet === 'all' || (wallet === ORPHANS ? !wallets.some(w => w.slug === parsed.wallet) : parsed.wallet === wallet))
  }), [transactions, defaultWallet, wallets, search, type, wallet])
  const hasOrphans = transactions.some(t => isOrphan(parseTransaction(t, defaultWallet).wallet))

  // From the whole filtered list, so a day split between two pages still shows its real net.
  const { net, dayNets } = useMemo(() => {
    let net = 0
    const dayNets: Record<string, number> = {}
    for (const t of filtered) {
      const effect = getTransactionEffect(t, defaultWallet)
      const delta = effect.income - effect.expense
      net += delta
      dayNets[dayOf(t)] = (dayNets[dayOf(t)] ?? 0) + delta
    }
    return { net, dayNets }
  }, [filtered, defaultWallet])

  const { visible, hasMore, sentinelRef } = useIncrementalList(filtered, `${search}|${type}|${wallet}`)
  const days: { day: string; rows: Transaction[] }[] = []
  for (const t of visible) {
    if (days.at(-1)?.day !== dayOf(t)) days.push({ day: dayOf(t), rows: [] })
    days.at(-1)!.rows.push(t)
  }

  // Only what is still in the filtered list can be deleted: never something out of sight.
  const chosen = picked ? filtered.filter(t => picked.has(t.id)) : []
  const toggle = (id: string) => setPicked(prev => {
    const next = new Set(prev)
    if (!next.delete(id)) next.add(id)
    return next
  })

  const removeChosen = async () => {
    let done = 0
    const ok = await run(async () => {
      for (const t of chosen) {
        await saveAction(deleteMovement(t))
        applyRows([t.id], [])
        done++
      }
    })
    if (ok) setPicked(null)
    if (done > 0) toast({ text: `${done === chosen.length ? '' : `${done} su ${chosen.length}: `}${done === 1 ? '1 operazione eliminata' : `${done} operazioni eliminate`}. Puoi ripristinare dal registro.` })
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Movimenti</h1>
          <p className="text-xs text-muted mt-1.5">Netto <span className={`amount ${net < 0 ? 'text-expense' : net > 0 ? 'text-income' : ''}`}>{signed(net)}</span> · senza spostamenti</p>
        </div>
        {filtered.length > 0 && (
          <button type="button" className="pill" onClick={() => setPicked(picked ? null : new Set())}>{picked ? 'Fine' : 'Seleziona'}</button>
        )}
      </header>

      <label className="field flex items-center gap-3">
        <Search className="w-4 h-4 text-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca" aria-label="Cerca nei movimenti"
          className="flex-1 min-w-0 h-12 bg-transparent outline-none" />
      </label>

      <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-6 px-6 py-0.5 lg:flex-wrap" role="group" aria-label="Filtri">
        {TYPES.map(([value, label]) => (
          <button key={value} type="button" className="pill" aria-pressed={type === value} onClick={() => setType(value)}>{label}</button>
        ))}
        {hasMultipleWallets && wallets.map(w => (
          <button key={w.slug} type="button" className="pill" aria-pressed={wallet === w.slug} onClick={() => setWallet(wallet === w.slug ? 'all' : w.slug)}>{w.name}</button>
        ))}
        {hasOrphans && <button type="button" className="pill" aria-pressed={wallet === ORPHANS} onClick={() => setWallet(wallet === ORPHANS ? 'all' : ORPHANS)}>{NO_WALLET}</button>}
      </div>

      {!picked && <FormError message={error} />}

      {loading ? <ListSkeleton rows={7} /> : filtered.length === 0 ? (
        <p className="py-14 text-center text-[15px] text-muted">{transactions.length === 0 ? 'Nessuna operazione registrata' : 'Nessun movimento trovato'}</p>
      ) : (
        <div className="space-y-4">
          {days.map(({ day, rows }) => (
            <section key={day}>
              <div className="sticky top-0 z-10 bg-bg flex items-center justify-between gap-4 py-2.5">
                <h2 className="caps text-muted">{shortDay(day)}</h2>
                <span className="amount text-muted">{signed(dayNets[day])}</span>
              </div>
              <div className="rows">
                {rows.map(t => (
                  <MovementRow key={t.id} movement={t}
                    when={new Date(t.created_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                    selected={picked ? picked.has(t.id) : undefined}
                    onOpen={() => picked ? toggle(t.id) : openOperation({ mode: 'edit', movement: t })}
                    onDelete={() => run(() => commit(deleteMovement(t), 'Operazione eliminata'))} />
                ))}
              </div>
            </section>
          ))}
          {hasMore && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
        </div>
      )}

      {picked && (
        <div className="bulk-bar fixed inset-x-0 bottom-24 lg:bottom-14 lg:left-60 z-40 px-4 flex flex-col items-center gap-2">
          <FormError message={error} />
          <div className="pill-nav flex items-center gap-3 p-1.5 pl-5">
            <span className="text-[13px]" aria-live="polite">{chosen.length === 1 ? '1 selezionata' : `${chosen.length} selezionate`}</span>
            <ConfirmButton onConfirm={removeChosen} disabled={busy || chosen.length === 0} />
          </div>
        </div>
      )}
    </div>
  )
}
