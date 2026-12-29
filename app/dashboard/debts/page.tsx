'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, HandCoins, Pencil, Plus, RotateCcw } from 'lucide-react'
import ConfirmButton from '@/components/ConfirmButton'
import FormError from '@/components/FormError'
import ListSkeleton from '@/components/ListSkeleton'
import Money from '@/components/Money'
import { Row } from '@/components/MovementRow'
import { useOperation } from '@/components/OperationContext'
import { useTransactions } from '@/components/TransactionsContext'
import { useWallets } from '@/components/WalletContext'
import { TallTank } from '@/components/WalletTank'
import { fmt, shortDay, signed } from '@/lib/format'
import { deleteMovement, toggleDebt } from '@/lib/ledger/actions'
import { getHistory } from '@/lib/ledger/client'
import { useCommit } from '@/lib/ledger/useCommit'
import { useLedgerAction } from '@/lib/ledger/useLedgerAction'
import { parseTransaction, type DebtInfo, type ParsedTransaction } from '@/lib/transactions'

type Debt = ParsedTransaction & { debtInfo: DebtInfo }

/** When each settled debt was last closed, read from the history: the debt itself does not say. */
function useSettleDates(needed: boolean): Record<string, string> {
  const [dates, setDates] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!needed) return
    let live = true
    const load = () => getHistory().then(history => {
      if (!live) return
      const found: Record<string, string> = {}
      for (const entry of history) {
        const row = entry.redo_data as { id?: string } | null
        if (entry.type === 'toggle_debt' && !entry.is_cancelled && row?.id) found[row.id] ??= entry.created_at
      }
      setDates(found)
    }, console.error) // The date is a detail: without it the debt still reads as settled.
    load()
    window.addEventListener('finance_history_change', load)
    return () => { live = false; window.removeEventListener('finance_history_change', load) }
  }, [needed])
  return dates
}

export default function DebtsPage() {
  const { nameOf, defaultWallet } = useWallets()
  const { transactions, loading } = useTransactions()
  const { busy, error, run } = useLedgerAction()
  const openOperation = useOperation()
  const commit = useCommit()
  const [openId, setOpenId] = useState<string | null>(null)

  const { credits, owed, settled } = useMemo(() => {
    const all = transactions.map(t => parseTransaction(t, defaultWallet)).filter((p): p is Debt => p.debtInfo !== null)
    const active = all.filter(d => d.debtInfo.status === 'active')
    return {
      credits: active.filter(d => d.debtInfo.type === 'to_me'),
      owed: active.filter(d => d.debtInfo.type === 'by_me'),
      settled: all.filter(d => d.debtInfo.status === 'completed'),
    }
  }, [transactions, defaultWallet])
  const settleDates = useSettleDates(settled.length > 0)

  const sum = (debts: Debt[]) => debts.reduce((s, d) => s + Number(d.transaction.amount), 0)
  const toReceive = sum(credits)
  const toPay = sum(owed)
  const full = Math.max(toReceive, toPay, 0.01)

  const list = (title: string, debts: Debt[], empty: string) => (
    <section>
      <h2 className="caps text-muted pb-2">{title}</h2>
      {debts.length === 0 ? <p className="py-4 text-[15px] text-muted">{empty}</p> : (
        <div className="rows">
          {debts.map(({ transaction: t, debtInfo, wallet }) => {
            const done = debtInfo.status === 'completed'
            const toMe = debtInfo.type === 'to_me'
            const closed = settleDates[t.id] ? `chiuso ${shortDay(settleDates[t.id])}` : 'chiuso'
            return (
              <div key={t.id}>
                <Row
                  icon={<HandCoins className={`w-4 h-4 ${done ? 'text-muted' : 'text-debt'}`} strokeWidth={1.5} />}
                  title={<span className="font-medium">{debtInfo.person}</span>}
                  badge={!done && <span className="shrink-0 rounded-full border border-dashed border-debt text-debt text-[11px] px-2 py-0.5">aperto</span>}
                  meta={`${done ? (toMe ? 'Credito · ' : 'Debito · ') : ''}${debtInfo.desc} · ${nameOf(wallet)} · ${done ? closed : shortDay(t.created_at)}`}
                  amount={<span className={done ? '' : 'text-debt'}>{fmt(Number(t.amount))}</span>}
                  done={done}
                  expanded={openId === t.id}
                  onOpen={() => setOpenId(openId === t.id ? null : t.id)}
                  onDelete={() => run(() => commit(deleteMovement(t), 'Debito eliminato'))}
                />
                {openId === t.id && (
                  <div className="flex flex-wrap gap-2 pb-3 pt-1">
                    <button type="button" className="pill" disabled={busy}
                      onClick={() => run(() => commit(toggleDebt(t, defaultWallet), done ? 'Debito riaperto' : toMe ? 'Segnato come riscosso' : 'Segnato come restituito'))}>
                      {done ? <><RotateCcw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Riapri</>
                        : <><Check className="w-4 h-4" strokeWidth={2} aria-hidden="true" /> {toMe ? 'Segna come riscosso' : 'Segna come restituito'}</>}
                    </button>
                    <button type="button" className="pill" onClick={() => openOperation({ mode: 'edit', movement: t })}>
                      <Pencil className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Modifica
                    </button>
                    <ConfirmButton disabled={busy} onConfirm={() => run(() => commit(deleteMovement(t), 'Debito eliminato'))} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="page-title">Debiti</h1>
        <button type="button" className="pill" onClick={() => openOperation({ mode: 'new', kind: 'debt' })}>
          <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Nuovo debito
        </button>
      </header>

      <div className="max-w-3xl">
        <div className="grid grid-cols-2 gap-3">
          {([['Da ricevere', toReceive], ['Da pagare', toPay]] as const).map(([label, value]) => (
            <TallTank key={label} tone="debt" share={value / full} className="min-h-[148px]" rows={[
              <h2 key="label" className="text-[13px] text-muted">{label}</h2>,
              <Money key="amount" amount={value} intWeight={600} className="block text-[clamp(14px,4.4vw,22px)] leading-tight text-debt" />,
            ]} />
          ))}
        </div>
        <p className="relative z-10 -mt-[22px] w-fit mx-auto min-h-11 px-4 rounded-full border border-outline bg-bg flex items-center gap-2 text-[13px]">
          Bilancio netto <span className="amount text-debt">{signed(toReceive - toPay)}</span>
        </p>
        <p className="mt-4 text-[13px] text-muted">Finché sono aperti contano nel saldo: il denaro prestato come uscita, quello ricevuto in prestito come entrata.</p>
      </div>

      <FormError message={error} />
      {loading ? <ListSkeleton /> : (
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-x-16">
          {list('Crediti', credits, 'Nessuno ti deve denaro.')}
          {list('Debiti', owed, 'Non devi denaro a nessuno.')}
          {settled.length > 0 && list('Chiusi', settled, '')}
        </div>
      )}
    </div>
  )
}
