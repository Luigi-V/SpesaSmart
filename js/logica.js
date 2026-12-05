// Logica pura di SpesaSmart: date, numeri, testi, stime di riacquisto, stati, backup.
// Nessun accesso al DOM o al database: tutto qui è testato in test.html.

export const UNITA = ['pz', 'kg', 'g', 'l', 'ml', 'conf'];
export const MAX_NOME = 60;
export const MAX_NEGOZIO = 40;
export const GIORNI_PREAVVISO = 3;
export const FORMAT_VERSION = 1;

export const ERR_PREZZO = 'Inserisci un prezzo valido, ad esempio 2,30';
export const ERR_QUANTITA = 'Inserisci una quantità valida, ad esempio 1,5';
export const ERR_INTERVALLO = 'Inserisci un numero intero di giorni, ad esempio 7';

// ---------------------------------------------------------------------------
// Date (giorni senza ora, formato interno AAAA-MM-GG)
// ---------------------------------------------------------------------------

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_GIORNO = 86400000;
const GIORNI_SETTIMANA = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

const due = (n) => String(n).padStart(2, '0');

export function dataValida(iso) {
  if (typeof iso !== 'string') return false;
  const m = RE_DATA.exec(iso);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function inGiorni(iso) {
  const [a, m, g] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, g) / MS_GIORNO;
}

function daGiorni(n) {
  return new Date(n * MS_GIORNO).toISOString().slice(0, 10);
}

/** Data locale (fuso del dispositivo) in formato AAAA-MM-GG. */
export function isoDaData(d = new Date()) {
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
}

export function oggiISO() {
  return isoDaData(new Date());
}

/** Giorni da `da` ad `a` (positivo se `a` è dopo `da`). */
export function giorniTra(da, a) {
  return Math.round(inGiorni(a) - inGiorni(da));
}

export function aggiungiGiorni(iso, n) {
  return daGiorni(inGiorni(iso) + n);
}

export function formatData(iso) {
  const [a, m, g] = iso.split('-');
  return `${g}/${m}/${a}`;
}

export function formatDataBreve(iso) {
  const [, m, g] = iso.split('-');
  return `${g}/${m}`;
}

export function formatDataOra(isoDataOra) {
  const d = new Date(isoDataOra);
  return `${formatData(isoDaData(d))} alle ${due(d.getHours())}:${due(d.getMinutes())}`;
}

export function nomeGiorno(iso) {
  return GIORNI_SETTIMANA[new Date(inGiorni(iso) * MS_GIORNO).getUTCDay()];
}

// ---------------------------------------------------------------------------
// Numeri
// ---------------------------------------------------------------------------

/** Arrotondamento decimale senza errori tipo 2,345 → 2,34. */
export function arrotonda(n, decimali) {
  const r = Number(Math.round(Number(n + 'e' + decimali)) + 'e-' + decimali);
  return Number.isFinite(r) ? r : Math.round(n * 10 ** decimali) / 10 ** decimali;
}

const formattatori = new Map();
export function formatNumero(n, maxDecimali = 3, minDecimali = 0, raggruppa = true) {
  const chiave = `${maxDecimali}|${minDecimali}|${raggruppa}`;
  if (!formattatori.has(chiave)) {
    formattatori.set(chiave, new Intl.NumberFormat('it-IT', {
      minimumFractionDigits: minDecimali,
      maximumFractionDigits: maxDecimali,
      useGrouping: raggruppa,
    }));
  }
  return formattatori.get(chiave).format(n);
}

/** Numero da mettere in un campo di testo (senza separatore delle migliaia). */
export function numeroPerCampo(n, maxDecimali = 3, minDecimali = 0) {
  return formatNumero(n, maxDecimali, minDecimali, false);
}

export function formatEuro(n) {
  return formatNumero(n, 2, 2) + ' €';
}

export function formatQuantita(q, unita) {
  return `${formatNumero(q, 3)} ${unita}`;
}

