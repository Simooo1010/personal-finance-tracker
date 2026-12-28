'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

type Toast = { text: string; error?: boolean; action?: { label: string; run: () => void } }

const ToastContext = createContext<(toast: Toast) => void>(() => {})

/** One message at a time, above the nav. It leaves by itself after six seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null)
  const show = useCallback((next: Toast) => setToast(prev => ({ ...next, id: (prev?.id ?? 0) + 1 })), [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-place flex justify-center px-4 pointer-events-none" role="status">
        {toast && (
          <ToastPill error={toast.error} action={toast.action && {
            label: toast.action.label,
            run: () => { setToast(null); toast.action!.run() },
          }}>{toast.text}</ToastPill>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export function ToastPill({ children, error, action }: { children: ReactNode; error?: boolean; action?: Toast['action'] }) {
  return (
    <div className={`pointer-events-auto flex items-center gap-3 min-h-12 max-w-full rounded-full border bg-bg pl-5 pr-2 py-1 text-[13px] ${error ? 'border-expense text-expense' : 'border-outline text-fg'} ${action ? '' : 'pr-5'}`}>
      <span className="min-w-0">{children}</span>
      {action && (
        <button type="button" onClick={action.run} className="min-h-10 px-3 rounded-full font-bold text-fg underline underline-offset-4 cursor-pointer">
          {action.label}
        </button>
      )}
    </div>
  )
}

export const useToast = () => useContext(ToastContext)
