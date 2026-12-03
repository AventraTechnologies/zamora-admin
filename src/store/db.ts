import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DB_VERSION, defaultSettings, generateDatabase, type Database } from '@/data/seed'
import { idbStorage } from './idbStorage'

type DBState = Database & {
  hydrated: boolean
  /** Applica modifiche parziali (le collezioni vanno sostituite, mai mutate) */
  commit: (patch: Partial<Database>) => void
  reset: () => void
}

const empty = (): Database => ({
  meta: { seededAt: '', version: 0 },
  roles: [], users: [], staff: [], leaves: [], holidays: [], rooms: [], patients: [], appointments: [],
  treatmentCategories: [], treatments: [], planItems: [], toothRecords: [], clinicalNotes: [], documents: [],
  medicines: [], prescriptions: [], inventoryCategories: [], inventory: [], movements: [], suppliers: [],
  purchaseOrders: [], equipment: [], invoices: [], payments: [], expenses: [], notifications: [], audit: [],
  settings: defaultSettings(new Date().getFullYear()),
})

export const useDB = create<DBState>()(
  persist(
    (set) => ({
      ...empty(),
      hydrated: false,
      commit: (patch) => set(patch),
      reset: () => set({ ...generateDatabase() }),
    }),
    {
      name: 'zamora-db',
      version: DB_VERSION,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ hydrated: _h, commit: _c, reset: _r, ...data }) => data,
      // Versione diversa → rigenera i dati demo (nessun dato reale da migrare nel prototipo)
      migrate: () => generateDatabase() as unknown as DBState,
      onRehydrateStorage: () => (state, error) => {
        if (error || !state || !state.meta?.seededAt) {
          useDB.setState({ ...generateDatabase(), hydrated: true })
        } else {
          useDB.setState({ hydrated: true })
        }
      },
    },
  ),
)

/** Accesso sincrono allo stato corrente (servizi) */
export const db = () => useDB.getState()
