'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { useOperation } from '@/components/OperationContext'

const ITEMS = [
  { href: '/dashboard', label: 'Home' },
  { href: '/dashboard/transactions', label: 'Movimenti' },
  { href: '/dashboard/analytics', label: 'Analisi' },
  { href: '/dashboard/debts', label: 'Debiti' },
]
const ALSO_WARM = ['/dashboard/wallets', '/dashboard/log', '/dashboard/ai-chat']

export default function BottomNav() {
  const pathname = usePathname()
  const router = useRouter()
  const openOperation = useOperation()

  // Warm every section up front so a tap swaps pages without a network round trip.
  useEffect(() => {
    [...ITEMS.map(i => i.href), ...ALSO_WARM].forEach(href => router.prefetch(href))
  }, [router])

  const item = ({ href, label }: (typeof ITEMS)[number]) => {
    const active = pathname === href
    return (
      <Link key={href} href={href} aria-current={active ? 'page' : undefined}
        className={`flex items-center justify-center min-h-11 px-3 max-[380px]:px-2 rounded-full text-[13px] max-[380px]:text-xs ${active ? 'bg-fg text-bg font-bold' : 'text-fg font-normal'}`}>
        {label}
      </Link>
    )
  }

  return (
    <div className="fixed bottom-3 inset-x-0 z-40 lg:hidden safe-b flex justify-center pointer-events-none">
      <nav className="pill-nav pointer-events-auto flex items-center gap-0.5 px-2 h-16" aria-label="Navigazione principale">
        {ITEMS.slice(0, 2).map(item)}
        <button type="button" onClick={() => openOperation({ mode: 'new', kind: 'expense' })} aria-label="Nuova operazione"
          className="w-14 h-14 mx-0.5 rounded-full bg-fg text-bg flex items-center justify-center shrink-0 cursor-pointer">
          <Plus className="w-6 h-6" strokeWidth={2} />
        </button>
        {ITEMS.slice(2).map(item)}
      </nav>
    </div>
  )
}
