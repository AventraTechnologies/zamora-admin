import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/**
 * Sessione DEMO in sessionStorage (si chiude con la scheda).
 * In produzione: token JWT di breve durata + refresh token in cookie httpOnly, gestiti dal backend.
 */
type SessionState = {
  userId: string | null
  loginAt: string | null
  lastActivity: number
  login: (userId: string) => void
  logout: () => void
  touch: () => void
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      userId: null,
      loginAt: null,
      lastActivity: Date.now(),
      login: (userId) => set({ userId, loginAt: new Date().toISOString(), lastActivity: Date.now() }),
      logout: () => set({ userId: null, loginAt: null }),
      touch: () => set({ lastActivity: Date.now() }),
    }),
    { name: 'zamora-session', storage: createJSONStorage(() => sessionStorage) },
  ),
)

type UIState = {
  sidebarCollapsed: boolean
  toggleSidebar: () => void
}
export const useUI = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    { name: 'zamora-ui' },
  ),
)
