'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Wave from '@/components/Wave'
import { SPLASH_EVENT } from '@/lib/ledger/useCommit'

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** `calc(100% - 40px)` leaves the thin band that every screen but Home shows. */
export const STRIP = 'calc(100% - 40px)'

/**
 * The liquid body: two sine waves, a body of `elevated` colour and a thin green level line.
 * It fills its box from `top` (a CSS length) down; `className` places the box.
 * Purely decorative (aria-hidden). Offline turns the line dashed and shows an OFFLINE note.
 */
export default function Liquid({ top = STRIP, className, bubbles = false, splashes = true }: {
  top?: string
  className: string
  bubbles?: boolean
  splashes?: boolean
}) {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
  const [splash, setSplash] = useState<{ id: number; kind: 'in' | 'out' } | null>(null)

  useEffect(() => {
    if (!splashes) return
    const onSplash = (e: Event) => {
      const kind = (e as CustomEvent<'in' | 'out'>).detail
      setSplash(prev => ({ id: (prev?.id ?? 0) + 1, kind }))
    }
    window.addEventListener(SPLASH_EVENT, onSplash)
    return () => window.removeEventListener(SPLASH_EVENT, onSplash)
  }, [splashes])

  return (
    <div aria-hidden="true" className={`${className} pointer-events-none overflow-hidden ${online ? '' : 'liquid-offline'}`}>
      <div className="liquid-top absolute inset-x-0 bottom-0" style={{ top }}>
        <div className="absolute inset-x-0 -top-3 h-6">
          <span className="liquid-wave liquid-wave-fill liquid-wave-back" style={{ top: 0 }} />
          <Wave />
        </div>
        <div className="absolute inset-x-0 top-3 bottom-0 bg-elevated" />
        {bubbles && (
          <>
            {/* In the page margins: behind the text a bubble reads as an unlabelled control. */}
            <span className="liquid-bubble" style={{ left: '1.5%' }} />
            <span className="liquid-bubble" style={{ left: '96%', animationDelay: '2.4s', animationDuration: '9s' }} />
            <span className="liquid-bubble" style={{ left: '3.5%', animationDelay: '4.6s', animationDuration: '6s' }} />
          </>
        )}
        {splash && <span key={splash.id} className={`splash splash-${splash.kind}`} onAnimationEnd={() => setSplash(null)} />}
        {!online && <span className="caps absolute right-6 -top-6 text-muted">Offline</span>}
      </div>
    </div>
  )
}
