# Studio Dentistico Zamora — Gestionale (prototipo)

Pannello di amministrazione per lo Studio Dentistico Zamora (Via Privata Paolo Gerolamo Biumi 3, Milano), servito su **`/admin`** come applicazione separata dal sito pubblico (`../zamora`, non modificato).

> **Prototipo dimostrativo con dati fittizi.** I dati sono salvati solo nel browser (IndexedDB). Non è un sistema conforme al GDPR e non va usato con dati reali di pazienti.

## Avvio

```bash
npm install
npm run dev        # http://localhost:5174/admin/
npm run build      # build di produzione in dist/ (base: /admin/)
npx tsc -p tsconfig.app.json --noEmit   # controllo tipi
```

Per pubblicarlo accanto al sito, copiare `dist/` nella cartella `/admin` del server e configurare il fallback SPA (`/admin/*` → `/admin/index.html`).

## Account demo

Password per tutti: `demo1234`

| Email | Ruolo |
|---|---|
| elena.marchetti@zamora.demo | Super Amministratore (odontoiatra) |
| luca.bernardi@zamora.demo | Odontoiatra (vede solo i propri pazienti) |
| giulia.ferri@zamora.demo | Segreteria |
| francesca.villa@zamora.demo | Contabilità |

Gli altri account sono in **Utenti e permessi**. Per tornare ai dati iniziali: **Impostazioni → Dati demo → Reimposta**.

## Moduli

- **Dashboard**: KPI, agenda del giorno, avvisi, grafici
- **Pazienti**: profilo a schede (anamnesi, odontogramma FDI, appuntamenti, piani di cura, prescrizioni, fatture, documenti, note e comunicazioni)
- **Appuntamenti e agenda**: viste giorno, settimana, mese, per medico e per sala; trascinamento per spostare; controllo conflitti di medico, sala e paziente; turni, ferie e festività
- **Trattamenti**: listino, categorie, piani di cura · **Cartelle cliniche** · **Prescrizioni** (bozza, firma, stampa)
- **Personale**: turni, assenze, chiusure · **Magazzino** e **Farmaci** con registro movimenti · **Fornitori e ordini** (approvazione e ricezione) · **Attrezzature** e manutenzioni
- **Fatture** (IVA e bollo configurabili), **Pagamenti** parziali con storno, **Spese**, **Report finanziari**
- **Statistiche**, **Report** (stampa e CSV), **Notifiche**, **Utenti e permessi**, **Impostazioni**, **Registro attività**

## Architettura

- React 19, TypeScript, Vite, Tailwind v4, React Router 7, Zustand (persistenza su IndexedDB), TanStack Table, Recharts, React Hook Form e Zod, Framer Motion, Lucide
- `src/services/*`: livello dati che simula un'API. Ogni operazione:
  1. verifica il permesso (`requirePerm`)
  2. valida i dati
  3. salva
  4. scrive nel registro attività

  Nascondere le voci di menu non basta: anche le pagine e i servizi controllano i permessi.
- `src/data/seed.ts`: generatore deterministico di dati fittizi. Cambiando `DB_VERSION` i dati vengono rigenerati.
- `src/lib/permissions.ts`: catalogo dei permessi e ruoli predefiniti, modificabili da *Utenti e permessi*.

## Vincoli rispettati

- **Messaggi ai pazienti.** Nessun SMS, WhatsApp o email viene inviato o dichiarato consegnato. I messaggi vengono preparati e lo staff li apre manualmente (link `wa.me` o `mailto:`), con stato "aperto manualmente".
- **Prescrizioni.** Il sistema non suggerisce farmaci né dosaggi: dosaggio, frequenza e durata sono inseriti e firmati dal medico.
- **Trattamenti pianificati.** Non vengono mai segnati come eseguiti in automatico.
- **Magazzino.** Ogni variazione di giacenza crea un movimento, anche la quantità iniziale e la ricezione degli ordini.
- **Appuntamenti futuri.** Non possono essere segnati come arrivati, in corso, completati o non presentati.
- **Fiscalità.**
  - Aliquote, esenzioni e bollo sono parametri da verificare con il consulente fiscale.
  - Le fatture sono documenti interni: non sostituiscono la fatturazione elettronica (SdI) né l'invio al Sistema Tessera Sanitaria.
  - Partita IVA e codice fiscale dello studio sono lasciati vuoti, da compilare.

## Cosa serve per la produzione

- Un backend con autenticazione sicura (password cifrate, 2FA) che applichi gli stessi permessi lato server.
- Un database cifrato con backup.
- Un registro attività non alterabile.
- Integrazioni reali con provider SMS/WhatsApp/email, SdI e Sistema TS.
- Adempimenti GDPR: DPIA, registro dei trattamenti, nomine dei responsabili, tempi di conservazione.
