import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useDB } from '@/store/db'
import { useCan, useCurrentUser } from '@/hooks/useAuth'
import { ToastProvider } from '@/components/ui/Toast'
import { ConfirmProvider } from '@/components/ui/Confirm'
import { MainLayout } from '@/components/layout/MainLayout'
import { Guard } from '@/components/common/Guard'
import { Skeleton } from '@/components/ui/Feedback'
import { LogoMark } from '@/components/ui/Logo'
import { firstAllowedPath } from '@/components/layout/nav'
import type { Permission } from '@/types'
import LoginPage from '@/pages/Auth/LoginPage'

const Dashboard = lazy(() => import('@/pages/Dashboard/DashboardPage'))
const Patients = lazy(() => import('@/pages/Patients/PatientsPage'))
const PatientProfile = lazy(() => import('@/pages/Patients/PatientProfilePage'))
const Appointments = lazy(() => import('@/pages/Appointments/AppointmentsPage'))
const Calendar = lazy(() => import('@/pages/Calendar/CalendarPage'))
const Treatments = lazy(() => import('@/pages/Treatments/TreatmentsPage'))
const Records = lazy(() => import('@/pages/PatientRecords/RecordsPage'))
const Prescriptions = lazy(() => import('@/pages/Prescriptions/PrescriptionsPage'))
const PrescriptionPrint = lazy(() => import('@/pages/Prescriptions/PrescriptionPrintPage'))
const Staff = lazy(() => import('@/pages/Staff/StaffPage'))
const StaffProfile = lazy(() => import('@/pages/Staff/StaffProfilePage'))
const Inventory = lazy(() => import('@/pages/Inventory/InventoryPage'))
const Medicines = lazy(() => import('@/pages/Medicines/MedicinesPage'))
const Suppliers = lazy(() => import('@/pages/Suppliers/SuppliersPage'))
const Equipment = lazy(() => import('@/pages/Equipment/EquipmentPage'))
const Billing = lazy(() => import('@/pages/Billing/BillingPage'))
const InvoiceDetail = lazy(() => import('@/pages/Billing/InvoiceDetailPage'))
const Payments = lazy(() => import('@/pages/Payments/PaymentsPage'))
const Expenses = lazy(() => import('@/pages/Expenses/ExpensesPage'))
const Finance = lazy(() => import('@/pages/Finance/FinancePage'))
const Analytics = lazy(() => import('@/pages/Analytics/AnalyticsPage'))
const Reports = lazy(() => import('@/pages/Reports/ReportsPage'))
const Notifications = lazy(() => import('@/pages/Notifications/NotificationsPage'))
const Roles = lazy(() => import('@/pages/Settings/RolesPage'))
const Settings = lazy(() => import('@/pages/Settings/SettingsPage'))
const Audit = lazy(() => import('@/pages/Settings/AuditPage'))

function PageFallback() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Caricamento">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  )
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-sidebar">
      <div className="flex flex-col items-center gap-4 text-white/70">
        <LogoMark className="size-12 animate-pulse" />
        <p className="text-sm">Preparazione dei dati dimostrativi…</p>
      </div>
    </div>
  )
}

function G({ perms, children }: { perms: Permission[]; children: ReactNode }) {
  return <Guard perms={perms}><Suspense fallback={<PageFallback />}>{children}</Suspense></Guard>
}

function Home() {
  const can = useCan()
  if (can('dashboard.view')) return <G perms={['dashboard.view']}><Dashboard /></G>
  return <Navigate to={firstAllowedPath((p) => can(p))} replace />
}

function LoginRoute() {
  const cu = useCurrentUser()
  return cu ? <Navigate to="/" replace /> : <LoginPage />
}

export function App() {
  const hydrated = useDB((s) => s.hydrated)
  if (!hydrated) return <Splash />
  return (
    <ToastProvider>
      <ConfirmProvider>
        <BrowserRouter basename="/admin">
          <Routes>
            <Route path="/login" element={<LoginRoute />} />
            <Route element={<MainLayout />}>
              <Route index element={<Home />} />
              <Route path="patients" element={<G perms={['patients.view']}><Patients /></G>} />
              <Route path="patients/:id" element={<G perms={['patients.view']}><PatientProfile /></G>} />
              <Route path="appointments" element={<G perms={['appointments.view']}><Appointments /></G>} />
              <Route path="calendar" element={<G perms={['appointments.view']}><Calendar /></G>} />
              <Route path="treatments" element={<G perms={['treatments.view']}><Treatments /></G>} />
              <Route path="records" element={<G perms={['clinical.view']}><Records /></G>} />
              <Route path="prescriptions" element={<G perms={['prescriptions.view']}><Prescriptions /></G>} />
              <Route path="prescriptions/:id/print" element={<G perms={['prescriptions.view']}><PrescriptionPrint /></G>} />
              <Route path="staff" element={<G perms={['staff.view']}><Staff /></G>} />
              <Route path="staff/:id" element={<G perms={['staff.view']}><StaffProfile /></G>} />
              <Route path="inventory" element={<G perms={['inventory.view']}><Inventory /></G>} />
              <Route path="medicines" element={<G perms={['medicines.view']}><Medicines /></G>} />
              <Route path="suppliers" element={<G perms={['suppliers.view']}><Suppliers /></G>} />
              <Route path="purchases" element={<Navigate to="/suppliers?tab=orders" replace />} />
              <Route path="equipment" element={<G perms={['equipment.view']}><Equipment /></G>} />
              <Route path="billing" element={<G perms={['billing.view']}><Billing /></G>} />
              <Route path="billing/:id" element={<G perms={['billing.view']}><InvoiceDetail /></G>} />
              <Route path="payments" element={<G perms={['payments.manage', 'billing.view']}><Payments /></G>} />
              <Route path="expenses" element={<G perms={['expenses.view']}><Expenses /></G>} />
              <Route path="finance" element={<G perms={['finance.view']}><Finance /></G>} />
              <Route path="analytics" element={<G perms={['analytics.view']}><Analytics /></G>} />
              <Route path="reports" element={<G perms={['reports.view']}><Reports /></G>} />
              <Route path="notifications" element={<G perms={['notifications.view']}><Notifications /></G>} />
              <Route path="roles" element={<G perms={['users.manage', 'roles.manage']}><Roles /></G>} />
              <Route path="settings" element={<G perms={['settings.manage']}><Settings /></G>} />
              <Route path="audit" element={<G perms={['audit.view']}><Audit /></G>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ConfirmProvider>
    </ToastProvider>
  )
}
