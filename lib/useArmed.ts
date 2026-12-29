import { useCallback, useEffect, useRef, useState } from 'react'

/** Two-tap confirmation: arm() opens a three-second window in which `armed` is true. */
export function useArmed(ms = 3000) {
  const [armed, setArmed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const disarm = useCallback(() => {
    clearTimeout(timer.current)
    setArmed(false)
  }, [])
  const arm = useCallback(() => {
    clearTimeout(timer.current)
    setArmed(true)
    timer.current = setTimeout(() => setArmed(false), ms)
  }, [ms])

  return { armed, arm, disarm }
}
