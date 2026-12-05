// IndexedDB: apertura, migrazioni dello schema e copia in memoria dei dati.
// Ogni modifica viene scritta nel database e, se riesce, aggiornata in memoria.

import { chiaveNome } from './logica.js';

const NOME_DB = 'spesasmart';
export const VERSIONE_SCHEMA = 1;

// Migrazioni: la voce N porta il database dalla versione N-1 alla N.
// Non modificare mai una migrazione già pubblicata: per cambiare lo schema
// aumentare VERSIONE_SCHEMA e aggiungere una nuova voce che converta i dati
// esistenti senza perderli. Esempio:
//
//   2(db, tx) {
//     const prodotti = tx.objectStore('prodotti');
//     prodotti.openCursor().onsuccess = (e) => {
//       const cursore = e.target.result;
//       if (!cursore) return;
//       cursore.update({ ...cursore.value, nuovoCampo: valorePredefinito });
//       cursore.continue();
//     };
//   },
const MIGRAZIONI = {
  1(db) {
    db.createObjectStore('prodotti', { keyPath: 'id' });
    const acquisti = db.createObjectStore('acquisti', { keyPath: 'id' });
    acquisti.createIndex('prodottoId', 'prodottoId');
    acquisti.createIndex('data', 'data');
    db.createObjectStore('impostazioni', { keyPath: 'chiave' });
  },
};

const IMPOSTAZIONI_INIZIALI = () => ({ ultimoBackup: null, spesaInCorso: null });

let db = null;

export const dati = {
  prodotti: [],
  acquisti: [],
  impostazioni: IMPOSTAZIONI_INIZIALI(),
};

export function notifica() {
  document.dispatchEvent(new CustomEvent('dati-cambiati'));
}

function apriDatabase() {
  return new Promise((resolve, reject) => {
    const richiesta = indexedDB.open(NOME_DB, VERSIONE_SCHEMA);
    richiesta.onupgradeneeded = (evento) => {
      const database = richiesta.result;
      const tx = richiesta.transaction;
      for (let v = evento.oldVersion + 1; v <= VERSIONE_SCHEMA; v++) MIGRAZIONI[v](database, tx);
    };
    richiesta.onsuccess = () => {
      const database = richiesta.result;
      // Se un'altra scheda apre una versione più recente, chiudiamo e ricarichiamo.
      database.onversionchange = () => { database.close(); location.reload(); };
      resolve(database);
    };
    richiesta.onerror = () => reject(richiesta.error);
    richiesta.onblocked = () => reject(new Error("Chiudi le altre schede di SpesaSmart e riapri l'app."));
  });
}

function transazione(nomi, modo, operazioni) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(nomi, modo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Operazione annullata'));
    operazioni(tx);
  });
}

export async function inizializza() {
  db = await apriDatabase();
  await transazione(['prodotti', 'acquisti', 'impostazioni'], 'readonly', (tx) => {
    const rp = tx.objectStore('prodotti').getAll();
    rp.onsuccess = () => { dati.prodotti = rp.result; };
    const ra = tx.objectStore('acquisti').getAll();
    ra.onsuccess = () => { dati.acquisti = ra.result; };
    const ri = tx.objectStore('impostazioni').getAll();
    ri.onsuccess = () => { for (const r of ri.result) dati.impostazioni[r.chiave] = r.valore; };
  });
}

function sostituisciInLista(lista, oggetto) {
  const i = lista.findIndex((x) => x.id === oggetto.id);
  if (i >= 0) lista[i] = oggetto; else lista.push(oggetto);
}

// ---------------------------------------------------------------------------
// Scritture
// ---------------------------------------------------------------------------

export async function salvaProdotto(prodotto) {
  await transazione(['prodotti'], 'readwrite', (tx) => tx.objectStore('prodotti').put(prodotto));
  sostituisciInLista(dati.prodotti, prodotto);
  notifica();
}

export async function salvaAcquisti(lista) {
  await transazione(['acquisti'], 'readwrite', (tx) => {
    const store = tx.objectStore('acquisti');
    for (const a of lista) store.put(a);
  });
  for (const a of lista) sostituisciInLista(dati.acquisti, a);
  notifica();
}

export function salvaAcquisto(acquisto) {
  return salvaAcquisti([acquisto]);
}

export async function eliminaAcquisto(id) {
  await transazione(['acquisti'], 'readwrite', (tx) => tx.objectStore('acquisti').delete(id));
  dati.acquisti = dati.acquisti.filter((a) => a.id !== id);
  notifica();
}

/** Elimina il prodotto e tutto il suo storico. */
export async function eliminaProdotto(id) {
  const idAcquisti = dati.acquisti.filter((a) => a.prodottoId === id).map((a) => a.id);
  await transazione(['prodotti', 'acquisti'], 'readwrite', (tx) => {
    tx.objectStore('prodotti').delete(id);
    const store = tx.objectStore('acquisti');
    for (const i of idAcquisti) store.delete(i);
  });
  dati.prodotti = dati.prodotti.filter((p) => p.id !== id);
  dati.acquisti = dati.acquisti.filter((a) => a.prodottoId !== id);
  notifica();
}

