import { createClient } from './supabaseClient'
import { LedgerError } from './ledger/client'

export type Wallet = {
  id: string
  user_id: string
  slug: string
  name: string
  description: string | null
  position: number
  created_at: string
}

export type NewWallet = Pick<Wallet, 'slug' | 'name'> & Partial<Pick<Wallet, 'description' | 'position'>>

const DEFAULT_WALLET: NewWallet = {
  slug: 'generale',
  name: '💰 Generale',
  description: 'Il tuo portafoglio principale',
  position: 0,
}

function fail(message: string, error: { code?: string; message: string }): never {
  console.error(message, error)
  throw new LedgerError(error.code === '23505' ? 'Esiste già un portafoglio con questo nome.' : message, error.code ?? 'UNKNOWN')
}

/** The first wallet is the default one. ledger_delete_wallet relies on the same order. */
export async function getUserWallets(userId: string): Promise<Wallet[]> {
  const { data, error } = await createClient()
    .from('wallets')
    .select('*')
    .eq('user_id', userId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
  if (error) fail('Portafogli non caricati.', error)
  return data
}

/** Creates all the given wallets, or none. */
export async function createWallets(userId: string, wallets: NewWallet[]): Promise<void> {
  const { error } = await createClient()
    .from('wallets')
    .insert(wallets.map(w => ({
      user_id: userId,
      slug: w.slug,
      name: w.name,
      description: w.description || null,
      position: w.position ?? 0,
    })))
  if (error) fail('Portafoglio non salvato. Riprova.', error)
}

/** Gives a new account its first wallet. Safe to call at every sign-in. */
export async function ensureDefaultWallet(userId: string): Promise<void> {
  if ((await getUserWallets(userId)).length === 0) await createWallets(userId, [DEFAULT_WALLET])
}

export async function updateWallet(
  id: string,
  updates: Partial<Pick<Wallet, 'name' | 'description' | 'position'>>
): Promise<void> {
  // .single() turns "no row matched" into an error instead of a silent success.
  const { error } = await createClient().from('wallets').update(updates).eq('id', id).select('id').single()
  if (error) fail('Portafoglio non salvato. Riprova.', error)
}

/** After every existing wallet, so a new one never ties with, or replaces, the default. */
export function nextPosition(wallets: Wallet[]): number {
  return Math.max(-1, ...wallets.map(w => w.position ?? 0)) + 1
}
