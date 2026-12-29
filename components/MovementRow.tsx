'use client'

import { useRef, type ReactNode } from 'react'
import { motion, useMotionValue, animate } from 'framer-motion'
import { ArrowDown, ArrowUp, Check, Trash2 } from 'lucide-react'
import { useWallets } from '@/components/WalletContext'
import type { Transaction } from '@/lib/supabase'
import { getTransactionEffect, parseTransaction } from '@/lib/transactions'
import { signed } from '@/lib/format'
import { useArmed } from '@/lib/useArmed'

type RowProps = {
  icon: ReactNode
  title: ReactNode
  meta: ReactNode
  amount: ReactNode
  badge?: ReactNode
  /** Settled or undone: struck through and muted. */
  done?: boolean
  onOpen?: () => void
  expanded?: boolean
  /** Enables swipe left to delete, confirmed by a second tap. */
  onDelete?: () => void
  /** Selection mode: undefined when off. */
  selected?: boolean
}

/** One 52px line of a list: icon, title, meta, amount. */
export function Row({ icon, title, meta, amount, badge, done, onOpen, expanded, onDelete, selected }: RowProps) {
  const { armed, arm, disarm } = useArmed()
  const x = useMotionValue(0)
  const dragged = useRef(false)

  if (armed) {
    return (
      <div className="py-1">
        <button type="button" autoFocus className="pill-danger w-full" onClick={() => { disarm(); onDelete?.() }}>
          <Trash2 className="w-4 h-4" strokeWidth={2} aria-hidden="true" /> Tocca ancora per eliminare
        </button>
      </div>
    )
  }

  const selecting = selected !== undefined
  const content = (
    <>
      {selecting ? (
        <span className={`w-6 h-6 rounded-full border-[1.5px] flex items-center justify-center shrink-0 ${selected ? 'bg-fg border-fg text-bg' : 'border-muted'}`}>
          {selected && <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />}
        </span>
      ) : <span className="w-6 flex justify-center shrink-0" aria-hidden="true">{icon}</span>}
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-2 min-w-0">
          <span className={`text-[15px] font-light truncate ${done ? 'line-through text-muted' : ''}`}>{title}</span>
          {badge}
        </span>
        <span className="block text-xs text-muted truncate">{meta}</span>
      </span>
      <span className={`amount ${done ? 'line-through !text-muted' : ''}`}>{amount}</span>
    </>
  )
  const layout = 'flex items-center gap-3 w-full min-h-[52px] py-1.5 text-left'
  if (!onOpen) return <div className={layout}>{content}</div>

  return (
    <div className="relative overflow-hidden">
      {onDelete && !selecting && (
        <span className="absolute inset-y-1 right-0 flex items-center gap-2 text-xs font-semibold text-expense" aria-hidden="true">
          <Trash2 className="w-4 h-4" strokeWidth={1.5} /> Elimina
        </span>
      )}
      <motion.div
        style={{ x }}
        drag={onDelete && !selecting ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: -96, right: 0 }}
        dragElastic={0.05}
        dragMomentum={false}
        onDragStart={() => { dragged.current = true }}
        onDragEnd={() => {
          if (x.get() < -64) { x.set(0); arm() } else animate(x, 0, { duration: 0.15 })
          // The click that ends a drag comes right after it: let it pass unheard.
          setTimeout(() => { dragged.current = false }, 0)
        }}
        className={`relative ${onDelete ? 'bg-bg' : ''}`}
      >
        <button
          type="button"
          aria-pressed={selecting ? selected : undefined}
          aria-expanded={expanded}
          onClick={() => { if (!dragged.current) onOpen() }}
          className={`${layout} cursor-pointer select-none`}
        >
          {content}
        </button>
      </motion.div>
    </div>
  )
}

/** A row for one ledger movement. Debts are marked in purple. */
export function MovementRow({ movement, when, ...rest }: {
  movement: Transaction
  /** Date or time shown after the wallet name. */
  when: string
} & Pick<RowProps, 'onOpen' | 'onDelete' | 'selected'>) {
  const { defaultWallet, nameOf } = useWallets()
  const { cleanTitle, wallet, debtInfo } = parseTransaction(movement, defaultWallet)
  const incoming = movement.type === 'income'
  const settled = debtInfo?.status === 'completed'
  const effect = getTransactionEffect(movement, defaultWallet)
  const value = settled ? (incoming ? 1 : -1) * Number(movement.amount) : effect.income - effect.expense
  const Arrow = incoming ? ArrowUp : ArrowDown
  return (
    <Row
      {...rest}
      icon={<Arrow className={`w-4 h-4 ${incoming ? 'text-income' : 'text-expense'}`} strokeWidth={2} />}
      title={cleanTitle}
      meta={`${nameOf(wallet)} · ${when}`}
      done={settled}
      badge={debtInfo && <span className="text-[11px] text-debt shrink-0">{debtInfo.type === 'to_me' ? 'credito' : 'debito'}</span>}
      amount={<span className={settled ? '' : incoming ? 'text-income' : 'text-expense'}>{signed(value)}</span>}
    />
  )
}
