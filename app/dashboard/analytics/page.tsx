'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { AiAnalysisTab } from '@/components/AiAnalysisTab'
import { useAi } from '@/components/AiContext'
import BalanceChart from '@/components/BalanceChart'
import Flow, { NotEnoughData } from '@/components/Flow'
import ListSkeleton from '@/components/ListSkeleton'
import Money from '@/components/Money'
import { MovementRow } from '@/components/MovementRow'
import PairedBars from '@/components/PairedBars'
import PeriodForm from '@/components/PeriodForm'
import Sheet from '@/components/Sheet'
import { SparkleIcon } from '@/components/SparkleIcon'
import { useTransactions } from '@/components/TransactionsContext'
import { useWallets } from '@/components/WalletContext'
import { autoUnit, bucketFlows, debtSummary, periodLabel, periodRange, summarise, type Period, type Unit } from '@/lib/analytics'
import { fmt, shortDay, signed } from '@/lib/format'

const PRESETS: [string, Period][] = [
  ['7 giorni', { kind: 'last', count: 7, unit: 'days' }],
  ['30 giorni', { kind: 'last', count: 30, unit: 'days' }],
  ['Anno', { kind: 'last', count: 1, unit: 'years' }],
  ['Tutto', { kind: 'all' }],
]
const HALF_YEAR: Period = { kind: 'last', count: 5, unit: 'months' }
const UNIT_TITLES: Record<Unit, string> = { days: 'Giorni', weeks: 'Settimane', months: 'Mesi', years: 'Anni' }

