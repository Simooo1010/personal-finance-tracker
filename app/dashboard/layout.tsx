'use client'

import { useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { motion, MotionConfig } from 'framer-motion'
import { AiChatProvider } from '@/components/ai-chat/AiChatContext'
import { AiProvider } from '@/components/AiContext'
import BottomNav from '@/components/BottomNav'
import LedgerLoadError from '@/components/LedgerLoadError'
import Liquid from '@/components/Liquid'
import { OperationProvider } from '@/components/OperationContext'
import Sidebar from '@/components/Sidebar'
import { ToastProvider } from '@/components/ToastContext'
import { TransactionsProvider } from '@/components/TransactionsContext'
import { WalletProvider } from '@/components/WalletContext'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  // false on the server and during hydration, true afterwards: the first paint is the final
  // look (no dimmed page waiting for JavaScript); later section changes ease in.
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false)

  return (
    // Every entrance animation in the dashboard defaults to a short 0.06s tween so a
    // section is fully on screen well inside 200ms. Individual elements can still
    // set their own transition.
    <MotionConfig transition={{ duration: 0.06, ease: 'easeOut' }} reducedMotion="user">
      <WalletProvider>
        <TransactionsProvider>
          <ToastProvider>
            <AiProvider>
              <AiChatProvider>
                <OperationProvider>
                  {/* In front of the page, which sinks into it. Home draws its own, taller liquid. */}
                  {pathname !== '/dashboard' && <Liquid className="fixed inset-0 lg:left-60 z-30" />}
                  <Sidebar />
                  {/* Positioned, so Home's liquid spans it from edge to edge. */}
                  <main className="relative isolate shrink-0 min-h-dvh lg:ml-60">
                    <div className={`mx-auto max-w-[1040px] px-6 lg:px-10 pt-[max(env(safe-area-inset-top),16px)] lg:pt-8 ${pathname === '/dashboard/ai-chat' ? '' : 'pb-36 lg:pb-20'}`}>
                      <LedgerLoadError />
                      {/* No exit animation and no waiting: the new section replaces the old one at once.
                          It starts at 60% (never 0%) so there is no empty frame between sections. */}
                      <motion.div
                        key={pathname}
                        initial={hydrated ? { opacity: 0.6 } : false}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.06, ease: 'easeOut' }}
                      >
                        {children}
                      </motion.div>
                    </div>
                  </main>
                  <BottomNav />
                </OperationProvider>
              </AiChatProvider>
            </AiProvider>
          </ToastProvider>
        </TransactionsProvider>
      </WalletProvider>
    </MotionConfig>
  )
}
