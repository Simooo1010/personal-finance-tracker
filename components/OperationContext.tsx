'use client'

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import Sheet from '@/components/Sheet'
import OperationForm, { type OperationRequest } from '@/components/OperationForm'

const OperationContext = createContext<(request: OperationRequest) => void>(() => {})

const TITLES = { new: 'Nuova operazione', edit: 'Modifica operazione', 'edit-transfer': 'Modifica spostamento' }

/** The one sheet that adds or edits movements, debts and transfers, from any screen. */
export function OperationProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<OperationRequest | null>(null)
  const open = useCallback((next: OperationRequest) => setRequest(next), [])
  const close = useCallback(() => setRequest(null), [])

  return (
    <OperationContext.Provider value={open}>
      {children}
      <Sheet open={request !== null} onClose={close} title={request ? TITLES[request.mode] : ''}>
        {request && <OperationForm request={request} onDone={close} />}
      </Sheet>
    </OperationContext.Provider>
  )
}

export const useOperation = () => useContext(OperationContext)
