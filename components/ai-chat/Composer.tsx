'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'

export function Composer({ streaming, onSend, onStop }: {
  streaming: boolean
  onSend: (text: string) => void
  onStop: () => void
}) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  const submit = () => {
    const text = value.trim()
    if (!text || streaming) return
    onSend(text)
    setValue('')
  }

  return (
    <div className="shrink-0 pt-2">
      <form onSubmit={e => { e.preventDefault(); submit() }}
        className="flex items-end gap-2 bg-surface border border-outline rounded-[28px] pl-5 pr-1.5 py-1.5 focus-within:border-fg">
        <textarea
          ref={textareaRef} rows={1} value={value} onChange={e => setValue(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() }
          }}
          aria-label="Messaggio" placeholder="Scrivi un messaggio"
          className="flex-1 min-w-0 bg-transparent py-2.5 text-base font-light outline-none resize-none scrollbar-none"
        />
        <button type={streaming ? 'button' : 'submit'} onClick={streaming ? onStop : undefined} disabled={!streaming && !value.trim()}
          aria-label={streaming ? 'Interrompi' : 'Invia'} className="circle !bg-fg !text-bg !border-fg disabled:opacity-40">
          {streaming ? <Square className="w-4 h-4" fill="currentColor" /> : <ArrowUp className="w-5 h-5" strokeWidth={2} />}
        </button>
      </form>
      <p className="text-center text-xs text-muted mt-2">Sparkle può sbagliare. Verifica i dati importanti.</p>
    </div>
  )
}
