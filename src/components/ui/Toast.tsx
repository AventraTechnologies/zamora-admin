import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, CircleX, Info, X } from 'lucide-react'
import { cn } from '@/utils/cn'

type ToastKind = 'success' | 'error' | 'info'
type Toast = { id: number; kind: ToastKind; title: string; description?: string; action?: { label: string; onClick: () => void } }
type ToastFn = ((t: Omit<Toast, 'id'>) => void) & {
  success: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
  info: (title: string, description?: string) => void
  /** Mostra l'errore di un servizio (validazione, permessi) con un messaggio comprensibile */
  fromError: (e: unknown, fallback?: string) => void
}

const Ctx = createContext<ToastFn | null>(null)
let seq = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++seq
    setToasts((all) => [...all.slice(-3), { ...t, id }])
    window.setTimeout(() => dismiss(id), t.kind === 'error' ? 7000 : 4200)
  }, [dismiss])

  const fn = push as ToastFn
  fn.success = (title, description) => push({ kind: 'success', title, description })
  fn.error = (title, description) => push({ kind: 'error', title, description })
  fn.info = (title, description) => push({ kind: 'info', title, description })
  fn.fromError = (e, fallback = 'Operazione non riuscita') => {
    const msg = e instanceof Error ? e.message : String(e)
    push({ kind: 'error', title: fallback, description: msg })
  }

  return (
    <Ctx.Provider value={fn}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 max-sm:bottom-20" aria-live="polite" role="status">
        <AnimatePresence initial={false}>
          {toasts.map((t) => {
            const Icon = t.kind === 'success' ? CircleCheck : t.kind === 'error' ? CircleX : Info
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-white p-3.5 shadow-pop"
              >
                <Icon className={cn('mt-0.5 size-[18px] shrink-0', t.kind === 'success' ? 'text-success' : t.kind === 'error' ? 'text-danger' : 'text-info')} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{t.title}</p>
                  {t.description && <p className="mt-0.5 text-[13px] text-muted">{t.description}</p>}
                  {t.action && (
                    <button type="button" onClick={() => { t.action!.onClick(); dismiss(t.id) }} className="mt-1.5 text-[13px] font-medium text-teal-700 hover:underline">
                      {t.action.label}
                    </button>
                  )}
                </div>
                <button type="button" onClick={() => dismiss(t.id)} aria-label="Chiudi notifica" className="rounded p-0.5 text-subtle hover:text-ink">
                  <X className="size-4" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}

export function useToast() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useToast fuori da ToastProvider')
  return c
}
