import { useMemo } from 'react'
import type { Permission } from '@/types'
import { useDB } from '@/store/db'
import { useSession } from '@/store/session'

/** Utente corrente (reattivo a sessione, utenti, ruoli e personale) */
export function useCurrentUser() {
  const userId = useSession((s) => s.userId)
  const users = useDB((s) => s.users)
  const roles = useDB((s) => s.roles)
  const staff = useDB((s) => s.staff)
  return useMemo(() => {
    if (!userId) return null
    const user = users.find((u) => u.id === userId)
    if (!user || !user.active) return null
    const st = staff.find((x) => x.id === user.staffId)
    const role = roles.find((r) => r.id === user.roleId)
    if (!st || !role) return null
    return { user, staff: st, role, permissions: new Set<Permission>(role.permissions) }
  }, [userId, users, roles, staff])
}

export function useCan() {
  const cu = useCurrentUser()
  return useMemo(() => {
    const fn = (...perms: Permission[]) => !!cu && perms.every((p) => cu.permissions.has(p))
    fn.any = (...perms: Permission[]) => !!cu && perms.some((p) => cu.permissions.has(p))
    return fn
  }, [cu])
}
