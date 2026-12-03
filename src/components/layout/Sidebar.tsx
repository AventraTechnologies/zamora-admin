import { useMyNotifications } from '@/hooks/data'
import { NavLink, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { cn } from '@/utils/cn'
import { useCurrentUser } from '@/hooks/useAuth'
import { useUI } from '@/store/session'
import { visibleNav } from './nav'
import { LogoMark } from '@/components/ui/Logo'
import { Avatar } from '@/components/ui/Avatar'
import { logout } from '@/services/admin'

export function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const cu = useCurrentUser()
  const toggle = useUI((s) => s.toggleSidebar)
  const unread = useMyNotifications().filter((n) => !n.read).length
  const navigate = useNavigate()
  if (!cu) return null
  const groups = visibleNav((p) => cu.permissions.has(p))

  return (
    <div className="flex h-full flex-col bg-sidebar text-white">
      <div className={cn('flex h-16 shrink-0 items-center gap-2.5 border-b border-white/[0.06]', collapsed ? 'justify-center px-2' : 'px-5')}>
        <LogoMark className="size-8 shrink-0" />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate font-display text-[15px] font-bold tracking-tight">Zamora</p>
            <p className="truncate text-[11px] text-white/50">Gestionale studio</p>
          </div>
        )}
      </div>

      <nav aria-label="Navigazione principale" className="sidebar-scroll flex-1 overflow-y-auto px-3 py-4">
        {groups.map((g) => (
          <div key={g.label} className="mb-5 last:mb-0">
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden />
            ) : (
              <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold tracking-[0.08em] text-white/35 uppercase">{g.label}</p>
            )}
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <li key={it.to}>
                  <NavLink
                    to={it.to}
                    end={it.to === '/'}
                    onClick={onNavigate}
                    title={collapsed ? it.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-lg text-[13.5px] font-medium transition-colors',
                        collapsed ? 'size-10 justify-center' : 'h-9 px-2.5',
                        isActive ? 'bg-white/[0.09] text-white' : 'text-white/65 hover:bg-white/[0.05] hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <motion.span layoutId="nav-active" className="absolute top-1.5 bottom-1.5 -left-3 w-[3px] rounded-r-full bg-teal" transition={{ duration: 0.22 }} />}
                        <it.icon className={cn('size-[18px] shrink-0', isActive ? 'text-teal' : 'text-white/55 group-hover:text-white/80')} aria-hidden />
                        {!collapsed && <span className="truncate">{it.label}</span>}
                        {it.to === '/notifications' && unread > 0 && (
                          <span className={cn('rounded-full bg-teal text-[10.5px] font-semibold tabular text-white', collapsed ? 'absolute top-1 right-1 size-2 p-0 text-[0px]' : 'ml-auto px-1.5 py-px')}>
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/[0.06] p-3">
        <div className={cn('flex items-center gap-2.5 rounded-lg', collapsed ? 'flex-col' : 'p-1.5')}>
          <Avatar first={cu.staff.firstName} last={cu.staff.lastName} color={cu.staff.color} size="sm" />
          {!collapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-medium">{cu.staff.title ? `${cu.staff.title} ` : ''}{cu.staff.lastName}</p>
              <p className="truncate text-[11px] text-white/50">{cu.role.name}</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => { logout(); navigate('/login') }}
            title="Esci"
            aria-label="Esci"
            className="grid size-8 place-items-center rounded-md text-white/55 hover:bg-white/[0.07] hover:text-white"
          >
            <LogOut className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={toggle}
          className={cn('mt-2 hidden h-8 w-full items-center gap-2 rounded-md px-2.5 text-[12px] text-white/45 hover:bg-white/[0.05] hover:text-white/80 lg:flex', collapsed && 'justify-center px-0')}
          title={collapsed ? 'Espandi menu' : 'Comprimi menu'}
          aria-label={collapsed ? 'Espandi menu' : 'Comprimi menu'}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <><PanelLeftClose className="size-4" /> Comprimi</>}
        </button>
      </div>
    </div>
  )
}
