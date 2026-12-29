'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { Menu, X } from 'lucide-react'
import { useAiChat, type ChatMessage } from '@/components/ai-chat/AiChatContext'
import { ChatSessions } from '@/components/ai-chat/ChatSessions'
import { Composer } from '@/components/ai-chat/Composer'
import { useAi } from '@/components/AiContext'
import { Markdown } from '@/components/Markdown'
import { downloadChatExport, parseMessageContent, type ChatExport } from '@/lib/chat-export'

const SUGGESTIONS = [
  'Quanto ho speso questa settimana?',
  'Dammi 3 consigli per risparmiare',
  'Ho abbastanza per un acquisto da 50€?',
]
const EXPORT_LABELS = { csv: 'Tabella CSV', txt: 'Testo semplice', html: 'Documento HTML' }

function FileCard({ exp }: { exp: ChatExport }) {
  const [failed, setFailed] = useState(false)
  const download = () => {
    setFailed(false)
    try {
      downloadChatExport(exp)
    } catch {
      setFailed(true)
    }
  }
  return (
    <div className="tank !border mt-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-medium truncate">{exp.filename}</p>
          <p className="text-xs text-muted">{EXPORT_LABELS[exp.type]}</p>
        </div>
        <button type="button" onClick={download} aria-label={`Scarica ${exp.filename}`} className="pill">Scarica</button>
      </div>
      {exp.type === 'html' && <p className="mt-2 text-xs text-muted">Apri il file nel browser e scegli Stampa per salvarlo come PDF.</p>}
      {failed && <p className="mt-2 text-xs text-expense" role="alert">Download non riuscito. Riprova.</p>}
    </div>
  )
}

function Message({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return <p className="ml-auto w-fit max-w-[85%] bg-surface border border-outline rounded-[26px] px-5 py-3 text-base font-light whitespace-pre-wrap [overflow-wrap:anywhere]">{message.content}</p>
  }
  const { cleanText, exports } = parseMessageContent(message.content)
  return (
    <div>
      {cleanText && <Markdown>{cleanText}</Markdown>}
      {exports.map((exp, i) => <FileCard key={i} exp={exp} />)}
    </div>
  )
}

export default function AiChatPage() {
  const { isAiEnabled, loading } = useAi()
  const router = useRouter()
  const { activeSessionId, sessions, getMessages, getStream, isStreaming, getError, clearError, sendMessage, stopStreaming } = useAiChat()
  const [listOpen, setListOpen] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!loading && !isAiEnabled) router.replace('/dashboard')
  }, [loading, isAiEnabled, router])

  const messages = getMessages(activeSessionId)
  const stream = getStream(activeSessionId)
  const error = getError(activeSessionId)
  const title = sessions.find(s => s.id === activeSessionId)?.title ?? 'Nuova chat'

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, stream?.text])

  useEffect(() => {
    if (!listOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setListOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [listOpen])

  if (!isAiEnabled) return null

  return (
    // The page itself does not scroll: messages do, above the composer and the nav.
    <div className="h-[calc(100dvh-16px)] pb-28 lg:h-[calc(100dvh-32px)] lg:pb-14 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-x-10">
      <aside className="hidden lg:block overflow-y-auto scrollbar-none" aria-label="Conversazioni"><ChatSessions onPick={() => {}} /></aside>
      <AnimatePresence>
        {listOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/70" onClick={() => setListOpen(false)} aria-hidden="true" />
            <motion.div role="dialog" aria-modal="true" aria-label="Conversazioni" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
              className="absolute inset-y-0 left-0 w-[min(320px,86vw)] bg-elevated rounded-r-[36px] p-5 pt-[max(env(safe-area-inset-top),20px)] overflow-y-auto scrollbar-none">
              <div className="flex items-center justify-between mb-4">
                <h2 className="caps">Conversazioni</h2>
                <button type="button" autoFocus className="circle" aria-label="Chiudi" onClick={() => setListOpen(false)}><X className="w-4 h-4" strokeWidth={1.5} /></button>
              </div>
              <ChatSessions onPick={() => setListOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="h-full min-h-0 flex flex-col max-w-3xl w-full">
        <header className="flex items-center gap-3 pb-3 shrink-0">
          <button type="button" className="circle lg:hidden" aria-label="Conversazioni" onClick={() => setListOpen(true)}><Menu className="w-5 h-5" strokeWidth={1.5} /></button>
          <h1 className="font-semibold truncate">{title}</h1>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none" aria-live="polite">
          {messages.length === 0 && !stream && !error ? (
            <div className="h-full flex flex-col justify-center gap-5">
              <div className="space-y-2">
                <h2 className="page-title">Ciao, sono Sparkle</h2>
                <p className="text-[15px] text-muted">Chiedimi del tuo budget, delle spese recenti o di un consiglio per risparmiare.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map(s => <button key={s} type="button" onClick={() => sendMessage(s)} className="pill !font-light">{s}</button>)}
              </div>
            </div>
          ) : (
            <div className="py-4 space-y-7">
              {messages.map(m => <Message key={m.id} message={m} />)}
              {/* Only text already known to be safe streams in: the server withholds json fences. */}
              {stream && (stream.text ? <Markdown>{stream.text}</Markdown> : (
                <p className="flex gap-1.5 h-6 items-center" role="status" aria-label="Risposta in corso">
                  {[0, 0.2, 0.4].map(delay => <span key={delay} className="wait-bubble" style={{ animationDelay: `${delay}s` }} />)}
                </p>
              ))}
              {error && (
                <p role="alert" className="flex items-center gap-3 text-[13px] text-expense">
                  <span>Errore: {error}</span>
                  <button type="button" className="pill" onClick={() => clearError(activeSessionId)}>Chiudi</button>
                </p>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
        <Composer streaming={isStreaming(activeSessionId)} onSend={sendMessage} onStop={() => stopStreaming(activeSessionId)} />
      </div>
    </div>
  )
}
