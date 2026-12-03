import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BellOff, CheckCheck, Circle, CircleDot, ExternalLink, RefreshCw, Trash2 } from 'lucide-react'
import type { NotificationCategory } from '@/types'
import { useMyNotifications } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { FilterSelect } from '@/components/common/SearchInput'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { Segmented } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { notificationCategory } from '@/lib/labels'
import { deleteNotification, markAllNotificationsRead, markNotificationRead, syncSystemAlerts } from '@/services/admin'
import { formatDateTime, relativeTime } from '@/utils/format'
import { cn } from '@/utils/cn'

export default function NotificationsPage() {
  const all = useMyNotifications()
  const toast = useToast()
  const navigate = useNavigate()
  const [scope, setScope] = useState<'all' | 'unread'>('all')
  const [cat, setCat] = useState('all')
  const [limit, setLimit] = useState(50)
  const list = useMemo(() => all.filter((n) => (scope === 'all' || !n.read) && (cat === 'all' || n.category === cat)), [all, scope, cat])
  const unread = all.filter((n) => !n.read).length
  const cats = (Object.keys(notificationCategory) as NotificationCategory[]).filter((c) => all.some((n) => n.category === c))

  // Raggruppamento per giorno
  const groups = useMemo(() => {
    const m = new Map<string, typeof list>()
    const today = new Date().toDateString()
    const yesterday = new Date(Date.now() - 86400000).toDateString()
    for (const n of list.slice(0, limit)) {
      const d = new Date(n.at).toDateString()
      const k = d === today ? 'Oggi' : d === yesterday ? 'Ieri' : new Date(n.at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
      m.set(k, [...(m.get(k) ?? []), n])
    }
    return [...m.entries()]
  }, [list, limit])

  return (
    <div>
      <PageHeader title="Notifiche" description={`${unread} da leggere · avvisi interni del gestionale`}
        actions={<>
          <Button icon={<RefreshCw className="size-4" />} onClick={() => { syncSystemAlerts(); toast.success('Avvisi aggiornati', 'Scorte, scadenze e fatture ricontrollate.') }}>Aggiorna avvisi</Button>
          <Button variant="primary" icon={<CheckCheck className="size-4" />} disabled={!unread} onClick={() => { markAllNotificationsRead(all.map((n) => n.id)); toast.success('Tutte le notifiche segnate come lette') }}>Segna tutte come lette</Button>
        </>} />
      <Callout className="mb-4">Le notifiche sono interne al gestionale. Nessun SMS, WhatsApp o email viene inviato automaticamente: i promemoria per i pazienti si preparano dalla scheda dell’appuntamento. <Link to="/appointments?filter=reminders" className="font-medium underline">Vedi promemoria da inviare</Link></Callout>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <Segmented value={scope} onChange={setScope} options={[{ value: 'all', label: 'Tutte' }, { value: 'unread', label: `Da leggere (${unread})` }]} />
          <FilterSelect label="Categoria" value={cat} onChange={setCat} options={[{ value: 'all', label: 'Tutte le categorie' }, ...cats.map((c) => ({ value: c, label: notificationCategory[c].label }))]} />
        </div>
        {list.length === 0 ? <EmptyState icon={<BellOff className="size-5" />} title={scope === 'unread' ? 'Nessuna notifica da leggere' : 'Nessuna notifica'} description="Sei in pari." /> : (
          <div>
            {groups.map(([day, items]) => (
              <section key={day}>
                <p className="sticky top-16 z-[1] border-b border-line bg-canvas/90 px-5 py-1.5 text-[11.5px] font-semibold tracking-wide text-muted uppercase backdrop-blur">{day}</p>
                <ul className="divide-y divide-line">
                  {items.map((n) => (
                    <li key={n.id} className={cn('group flex items-start gap-3 px-5 py-3.5', !n.read && 'bg-teal-50/40')}>
                      <button type="button" onClick={() => markNotificationRead(n.id, !n.read)} aria-label={n.read ? 'Segna come da leggere' : 'Segna come letta'} title={n.read ? 'Segna come da leggere' : 'Segna come letta'} className="mt-0.5 text-teal hover:text-teal-700">
                        {n.read ? <Circle className="size-4 text-line-strong" /> : <CircleDot className="size-4" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className={cn('text-[13.5px]', !n.read && 'font-semibold')}>{n.title}</p>
                          <Badge tone={notificationCategory[n.category].tone}>{notificationCategory[n.category].label}</Badge>
                        </div>
                        <p className="mt-0.5 text-[13px] text-muted">{n.body}</p>
                        <p className="mt-1 text-[11.5px] text-subtle" title={formatDateTime(n.at)}>{relativeTime(n.at)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {n.link && <Button size="sm" variant="ghost" icon={<ExternalLink className="size-3.5" />} onClick={() => { markNotificationRead(n.id); navigate(n.link!) }}>Apri</Button>}
                        <IconButton size="sm" label="Elimina notifica" onClick={() => { deleteNotification(n.id); toast.info('Notifica eliminata') }}><Trash2 className="size-4" /></IconButton>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {list.length > limit && <div className="border-t border-line p-3 text-center"><Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + 50)}>Mostra altre</Button></div>}
          </div>
        )}
      </Card>
    </div>
  )
}
