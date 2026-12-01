import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { isDemoMode, resetDemoData, setDemoMode } from '@/lib/demo'

interface DemoContextValue {
  demoMode: boolean
  setDemoMode: (demo: boolean) => void
  resetDemoData: () => void
}

const Ctx = createContext<DemoContextValue | null>(null)

export function DemoProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [demoMode, updateMode] = useState(isDemoMode)

  const changeMode = useCallback((demo: boolean) => {
    setDemoMode(demo)
    updateMode(demo)
    void qc.invalidateQueries()
  }, [qc])

  const reset = useCallback(() => {
    resetDemoData()
    void qc.invalidateQueries()
  }, [qc])

  const value = useMemo(() => ({ demoMode, setDemoMode: changeMode, resetDemoData: reset }), [demoMode, changeMode, reset])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useDemo() {
  const value = useContext(Ctx)
  if (!value) throw new Error('useDemo harus dipakai di dalam DemoProvider')
  return value
}
