import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { CalendarCheck2, Eye, EyeOff, FileHeart, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react'
import { useDB } from '@/store/db'
import { login } from '@/services/admin'
import { LogoMark } from '@/components/ui/Logo'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Form'
import { Avatar } from '@/components/ui/Avatar'
import { Callout } from '@/components/ui/Feedback'
import { cn } from '@/utils/cn'

const schema = z.object({
  email: z.string().trim().min(1, 'Inserisci l’email').email('Email non valida'),
  password: z.string().min(1, 'Inserisci la password'),
})
type Values = z.infer<typeof schema>

const DEMO_ORDER = ['super_admin', 'clinic_admin', 'dentist', 'receptionist', 'assistant', 'accountant', 'inventory_manager']

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const users = useDB((s) => s.users)
  const staff = useDB((s) => s.staff)
  const roles = useDB((s) => s.roles)
  const [error, setError] = useState<string | null>(null)
  const [show, setShow] = useState(false)
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema), mode: 'onBlur' })

  const demo = DEMO_ORDER.map((r) => users.find((u) => u.roleId === r && u.active)).filter(Boolean).map((u) => ({
    user: u!, staff: staff.find((s) => s.id === u!.staffId)!, role: roles.find((r) => r.id === u!.roleId)!,
  }))

  const onSubmit = async (v: Values) => {
    setError(null)
    try {
      await login(v.email, v.password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Accesso non riuscito')
    }
  }

  const fill = (email: string, pw: string) => {
    setValue('email', email, { shouldValidate: true })
    setValue('password', pw, { shouldValidate: true })
    setError(null)
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Pannello di marca */}
      <div className="relative hidden overflow-hidden bg-sidebar text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -top-40 -right-40 size-[520px] rounded-full bg-teal/15 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-48 -left-24 size-[460px] rounded-full bg-[#1c4a66]/60 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-3 px-12 pt-10">
          <LogoMark className="size-10" />
          <div className="leading-tight">
            <p className="font-display text-lg font-bold">Zamora</p>
            <p className="text-xs text-white/55">Gestionale dello studio</p>
          </div>
        </div>
        <div className="relative my-auto max-w-xl px-12">
          <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="font-display text-[40px] leading-[1.1] font-bold tracking-tight text-white">
            Lo studio, in ordine.<br />
            <span className="text-teal">Ogni giorno.</span>
          </motion.h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/65">
            Agenda, cartelle cliniche, odontogramma, magazzino e amministrazione dello Studio Dentistico Zamora in un unico spazio di lavoro.
          </p>
          <ul className="mt-10 grid gap-4 text-sm text-white/80">
            {[
              { icon: CalendarCheck2, t: 'Agenda per medico e sala, senza sovrapposizioni' },
              { icon: FileHeart, t: 'Cartella clinica con odontogramma FDI e storico' },
              { icon: ShieldCheck, t: 'Permessi per ruolo e registro di ogni accesso ai dati sanitari' },
            ].map(({ icon: I, t }) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-lg bg-white/[0.07] ring-1 ring-white/10"><I className="size-[18px] text-teal" /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative px-12 pb-8 text-xs text-white/40">Studio Dentistico Zamora · Via Privata Paolo Gerolamo Biumi 3, Milano</p>
      </div>

      {/* Modulo */}
      <div className="flex flex-col justify-center bg-white px-5 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark className="size-9" />
            <p className="font-display text-lg font-bold">Zamora Gestionale</p>
          </div>
          <h2 className="text-2xl font-bold">Accedi</h2>
          <p className="mt-1.5 text-sm text-muted">Usa le credenziali fornite dall’amministratore dello studio.</p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
            {error && <Callout tone="danger">{error}</Callout>}
            <Field label="Email" error={errors.email?.message}>
              {(p) => <Input {...p} {...register('email')} type="email" autoComplete="username" placeholder="nome@studio.it" />}
            </Field>
            <Field label="Password" error={errors.password?.message}>
              {(p) => (
                <div className="relative">
                  <Input {...p} {...register('password')} type={show ? 'text' : 'password'} autoComplete="current-password" className="pr-10" />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Nascondi password' : 'Mostra password'} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink">
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              )}
            </Field>
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting} icon={!isSubmitting && <LockKeyhole className="size-4" />}>
              Accedi al gestionale
            </Button>
          </form>

          <div className="mt-10">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="size-4 text-teal" />
              <p className="text-[13px] font-semibold">Account dimostrativi</p>
            </div>
            <p className="mb-3 text-xs text-muted">Scegli un ruolo per provare permessi diversi. Password demo: <code className="rounded bg-canvas px-1 py-0.5 text-ink">demo1234</code></p>
            <div className="grid gap-1.5">
              {demo.map(({ user, staff: s, role }) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => fill(user.email, user.demoPassword)}
                  className={cn('flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-left transition-colors hover:border-teal/50 hover:bg-teal-50/40')}
                >
                  <Avatar first={s.firstName} last={s.lastName} color={s.color} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{s.title ? `${s.title} ` : ''}{s.firstName} {s.lastName}</span>
                    <span className="block truncate text-xs text-muted">{role.name}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <p className="mt-8 text-[11.5px] leading-relaxed text-subtle">
            Prototipo dimostrativo: tutti i pazienti e i dati clinici sono fittizi. L’accesso è simulato nel browser; in produzione
            l’autenticazione avviene su un server sicuro con autenticazione a due fattori.
          </p>
        </div>
      </div>
    </div>
  )
}
