import { useMyNotifications } from '@/hooks/data'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, CalendarPlus, CheckCheck, FilePlus2, LogOut, Menu as MenuIcon, PackagePlus, Pill, Plus, Search, Settings, ShieldCheck, UserPlus, UserRound, Users2 } from 'lucide-react'
import { useCurrentUser, useCan } from '@/hooks/useAuth'
import { Menu } from '@/components/ui/Menu'
import { Avatar } from '@/components/ui/Avatar'
import { Button, IconButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { logout, markAllNotificationsRead, markNotificationRead } from '@/services/admin'
import { formatDateLong, relativeTime } from '@/utils/format'
import { notificationCategory } from '@/lib/labels'
import { cn } from '@/utils/cn'
import { CommandPalette } from './CommandPalette'
import { QUICK_ACTIONS } from './quickActions'

const QA_ICONS: Record<string, React.ReactNode> = {
  'qa-patient': <UserPlus />, 'qa-appointment': <CalendarPlus />, 'qa-invoice': <FilePlus2 />, 'qa-inventory': <PackagePlus />, 'qa-staff': <Users2 />, 'qa-prescription': <Pill />,
}

function NotificationsPopover() {
  const [open, setOpen] = useState(false)
  const notifications = useMyNotifications()
  const unread = notifications.filter((n) => !n.read).length
  const navigate = useNavigate()
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  const latest = [...notifications].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7)
  return (
    <div ref={wrap} className="relative">
      <IconButton label={`Notifiche${unread ? ` (${unread} da leggere)` : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Bell className="size-[18px]" />
        {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-danger ring-2 ring-white" />}
      </IconButton>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.14 }}
            className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-xl border border-line bg-white shadow-pop sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold">Notifiche {unread > 0 && <span className="ml-1 text-muted">({unread})</span>}</p>
              <button type="button" disabled={!unread} onClick={() => markAllNotificationsRead(notifications.map((n) => n.id))} className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline disabled:text-subtle disabled:no-underline">
                <CheckCheck className="size-3.5" /> Segna tutte come lette
              </button>
            </div>
            <ul className="scroll-thin max-h-[60vh] divide-y divide-line overflow-y-auto">
              {latest.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">Nessuna notifica.</li>}
              {latest.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => { markNotificationRead(n.id); setOpen(false); if (n.link) navigate(n.link) }}
                    className={cn('flex w-full gap-3 px-4 py-3 text-left hover:bg-canvas', !n.read && 'bg-teal-50/40')}
                  >
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-teal')} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">{n.title}</span>
                        <span className="shrink-0 text-[11px] text-subtle">{relativeTime(n.at)}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.body}</span>
                      <Badge tone={notificationCategory[n.category].tone} className="mt-1.5">{notificationCategory[n.category].label}</Badge>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-line py-2.5 text-center text-[13px] font-medium text-teal-700 hover:bg-canvas">
              Apri il centro notifiche
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Header({ onOpenMobile }: { onOpenMobile: () => void }) {
  const cu = useCurrentUser()
  const can = useCan()
  const navigate = useNavigate()
  const [search, setSearch] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true) }
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) { e.preventDefault(); setSearch(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!cu) return null
  const quick = QUICK_ACTIONS.filter((a) => can(a.perm))
  const isMac = navigator.platform.toLowerCase().includes('mac')

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-white/85 px-3 backdrop-blur-md sm:gap-3 sm:px-6">
      <IconButton label="Apri menu" className="lg:hidden" onClick={onOpenMobile}>
        <MenuIcon className="size-5" />
      </IconButton>

      <button
        type="button"
        onClick={() => setSearch(true)}
        className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-line bg-canvas/70 px-3 text-left text-[13px] text-subtle transition-colors hover:border-line-strong hover:bg-white sm:max-w-md"
        aria-label="Ricerca globale"
      >
        <Search className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="truncate">Cerca pazienti, appuntamenti, fatture…</span>
        <kbd className="ml-auto hidden rounded border border-line bg-white px-1.5 py-0.5 font-sans text-[10.5px] text-muted sm:inline">{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </button>

      <p className="ml-auto hidden text-[13px] text-muted capitalize xl:block">{formatDateLong(new Date())}</p>

      {quick.length > 0 && (
        <Menu
          width={250}
          trigger={(p) => (
            <Button {...p} variant="primary" icon={<Plus className="size-4" />} className="max-sm:w-9 max-sm:px-0" aria-label="Azioni rapide">
              <span className="max-sm:hidden">Nuovo</span>
            </Button>
          )}
          items={[{ type: 'label', label: 'Azioni rapide' }, ...quick.map((a) => ({ label: a.label, icon: QA_ICONS[a.id], onSelect: () => navigate(a.to) }))]}
        />
      )}

      {can('notifications.view') && <NotificationsPopover />}

      <Menu
        width={240}
        trigger={(p) => (
          <button {...p} type="button" aria-label="Menu profilo" className="flex items-center gap-2 rounded-full p-0.5 hover:ring-4 hover:ring-primary-50">
            <Avatar first={cu.staff.firstName} last={cu.staff.lastName} color={cu.staff.color} size="sm" />
          </button>
        )}
        items={[
          { type: 'label', label: `${cu.staff.firstName} ${cu.staff.lastName} · ${cu.role.name}` },
          { label: 'Il mio profilo', icon: <UserRound />, onSelect: () => navigate(`/staff/${cu.staff.id}`), disabled: !can('staff.view') },
          ...(can('settings.manage') ? [{ label: 'Impostazioni', icon: <Settings />, onSelect: () => navigate('/settings') }] : []),
          ...(can.any('users.manage', 'roles.manage') ? [{ label: 'Utenti e permessi', icon: <ShieldCheck />, onSelect: () => navigate('/roles') }] : []),
          { type: 'separator' },
          { label: 'Esci', icon: <LogOut />, danger: true, onSelect: () => { logout(); navigate('/login') } },
        ]}
      />

      <CommandPalette open={search} onClose={() => setSearch(false)} />
    </header>
  )
}
