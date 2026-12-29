'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { motion, useDragControls } from 'framer-motion'
import { ArrowLeftRight, GripVertical, Pencil, Plus } from 'lucide-react'
import ConfirmButton from '@/components/ConfirmButton'
import FormError from '@/components/FormError'
import ListSkeleton from '@/components/ListSkeleton'
import Money from '@/components/Money'
import { Row } from '@/components/MovementRow'
import { useOperation } from '@/components/OperationContext'
import Sheet from '@/components/Sheet'
import { useToast } from '@/components/ToastContext'
import { useTransactions } from '@/components/TransactionsContext'
import { NO_WALLET, useWallets } from '@/components/WalletContext'
import { TallTank, largestBalance } from '@/components/WalletTank'
import { fmt, shortDay } from '@/lib/format'
import { deleteTransfer, findTransferDestination } from '@/lib/ledger/actions'
import { deleteWallet } from '@/lib/ledger/client'
import { useCommit } from '@/lib/ledger/useCommit'
import { useLedgerAction } from '@/lib/ledger/useLedgerAction'
import type { Transaction } from '@/lib/supabase'
import { createClient, getLocalUser } from '@/lib/supabaseClient'
import { getWalletBalances, parseTransaction } from '@/lib/transactions'
import { useIncrementalList } from '@/lib/useIncrementalList'
import { createWallets, nextPosition, updateWallet, type NewWallet, type Wallet } from '@/lib/wallets'

const PRESETS: NewWallet[] = [
  { slug: 'busta', name: '✉️ Busta', description: 'Denaro liquido protetto e archiviato', position: 1 },
  { slug: 'fuori', name: '✈️ Fuori', description: 'Denaro in tasca o portafoglio fisico', position: 2 },
  { slug: 'apple', name: '🍎 Apple Account', description: 'Credito digitale account Apple', position: 3 },
  { slug: 'postepay', name: '💳 Postepay', description: 'Carta prepagata Poste Italiane', position: 4 },
]
const ONBOARDING_KEY = 'hide_wallet_onboarding'

async function createForUser(wallets: NewWallet[]) {
  const user = await getLocalUser(createClient())
  if (!user) throw new Error('Signed out')
  await createWallets(user.id, wallets)
}