/**
 * Legge un numero scritto dall'utente.
 * Ritorna: numero, `null` se il campo è vuoto, `NaN` se non è un numero valido.
 * Accetta virgola o punto come decimale, ignora spazi e €; se compaiono sia punto
 * sia virgola, l'ultimo dei due è il separatore decimale e l'altro separa le migliaia.
 */
export function parseNumero(testo) {
  if (typeof testo === 'number') return Number.isFinite(testo) ? testo : NaN;
  if (testo === null || testo === undefined) return null;
  let s = String(testo).replace(/[\s €]/g, '');
  if (s === '') return null;

  const ultimoPunto = s.lastIndexOf('.');
  const ultimaVirgola = s.lastIndexOf(',');
  if (ultimoPunto >= 0 && ultimaVirgola >= 0) {
    const decimale = ultimoPunto > ultimaVirgola ? '.' : ',';
    const migliaia = decimale === '.' ? ',' : '.';
    const parti = s.split(decimale);
    if (parti.length !== 2) return NaN;
    const gruppi = new RegExp(`^\\d{1,3}(\\${migliaia}\\d{3})+$`);
    if (!gruppi.test(parti[0])) return NaN;
    s = parti[0].split(migliaia).join('') + '.' + parti[1];
  } else if (ultimaVirgola >= 0) {
    if (s.indexOf(',') !== ultimaVirgola) return NaN;
    s = s.replace(',', '.');
  } else if (ultimoPunto >= 0) {
    if (s.indexOf('.') !== ultimoPunto) return NaN;
  }
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return NaN;
  return Number(s);
}

/** Prezzo: ≥ 0, 2 decimali; vuoto = non inserito (null). */
export function parsePrezzo(testo) {
  const n = parseNumero(testo);
  if (n === null) return { ok: true, valore: null };
  if (Number.isNaN(n) || n < 0) return { ok: false, errore: ERR_PREZZO };
  return { ok: true, valore: arrotonda(n, 2) };
}

/** Quantità: > 0, massimo 3 decimali; obbligatoria. */
export function parseQuantita(testo) {
  const n = parseNumero(testo);
  if (n === null || Number.isNaN(n)) return { ok: false, errore: ERR_QUANTITA };
  const valore = arrotonda(n, 3);
  if (!(valore > 0)) return { ok: false, errore: ERR_QUANTITA };
  return { ok: true, valore };
}

/** Intervallo stimato: facoltativo, intero ≥ 1. */
export function parseIntervallo(testo) {
  const n = parseNumero(testo);
  if (n === null) return { ok: true, valore: null };
  if (Number.isNaN(n) || !Number.isInteger(n) || n < 1 || n > 3650) return { ok: false, errore: ERR_INTERVALLO };
  return { ok: true, valore: n };
}

// ---------------------------------------------------------------------------
// Testi
// ---------------------------------------------------------------------------

export function pulisciTesto(testo) {
  return String(testo ?? '').replace(/\s+/g, ' ').trim();
}

/** Chiave per riconoscere i duplicati senza distinguere maiuscole/minuscole. */
export function chiaveNome(testo) {
  return pulisciTesto(testo).toLocaleLowerCase('it-IT');
}

export function validaNome(testo) {
  const valore = pulisciTesto(testo);
  if (!valore) return { ok: false, errore: 'Inserisci il nome del prodotto' };
  if (valore.length > MAX_NOME) return { ok: false, errore: `Il nome può avere al massimo ${MAX_NOME} caratteri` };
  return { ok: true, valore };
}

export function validaNegozio(testo) {
  const valore = pulisciTesto(testo);
  if (valore.length > MAX_NEGOZIO) return { ok: false, errore: `Il negozio può avere al massimo ${MAX_NEGOZIO} caratteri` };
  return { ok: true, valore };
}

export function confrontaNomi(a, b) {
  return a.localeCompare(b, 'it', { sensitivity: 'base' });
}

// ---------------------------------------------------------------------------
// Logica di riacquisto
// ---------------------------------------------------------------------------

/** Date distinte degli acquisti, in ordine cronologico (più acquisti nello stesso giorno contano una volta). */
export function dateDistinte(acquisti) {
  return [...new Set(acquisti.map((a) => a.data))].sort();
}

