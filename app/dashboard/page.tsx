'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowLeftRight, ArrowUp, ChevronRight, History, LogOut, Menu, Wallet } from 'lucide-react'
import { useAi } from '@/components/AiContext'
import Liquid from '@/components/Liquid'
import ListSkeleton from '@/components/ListSkeleton'
import Money from '@/components/Money'
import { MovementRow } from '@/components/MovementRow'
import { useOperation } from '@/components/OperationContext'
import Sheet from '@/components/Sheet'
import { SparkleIcon } from '@/components/SparkleIcon'
import ThemeToggle from '@/components/ThemeToggle'
import { useTransactions } from '@/components/TransactionsContext'
import { NO_WALLET, useWallets } from '@/components/WalletContext'
import { MiniTank, largestBalance } from '@/components/WalletTank'
import { fmt, shortDay, signed } from '@/lib/format'
import { clampLevel, computeLevelRatio } from '@/lib/level'
import { getTransactionEffect, getWalletBalances, parseTransaction } from '@/lib/transactions'
import { useSignOut } from '@/lib/useSignOut'

/** Stands for every wallet that no longer exists. Not a possible slug. */
const ORPHANS = '?'

export default function DashboardHome() {
  const { wallets, nameOf, isOrphan, walletSlugs, defaultWallet } = useWallets()
  const { transactions, loading, error } = useTransactions()
  const { isAiEnabled } = useAi()
  const openOperation = useOperation()
  const signOut = useSignOut()
  // A wallet slug, ORPHANS, or null for everything.
  const [selected, setSelected] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const real = useMemo(() => transactions.filter(t => !t.title.endsWith('-transfer]')), [transactions])
  const empty = !loading && !error && real.length === 0
  const balances = getWalletBalances(transactions, walletSlugs, defaultWallet)
  const largest = largestBalance(balances, walletSlugs)
  const orphanSlugs = Object.keys(balances).filter(isOrphan)
  const orphanBalance = orphanSlugs.reduce((s, slug) => s + balances[slug], 0)
  const tanks = [
    ...wallets.map(w => ({ slug: w.slug, name: w.name, amount: balances[w.slug] })),
    ...(orphanSlugs.length > 0 ? [{ slug: ORPHANS, name: NO_WALLET, amount: orphanBalance }] : []),
  ]
  const ratio = useMemo(() => computeLevelRatio(transactions, defaultWallet), [transactions, defaultWallet])

  // The selected wallet filters the balance, the month pills and the list.
  const { scoped, monthIn, monthOut } = useMemo(() => {
    const scoped = selected === null ? real : real.filter(t => {
      const { wallet } = parseTransaction(t, defaultWallet)
      return selected === ORPHANS ? !wallets.some(w => w.slug === wallet) : wallet === selected
    })
    const month = new Date().toLocaleDateString('en-CA').slice(0, 7)
    const sums = { monthIn: 0, monthOut: 0 }
    for (const t of scoped) {
      const { income, expense } = getTransactionEffect(t, defaultWallet)
      if (new Date(t.created_at).toLocaleDateString('en-CA').startsWith(month)) {
        sums.monthIn += income
        sums.monthOut += expense
      }
    }
    return { scoped, ...sums }
  }, [real, selected, defaultWallet, wallets])

  const debts = useMemo(() => {
    const open = transactions.map(t => parseTransaction(t, defaultWallet)).filter(p => p.debtInfo?.status === 'active')
    const sum = (type: string) => open.filter(p => p.debtInfo!.type === type).reduce((s, p) => s + Number(p.transaction.amount), 0)
    return open.length > 0 ? { toReceive: sum('to_me'), toPay: sum('by_me') } : null
  }, [transactions, defaultWallet])

  // The total is the sum of the tanks, so the two can never disagree.
  const balance = tanks.length > 0 ? tanks.filter(t => selected === null || t.slug === selected).reduce((s, t) => s + t.amount, 0)
    : Object.values(balances).reduce((s, n) => s + n, 0)
  const digits = fmt(Math.abs(balance)).length + (balance < 0 ? 1 : 0)
  // The surface never rises above the balance, whatever the screen height.
  const water = `max(340px, calc(100dvh - 60px - ${Math.round(clampLevel(ratio) * 760)}px))`

  return (
    <div style={{ '--water': water } as CSSProperties} className="lg:grid lg:grid-cols-2 lg:gap-x-16">
      <Liquid top="var(--water)" className="absolute inset-0 -z-10" bubbles />

      <div>
        <div className="home-air">
          <header className="flex items-center justify-between lg:hidden">
            <span className="text-sm font-light uppercase tracking-[0.3em]">Finance</span>
            <div className="flex gap-2">
              <Link href="/dashboard/log" className="circle" aria-label="Registro attività"><History className="w-5 h-5" strokeWidth={1.5} /></Link>
              {isAiEnabled && <Link href="/dashboard/ai-chat" className="circle" aria-label="Assistente"><SparkleIcon className="w-5 h-5" /></Link>}
              <button type="button" className="circle" aria-label="Menu" onClick={() => setMenuOpen(true)}><Menu className="w-5 h-5" strokeWidth={1.5} /></button>
            </div>
          </header>

          <h1 className="caps text-muted mt-7 lg:mt-0 truncate">{selected === null ? 'Saldo totale' : `Saldo · ${tanks.find(t => t.slug === selected)?.name ?? nameOf(selected)}`}</h1>
          <p className={`mt-3 leading-none tracking-[-0.03em] ${balance < 0 ? 'text-expense' : ''} ${
            digits > 10 ? 'text-[34px]' : digits > 8 ? 'text-[42px]' : 'text-[clamp(44px,14.5vw,58px)]'}`}>
            <Money amount={balance} euroScale={0.38} centsScale={0.52} />
          </p>
          {empty ? (
            <div className="mt-6 space-y-4">
              <p className="text-[15px] text-muted">Nessuna operazione registrata</p>
              <button type="button" onClick={() => openOperation({ mode: 'new', kind: 'income' })} className="pill-main">Aggiungi la prima</button>
            </div>
          ) : <div className="flex flex-wrap gap-2 mt-4" aria-labelledby="this-month" role="group">
            <p id="this-month" className="w-full text-[13px] text-muted">Questo mese</p>
            <span className="pill !cursor-default !px-3.5 !font-light"><ArrowUp className="w-4 h-4 text-income" strokeWidth={2} aria-hidden="true" />Entrate <span className="amount text-income">{signed(monthIn)}</span></span>
            <span className="pill !cursor-default !px-3.5 !font-light"><ArrowDown className="w-4 h-4 text-expense" strokeWidth={2} aria-hidden="true" />Uscite <span className="amount text-expense">{signed(-monthOut)}</span></span>
          </div>}
        </div>

        <div className="pt-8 space-y-5">
          <p className="caps text-muted">
            <span className="text-fg">Livello {ratio === null ? 'minimo' : `${Math.round(ratio * 100)}%`}</span>{ratio !== null && ' del massimo in 90 giorni'}
          </p>
          {wallets.length > 0 && (
            <div className="grid grid-cols-2 gap-3" role="group" aria-label="Filtra per portafoglio">
              {tanks.map((w, i) => (
                <MiniTank key={w.slug} name={w.name} amount={w.amount} largest={largest} delay={i * 0.6}
                  selected={selected === w.slug} onSelect={() => setSelected(selected === w.slug ? null : w.slug)} className="min-h-[84px]" />
              ))}
            </div>
          )}
          <Link href="/dashboard/wallets" className="pill w-full !justify-between">
            <span className="flex items-center gap-2"><ArrowLeftRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Portafogli e spostamenti</span>
            <ChevronRight className="w-4 h-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
          </Link>
          {debts && (
            <Link href="/dashboard/debts" className="grid grid-cols-2 gap-3" aria-label="Apri debiti">
              {([['Da ricevere', debts.toReceive], ['Da pagare', debts.toPay]] as const).map(([label, value]) => (
                <span key={label} className="tank p-4 min-w-0">
                  <span className="text-[13px] text-muted block mb-1.5">{label}</span>
                  <Money amount={value} intWeight={600} className="text-[clamp(13px,4vw,16px)] text-debt" />
                </span>
              ))}
            </Link>
          )}
        </div>
      </div>

      {!empty && <section className="pt-9 lg:pt-0">
        <div className="flex items-center justify-between min-h-11">
          <h2 className="caps text-muted">Ultime operazioni</h2>
          {real.length > 0 && <Link href="/dashboard/transactions" className="flex items-center min-h-11 text-[13px] font-semibold">Vedi tutte</Link>}
        </div>
        {loading ? <ListSkeleton rows={4} /> : scoped.length === 0 ? (
          <p className="py-8 text-center text-[15px] text-muted">Nessuna operazione per questo portafoglio</p>
        ) : (
          <div className="rows">
            {scoped.slice(0, 8).map(t => (
              <MovementRow key={t.id} movement={t} when={shortDay(t.created_at)}
                onOpen={() => openOperation({ mode: 'edit', movement: t })} />
            ))}
          </div>
        )}
      </section>}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <div className="grid gap-2">
          <Link href="/dashboard/wallets" className="pill !justify-start !min-h-[52px]"><Wallet className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" /> Portafogli</Link>
          <ThemeToggle className="pill !justify-start !min-h-[52px]" />
          <button type="button" onClick={signOut} className="pill !justify-start !min-h-[52px]"><LogOut className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" /> Esci</button>
        </div>
      </Sheet>
    </div>
  )
}
