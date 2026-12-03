import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import type { Permission } from '@/types'
import { useCan } from '@/hooks/useAuth'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/Feedback'
import { Button } from '@/components/ui/Button'

/** Protezione di pagina: l'utente deve avere almeno uno dei permessi indicati */
export function Guard({ perms, children }: { perms: Permission[]; children: ReactNode }) {
  const can = useCan()
  if (!can.any(...perms)) return <Forbidden />
  return <>{children}</>
}

export function Forbidden() {
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <EmptyState
        icon={<Lock className="size-5" />}
        title="Accesso non consentito"
        description="Il tuo ruolo non prevede l’accesso a questa sezione. Se ti serve, chiedi all’amministratore dello studio di aggiornare i permessi."
        action={<Link to="/"><Button>Torna alla panoramica</Button></Link>}
      />
    </Card>
  )
}
