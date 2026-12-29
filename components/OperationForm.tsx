'use client'

import { useState } from 'react'
import { ArrowRight, Calendar } from 'lucide-react'
import ConfirmButton from '@/components/ConfirmButton'
import FormError from '@/components/FormError'
import Keypad from '@/components/Keypad'
import Money from '@/components/Money'
import { useTransactions } from '@/components/TransactionsContext'
import { useWallets } from '@/components/WalletContext'
import { LiquidTank, MiniTank, largestBalance } from '@/components/WalletTank'
import { formulaAmount, isCalculation, toFormula } from '@/lib/calc'
import { fmt, toInputDate } from '@/lib/format'
import {
  addDebt, addMovement, addTransfer, deleteMovement, deleteTransfer, editDebt, editMovement, editTransfer,
  type LedgerAction, type TransferPair,
} from '@/lib/ledger/actions'
import { useCommit } from '@/lib/ledger/useCommit'
import { useLedgerAction } from '@/lib/ledger/useLedgerAction'
import type { Transaction } from '@/lib/supabase'
import { getTransactionEffect, getWalletBalances, parseTransaction, type DebtInfo } from '@/lib/transactions'

type Kind = 'income' | 'expense' | 'debt' | 'transfer'

export type OperationRequest =
  | { mode: 'new'; kind: Kind; wallet?: string; dest?: string }
  | { mode: 'edit'; movement: Transaction }
  | { mode: 'edit-transfer'; pair: TransferPair }

const KINDS: [Kind, string][] = [['income', 'Entrata'], ['expense', 'Uscita'], ['debt', 'Debito'], ['transfer', 'Trasferimento']]
const DONE: Record<Kind, string> = {
  income: 'Entrata salvata', expense: 'Uscita salvata', debt: 'Debito salvato', transfer: 'Spostamento eseguito',
}

function initialValues(request: OperationRequest, defaultWallet: string, slugs: string[]) {
  const other = (slug: string) => slugs.find(s => s !== slug) ?? ''
  const blank = {
    formula: '', title: '', person: '', debtType: 'to_me' as DebtInfo['type'],
    wallet: defaultWallet, dest: other(defaultWallet), date: toInputDate(),
  }
  if (request.mode === 'new') {
    const wallet = request.wallet ?? defaultWallet
    return { ...blank, kind: request.kind, wallet, dest: request.dest ?? other(wallet) }
  }
  const row = request.mode === 'edit' ? request.movement : request.pair.sourceTx
  const parsed = parseTransaction(row, defaultWallet)
  const common = { ...blank, formula: toFormula(Number(row.amount)), wallet: parsed.wallet, date: toInputDate(row.created_at) }
  if (request.mode === 'edit-transfer') {
    const { destTx } = request.pair
    return { ...common, kind: 'transfer' as Kind, dest: destTx ? parseTransaction(destTx, defaultWallet).wallet : other(parsed.wallet) }
  }
  return parsed.debtInfo
    ? { ...common, kind: 'debt' as Kind, title: parsed.debtInfo.desc, person: parsed.debtInfo.person, debtType: parsed.debtInfo.type }
    : { ...common, kind: row.type as Kind, title: parsed.cleanTitle }
}

