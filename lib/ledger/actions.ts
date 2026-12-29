import type { Transaction } from '@/lib/supabase'
import { formatDebtTitle, parseTransaction, type DebtInfo } from '@/lib/transactions'

/**
 * One user action on the ledger, ready for saveAction() in ./client.
 * `before` holds the rows as last loaded, `after` the rows as they should become.
 * Transfers always list [source, destination]. Pure functions: no I/O here.
 */
export interface LedgerAction {
  type:
    | 'add_transaction' | 'edit_transaction' | 'delete_transaction'
    | 'add_debt' | 'edit_debt' | 'toggle_debt' | 'delete_debt'
    | 'add_transfer' | 'edit_transfer' | 'delete_transfer'
  label: string
  before: Transaction[]
  after: LedgerRow[]
}

/** No id means a new row; no created_at means the time of saving. */
export type LedgerRow = Pick<Transaction, 'title' | 'amount' | 'type'> & { id?: string; created_at?: string }

export interface TransferPair {
  sourceTx: Transaction
  /** Missing on some old transfers. */
  destTx?: Transaction
}

type WalletNames = Record<string, string>

const euro = (amount: number) => `€${Number(amount).toFixed(2)}`
const nameOf = (names: WalletNames, slug: string) => names[slug] || slug

interface MovementInput {
  title: string
  amount: number
  type: 'income' | 'expense'
  wallet: string
  created_at: string
}

export function addMovement({ title, wallet, ...rest }: MovementInput): LedgerAction {
  return {
    type: 'add_transaction',
    label: `Aggiunta transazione "${title}" (${euro(rest.amount)})`,
    before: [],
    after: [{ ...rest, title: `${title} [${wallet}]` }],
  }
}

/** Edits a plain movement, or a debt opened from the general form (title = its description). */
export function editMovement(original: Transaction, input: MovementInput): LedgerAction {
  const { debtInfo } = parseTransaction(original)
  if (debtInfo) return editDebt(original, { ...input, debtType: debtInfo.type, person: debtInfo.person, desc: input.title })
  const { title, amount, type, wallet, created_at } = input
  return {
    type: 'edit_transaction',
    label: `Modificata transazione "${title}" (${euro(amount)})`,
    before: [original],
    after: [{ id: original.id, title: `${title} [${wallet}]`, amount, type, created_at }],
  }
}

export function deleteMovement(original: Transaction): LedgerAction {
  const { debtInfo, cleanTitle } = parseTransaction(original)
  return {
    type: debtInfo ? 'delete_debt' : 'delete_transaction',
    label: debtInfo
      ? `Eliminato debito "${debtInfo.desc}" (${debtInfo.person})`
      : `Eliminata transazione "${cleanTitle}" (${euro(original.amount)})`,
    before: [original],
    after: [],
  }
}

interface DebtInput {
  debtType: DebtInfo['type']
  person: string
  desc: string
  amount: number
  wallet: string
  created_at: string
}

function debtRow({ debtType, person, desc, amount, wallet, created_at }: DebtInput, status: DebtInfo['status']): LedgerRow {
  return {
    title: formatDebtTitle({ type: debtType, person, desc, status }, wallet),
    amount,
    // Money lent leaves the wallet, money borrowed enters it.
    type: debtType === 'to_me' ? 'expense' : 'income',
    created_at,
  }
}

export function addDebt(input: DebtInput): LedgerAction {
  return {
    type: 'add_debt',
    label: `Aggiunto debito "${input.desc}" (${input.person})`,
    before: [],
    after: [debtRow(input, 'active')],
  }
}

export function editDebt(original: Transaction, input: DebtInput): LedgerAction {
  const status = parseTransaction(original).debtInfo?.status ?? 'active'
  return {
    type: 'edit_debt',
    label: `Modificato debito "${input.desc}" (${input.person})`,
    before: [original],
    after: [{ id: original.id, ...debtRow(input, status) }],
  }
}

