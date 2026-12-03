import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useCurrentUser } from '@/hooks/useAuth'
import { useSession, useUI } from '@/store/session'
import { useDB } from '@/store/db'
import { cn } from '@/utils/cn'
import { SidebarContent } from './Sidebar'
import { Header } from './Header'
import { logout, syncSystemAlerts } from '@/services/admin'
import { useToast } from '@/components/ui/Toast'

/** Logout automatico per inattività (impostazioni → sistema) */
function useIdleTimeout() {
  const timeoutMin = useDB((s) => s.settings.system.sessionTimeoutMin)
  const navigate = useNavigate()
  const toast = useToast()
  useEffect(() => {
    let last = 0
    const touch = () => {
      const now = Date.now()
      if (now - last > 15000) { last = now; useSession.getState().touch() }
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'pointermove'] as const
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const iv = window.setInterval(() => {
      const idle = Date.now() - useSession.getState().lastActivity
      if (idle > timeoutMin * 60000) {
        logout('timeout')
        toast.info('Sessione scaduta', 'Per proteggere i dati dei pazienti sei stato disconnesso per inattività.')
        navigate('/login')
      }
    }, 20000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch))
      window.clearInterval(iv)
    }
  }, [timeoutMin, navigate, toast])
}

export function MainLayout() {
  const cu = useCurrentUser()
  const collapsed = useUI((s) => s.sidebarCollapsed)
  const [mobile, setMobile] = useState(false)
  const location = useLocation()
  useIdleTimeout()
  useEffect(() => setMobile(false), [location.pathname])
  useEffect(() => {
    if (cu) syncSystemAlerts()
  }, [cu])

  if (!cu) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  return (
    <div className="flex min-h-dvh">
      <aside className={cn('no-print fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-200 lg:block', collapsed ? 'w-[72px]' : 'w-64')}>
        <SidebarContent collapsed={collapsed} />
      </aside>

      <AnimatePresence>
        {mobile && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <motion.div className="absolute inset-0 bg-[#0b1d29]/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobile(false)} />
            <motion.div className="absolute inset-y-0 left-0 w-[min(288px,85vw)] shadow-panel" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
              <SidebarContent collapsed={false} onNavigate={() => setMobile(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className={cn('flex min-w-0 flex-1 flex-col transition-[padding] duration-200', collapsed ? 'lg:pl-[72px]' : 'lg:pl-64')}>
        <Header onOpenMobile={() => setMobile(true)} />
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
        <footer className="no-print border-t border-line px-6 py-3 text-center text-[11.5px] text-subtle">
          Prototipo dimostrativo con dati fittizi · I dati sono salvati solo in questo browser · Non utilizzare con dati reali di pazienti
        </footer>
      </div>
    </div>
  )
}
