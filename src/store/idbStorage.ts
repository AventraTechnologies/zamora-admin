import type { StateStorage } from 'zustand/middleware'

/**
 * Persistenza locale su IndexedDB (più capiente di localStorage).
 * SOLO DEMO: i dati restano nel browser di chi usa il prototipo. In produzione i dati
 * sanitari risiedono su un backend cifrato, con backup e controllo degli accessi.
 */
const DB_NAME = 'zamora-gestionale'
const STORE = 'kv'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

let dbPromise: Promise<IDBDatabase> | null = null
const db = () => (dbPromise ??= open())

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(STORE, mode)
        const req = fn(t.objectStore(STORE))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

export const idbStorage: StateStorage = {
  getItem: async (name) => {
    try {
      return ((await tx('readonly', (s) => s.get(name))) as string | undefined) ?? null
    } catch {
      return localStorage.getItem(name)
    }
  },
  setItem: async (name, value) => {
    try {
      await tx('readwrite', (s) => s.put(value, name))
    } catch {
      /* fallback silenzioso: la demo continua in memoria */
    }
  },
  removeItem: async (name) => {
    try {
      await tx('readwrite', (s) => s.delete(name))
    } catch {
      localStorage.removeItem(name)
    }
  },
}