/** Media mobile esponenziale: stima = 0,5 × ultimoIntervallo + 0,5 × stimaPrecedente. */
export function stimaDaIntervalli(intervalli) {
  let stima = null;
  for (const intervallo of intervalli) {
    stima = stima === null ? intervallo : 0.5 * intervallo + 0.5 * stima;
  }
  return stima;
}

export function stimaDaDate(date) {
  if (date.length < 2) return null;
  const intervalli = [];
  for (let i = 1; i < date.length; i++) intervalli.push(giorniTra(date[i - 1], date[i]));
  return stimaDaIntervalli(intervalli);
}

/**
 * Calcola tutto ciò che serve per mostrare un prodotto.
 * stato: 'ritardo' | 'daComprare' | null
 */
export function infoProdotto(prodotto, acquisti, oggi) {
  const date = dateDistinte(acquisti);
  const ultimaData = date.length ? date[date.length - 1] : null;

  let stima = null;
  if (date.length >= 2) stima = stimaDaDate(date);
  else if (date.length === 1 && prodotto.intervalloStimatoGiorni >= 1) stima = prodotto.intervalloStimatoGiorni;

  const intervallo = stima === null ? null : Math.max(1, Math.round(stima));
  const dataPrevista = intervallo === null ? null : aggiungiGiorni(ultimaData, intervallo);
  const giorni = dataPrevista === null ? null : giorniTra(oggi, dataPrevista);

  let stato = null;
  if (giorni !== null && giorni < 0) stato = 'ritardo';
  else if ((giorni !== null && giorni <= GIORNI_PREAVVISO) || prodotto.daComprare === true) stato = 'daComprare';

  let dettaglio;
  if (giorni === null) dettaglio = date.length === 0 ? 'Mai acquistato' : 'Storico insufficiente';
  else if (giorni < 0) dettaglio = giorni === -1 ? 'da 1 giorno' : `da ${-giorni} giorni`;
  else if (giorni === 0) dettaglio = 'previsto oggi';
  else if (giorni === 1) dettaglio = 'tra 1 giorno';
  else dettaglio = `tra ${giorni} giorni`;

  return { numeroDate: date.length, ultimaData, stima, intervallo, dataPrevista, giorni, stato, dettaglio };
}

/** Ordina le voci {prodotto, info}: prima i più in ritardo, poi i più vicini alla data prevista. */
export function ordinaPerUrgenza(voci) {
  const rango = (v) => (v.info.stato === 'ritardo' ? 0 : v.info.stato === 'daComprare' ? 1 : 2);
  return [...voci].sort((a, b) =>
    rango(a) - rango(b) ||
    (a.info.giorni ?? Infinity) - (b.info.giorni ?? Infinity) ||
    confrontaNomi(a.prodotto.nome, b.prodotto.nome));
}

// ---------------------------------------------------------------------------
// Lista condivisa, prezzi, spese
// ---------------------------------------------------------------------------

export function testoLista(nomi, oggi) {
  return [`🛒 Lista della spesa – ${formatDataBreve(oggi)}`, ...nomi.map((n) => `- ${n}`)].join('\n');
}

/** Prezzo al kg o al litro, solo per unità a peso o volume e con prezzo inserito. */
export function prezzoUnitario(acquisto) {
  const { prezzo, quantita, unita } = acquisto;
  if (prezzo === null || prezzo === undefined || !(quantita > 0)) return null;
  switch (unita) {
    case 'kg': return { valore: prezzo / quantita, unita: 'kg' };
    case 'g': return { valore: prezzo / (quantita / 1000), unita: 'kg' };
    case 'l': return { valore: prezzo / quantita, unita: 'l' };
    case 'ml': return { valore: prezzo / (quantita / 1000), unita: 'l' };
    default: return null;
  }
}

export function formatPrezzoUnitario(pu) {
  return `${formatEuro(pu.valore)}/${pu.unita}`;
}