export default function WalletsPage() {
  const { wallets, walletMap, nameOf, isOrphan, walletSlugs, defaultWallet, hasMultipleWallets, loading: walletsLoading, refetchWallets } = useWallets()
  const { transactions, loading } = useTransactions()
  const { error, run } = useLedgerAction()
  const openOperation = useOperation()
  const commit = useCommit()
  // undefined: sheet closed. null: new wallet.
  const [editing, setEditing] = useState<Wallet | null | undefined>(undefined)
  const [target, setTarget] = useState<string | null>(null)

  const balances = getWalletBalances(transactions, walletSlugs, defaultWallet)
  const largest = largestBalance(balances, walletSlugs)
  const { latest, transfers } = useMemo(() => {
    const latest: Record<string, Transaction> = {}
    for (const t of transactions) latest[parseTransaction(t, defaultWallet).wallet] ??= t
    // One row per transfer: its outgoing half.
    return { latest, transfers: transactions.filter(t => t.type === 'expense' && t.title.endsWith('-transfer]')) }
  }, [transactions, defaultWallet])
  const orphanSlugs = Object.keys(balances).filter(isOrphan)
  const { visible, hasMore, sentinelRef } = useIncrementalList(transfers, 'transfers')

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="page-title">Portafogli</h1>
        {hasMultipleWallets && (
          <button type="button" className="pill" onClick={() => openOperation({ mode: 'new', kind: 'transfer' })}>
            <ArrowLeftRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Sposta
          </button>
        )}
      </header>

      <Onboarding wallets={wallets} onDone={refetchWallets} />

      {walletsLoading || loading ? <ListSkeleton rows={4} /> : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {wallets.map(w => (
            <WalletRoomTank key={w.slug} wallet={w} balance={balances[w.slug] ?? 0} largest={largest} latest={latest[w.slug]}
              canMove={hasMultipleWallets} isTarget={target === w.slug} onHover={setTarget}
              onDrop={dest => openOperation({ mode: 'new', kind: 'transfer', wallet: w.slug, dest })}
              onEdit={() => setEditing(w)} />
          ))}
          {orphanSlugs.length > 0 && (
            <TallTank share={0} rows={[
              <h2 key="name" className="text-[15px] font-medium">{NO_WALLET}</h2>,
              <Money key="amount" amount={orphanSlugs.reduce((s, slug) => s + balances[slug], 0)} intWeight={600} className="block text-[22px] leading-none" />,
              <p key="note" className="text-xs text-muted">Operazioni di un portafoglio che non esiste più. Aprile da Movimenti per assegnarle a un altro.</p>,
            ]} />
          )}
          <button type="button" onClick={() => setEditing(null)}
            className="min-h-[120px] rounded-[26px] border-[1.5px] border-dashed border-outline text-muted text-[15px] flex items-center justify-center gap-2 cursor-pointer hover:text-fg">
            <Plus className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" /> Aggiungi portafoglio
          </button>
        </div>
      )}
      {hasMultipleWallets && <p className="text-[13px] text-muted">Trascina un portafoglio su un altro per spostare denaro.</p>}

      {transfers.length > 0 && (
        <section className="max-w-3xl">
          <h2 className="caps text-muted pb-2">Spostamenti</h2>
          <FormError message={error} />
          <div className="rows">
            {visible.map(source => {
              const pair = { sourceTx: source, destTx: findTransferDestination(source, transactions) }
              const from = parseTransaction(source, defaultWallet).wallet
              const to = pair.destTx && parseTransaction(pair.destTx, defaultWallet).wallet
              return (
                <Row key={source.id} icon={<ArrowLeftRight className="w-4 h-4 text-muted" strokeWidth={1.5} />}
                  title={`${nameOf(from)} → ${to ? nameOf(to) : 'sconosciuto'}`}
                  meta={shortDay(source.created_at)} amount={fmt(Number(source.amount))}
                  onOpen={() => openOperation({ mode: 'edit-transfer', pair })}
                  onDelete={() => run(() => commit(deleteTransfer(pair, walletMap, defaultWallet), 'Spostamento eliminato'))} />
              )
            })}
          </div>
          {hasMore && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
        </section>
      )}

      <Sheet open={editing !== undefined} onClose={() => setEditing(undefined)} title={editing ? 'Modifica portafoglio' : 'Nuovo portafoglio'}>
        <WalletForm wallet={editing ?? null} onDone={() => setEditing(undefined)} />
      </Sheet>
    </div>
  )
}

/** A transfer's stored title names both wallets and never fits: say which way it went. */
const latestTitle = (t: Transaction) => !t.title.endsWith('-transfer]') ? parseTransaction(t).cleanTitle
  : t.type === 'income' ? 'Spostamento in entrata' : 'Spostamento in uscita'

/** The wallet under a point of the screen, other than the one being dragged. */
function walletAt(x: number, y: number, except: string): string | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const slug = el.closest<HTMLElement>('[data-wallet]')?.dataset.wallet
    if (slug && slug !== except) return slug
  }
  return null
}

function WalletRoomTank({ wallet, balance, largest, latest, canMove, isTarget, onHover, onDrop, onEdit }: {
  wallet: Wallet
  balance: number
  largest: number
  latest?: Transaction
  canMove: boolean
  isTarget: boolean
  onHover: (slug: string | null) => void
  onDrop: (dest: string) => void
  onEdit: () => void
}) {
  const controls = useDragControls()
  const under = (e: MouseEvent | TouchEvent | PointerEvent) => {
    const point = 'changedTouches' in e ? e.changedTouches[0] : e
    return walletAt(point.clientX, point.clientY, wallet.slug)
  }
  return (
    <motion.div data-wallet={wallet.slug} drag={canMove} dragControls={controls} dragListener={false} dragSnapToOrigin dragMomentum={false}
      whileDrag={{ zIndex: 20 }} className="relative min-w-0"
      onDrag={e => onHover(under(e))}
      onDragEnd={e => { const dest = under(e); onHover(null); if (dest) onDrop(dest) }}>
      <TallTank share={balance / largest} className={`h-full ${isTarget ? '!border-fg' : ''}`}
        rows={[
          <div key="name">
            <h2 className="text-[15px] font-medium truncate">{wallet.name}</h2>
            {wallet.description && <p className="text-xs text-muted truncate">{wallet.description}</p>}
          </div>,
          <Money key="amount" amount={balance} intWeight={600} className={`block text-[22px] leading-none ${balance < 0 ? 'text-expense' : ''}`} />,
          <p key="latest" className="text-xs text-muted truncate">
            {latest ? `${latestTitle(latest)} · ${shortDay(latest.created_at)}` : 'Nessun movimento'}
          </p>,
        ]}
        actions={
          <>
            <button type="button" className="circle" onClick={onEdit} aria-label={`Modifica ${wallet.name}`}><Pencil className="w-4 h-4" strokeWidth={1.5} /></button>
            {canMove && (
              // Pointer only: "Sposta" at the top does the same from the keyboard.
              <span className="circle !cursor-grab touch-none" onPointerDown={e => controls.start(e)} aria-hidden="true" title="Trascina su un altro portafoglio">
                <GripVertical className="w-4 h-4" strokeWidth={1.5} />
              </span>
            )}
          </>
        } />
    </motion.div>
  )
}

