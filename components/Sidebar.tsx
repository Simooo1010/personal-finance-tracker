'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { LogOut, Plus } from 'lucide-react'
import { useAi } from '@/components/AiContext'
import Liquid from '@/components/Liquid'
import { useOperation } from '@/components/OperationContext'
import ThemeToggle from '@/components/ThemeToggle'
import { useSignOut } from '@/lib/useSignOut'

const ITEMS = [
  { href: '/dashboard', label: 'Home' },
  { href: '/dashboard/transactions', label: 'Movimenti' },
  { href: '/dashboard/wallets', label: 'Portafogli' },
  { href: '/dashboard/debts', label: 'Debiti' },
  { href: '/dashboard/analytics', label: 'Analisi' },
  { href: '/dashboard/log', label: 'Registro attività' },
]
const FOOTER_BUTTON = 'flex items-center gap-3 min-h-11 px-4 rounded-full text-sm font-light text-muted hover:text-fg cursor-pointer'

export default function Sidebar() {
  const pathname = usePathname()
  const { isAiEnabled } = useAi()
  const openOperation = useOperation()
  const signOut = useSignOut()
  const items = isAiEnabled ? [...ITEMS, { href: '/dashboard/ai-chat', label: 'Assistente' }] : ITEMS

  return (
    <aside className="hidden lg:flex flex-col w-60 fixed inset-y-0 left-0 bg-bg border-r border-outline px-4 pt-8 pb-16 z-40 overflow-y-auto">
      <Liquid className="fixed left-0 bottom-0 top-0 w-[239px] -z-10" splashes={false} />
      <span className="px-4 mb-8 text-sm font-light uppercase tracking-[0.3em]">Finance</span>
      <button type="button" onClick={() => openOperation({ mode: 'new', kind: 'expense' })} className="pill-main mb-6 shrink-0 !text-sm">
        <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" /> Nuova operazione
      </button>
      <nav className="flex-1 flex flex-col gap-1" aria-label="Navigazione principale">
        {items.map(({ href, label }) => {
          const active = pathname === href
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined}
              className={`flex items-center min-h-11 px-4 rounded-full text-sm t ${active ? 'bg-fg text-bg font-bold' : 'font-light text-muted hover:text-fg'}`}>
              {label}
            </Link>
          )
        })}
      </nav>
      <ThemeToggle className={FOOTER_BUTTON} />
      <button type="button" onClick={signOut} className={FOOTER_BUTTON}>
        <LogOut className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" /> Esci
      </button>
    </aside>
  )
}
