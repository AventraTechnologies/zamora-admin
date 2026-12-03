import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Appointment } from '@/types'
import { useCan } from '@/hooks/useAuth'
import { AppointmentForm, type AppointmentDefaults } from './AppointmentForm'
import { AppointmentDetail } from './AppointmentDetail'

/** Gestisce pannelli di dettaglio e modulo, sincronizzati con l'URL (?open=, ?new=1&patient=) */
export function useAppointmentPanels() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const [form, setForm] = useState<{ open: boolean; appointment?: Appointment; defaults?: AppointmentDefaults }>({ open: false })
  const detailId = params.get('open')

  useEffect(() => {
    if (params.get('new') === '1') {
      if (can('appointments.manage')) setForm({ open: true, defaults: { patientId: params.get('patient') ?? undefined } })
      params.delete('new')
      params.delete('patient')
      setParams(params, { replace: true })
    }
  }, [params, setParams, can])

  const openDetail = (id: string) => { params.set('open', id); setParams(params) }
  const closeDetail = () => { params.delete('open'); setParams(params, { replace: true }) }
  const openNew = (defaults?: AppointmentDefaults) => setForm({ open: true, defaults })
  const openEdit = (a: Appointment) => setForm({ open: true, appointment: a })

  const panels = (
    <>
      <AppointmentDetail appointmentId={detailId} onClose={closeDetail} onEdit={(a) => openEdit(a)} />
      <AppointmentForm open={form.open} appointment={form.appointment} defaults={form.defaults} onClose={() => setForm({ open: false })} onSaved={(a) => { if (!form.appointment) openDetail(a.id) }} />
    </>
  )
  return { openDetail, openNew, openEdit, panels }
}