export default function OperationForm({ request, onDone }: { request: OperationRequest; onDone: () => void }) {
  const { wallets, walletMap, nameOf, walletSlugs, defaultWallet, hasMultipleWallets, loading, error: walletsError } = useWallets()
  const { transactions } = useTransactions()
  const { busy, error, setError, run } = useLedgerAction()
  const commit = useCommit()
  const [values, setValues] = useState(() => initialValues(request, defaultWallet, walletSlugs))
  const [typing, setTyping] = useState(request.mode === 'new')
  const { kind, formula, title, person, debtType, wallet, dest, date } = values
  const set = (patch: Partial<typeof values>) => {
    setError(null)
    setValues(v => ({ ...v, ...patch }))
  }

  const amount = formulaAmount(formula)
  const isTransfer = kind === 'transfer'

  // Balances as they would be without the operation being edited.
  const balances = getWalletBalances(transactions, walletSlugs, defaultWallet)
  const original = request.mode === 'edit' ? [request.movement]
    : request.mode === 'edit-transfer' ? [request.pair.sourceTx, ...(request.pair.destTx ? [request.pair.destTx] : [])] : []
  for (const row of original) {
    const effect = getTransactionEffect(row, defaultWallet)
    balances[parseTransaction(row, defaultWallet).wallet] -= effect.income - effect.expense
  }
  const largest = largestBalance(balances, walletSlugs)

  const complete = amount !== null && date !== ''
    && (isTransfer ? wallet !== '' && dest !== '' && wallet !== dest : kind === 'debt' ? person.trim() !== '' : title.trim() !== '')

  const build = (value: number): LedgerAction => {
    const created_at = new Date(date).toISOString()
    if (isTransfer) {
      const input = { source: wallet, dest, amount: value, names: walletMap, created_at }
      return request.mode === 'edit-transfer' ? editTransfer(request.pair, input) : addTransfer(input)
    }
    if (kind === 'debt') {
      const input = { debtType, person: person.trim(), desc: title.trim() || 'Debito', amount: value, wallet, created_at }
      return request.mode === 'edit' ? editDebt(request.movement, input) : addDebt(input)
    }
    const input = { title: title.trim(), amount: value, type: kind as 'income' | 'expense', wallet, created_at }
    return request.mode === 'edit' ? editMovement(request.movement, input) : addMovement(input)
  }

  const save = async () => {
    if (!complete || amount === null) return
    if (isTransfer && (balances[wallet] ?? 0) < amount) {
      setError(`Fondi insufficienti in ${nameOf(wallet)}. Disponibili: € ${fmt(balances[wallet] ?? 0)}`)
      return
    }
    // On failure the form stays open with everything the user typed.
    if (await run(() => commit(build(amount), request.mode === 'new' ? DONE[kind] : 'Modifica salvata'))) onDone()
  }

  const remove = async () => {
    if (request.mode === 'new') return
    const action = request.mode === 'edit' ? deleteMovement(request.movement) : deleteTransfer(request.pair, walletMap, defaultWallet)
    if (await run(() => commit(action, 'Operazione eliminata'))) onDone()
  }

  const kinds = request.mode === 'new' ? KINDS.filter(([k]) => k !== 'transfer' || hasMultipleWallets)
    : kind === 'income' || kind === 'expense' ? KINDS.slice(0, 2) : []
  const tone = kind === 'income' ? 'text-income' : kind === 'expense' ? 'text-expense' : kind === 'debt' ? 'text-debt' : 'text-fg'

  return (
    <form onSubmit={e => { e.preventDefault(); if (typing) { if (amount !== null) setTyping(false) } else save() }} className="space-y-5">
      {kinds.length > 0 && (
        <div className="flex gap-1.5" role="group" aria-label="Tipo di operazione">
          {kinds.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => set({ kind: k })}
              className="pill flex-auto !px-2.5 max-[380px]:!text-xs">{label}</button>
          ))}
        </div>
      )}

      <div className="text-center min-h-[76px] flex flex-col justify-center">
        <p className="font-display text-xs text-muted min-h-4 truncate" aria-hidden="true">{isCalculation(formula) ? formula : ''}</p>
        <button type="button" onClick={() => setTyping(true)} aria-label={`Importo ${fmt(amount ?? 0)} euro, modifica`}
          className={`cursor-pointer max-w-full ${amount === null ? 'text-muted' : tone}`}>
          <Money
            amount={amount ?? 0}
            sign={kind === 'income' ? '+' : kind === 'expense' ? '-' : undefined}
            euroScale={0.4} centsScale={0.55}
            className={`tracking-tight leading-none ${(amount ?? 0) >= 100_000 ? 'text-3xl' : 'text-[42px]'}`}
          />
        </button>
      </div>

      {typing ? <Keypad formula={formula} onChange={next => set({ formula: next })} /> : (
        <div className="space-y-4">
          {kind === 'debt' && (
            <>
              <div className="flex gap-1.5" role="group" aria-label="Direzione">
                <button type="button" aria-pressed={debtType === 'to_me'} onClick={() => set({ debtType: 'to_me' })} className="pill flex-1">Mi devono</button>
                <button type="button" aria-pressed={debtType === 'by_me'} onClick={() => set({ debtType: 'by_me' })} className="pill flex-1">Devo io</button>
              </div>
              <input className="field" aria-label="Persona" placeholder="Nome della persona" value={person} onChange={e => set({ person: e.target.value })} />
            </>
          )}
          {!isTransfer && (
            <input className="field" aria-label={kind === 'debt' ? 'Motivo' : 'Descrizione'}
              placeholder={kind === 'debt' ? 'Motivo, es. cena' : kind === 'income' ? 'Descrizione, es. stipendio' : 'Descrizione, es. spesa'}
              value={title} onChange={e => set({ title: e.target.value })} />
          )}

          {isTransfer ? (
            <>
              <TransferTanks {...{ balances, largest, walletMap, wallet, dest }} amount={amount ?? 0} />
              <WalletPicker label="Da" value={wallet} onPick={slug => set({ wallet: slug, dest: slug === dest ? wallet : dest })} {...{ wallets, balances, largest }} />
              <WalletPicker label="A" value={dest} onPick={slug => set({ dest: slug, wallet: slug === wallet ? dest : wallet })} {...{ wallets, balances, largest }} />
            </>
          ) : hasMultipleWallets && (
            <WalletPicker label={(kind === 'debt' ? debtType === 'by_me' : kind === 'income') ? 'Entra in' : 'Esce da'}
              value={wallet} onPick={slug => set({ wallet: slug })} {...{ wallets, balances, largest }} />
          )}

          <label className="field flex items-center gap-3">
            <Calendar className="w-4 h-4 text-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="sr-only">Data e ora</span>
            <input type="datetime-local" required value={date} onChange={e => set({ date: e.target.value })}
              className="flex-1 min-w-0 bg-transparent outline-none text-[15px]" />
          </label>
        </div>
      )}

      <FormError message={error ?? (walletsError ? 'Portafogli non caricati: riprova prima di salvare.' : null)} />

      <div className="flex gap-2">
        {request.mode !== 'new' && !typing && <ConfirmButton onConfirm={remove} disabled={busy} className="!min-h-[52px]" />}
        <button type="submit" className="pill-main flex-1" disabled={typing ? amount === null : busy || loading || walletsError || !complete}>
          {typing ? <>Avanti <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" /></> : busy ? 'Salvataggio…' : 'Salva'}
        </button>
      </div>
    </form>
  )
}