/** Es. "1,5 kg · 3,00 € · 2,00 €/kg · Coop" */
export function riepilogoAcquisto(acquisto) {
  const parti = [formatQuantita(acquisto.quantita, acquisto.unita)];
  if (acquisto.prezzo !== null && acquisto.prezzo !== undefined) parti.push(formatEuro(acquisto.prezzo));
  const pu = prezzoUnitario(acquisto);
  if (pu) parti.push(formatPrezzoUnitario(pu));
  if (acquisto.negozio) parti.push(acquisto.negozio);
  return parti.join(' · ');
}

/** Somma dei prezzi inseriti; null se nessun acquisto ha un prezzo. */
export function totalePrezzi(acquisti) {
  let totale = 0;
  let almenoUno = false;
  for (const a of acquisti) {
    if (a.prezzo !== null && a.prezzo !== undefined) { totale += a.prezzo; almenoUno = true; }
  }
  return almenoUno ? arrotonda(totale, 2) : null;
}

export function negoziDistinti(acquisti) {
  const visti = new Map();
  for (const a of acquisti) {
    const k = chiaveNome(a.negozio);
    if (k && !visti.has(k)) visti.set(k, a.negozio);
  }
  return [...visti.values()];
}

/** Subtotali per negozio; gli acquisti senza negozio sono raggruppati con negozio ''. */
export function subtotaliPerNegozio(acquisti) {
  const gruppi = new Map();
  for (const a of acquisti) {
    const k = chiaveNome(a.negozio);
    if (!gruppi.has(k)) gruppi.set(k, { negozio: k ? a.negozio : '', acquisti: [] });
    gruppi.get(k).acquisti.push(a);
  }
  return [...gruppi.values()]
    .map((g) => ({ negozio: g.negozio, numero: g.acquisti.length, totale: totalePrezzi(g.acquisti) }))
    .sort((a, b) => (a.negozio === '') - (b.negozio === '') || confrontaNomi(a.negozio, b.negozio));
}