/** Sposta tutti gli acquisti di `daId` su `aId` ed elimina `daId`. */
export async function unisciProdotti(daId, aId) {
  const da = prodottoPerId(daId);
  const a = prodottoPerId(aId);
  if (!da || !a || daId === aId) return;
  const spostati = dati.acquisti.filter((x) => x.prodottoId === daId).map((x) => ({ ...x, prodottoId: aId }));
  const destinazione = { ...a, daComprare: a.daComprare || da.daComprare };
  await transazione(['prodotti', 'acquisti'], 'readwrite', (tx) => {
    const acquisti = tx.objectStore('acquisti');
    for (const x of spostati) acquisti.put(x);
    const prodotti = tx.objectStore('prodotti');
    prodotti.put(destinazione);
    prodotti.delete(daId);
  });
  for (const x of spostati) sostituisciInLista(dati.acquisti, x);
  sostituisciInLista(dati.prodotti, destinazione);
  dati.prodotti = dati.prodotti.filter((p) => p.id !== daId);
  notifica();
}

export async function salvaImpostazione(chiave, valore, { silenzioso = false } = {}) {
  await transazione(['impostazioni'], 'readwrite', (tx) => tx.objectStore('impostazioni').put({ chiave, valore }));
  dati.impostazioni[chiave] = valore;
  if (!silenzioso) notifica();
}

/** Importazione backup: sostituisce prodotti e acquisti in un'unica transazione. */
export async function sostituisciTutto(prodotti, acquisti) {
  await transazione(['prodotti', 'acquisti', 'impostazioni'], 'readwrite', (tx) => {
    const sp = tx.objectStore('prodotti');
    const sa = tx.objectStore('acquisti');
    sp.clear();
    sa.clear();
    for (const p of prodotti) sp.put(p);
    for (const a of acquisti) sa.put(a);
    tx.objectStore('impostazioni').delete('spesaInCorso');
  });
  dati.prodotti = [...prodotti];
  dati.acquisti = [...acquisti];
  dati.impostazioni.spesaInCorso = null;
  notifica();
}

export async function cancellaTutto() {
  await transazione(['prodotti', 'acquisti', 'impostazioni'], 'readwrite', (tx) => {
    tx.objectStore('prodotti').clear();
    tx.objectStore('acquisti').clear();
    tx.objectStore('impostazioni').clear();
  });
  dati.prodotti = [];
  dati.acquisti = [];
  dati.impostazioni = IMPOSTAZIONI_INIZIALI();
  notifica();
}

// ---------------------------------------------------------------------------
// Letture
// ---------------------------------------------------------------------------

export function prodottoPerId(id) {
  return dati.prodotti.find((p) => p.id === id) || null;
}

export function prodottoPerNome(nome) {
  const k = chiaveNome(nome);
  return dati.prodotti.find((p) => chiaveNome(p.nome) === k) || null;
}

export function acquistoPerId(id) {
  return dati.acquisti.find((a) => a.id === id) || null;
}

export function acquistiDi(prodottoId) {
  return dati.acquisti.filter((a) => a.prodottoId === prodottoId);
}

/** Ordine dal più recente: per data, poi per ordine di inserimento (l'id cresce nel tempo). */
export function confrontaRecenti(a, b) {
  if (a.data !== b.data) return a.data < b.data ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

export function ultimoAcquisto(prodottoId) {
  return acquistiDi(prodottoId).sort(confrontaRecenti)[0] || null;
}

/** Ultimo prezzo inserito per il prodotto (null se mai inserito). */
export function ultimoPrezzo(prodottoId) {
  const conPrezzo = acquistiDi(prodottoId).filter((a) => a.prezzo !== null && a.prezzo !== undefined);
  return conPrezzo.length ? conPrezzo.sort(confrontaRecenti)[0].prezzo : null;
}

/** Negozi già usati, dal più recente, senza duplicati (maiuscole/minuscole ignorate). */
export function negoziUsati() {
  const visti = new Map();
  for (const a of [...dati.acquisti].sort(confrontaRecenti)) {
    const k = chiaveNome(a.negozio);
    if (k && !visti.has(k)) visti.set(k, a.negozio);
  }
  return [...visti.values()];
}

/** Id che cresce nel tempo (serve anche come ordine di inserimento) più una parte casuale. */
export function nuovoId() {
  const casuale = crypto.getRandomValues(new Uint32Array(2));
  return Date.now().toString(36).padStart(9, '0') + '-' + [...casuale].map((n) => n.toString(36).padStart(7, '0')).join('');
}
