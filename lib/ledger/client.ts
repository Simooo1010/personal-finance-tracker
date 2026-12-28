import type { Transaction } from '@/lib/supabase'
import { createClient, getLocalUser } from '@/lib/supabaseClient'
import { fetchAllPages } from '@/lib/fetchAllPages'
import type { LedgerAction } from './actions'

/**
 * The only place the browser changes the ledger. Each call is one database
 * function (supabase/migrations/*_ledger_functions.sql), so movements and their
 * history entry are saved together or not at all.
 */

export interface HistoryEntry {
  id: string
  created_at: string
  type: string
  label: string
  undo_data: unknown
  redo_data: unknown
  is_cancelled: boolean
}

/** `message` is Italian and safe to show. */
export class LedgerError extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
    this.name = 'LedgerError'
  }
}

const MESSAGES: Record<string, string> = {
  PT400: 'Operazione non valida. Controlla i dati inseriti.',
  PT401: 'Sessione scaduta. Accedi di nuovo e riprova.',
  PT404: 'Elemento non trovato. Ricarica la pagina.',
  PT409: 'I dati sono cambiati nel frattempo. Ricarica la pagina e riprova.',
  PGRST202: 'Il database non è ancora aggiornato a questa versione dell’app.',
}

const NO_ANSWER = 'Nessuna risposta dal server. Riprova: l’operazione non verrà duplicata.'

// Request ids of calls whose outcome is unknown, keyed by content. A retry of the
// same content reuses the id, so the database answers with the first result.
const unanswered = new Map<string, string>()
const inFlight = new Map<string, Promise<unknown>>()

function callOnce<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const key = JSON.stringify([fn, args])
  const running = inFlight.get(key)
  if (running) return running as Promise<T>

  const call = send<T>(fn, args, key).finally(() => inFlight.delete(key))
  inFlight.set(key, call)
  return call
}

async function send<T>(fn: string, args: Record<string, unknown>, key: string): Promise<T> {
  const requestId = unanswered.get(key) ?? crypto.randomUUID()
  unanswered.set(key, requestId)
  const { data, error, status } = await createClient().rpc(fn, { p_request_id: requestId, ...args })
  if (error && (status === 0 || status >= 500)) throw new LedgerError(NO_ANSWER, 'NO_ANSWER')
  unanswered.delete(key)
  if (error) throw toLedgerError(error)
  window.dispatchEvent(new Event('finance_history_change'))
  return data as T
}

function toLedgerError(error: { code?: string; message: string }) {
  const code = error.code ?? 'UNKNOWN'
  if (!MESSAGES[code]) console.error('Ledger call failed:', error)
  return new LedgerError(MESSAGES[code] ?? 'Operazione non riuscita. Nessuna modifica salvata.', code)
}

/** Saves one action and returns the resulting rows, in the order of `action.after`. */
export function saveAction(action: LedgerAction): Promise<Transaction[]> {
  return callOnce('ledger_write', {
    p_type: action.type,
    p_label: action.label,
    p_before: action.before,
    p_after: action.after,
  })
}

/** Deletes a wallet and its movements as one restorable action. Returns how many movements. */
export function deleteWallet(walletId: string): Promise<number> {
  return callOnce('ledger_delete_wallet', { p_wallet_id: walletId })
}

/** Undoes everything done after the given entry, all or nothing. Returns how many actions. */
export async function restoreTo(entryId: string): Promise<number> {
  const { data, error, status } = await createClient().rpc('ledger_restore_to', { p_action_id: entryId })
  // Repeating a restore is safe: actions already undone are skipped.
  if (error && (status === 0 || status >= 500)) throw new LedgerError(NO_ANSWER, 'NO_ANSWER')
  if (error) throw toLedgerError(error)
  window.dispatchEvent(new Event('finance_db_changed'))
  window.dispatchEvent(new Event('finance_history_change'))
  return data
}

/** Newest first. Throws when any page fails, never returns a partial history. */
export async function getHistory(): Promise<HistoryEntry[]> {
  const supabase = createClient()
  const user = await getLocalUser(supabase)
  if (!user) return []
  return fetchAllPages<HistoryEntry>(
    (from, to) =>
      supabase
        .from('action_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to),
    'Errore nel caricamento del registro'
  )
}