/** Spese = acquisti raggruppati per giorno, dalla più recente. */
export function raggruppaPerGiorno(acquisti) {
  const mappa = new Map();
  for (const a of acquisti) {
    if (!mappa.has(a.data)) mappa.set(a.data, []);
    mappa.get(a.data).push(a);
  }
  return [...mappa.entries()]
    .sort((x, y) => (x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : 0))
    .map(([data, lista]) => ({
      data,
      acquisti: lista,
      negozi: negoziDistinti(lista),
      numeroProdotti: new Set(lista.map((a) => a.prodottoId)).size,
      totale: totalePrezzi(lista),
    }));
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

export function creaBackup(prodotti, acquisti, adesso = new Date()) {
  const perId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return {
    app: 'SpesaSmart',
    formatVersion: FORMAT_VERSION,
    exportedAt: adesso.toISOString(),
    data: {
      prodotti: [...prodotti].sort(perId),
      acquisti: [...acquisti].sort(perId),
    },
  };
}

function idValido(id) {
  return typeof id === 'string' && id.trim() !== '' && id.length <= 100;
}

/**
 * Valida un backup letto da file applicando le stesse regole dell'inserimento.
 * Ritorna {ok:true, prodotti, acquisti} con dati ripuliti, oppure {ok:false, errore}.
 */
export function validaBackup(obj) {
  const rifiuta = (errore) => ({ ok: false, errore });
  if (!obj || typeof obj !== 'object' || obj.app !== 'SpesaSmart') {
    return rifiuta('Il file scelto non è un backup di SpesaSmart.');
  }
  if (!Number.isInteger(obj.formatVersion) || obj.formatVersion < 1) {
    return rifiuta('Il backup non indica una versione del formato valida.');
  }
  if (obj.formatVersion > FORMAT_VERSION) {
    return rifiuta("Questo backup è stato creato con una versione più recente dell'app. Aggiorna l'app e riprova.");
  }
  // Quando FORMAT_VERSION crescerà, qui si convertiranno i backup delle versioni precedenti.
  const d = obj.data;
  if (!d || typeof d !== 'object' || !Array.isArray(d.prodotti) || !Array.isArray(d.acquisti)) {
    return rifiuta('Il backup è incompleto: mancano i prodotti o gli acquisti.');
  }

  const prodotti = [];
  const idProdotti = new Set();
  const nomi = new Set();
  for (let i = 0; i < d.prodotti.length; i++) {
    const p = d.prodotti[i];
    const dove = `Prodotto n. ${i + 1}`;
    if (!p || typeof p !== 'object') return rifiuta(`${dove}: dati non validi.`);
    if (!idValido(p.id) || idProdotti.has(p.id)) return rifiuta(`${dove}: identificativo mancante o duplicato.`);
    const nome = validaNome(p.nome);
    if (!nome.ok) return rifiuta(`${dove}: nome non valido.`);
    const k = chiaveNome(nome.valore);
    if (nomi.has(k)) return rifiuta(`Il prodotto «${nome.valore}» compare più di una volta.`);
    if (!UNITA.includes(p.unitaPredefinita)) return rifiuta(`${dove} («${nome.valore}»): unità non valida.`);
    let intervallo = null;
    if (p.intervalloStimatoGiorni !== null && p.intervalloStimatoGiorni !== undefined && p.intervalloStimatoGiorni !== '') {
      const r = parseIntervallo(p.intervalloStimatoGiorni);
      if (!r.ok) return rifiuta(`${dove} («${nome.valore}»): intervallo stimato non valido.`);
      intervallo = r.valore;
    }
    if (p.daComprare !== undefined && typeof p.daComprare !== 'boolean') {
      return rifiuta(`${dove} («${nome.valore}»): valore "da comprare" non valido.`);
    }
    if (p.creatoIl !== undefined && (typeof p.creatoIl !== 'string' || Number.isNaN(Date.parse(p.creatoIl)))) {
      return rifiuta(`${dove} («${nome.valore}»): data di creazione non valida.`);
    }
    idProdotti.add(p.id);
    nomi.add(k);
    prodotti.push({
      id: p.id,
      nome: nome.valore,
      unitaPredefinita: p.unitaPredefinita,
      intervalloStimatoGiorni: intervallo,
      daComprare: p.daComprare === true,
      creatoIl: p.creatoIl ?? new Date().toISOString(),
    });
  }

  const acquisti = [];
  const idAcquisti = new Set();
  for (let i = 0; i < d.acquisti.length; i++) {
    const a = d.acquisti[i];
    const dove = `Acquisto n. ${i + 1}`;
    if (!a || typeof a !== 'object') return rifiuta(`${dove}: dati non validi.`);
    if (!idValido(a.id) || idAcquisti.has(a.id)) return rifiuta(`${dove}: identificativo mancante o duplicato.`);
    if (!idProdotti.has(a.prodottoId)) return rifiuta(`${dove}: si riferisce a un prodotto che non esiste.`);
    if (!dataValida(a.data)) return rifiuta(`${dove}: data non valida.`);
    const q = parseQuantita(a.quantita);
    if (!q.ok) return rifiuta(`${dove}: quantità non valida.`);
    if (!UNITA.includes(a.unita)) return rifiuta(`${dove}: unità non valida.`);
    const prezzo = parsePrezzo(a.prezzo === undefined ? null : a.prezzo);
    if (!prezzo.ok) return rifiuta(`${dove}: prezzo non valido.`);
    if (a.negozio !== undefined && a.negozio !== null && typeof a.negozio !== 'string') {
      return rifiuta(`${dove}: negozio non valido.`);
    }
    const negozio = validaNegozio(a.negozio ?? '');
    if (!negozio.ok) return rifiuta(`${dove}: nome del negozio troppo lungo.`);
    idAcquisti.add(a.id);
    acquisti.push({
      id: a.id,
      prodottoId: a.prodottoId,
      data: a.data,
      quantita: q.valore,
      unita: a.unita,
      prezzo: prezzo.valore,
      negozio: negozio.valore,
    });
  }

  return { ok: true, prodotti, acquisti };
}
