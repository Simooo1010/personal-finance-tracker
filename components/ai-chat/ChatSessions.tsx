'use client'

import { useState } from 'react'
import { Check, Pencil, Plus } from 'lucide-react'
import ConfirmButton from '@/components/ConfirmButton'
import FormError from '@/components/FormError'
import ListSkeleton from '@/components/ListSkeleton'
import { useAiChat, type ChatSession } from '@/components/ai-chat/AiChatContext'

function groupSessions(sessions: ChatSession[]) {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfYesterday = new Date(startOfToday)
  startOfYesterday.setDate(startOfYesterday.getDate() - 1)
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfWeek.getDate() - 7)

  const groups: { label: string; sessions: ChatSession[] }[] = [
    { label: 'Oggi', sessions: [] },
    { label: 'Ieri', sessions: [] },
    { label: 'Precedenti 7 giorni', sessions: [] },
    { label: 'Meno recenti', sessions: [] },
  ]

  for (const s of sessions) {
    const updated = new Date(s.updated_at)
    if (updated >= startOfToday) groups[0].sessions.push(s)
    else if (updated >= startOfYesterday) groups[1].sessions.push(s)
    else if (updated >= startOfWeek) groups[2].sessions.push(s)
    else groups[3].sessions.push(s)
  }

  return groups.filter(g => g.sessions.length > 0)
}

/** The list of conversations. `onPick` runs after one is opened or started. */
export function ChatSessions({ onPick }: { onPick: () => void }) {
  const {
    sessions, loadingSessions, activeSessionId, setActiveSessionId,
    startNewChat, renameSession, deleteSession, isStreaming,
  } = useAiChat()
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (editing?.title.trim()) renameSession(editing.id, editing.title.trim())
    setEditing(null)
  }
  const remove = async (id: string) => {
    const result = await deleteSession(id)
    setError(result.ok ? null : result.reason ?? 'Eliminazione non riuscita.')
    if (result.ok) setEditing(null)
  }

  return (
    <div className="space-y-5">
      <button type="button" className="pill w-full" onClick={() => { startNewChat(); onPick() }}>
        <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" /> Nuova chat
      </button>
      <FormError message={error} />
      {loadingSessions ? <ListSkeleton rows={4} /> : sessions.length === 0 ? (
        <p className="text-[15px] text-muted text-center py-4">Nessuna conversazione</p>
      ) : groupSessions(sessions).map(group => (
        <section key={group.label}>
          <h3 className="caps text-muted pb-2">{group.label}</h3>
          {group.sessions.map(s => editing?.id === s.id ? (
            <form key={s.id} onSubmit={save} className="space-y-2 py-2">
              <div className="flex gap-2">
                <input autoFocus className="field !min-h-11 !px-4" aria-label="Titolo" value={editing.title} onChange={e => setEditing({ id: s.id, title: e.target.value })} />
                <button type="submit" className="circle" aria-label="Salva titolo"><Check className="w-4 h-4" strokeWidth={2} /></button>
              </div>
              <ConfirmButton className="w-full" onConfirm={() => remove(s.id)} />
            </form>
          ) : (
            <div key={s.id} className="flex items-center">
              <button type="button" aria-current={s.id === activeSessionId ? 'true' : undefined} onClick={() => { setActiveSessionId(s.id); onPick() }}
                className={`flex-1 min-w-0 min-h-11 px-4 rounded-full text-left text-[15px] flex items-center gap-2 cursor-pointer ${s.id === activeSessionId ? 'bg-fg text-bg font-bold' : 'font-light'}`}>
                <span className="truncate">{s.title}</span>
                {isStreaming(s.id) && <span className="wait-bubble shrink-0" role="status" aria-label="Risposta in corso" />}
              </button>
              <button type="button" className="circle !border-transparent !bg-transparent text-muted" aria-label={`Modifica ${s.title}`} onClick={() => setEditing({ id: s.id, title: s.title })}>
                <Pencil className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
