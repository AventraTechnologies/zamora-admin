import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { KeyRound, Lock, Plus, RotateCcw, ShieldCheck, Trash2, Users } from 'lucide-react'
import type { Permission, Role, RoleId, UserAccount } from '@/types'
import { db, useDB } from '@/store/db'
import { useCan, useCurrentUser } from '@/hooks/useAuth'
import { PageHeader } from '@/components/common/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Callout } from '@/components/ui/Feedback'
import { Tabs } from '@/components/ui/Tabs'
import { Modal } from '@/components/ui/Overlay'
import { Checkbox, Field, Input, Select, Switch, Textarea } from '@/components/ui/Form'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { DEFAULT_ROLES, PERMISSION_GROUPS } from '@/lib/permissions'
import { fullName } from '@/services/derived'
import { deleteRole, resetRole, saveRole, saveUser } from '@/services/admin'
import { relativeTime } from '@/utils/format'
import { cn } from '@/utils/cn'

export default function RolesPage() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const tab = params.get('tab') === 'roles' || !can('users.manage') ? 'roles' : 'users'
  const setTab = (t: string) => { params.set('tab', t); setParams(params, { replace: true }) }
  const tabs = [
    { id: 'users', label: 'Utenti', icon: <Users />, hidden: !can('users.manage') },
    { id: 'roles', label: 'Ruoli e permessi', icon: <ShieldCheck />, hidden: !can('roles.manage') && !can('users.manage') },
  ]
  return (
    <div>
      <PageHeader title="Utenti e permessi" description="Account di accesso e controllo degli accessi basato sui ruoli" />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" layoutId="roles-tabs" />
      {tab === 'users' ? <UsersTab /> : <RolesTab />}
    </div>
  )
}

/* ───────────── Utenti ───────────── */
function UsersTab() {
  const users = useDB((s) => s.users)
  const staff = useDB((s) => s.staff)
  const roles = useDB((s) => s.roles)
  const me = useCurrentUser()
  const [edit, setEdit] = useState<UserAccount | 'new' | null>(null)
  const without = staff.filter((s) => s.status !== 'inactive' && !users.some((u) => u.staffId === s.id))
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <p className="text-[13px] text-muted">{users.filter((u) => u.active).length} account attivi su {users.length}</p>
        <Button size="sm" variant="primary" icon={<Plus className="size-3.5" />} disabled={!without.length} onClick={() => setEdit('new')}>Nuovo account</Button>
      </div>
      <ul className="divide-y divide-line">
        {users.map((u) => {
          const s = staff.find((x) => x.id === u.staffId)
          return (
            <li key={u.id}>
              <button type="button" onClick={() => setEdit(u)} className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left hover:bg-canvas">
                {s && <Avatar first={s.firstName} last={s.lastName} color={s.color} />}
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-medium">{fullName(s, true)} {u.id === me?.user.id && <Badge tone="teal" className="ml-1">Tu</Badge>}</p>
                  <p className="truncate text-xs text-muted">{u.email}</p>
                </div>
                <Badge tone={u.roleId === 'super_admin' ? 'violet' : 'primary'}>{roles.find((r) => r.id === u.roleId)?.name}</Badge>
                <span className="w-32 text-right text-xs text-muted">{u.lastLoginAt ? `Accesso ${relativeTime(u.lastLoginAt)}` : 'Mai entrato'}</span>
                <Badge tone={u.active ? 'success' : 'neutral'}>{u.active ? 'Attivo' : 'Disattivato'}</Badge>
              </button>
            </li>
          )
        })}
      </ul>
      <UserForm user={edit} onClose={() => setEdit(null)} candidates={without} />
    </Card>
  )
}