export function toggleDebt(original: Transaction, defaultWallet: string): LedgerAction {
  const { debtInfo, wallet } = parseTransaction(original, defaultWallet)
  if (!debtInfo) throw new Error('Not a debt')
  const status = debtInfo.status === 'active' ? 'completed' : 'active'
  return {
    type: 'toggle_debt',
    label: `${status === 'completed' ? 'Riscattato' : 'Ripristinato'} debito "${debtInfo.desc}" (${debtInfo.person})`,
    before: [original],
    after: [{ ...original, title: formatDebtTitle({ ...debtInfo, status }, wallet) }],
  }
}

interface TransferInput {
  source: string
  dest: string
  amount: number
  names: WalletNames
  created_at?: string
}

function transferRows({ source, dest, amount, names, created_at }: TransferInput): [LedgerRow, LedgerRow] {
  const title = `Spostamento ${nameOf(names, source)} ➔ ${nameOf(names, dest)}`
  return [
    { title: `${title} [${source}-transfer]`, amount, type: 'expense', created_at },
    { title: `${title} [${dest}-transfer]`, amount, type: 'income', created_at },
  ]
}

export function addTransfer(input: TransferInput): LedgerAction {
  const { source, dest, amount, names } = input
  return {
    type: 'add_transfer',
    label: `Eseguito spostamento ${nameOf(names, source)} ➔ ${nameOf(names, dest)} (${euro(amount)})`,
    before: [],
    after: transferRows(input),
  }
}

/** Keeps the original date unless `created_at` is given. */
export function editTransfer({ sourceTx, destTx }: TransferPair, input: TransferInput): LedgerAction {
  const { source, dest, amount, names } = input
  const [sourceRow, destRow] = transferRows({ ...input, created_at: input.created_at ?? sourceTx.created_at })
  return {
    type: 'edit_transfer',
    label: `Modificato spostamento ${nameOf(names, source)} ➔ ${nameOf(names, dest)} (${euro(amount)})`,
    before: destTx ? [sourceTx, destTx] : [sourceTx],
    after: [{ id: sourceTx.id, ...sourceRow }, destTx ? { id: destTx.id, ...destRow } : destRow],
  }
}

export function deleteTransfer({ sourceTx, destTx }: TransferPair, names: WalletNames, defaultWallet: string): LedgerAction {
  const source = nameOf(names, parseTransaction(sourceTx, defaultWallet).wallet)
  const dest = destTx ? nameOf(names, parseTransaction(destTx, defaultWallet).wallet) : 'Portafoglio'
  return {
    type: 'delete_transfer',
    label: `Eliminato spostamento ${source} ➔ ${dest} (${euro(sourceTx.amount)})`,
    before: destTx ? [sourceTx, destTx] : [sourceTx],
    after: [],
  }
}

/**
 * The action that takes back `action`, given the rows it saved. It is a new entry in the
 * history, not a rewrite of it. Null when it cannot be expressed: some old transfers have
 * only one half, and a transfer always needs two.
 */
export function inverseAction(action: LedgerAction, saved: Transaction[]): LedgerAction | null {
  const label = `Annullato: ${action.label}`
  const [verb, noun] = action.type.split('_')
  if (noun === 'transfer' && (action.before.length === 1 || saved.length === 1)) return null
  if (verb === 'add') return { type: `delete_${noun}` as LedgerAction['type'], label, before: saved, after: [] }
  if (verb === 'delete') {
    const after = action.before.map(({ title, amount, type, created_at }) => ({ title, amount, type, created_at }))
    return { type: `add_${noun}` as LedgerAction['type'], label, before: [], after }
  }
  return { type: action.type, label, before: saved, after: action.before }
}

/**
 * The income half of a transfer. Both halves share date, amount and title text,
 * so two transfers saved at the same instant are still told apart.
 */
export function findTransferDestination(source: Transaction, transactions: Transaction[]): Transaction | undefined {
  const text = parseTransaction(source).cleanTitle
  const sameInstant = transactions.filter(
    t => t.type === 'income' && t.created_at === source.created_at && t.title.endsWith('-transfer]')
  )
  return sameInstant.find(t => Number(t.amount) === Number(source.amount) && parseTransaction(t).cleanTitle === text)
    // Transfers edited by older versions may have drifted: fall back when there is no ambiguity.
    ?? (sameInstant.length === 1 ? sameInstant[0] : undefined)
}
