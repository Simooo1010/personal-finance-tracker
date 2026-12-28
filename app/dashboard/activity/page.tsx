import { redirect } from 'next/navigation'

/** Old address of the ledger, kept for bookmarks. */
export default function ActivityPage() {
  redirect('/dashboard/transactions')
}