function UserForm({ user, onClose, candidates }: { user: UserAccount | 'new' | null; onClose: () => void; candidates: { id: string; firstName: string; lastName: string; email: string; roleId: RoleId; title?: string }[] }) {
  const toast = useToast()
  const roles = useDB((s) => s.roles)
  const staff = useDB((s) => s.staff)
  const me = useCurrentUser()
  const [f, setF] = useState({ staffId: '', email: '', roleId: 'assistant' as RoleId, active: true, password: '' })
  const [busy, setBusy] = useState(false)
  const isNew = user === 'new'
  useEffect(() => {
    if (!user) return
    if (user === 'new') { const c = candidates[0]; setF({ staffId: c?.id ?? '', email: c?.email ?? '', roleId: c?.roleId ?? 'assistant', active: true, password: '' }) }
    else setF({ staffId: user.staffId, email: user.email, roleId: user.roleId, active: user.active, password: '' })
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return null
  const self = !isNew && user.id === me?.user.id
  const submit = async () => {
    setBusy(true)
    try { await saveUser({ ...f, id: isNew ? undefined : user.id, password: f.password || undefined }); toast.success(isNew ? 'Account creato' : 'Account aggiornato'); onClose() } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  const s = staff.find((x) => x.id === f.staffId)
  return (
    <Modal open onClose={onClose} title={isNew ? 'Nuovo account' : `Account di ${fullName(s, true)}`} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{isNew ? 'Crea account' : 'Salva modifiche'}</Button></>}>
      <div className="space-y-4">
        {isNew && <Field label="Membro del personale" required>{(p) => <Select {...p} value={f.staffId} onChange={(e) => { const c = candidates.find((x) => x.id === e.target.value); setF({ ...f, staffId: e.target.value, email: c?.email ?? '', roleId: c?.roleId ?? f.roleId }) }}>{candidates.map((c) => <option key={c.id} value={c.id}>{fullName(c, true)}</option>)}</Select>}</Field>}
        <Field label="Email di accesso" required>{(p) => <Input {...p} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
        <Field label="Ruolo" hint={self ? 'Non puoi cambiare il ruolo del tuo account' : 'Il ruolo determina le funzioni e i dati accessibili'}>{(p) => <Select {...p} disabled={self} value={f.roleId} onChange={(e) => setF({ ...f, roleId: e.target.value as RoleId })}>{roles.filter((r) => r.id !== 'super_admin' || me?.role.id === 'super_admin').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>}</Field>
        <Field label={isNew ? 'Password iniziale' : 'Reimposta password'} required={isNew} hint={isNew ? 'Almeno 8 caratteri' : 'Lascia vuoto per non modificarla'}>{(p) => <Input {...p} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
        <Switch label="Account attivo" description={self ? 'Non puoi disattivare il tuo account' : 'Gli account disattivati non possono accedere'} disabled={self} checked={f.active} onChange={(v) => setF({ ...f, active: v })} />
        <Callout tone="warning">Solo demo: in produzione le credenziali sono gestite dal server (password cifrate, invito via email, autenticazione a due fattori).</Callout>
      </div>
    </Modal>
  )
}

/* ───────────── Ruoli ───────────── */
function RolesTab() {
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const roles = useDB((s) => s.roles)
  const users = useDB((s) => s.users)
  const [sel, setSel] = useState<string>(roles[1]?.id ?? roles[0].id)
  const role = roles.find((r) => r.id === sel) ?? roles[0]
  const [perms, setPerms] = useState<Set<Permission>>(new Set(role.permissions))
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  useEffect(() => setPerms(new Set(role.permissions)), [role])
  const editable = can('roles.manage') && !role.locked
  const dirty = useMemo(() => perms.size !== role.permissions.length || role.permissions.some((p) => !perms.has(p)), [perms, role])
  const toggle = (p: Permission) => setPerms((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n })
  const isDefault = DEFAULT_ROLES.some((d) => d.id === role.id)

  const save = async () => {
    setBusy(true)
    try { await saveRole({ id: role.id, name: role.name, description: role.description, permissions: [...perms] }); toast.success('Permessi aggiornati', `Valgono subito per gli utenti con ruolo ${role.name}.`) } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card className="h-fit">
        <ul className="p-2">
          {roles.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setSel(r.id)} className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left', r.id === sel ? 'bg-primary-50' : 'hover:bg-canvas')}>
                <div className="min-w-0 flex-1"><p className="truncate text-[13.5px] font-medium">{r.name}</p><p className="text-xs text-muted">{users.filter((u) => u.roleId === r.id).length} utenti · {r.permissions.length} permessi</p></div>
                {r.locked ? <Lock className="size-3.5 text-muted" aria-label="Bloccato" /> : !r.system && <Badge>Personalizzato</Badge>}
              </button>
            </li>
          ))}
        </ul>
        {can('roles.manage') && <div className="border-t border-line p-2"><Button variant="ghost" className="w-full" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nuovo ruolo</Button></div>}
      </Card>
      <Card>
        <div className="flex flex-wrap items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1"><h2 className="font-semibold">{role.name}</h2><p className="text-[13px] text-muted">{role.description}</p></div>
          {editable && (
            <div className="flex flex-wrap gap-2">
              {isDefault && <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={async () => { const r = await confirm({ title: `Ripristinare i permessi predefiniti di “${role.name}”?`, confirmLabel: 'Ripristina' }); if (r.ok) { try { await resetRole(role.id); toast.success('Permessi ripristinati') } catch (e) { toast.fromError(e) } } }}>Predefiniti</Button>}
              {!role.system && <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={async () => { const r = await confirm({ title: `Eliminare il ruolo “${role.name}”?`, confirmLabel: 'Elimina ruolo' }); if (r.ok) { try { await deleteRole(role.id); setSel(roles[0].id); toast.success('Ruolo eliminato') } catch (e) { toast.fromError(e) } } }}>Elimina</Button>}
              {dirty && <Button size="sm" variant="ghost" onClick={() => setPerms(new Set(role.permissions))}>Annulla modifiche</Button>}
              <Button size="sm" variant="primary" disabled={!dirty} loading={busy} onClick={save}>Salva permessi</Button>
            </div>
          )}
        </div>
        {role.locked && <div className="px-5 pt-4"><Callout>Il Super Amministratore ha sempre accesso completo e non può essere modificato.</Callout></div>}
        {!can('roles.manage') && <div className="px-5 pt-4"><Callout>Visualizzazione in sola lettura: per modificare i permessi serve il permesso “Gestire ruoli”.</Callout></div>}
        <div className="grid gap-x-8 gap-y-6 p-5 md:grid-cols-2">
          {PERMISSION_GROUPS.map((g) => (
            <fieldset key={g.group}>
              <legend className="mb-2 flex w-full items-center justify-between text-xs font-semibold tracking-wide text-subtle uppercase">
                {g.group}
                {editable && <button type="button" className="text-[11px] font-medium tracking-normal text-teal-700 normal-case hover:underline" onClick={() => { const all = g.items.every((i) => perms.has(i.key)); setPerms((s) => { const n = new Set(s); g.items.forEach((i) => (all ? n.delete(i.key) : n.add(i.key))); return n }) }}>{g.items.every((i) => perms.has(i.key)) ? 'Nessuno' : 'Tutti'}</button>}
              </legend>
              <div className="space-y-2">
                {g.items.map((i) => (
                  <Checkbox key={i.key} checked={perms.has(i.key)} disabled={!editable} onChange={() => toggle(i.key)}
                    label={<span className="inline-flex items-center gap-1.5">{i.label}{i.sensitive && <Badge tone="warning">Sensibile</Badge>}</span>} />
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <p className="border-t border-line px-5 py-3 text-xs text-muted"><KeyRound className="mr-1 inline size-3.5" />I permessi sono verificati anche dal livello dati: nascondere una voce di menu non basta per accedere ai dati.</p>
      </Card>
      <NewRoleModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => setSel(id)} />
    </div>
  )
}

function NewRoleModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast()
  const roles = useDB((s) => s.roles)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [base, setBase] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setName(''); setDescription(''); setBase('') } }, [open])
  const submit = async () => {
    if (!name.trim()) return toast.error('Inserisci il nome del ruolo')
    setBusy(true)
    try {
      const before = new Set(roles.map((r) => r.id))
      await saveRole({ name, description, permissions: [...(roles.find((r) => r.id === base)?.permissions ?? ['dashboard.view', 'notifications.view'])] })
      const created = db().roles.find((r: Role) => !before.has(r.id))
      toast.success('Ruolo creato', name); onClose(); if (created) onCreated(created.id)
    } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Nuovo ruolo" size="sm" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>Crea ruolo</Button></>}>
      <div className="space-y-4">
        <Field label="Nome" required>{(p) => <Input {...p} data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder="es. Tirocinante" />}</Field>
        <Field label="Descrizione">{(p) => <Textarea {...p} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
        <Field label="Parti dai permessi di" hint="Potrai modificarli subito dopo">{(p) => <Select {...p} value={base} onChange={(e) => setBase(e.target.value)}><option value="">Nessuno (solo dashboard)</option>{roles.filter((r) => !r.locked).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>}</Field>
      </div>
    </Modal>
  )
}

