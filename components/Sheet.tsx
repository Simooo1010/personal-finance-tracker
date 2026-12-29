'use client'

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import Wave from '@/components/Wave'

type SheetProps = { open: boolean; onClose: () => void; title: string; children: ReactNode }

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select, textarea, a[href]'

/**
 * Bottom sheet on phones, centred on larger screens. Its top edge is a wave, as if it rose from the
 * liquid. Children mount when it opens, so a form inside always starts fresh.
 */
export default function Sheet({ open, onClose, title, children }: SheetProps) {
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)
  if (!mounted) return null
  return createPortal(
    <AnimatePresence>{open && <Panel onClose={onClose} title={title}>{children}</Panel>}</AnimatePresence>,
    document.body,
  )
}

function Panel({ onClose, title, children }: Omit<SheetProps, 'open'>) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  const still = useReducedMotion()

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    panel.current?.focus()
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
      if (e.key !== 'Tab' || !panel.current) return
      // Keep Tab inside the sheet.
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const edge = e.shiftKey ? items[0] : items.at(-1)
      if (document.activeElement === edge || (e.shiftKey && document.activeElement === panel.current)) {
        e.preventDefault()
        ;(e.shiftKey ? items.at(-1) : items[0])?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      opener?.focus?.({ preventScroll: true })
    }
  }, [])

  const hidden = still ? { opacity: 0 } : { y: '100%' }
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/70" onClick={onClose} aria-hidden="true"
      />
      <motion.div
        ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        initial={hidden} animate={{ y: 0, opacity: 1 }} exit={still ? { opacity: 0 } : { y: '110%' }}
        transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative w-full max-w-lg max-h-[94dvh] flex flex-col overflow-hidden rounded-t-[36px] sm:rounded-[36px] outline-none"
      >
        <div className="relative h-6 shrink-0"><Wave /></div>
        <div className="bg-elevated min-h-0 flex flex-col">
          <div className="w-10 h-1 rounded-full bg-outline mx-auto shrink-0 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between px-5 pt-2 pb-3 shrink-0">
            <h2 className="caps">{title}</h2>
            <button type="button" onClick={onClose} className="circle" aria-label="Chiudi">
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto scrollbar-none px-5 pb-[max(env(safe-area-inset-bottom),20px)]">{children}</div>
        </div>
      </motion.div>
    </div>
  )
}