export default function AnalyticsPage() {
  const { walletMap, defaultWallet } = useWallets()
  const { transactions, loading } = useTransactions()
  const { isAiEnabled } = useAi()
  const [period, setPeriod] = useState<Period>(PRESETS[1][1])
  const [unit, setUnit] = useState<Unit | undefined>(undefined)
  const [choosing, setChoosing] = useState(false)
  const [showAi, setShowAi] = useState(false)

  const data = useMemo(() => {
    const range = periodRange(period, transactions)
    // From the first day of the month five months ago: six whole months of bars.
    const start = periodRange(HALF_YEAR, transactions).start
    const halfYear = { start: new Date(start.getFullYear(), start.getMonth(), 1), end: range.end > new Date() ? range.end : new Date() }
    return {
      range,
      summary: summarise(transactions, defaultWallet, range),
      buckets: bucketFlows(transactions, defaultWallet, range, unit),
      trend: bucketFlows(transactions, defaultWallet, halfYear, 'months'),
      debts: debtSummary(transactions, defaultWallet),
    }
  }, [transactions, defaultWallet, period, unit])
  const { range, summary, buckets, trend, debts } = data
  const { transfers } = summary
  const nameOf = (slug: string | null) => (slug ? walletMap[slug] ?? slug : 'Sconosciuto')

  if (showAi && isAiEnabled) return <AiAnalysisTab onBack={() => setShowAi(false)} />

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="caps text-muted mb-1.5">Analisi</h1>
          <button type="button" onClick={() => setChoosing(true)} className={`page-title flex items-center gap-1.5 text-left cursor-pointer max-[380px]:!text-2xl ${isAiEnabled ? 'max-[430px]:!text-2xl' : ''}`} aria-haspopup="dialog">
            {periodLabel(period)} <ChevronDown className="w-5 h-5 shrink-0" strokeWidth={2} aria-label="cambia periodo" />
          </button>
        </div>
        {isAiEnabled && <button type="button" className="pill" onClick={() => setShowAi(true)}><SparkleIcon className="w-4 h-4" /> Analisi AI</button>}
      </header>

      <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-6 px-6 py-0.5" role="group" aria-label="Periodo">
        {PRESETS.map(([label, preset]) => (
          <button key={label} type="button" className="pill" aria-pressed={JSON.stringify(period) === JSON.stringify(preset)}
            onClick={() => { setPeriod(preset); setUnit(undefined) }}>{label}</button>
        ))}
      </div>

      {loading ? <ListSkeleton rows={6} /> : (
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start">
          {/* A new period pours in again. */}
          <div className="lg:sticky lg:top-8" key={JSON.stringify(period)}><Flow income={summary.income} expense={summary.expense} /></div>

          <div className="grid gap-10 min-w-0">
            <Section title={UNIT_TITLES[unit ?? autoUnit(range)]}><PairedBars buckets={buckets} /></Section>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Netto"><Money amount={summary.income - summary.expense} intWeight={600} /></Stat>
              <Stat label="Spesa al giorno"><Money amount={summary.dailyExpense} intWeight={600} /></Stat>
            </div>
            <Section title="Saldo"><BalanceChart transactions={transactions} range={range} /></Section>
            <Section title="Ultimi 6 mesi"><PairedBars buckets={trend} /></Section>
          </div>

          <Section title="Spese più alte">
            {summary.topExpenses.length === 0 ? <NotEnoughData /> : (
              <div className="rows">
                {summary.topExpenses.map(t => <MovementRow key={t.id} movement={t} walletMap={walletMap} defaultWallet={defaultWallet} when={shortDay(t.created_at)} />)}
              </div>
            )}
          </Section>

          <Section title="Spostamenti">
            {transfers.count === 0 ? <NotEnoughData /> : (
              <div className="space-y-3">
                {transfers.routes.map(({ from, to, amount, count }) => (
                  <div key={`${from}>${to}`} className="grid grid-cols-[1fr_minmax(84px,auto)_1fr] items-center gap-2">
                    <span className="tank px-3 min-h-[52px] flex items-center min-w-0 text-[13px] font-medium"><span className="truncate">{nameOf(from)}</span></span>
                    <span className="text-center">
                      <span className="amount block">{fmt(amount)}</span>
                      <svg viewBox="0 0 84 10" className="w-full h-2.5 my-0.5" preserveAspectRatio="none" aria-label="verso" role="img">
                        <line x1="0" x2="84" y1="5" y2="5" className="stroke-income flow-dash-kept" strokeDasharray="8 10"
                          strokeWidth={1.5 + (amount / transfers.routes[0].amount) * 4} vectorEffect="non-scaling-stroke" />
                      </svg>
                      <span className="block text-[11px] text-muted">{count === 1 ? '1 volta' : `${count} volte`}</span>
                    </span>
                    <span className="tank px-3 min-h-[52px] flex items-center min-w-0 text-[13px] font-medium"><span className="truncate">{nameOf(to)}</span></span>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 mt-3">
              <Stat label="Spostamento medio"><Money amount={transfers.average} intWeight={600} /></Stat>
              <Stat label="Spostamento massimo"><Money amount={transfers.max} intWeight={600} /></Stat>
              <Stat label="Spesa fuori totale" note={`Fuori da ${nameOf(defaultWallet)}`}><Money amount={summary.outsideExpense} intWeight={600} /></Stat>
              <Stat label="Copertura residua stima" note="Al ritmo di spesa del periodo">
                {summary.coverageDays === null ? <span className="font-sans text-base font-light text-muted">Dati insufficienti</span>
                  : <span className="font-display font-semibold">{summary.coverageDays} <span className="font-sans text-sm font-light">{summary.coverageDays === 1 ? 'giorno' : 'giorni'}</span></span>}
              </Stat>
            </div>
          </Section>

          <Section title="Debiti aperti" className="lg:col-span-2">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <Stat label="Crediti attivi" note={debts.credits.count === 1 ? '1 aperto' : `${debts.credits.count} aperti`} debt><Money amount={debts.credits.total} intWeight={600} /></Stat>
              <Stat label="Debiti attivi" note={debts.debts.count === 1 ? '1 aperto' : `${debts.debts.count} aperti`} debt><Money amount={debts.debts.total} intWeight={600} /></Stat>
              <Stat label="Bilancio netto" className="col-span-2 lg:col-span-1" debt>
                <span className="font-display font-semibold">{signed(debts.credits.total - debts.debts.total)}</span>
              </Stat>
            </div>
            <div className="grid gap-x-16 gap-y-6 lg:grid-cols-2 mt-6">
              <Breakdown title="Chi ti deve" items={debts.credits.people} />
              <Breakdown title="A chi devi" items={debts.debts.people} />
              <Breakdown title="Crediti per portafoglio" items={debts.credits.wallets.map(w => ({ ...w, name: nameOf(w.name) }))} />
              <Breakdown title="Debiti per portafoglio" items={debts.debts.wallets.map(w => ({ ...w, name: nameOf(w.name) }))} />
            </div>
          </Section>
        </div>
      )}

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Periodo">
        <PeriodForm period={period} unit={unit} onApply={(next, grouping) => { setPeriod(next); setUnit(grouping); setChoosing(false) }} />
      </Sheet>
    </div>
  )
}

function Section({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`min-w-0 ${className}`}>
      <h2 className="caps text-muted pb-4">{title}</h2>
      {children}
    </section>
  )
}

function Stat({ label, note, debt, className = '', children }: { label: string; note?: string; debt?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`tank !border p-4 min-w-0 ${className}`}>
      <p className="text-[13px] text-muted mb-2">{label}</p>
      <p className={`text-[clamp(13px,4vw,18px)] ${debt ? 'text-debt' : ''}`}>{children}</p>
      {note && <p className="text-xs text-muted mt-1.5">{note}</p>}
    </div>
  )
}

function Breakdown({ title, items }: { title: string; items: { name: string; amount: number }[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <h3 className="text-[13px] font-semibold pb-1">{title}</h3>
      <div className="rows">
        {items.map(({ name, amount }) => (
          <div key={name} className="flex items-center gap-4 min-h-[52px]">
            <span className="flex-1 min-w-0 text-[15px] font-medium truncate">{name}</span>
            <span className="w-20 h-1.5 rounded-full border border-outline overflow-hidden shrink-0" aria-hidden="true">
              <span className="block h-full bg-debt" style={{ width: `${(amount / items[0].amount) * 100}%` }} />
            </span>
            <span className="amount text-debt min-w-[72px] text-right">{fmt(amount)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