function WalletForm({ wallet, onDone }: { wallet: Wallet | null; onDone: () => void }) {
  const { wallets, refetchWallets } = useWallets()
  const { refetch } = useTransactions()
  const { busy, error, setError, run } = useLedgerAction()
  const toast = useToast()
  const [name, setName] = useState(wallet?.name ?? '')
  const [description, setDescription] = useState(wallet?.description ?? '')

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const input = { name: name.trim(), description: description.trim() || null }
    const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')
    if (!wallet && !slug) return setError('Il nome deve contenere almeno una lettera o un numero.')
    if (!wallet && wallets.some(w => w.slug === slug)) return setError('Esiste già un portafoglio con questo nome o con un nome simile.')
    const ok = await run(() => wallet ? updateWallet(wallet.id, input) : createForUser([{ slug, ...input, position: nextPosition(wallets) }]))
    if (!ok) return
    refetchWallets()
    onDone()
  }

  const remove = async () => {
    if (!wallet || !await run(() => deleteWallet(wallet.id))) return
    refetchWallets()
    refetch()
    toast({ text: 'Portafoglio eliminato. Puoi ripristinarlo dal registro.' })
    onDone()
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <input className="field" aria-label="Nome" placeholder="Nome, es. 💰 Risparmi" maxLength={60} value={name} onChange={e => { setError(null); setName(e.target.value) }} />
      <input className="field" aria-label="Descrizione" placeholder="Descrizione (facoltativa)" maxLength={140} value={description} onChange={e => setDescription(e.target.value)} />
      {wallet && <p className="text-[13px] text-muted">Eliminando il portafoglio si eliminano anche i suoi movimenti. Puoi ripristinare tutto dal registro attività.</p>}
      <FormError message={error} />
      <div className="flex gap-2">
        {wallet && <ConfirmButton onConfirm={remove} disabled={busy} className="!min-h-[52px]" />}
        <button type="submit" className="pill-main flex-1" disabled={busy || !name.trim()}>{busy ? 'Salvataggio…' : 'Salva'}</button>
      </div>
    </form>
  )
}

/** Shown while the only wallet is the default one, until it is used or dismissed. */
function Onboarding({ wallets, onDone }: { wallets: Wallet[]; onDone: () => void }) {
  const stored = useSyncExternalStore(() => () => {}, () => localStorage.getItem(ONBOARDING_KEY) === 'true', () => true)
  const [dismissed, setDismissed] = useState(false)
  const { busy, error, run } = useLedgerAction()
  if (stored || dismissed || wallets.length !== 1 || wallets[0].slug !== 'generale') return null

  const dismiss = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true')
    setDismissed(true)
  }
  const setUp = async () => {
    if (!await run(() => createForUser(PRESETS))) return
    dismiss()
    onDone()
  }

  return (
    <section className="tank p-5 space-y-4 max-w-3xl">
      <div className="space-y-1.5">
        <h2 className="font-semibold">Separa i tuoi soldi in più portafogli</h2>
        <p className="text-[15px] text-muted">Ora usi solo “Generale”. Puoi aggiungere Busta, Fuori, Apple Account e Postepay in un tocco, oppure continuare così.</p>
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="pill" onClick={setUp} disabled={busy}>Aggiungi i quattro portafogli</button>
        <button type="button" className="pill !border-transparent !bg-transparent" onClick={dismiss}>Continua così</button>
      </div>
    </section>
  )
}
