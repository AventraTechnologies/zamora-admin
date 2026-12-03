import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Modal } from './Overlay'
import { Button } from './Button'
import { Field, Input, Textarea } from './Form'

type ConfirmOptions = {
  title: string
  description?: ReactNode
  confirmLabel: string
  tone?: 'danger' | 'primary'
  /** Richiede di digitare questo testo per confermare (azioni distruttive) */
  typeToConfirm?: string
  /** Richiede una motivazione (restituita al chiamante) */
  reasonLabel?: string
}
type Resolver = (v: { ok: boolean; reason: string }) => void

const Ctx = createContext<(o: ConfirmOptions) => Promise<{ ok: boolean; reason: string }>>(async () => ({ ok: false, reason: '' }))

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState('')
  const resolver = useRef<Resolver | null>(null)

  const confirm = useCallback((o: ConfirmOptions) => {
    setOpts(o)
    setTyped('')
    setReason('')
    return new Promise<{ ok: boolean; reason: string }>((resolve) => { resolver.current = resolve })
  }, [])

  const close = (ok: boolean) => {
    resolver.current?.({ ok, reason })
    resolver.current = null
    setOpts(null)
  }
  const blocked = (opts?.typeToConfirm && typed.trim() !== opts.typeToConfirm) || (opts?.reasonLabel && !reason.trim())

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Modal
        open={!!opts}
        onClose={() => close(false)}
        title={opts?.title ?? ''}
        size="sm"
        footer={
          <>
            <Button onClick={() => close(false)}>Annulla</Button>
            <Button variant={opts?.tone === 'primary' ? 'primary' : 'danger'} disabled={!!blocked} onClick={() => close(true)}>
              {opts?.confirmLabel}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {opts?.description && <div className="text-sm leading-relaxed text-muted">{opts.description}</div>}
          {opts?.reasonLabel && (
            <Field label={opts.reasonLabel} required>
              {(p) => <Textarea {...p} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus />}
            </Field>
          )}
          {opts?.typeToConfirm && (
            <Field label={`Per confermare digita “${opts.typeToConfirm}”`}>
              {(p) => <Input {...p} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}
            </Field>
          )}
        </div>
      </Modal>
    </Ctx.Provider>
  )
}

export const useConfirm = () => useContext(Ctx)
