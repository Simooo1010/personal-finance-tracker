import type { ReactNode } from 'react'
import Liquid from '@/components/Liquid'

/** Login and register: the form in the air, the liquid in the bottom 30%. `full` lifts it to the top. */
export default function AuthScreen({ title, full = false, children }: { title: string; full?: boolean; children: ReactNode }) {
  return (
    <main className="relative isolate shrink-0 min-h-dvh px-6 pt-[max(env(safe-area-inset-top),24px)] pb-10 flex flex-col">
      <Liquid top={full ? '-24px' : '70%'} className="fixed inset-0 -z-10" bubbles splashes={false} />
      <span className="text-sm font-light uppercase tracking-[0.3em]">Finance</span>
      <div className="w-full max-w-sm mx-auto mt-[12dvh] space-y-6">
        <h1 className="page-title">{title}</h1>
        {children}
      </div>
    </main>
  )
}

export function AuthFields({ email, password, onEmail, onPassword, newPassword = false }: {
  email: string
  password: string
  onEmail: (value: string) => void
  onPassword: (value: string) => void
  newPassword?: boolean
}) {
  return (
    <>
      <input type="email" required autoComplete="email" aria-label="Email" placeholder="Email" className="field !min-h-14"
        value={email} onChange={e => onEmail(e.target.value)} />
      <input type="password" required autoComplete={newPassword ? 'new-password' : 'current-password'} aria-label="Password"
        placeholder={newPassword ? 'Password, almeno 6 caratteri' : 'Password'} className="field !min-h-14"
        value={password} onChange={e => onPassword(e.target.value)} />
    </>
  )
}