function WalletPicker({ label, value, onPick, wallets, balances, largest }: {
  label: string
  value: string
  onPick: (slug: string) => void
  wallets: { slug: string; name: string }[]
  balances: Record<string, number>
  largest: number
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="caps text-muted mb-2">{label}</p>
      <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-5 px-5 py-0.5">
        {wallets.map(w => (
          <MiniTank key={w.slug} name={w.name} amount={balances[w.slug] ?? 0} largest={largest}
            selected={value === w.slug} onSelect={() => onPick(w.slug)} className="shrink-0 w-[160px] h-[68px]" />
        ))}
      </div>
    </div>
  )
}

/** The two tanks as they will be: the liquid moves from one to the other as the amount changes. */
function TransferTanks({ balances, largest, walletMap, wallet, dest, amount }: {
  balances: Record<string, number>
  largest: number
  walletMap: Record<string, string>
  wallet: string
  dest: string
  amount: number
}) {
  const after = [[wallet, (balances[wallet] ?? 0) - amount], [dest, (balances[dest] ?? 0) + amount]] as const
  const full = Math.max(largest, after[1][1])
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2" aria-labelledby="after-transfer" role="group">
      <p id="after-transfer" className="caps text-muted order-first col-span-3">Dopo lo spostamento</p>
      {after.map(([slug, value], i) => (
        <div key={i} className={i === 1 ? 'order-3 min-w-0' : 'min-w-0'}>
          <p className="text-[13px] font-medium text-muted truncate">{walletMap[slug] ?? '—'}</p>
          <LiquidTank share={value / full} className="h-[72px] my-2" />
          <Money amount={value} intWeight={600} euroScale={0.75} centsScale={0.75} className={`text-sm ${value < 0 ? 'text-expense' : ''}`} />
        </div>
      ))}
      <ArrowRight className="order-2 w-5 h-5 text-muted" strokeWidth={1.5} aria-hidden="true" />
    </div>
  )
}
