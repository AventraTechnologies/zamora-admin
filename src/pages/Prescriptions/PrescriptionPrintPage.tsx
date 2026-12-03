import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { useDB } from '@/store/db'
import { useVisiblePatientIdSet } from '@/hooks/data'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { StatusBadge } from '@/components/ui/Badge'
import { Forbidden } from '@/components/common/Guard'
import { LogoMark } from '@/components/ui/Logo'
import { prescriptionStatus } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { audit } from '@/services/context'
import { ageFrom } from '@/utils/date'
import { formatDate, formatDateLong, formatDateTime } from '@/utils/format'

export default function PrescriptionPrintPage() {
  const { id = '' } = useParams()
  const rx = useDB((s) => s.prescriptions.find((r) => r.id === id))
  const patient = useDB((s) => s.patients.find((p) => p.id === rx?.patientId))
  const dentist = useDB((s) => s.staff.find((p) => p.id === rx?.dentistId))
  const clinic = useDB((s) => s.settings.clinic)
  const visible = useVisiblePatientIdSet()
  useEffect(() => { if (rx) audit({ action: 'Prescrizione consultata', module: 'Prescrizioni', recordId: rx.id, recordLabel: rx.code }) }, [rx?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!rx || !patient) return <Card className="mx-auto mt-10 max-w-lg"><EmptyState title="Prescrizione non trovata" action={<Link to="/prescriptions"><Button>Torna alle prescrizioni</Button></Link>} /></Card>
  if (!visible.has(patient.id)) return <Forbidden />
  const invalid = rx.status === 'draft' || rx.status === 'cancelled'

  const print = () => {
    audit({ action: 'Prescrizione stampata', module: 'Prescrizioni', recordId: rx.id, recordLabel: rx.code })
    window.print()
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link to="/prescriptions"><Button variant="ghost" icon={<ArrowLeft className="size-4" />}>Prescrizioni</Button></Link>
        <StatusBadge def={prescriptionStatus[rx.status]} />
        <Button className="ml-auto" variant="primary" icon={<Printer className="size-4" />} onClick={print}>Stampa / Salva PDF</Button>
      </div>
      {invalid && <Callout tone="warning" className="no-print mb-4">{rx.status === 'draft' ? 'Bozza non firmata: la stampa riporta la dicitura “Bozza — non valida”.' : 'Prescrizione annullata: la stampa riporta la dicitura “Annullata”.'}</Callout>}

      <h1 className="sr-only">Prescrizione {rx.code}</h1>
      <article className="print-area relative overflow-hidden rounded-xl border border-line bg-white p-8 shadow-card sm:p-10">
        {invalid && <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center"><span className="-rotate-[24deg] text-6xl font-black tracking-widest text-danger/10 uppercase">{rx.status === 'draft' ? 'Bozza — non valida' : 'Annullata'}</span></div>}
        <header className="flex items-start justify-between gap-6 border-b border-line pb-6">
          <div className="flex items-center gap-3">
            {clinic.logoDataUrl ? <img src={clinic.logoDataUrl} alt="" className="h-12 w-auto" /> : <LogoMark className="size-11" />}
            <div>
              <p className="font-display text-lg font-bold">{clinic.name}</p>
              <p className="text-xs text-muted">{clinic.address}, {clinic.postalCode} {clinic.city} ({clinic.province})</p>
              <p className="text-xs text-muted">Tel. {clinic.phone} · {clinic.email}</p>
            </div>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono text-sm font-semibold">{rx.code}</p>
            <p className="text-muted">{formatDateLong(rx.date)}</p>
          </div>
        </header>

        <section className="grid gap-6 py-6 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-subtle uppercase">Paziente</p>
            <p className="mt-1 font-semibold">{fullName(patient)}</p>
            <p className="text-[13px] text-muted">Nato/a il {formatDate(patient.dob)} ({ageFrom(patient.dob)} anni)</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-subtle uppercase">Medico prescrittore</p>
            <p className="mt-1 font-semibold">{fullName(dentist, true)}</p>
            <p className="text-[13px] text-muted">{dentist?.specialization ?? dentist?.position}</p>
          </div>
        </section>

        <section>
          <p className="mb-3 font-display text-2xl font-bold text-primary">Rp/</p>
          <ol className="space-y-4">
            {rx.items.map((i, idx) => (
              <li key={i.id} className="rounded-lg border border-line p-4 break-inside-avoid">
                <p className="font-semibold">{idx + 1}. {i.medicineName}</p>
                <dl className="mt-2 grid grid-cols-3 gap-3 text-[13px]">
                  <div><dt className="text-xs text-muted">Dose</dt><dd>{i.dosage}</dd></div>
                  <div><dt className="text-xs text-muted">Frequenza</dt><dd>{i.frequency}</dd></div>
                  <div><dt className="text-xs text-muted">Durata</dt><dd>{i.duration}</dd></div>
                </dl>
                {i.instructions && <p className="mt-2 text-[13px]"><span className="text-muted">Istruzioni: </span>{i.instructions}</p>}
              </li>
            ))}
          </ol>
          {rx.notes && <p className="mt-4 text-[13px]"><span className="text-muted">Note: </span>{rx.notes}</p>}
        </section>

        <footer className="mt-12 flex items-end justify-between gap-6">
          <p className="max-w-xs text-[11px] text-subtle">Documento generato dal gestionale dello studio. Prototipo dimostrativo con dati fittizi: non valido come ricetta.</p>
          <div className="w-64 text-center">
            <div className="h-12 border-b border-ink/60" />
            <p className="mt-1 text-xs text-muted">Firma del medico</p>
            {rx.approvedAt && <p className="text-[11px] text-subtle">Approvata il {formatDateTime(rx.approvedAt)}</p>}
          </div>
        </footer>
      </article>
    </div>
  )
}
