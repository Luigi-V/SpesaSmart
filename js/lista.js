// Sezione Lista: fase "Prepara" e fase "In spesa", avvisi all'apertura.

import {
  dati, salvaProdotto, salvaAcquisto, eliminaAcquisto, salvaImpostazione, nuovoId,
  prodottoPerId, prodottoPerNome, acquistoPerId, ultimoAcquisto, ultimoPrezzo,
} from './db.js';
import {
  infoProdotto, ordinaPerUrgenza, confrontaNomi, oggiISO, isoDaData, giorniTra, testoLista,
  validaNome, formatQuantita, formatEuro, riepilogoAcquisto,
} from './logica.js';
import {
  el, icona, lineaStato, mostraMessaggio, nascondiMessaggio,
  campo, conSuggerimenti, segnalaErrore, mantieniFuoco,
} from './ui.js';
import { apriDettaglioProdotto, apriModificaAcquisto } from './storico.js';
import { esportaBackup } from './impostazioni.js';

let titolo, boxAvvisi, boxCorpo, boxAzioni, campoAggiungi;
let urgentiCorrenti = [];
let ordineVisualizzato = [];
let daPrendereCorrenti = [];
let spuntaInCorso = false;
let operazioneMultipla = false;
// Avvisi chiusi: restano chiusi solo fino alla prossima apertura dell'app.
const avvisiChiusi = { backup: false, ritardo: false };

// ---------------------------------------------------------------------------
// Stato della spesa (salvato nel database, sopravvive alla chiusura dell'app)
// ---------------------------------------------------------------------------

function nuovaSpesa() {
  return { fase: 'prepara', selezionati: [], deselezionati: [], spuntati: [] };
}

function spesa() {
  let s = dati.impostazioni.spesaInCorso;
  if (!s || (s.fase !== 'prepara' && s.fase !== 'inSpesa')) {
    s = nuovaSpesa();
    dati.impostazioni.spesaInCorso = s;
  }
  s.selezionati ||= [];
  s.deselezionati ||= [];
  s.spuntati ||= [];
  return s;
}

function salvaSpesa() {
  return salvaImpostazione('spesaInCorso', spesa(), { silenzioso: true }).catch(segnalaErrore);
}

const aggiungiA = (lista, id) => { if (!lista.includes(id)) lista.push(id); };
const rimuoviDa = (lista, id) => { const i = lista.indexOf(id); if (i >= 0) lista.splice(i, 1); };

/** Allinea lo stato salvato ai dati attuali (prodotti eliminati o uniti, acquisti cancellati). */
function normalizza(s) {
  const prima = JSON.stringify(s);
  const esistenti = new Set(dati.prodotti.map((p) => p.id));
  s.spuntati = s.spuntati
    .map((x) => ({ ...x, acquisto: acquistoPerId(x.acquistoId) }))
    .filter((x) => x.acquisto)
    .map(({ acquisto, ...x }) => ({ ...x, prodottoId: acquisto.prodottoId }));
  for (const x of s.spuntati) aggiungiA(s.selezionati, x.prodottoId);
  s.selezionati = [...new Set(s.selezionati.filter((id) => esistenti.has(id)))];
  s.deselezionati = s.deselezionati.filter((id) => esistenti.has(id));
  return JSON.stringify(s) !== prima;
}

/** I prodotti in ritardo si selezionano da soli, salvo se deselezionati a mano in questa fase. */
function preseleziona(s, urgenti) {
  let cambiato = false;
  for (const v of urgenti) {
    const id = v.prodotto.id;
    if (v.info.stato === 'ritardo' && !s.selezionati.includes(id) && !s.deselezionati.includes(id)) {
      s.selezionati.push(id);
      cambiato = true;
    }
  }
  return cambiato;
}

// ---------------------------------------------------------------------------
// Struttura della sezione
// ---------------------------------------------------------------------------

export function initLista(sezione) {
  titolo = el('h1', { id: 'titolo-lista' });
  boxAvvisi = el('div', { class: 'avvisi' });
  boxCorpo = el('div', { class: 'corpo-lista' });
  boxAzioni = el('div', { class: 'barra-azioni' });
  campoAggiungi = creaCampoAggiungi();
  sezione.append(titolo, boxAvvisi, campoAggiungi, boxCorpo, boxAzioni);
}

export function renderLista() {
  const s = spesa();
  const oggi = oggiISO();
  const perProdotto = new Map(dati.prodotti.map((p) => [p.id, []]));
  for (const a of dati.acquisti) perProdotto.get(a.prodottoId)?.push(a);
  const voci = dati.prodotti.map((p) => ({ prodotto: p, info: infoProdotto(p, perProdotto.get(p.id), oggi) }));
  const urgenti = ordinaPerUrgenza(voci.filter((v) => v.info.stato));
  const altri = voci.filter((v) => !v.info.stato).sort((a, b) => confrontaNomi(a.prodotto.nome, b.prodotto.nome));
  urgentiCorrenti = urgenti;
  ordineVisualizzato = [...urgenti, ...altri];

  let cambiato = normalizza(s);
  if (s.fase === 'prepara') cambiato = preseleziona(s, urgenti) || cambiato;
  if (cambiato) salvaSpesa();

  mantieniFuoco(() => {
    renderAvvisi(voci);
    if (s.fase === 'prepara') renderPrepara(s, urgenti, altri);
    else renderInSpesa(s);
  });
}

// ---------------------------------------------------------------------------
// Avvisi all'apertura
// ---------------------------------------------------------------------------

function renderAvvisi(voci) {
  const avvisi = [];
  if (!avvisiChiusi.backup && dati.prodotti.length) {
    const ub = dati.impostazioni.ultimoBackup;
    const giorni = ub ? giorniTra(isoDaData(new Date(ub)), oggiISO()) : null;
    if (giorni === null || giorni > 7) {
      avvisi.push(creaAvviso('backup',
        giorni === null ? 'Nessun backup effettuato' : `Ultimo backup ${giorni} giorni fa`,
        { testo: 'Esporta ora', azione: esportaBackup }));
    }
  }
  const inRitardo = voci.filter((v) => v.info.stato === 'ritardo').length;
  if (!avvisiChiusi.ritardo && inRitardo) {
    avvisi.push(creaAvviso('ritardo', inRitardo === 1 ? '1 prodotto in ritardo' : `${inRitardo} prodotti in ritardo`));
  }
  boxAvvisi.replaceChildren(...avvisi);
}

function creaAvviso(tipo, testo, pulsante = null) {
  return el('div', { class: `avviso avviso-${tipo}` },
    tipo === 'ritardo' && el('span', { class: 'pallino rosso', 'aria-hidden': 'true' }),
    el('span', { class: 'avviso-testo', text: testo }),
    pulsante && el('button', { type: 'button', class: 'pulsante-testo', text: pulsante.testo, onclick: pulsante.azione }),
    el('button', {
      type: 'button',
      class: 'pulsante-icona',
      'aria-label': 'Chiudi avviso',
      onclick: () => { avvisiChiusi[tipo] = true; renderLista(); },
    }, icona('chiudi')));
}

// ---------------------------------------------------------------------------
// Campo "Aggiungi prodotto" (uguale nelle due fasi)
// ---------------------------------------------------------------------------

function creaCampoAggiungi() {
  const input = el('input', {
    type: 'text', id: 'aggiungi-prodotto', maxlength: '60', placeholder: 'Es. Latte',
    enterkeyhint: 'done', autocapitalize: 'sentences',
  });
  const sugg = conSuggerimenti(input, {
    fonte: () => dati.prodotti.map((p) => p.nome),
    onScelta: (nome) => aggiungi(nome),
  });
  const c = campo({
    etichetta: 'Aggiungi prodotto',
    input,
    controllo: el('div', { class: 'riga-campo' }, sugg.wrapper,
      el('button', { type: 'submit', class: 'pulsante', text: 'Aggiungi' })),
  });
  input.addEventListener('input', () => c.mostraErrore(''));

  async function aggiungi(testo) {
    const v = validaNome(testo);
    if (!v.ok) { c.mostraErrore(v.errore); return; }
    c.mostraErrore('');
    let p = prodottoPerNome(v.valore);
    if (!p) p = await creaProdotto(v.valore);
    input.value = '';
    const s = spesa();
    if (s.fase === 'inSpesa' && s.spuntati.some((x) => x.prodottoId === p.id)) {
      mostraMessaggio(`${p.nome} è già nel carrello`);
      return;
    }
    aggiungiA(s.selezionati, p.id);
    rimuoviDa(s.deselezionati, p.id);
    await salvaSpesa();
    renderLista();
    mostraMessaggio(s.fase === 'inSpesa' ? `${p.nome} aggiunto alla spesa` : `${p.nome} selezionato`);
  }

  return el('form', {
    class: 'form-aggiungi',
    onsubmit: (e) => { e.preventDefault(); sugg.chiudi(); aggiungi(input.value).catch(segnalaErrore); },
  }, c.wrapper);
}

/** Crea subito un nuovo prodotto con unità predefinita pz (modificabile nel dettaglio). */
async function creaProdotto(nome) {
  const p = {
    id: nuovoId(),
    nome,
    unitaPredefinita: 'pz',
    intervalloStimatoGiorni: null,
    daComprare: false,
    creatoIl: new Date().toISOString(),
  };
  await salvaProdotto(p);
  return p;
}

// ---------------------------------------------------------------------------
// Fase "Prepara"
// ---------------------------------------------------------------------------

function renderPrepara(s, urgenti, altri) {
  titolo.textContent = 'Lista della spesa';
  if (!dati.prodotti.length) {
    boxCorpo.replaceChildren(el('div', { class: 'benvenuto' },
      el('h2', { text: 'Benvenuto in SpesaSmart!' }),
      el('p', { text: 'Aggiungi il primo prodotto con il campo qui sopra, ad esempio «Latte».' }),
      el('p', { text: "Quando fai la spesa, spunta quello che compri: l'app imparerà ogni quanto ricompri ogni prodotto e ti dirà quando ricomprarlo." })));
    boxAzioni.hidden = true;
    return;
  }

  const idUrgenti = urgenti.map((v) => v.prodotto.id);
  const tuttiSelezionati = idUrgenti.length > 0 && idUrgenti.every((id) => s.selezionati.includes(id));
  const figli = [
    el('div', { class: 'strumenti' },
      el('button', {
        type: 'button', id: 'seleziona-tutti', class: 'pulsante',
        text: tuttiSelezionati ? 'Deseleziona tutti' : 'Seleziona tutti',
        disabled: idUrgenti.length === 0,
        onclick: () => selezionaTutti(!tuttiSelezionati),
      })),
    el('h2', { text: 'Da comprare' }),
    urgenti.length
      ? el('ul', { class: 'elenco' }, urgenti.map((v) => rigaPrepara(v, s)))
      : el('p', { class: 'vuoto', text: 'Niente da comprare per ora.' }),
  ];
  if (altri.length) {
    figli.push(el('h2', { text: 'Altri prodotti' }), el('ul', { class: 'elenco' }, altri.map((v) => rigaPrepara(v, s))));
  }
  boxCorpo.replaceChildren(...figli);

  const n = s.selezionati.length;
  boxAzioni.hidden = false;
  boxAzioni.replaceChildren(el('button', {
    type: 'button', class: 'pulsante primario largo',
    text: n ? `Genera lista della spesa (${n})` : 'Genera lista della spesa',
    onclick: generaListaDellaSpesa,
  }));
}

function rigaPrepara(v, s) {
  const p = v.prodotto;
  const id = `sel-${p.id}`;
  const casella = el('input', {
    type: 'checkbox', id, checked: s.selezionati.includes(p.id),
    onchange: (e) => cambiaSelezione(p.id, e.target.checked),
  });
  return el('li', { class: 'riga' },
    el('label', { class: 'riga-principale', for: id },
      casella,
      el('span', { class: 'riga-testi' },
        el('span', { class: 'nome', text: p.nome }),
        lineaStato(v.info))),
    el('button', {
      type: 'button', class: 'pulsante-icona', 'aria-label': `Dettaglio di ${p.nome}`,
      onclick: () => apriDettaglioProdotto(p.id),
    }, icona('freccia')));
}

function cambiaSelezione(id, selezionato) {
  const s = spesa();
  if (selezionato) { aggiungiA(s.selezionati, id); rimuoviDa(s.deselezionati, id); }
  else { rimuoviDa(s.selezionati, id); aggiungiA(s.deselezionati, id); }
  salvaSpesa();
  renderLista();
}

function selezionaTutti(seleziona) {
  const s = spesa();
  for (const v of urgentiCorrenti) {
    const id = v.prodotto.id;
    if (seleziona) { aggiungiA(s.selezionati, id); rimuoviDa(s.deselezionati, id); }
    else { rimuoviDa(s.selezionati, id); aggiungiA(s.deselezionati, id); }
  }
  salvaSpesa();
  renderLista();
}

/** Condivide come testo semplice i prodotti ancora da prendere. */
async function condividi() {
  const nomi = daPrendereCorrenti.map((p) => p.nome);
  if (!nomi.length) { mostraMessaggio('Non ci sono prodotti da prendere da condividere'); return; }
  const testo = testoLista(nomi, oggiISO());
  if (navigator.share) {
    try {
      await navigator.share({ text: testo });
      return;
    } catch (errore) {
      if (errore.name === 'AbortError') return; // condivisione annullata dall'utente
    }
  }
  try {
    await navigator.clipboard.writeText(testo);
    mostraMessaggio('Lista copiata negli appunti');
  } catch {
    mostraMessaggio('Impossibile copiare la lista');
  }
}

function generaListaDellaSpesa() {
  const s = spesa();
  s.fase = 'inSpesa';
  s.spuntati = [];
  s.deselezionati = [];
  salvaSpesa();
  renderLista();
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------------------
// Fase "In spesa"
// ---------------------------------------------------------------------------

function renderInSpesa(s) {
  titolo.textContent = 'In spesa';
  const nelCarrelloIds = new Set(s.spuntati.map((x) => x.prodottoId));
  const daPrendere = ordineVisualizzato
    .map((v) => v.prodotto)
    .filter((p) => s.selezionati.includes(p.id) && !nelCarrelloIds.has(p.id));
  const nelCarrello = s.spuntati
    .map((x) => ({ x, p: prodottoPerId(x.prodottoId), a: acquistoPerId(x.acquistoId) }))
    .filter((r) => r.p && r.a);
  const totale = daPrendere.length + nelCarrello.length;
  daPrendereCorrenti = daPrendere;

  const figli = [el('p', { class: 'riepilogo', text: `${nelCarrello.length} di ${totale} nel carrello` })];
  if (!totale) figli.push(el('p', { class: 'vuoto', text: 'La lista è vuota. Aggiungi un prodotto con il campo qui sopra.' }));
  if (totale) {
    // Seleziona tutti = mette nel carrello tutti i prodotti da prendere;
    // quando sono già tutti nel carrello diventa Deseleziona tutti.
    const tuttiPresi = daPrendere.length === 0;
    figli.push(el('div', { class: 'strumenti' }, el('button', {
      type: 'button', id: 'seleziona-tutti-spesa', class: 'pulsante',
      text: tuttiPresi ? 'Deseleziona tutti' : 'Seleziona tutti',
      disabled: operazioneMultipla,
      onclick: () => (tuttiPresi ? togliTuttiDalCarrello() : prendiTutti()).catch(segnalaErrore),
    })));
  }
  if (daPrendere.length) {
    figli.push(el('h2', { text: 'Da prendere' }), el('ul', { class: 'elenco' }, daPrendere.map(rigaDaPrendere)));
  }
  if (nelCarrello.length) {
    figli.push(el('h2', { text: 'Nel carrello' }), el('ul', { class: 'elenco' }, nelCarrello.map(rigaNelCarrello)));
  }
  boxCorpo.replaceChildren(...figli);

  boxAzioni.hidden = false;
  boxAzioni.replaceChildren(el('div', { class: 'azioni-affiancate' },
    el('button', { type: 'button', id: 'condividi', class: 'pulsante', text: 'Condividi lista', onclick: () => condividi().catch(segnalaErrore) }),
    el('button', { type: 'button', class: 'pulsante primario', text: 'Fine spesa', onclick: fineSpesa })));
}

/** Valori che verranno registrati spuntando il prodotto. */
function valoriPrecompilati(p) {
  const ultimo = ultimoAcquisto(p.id);
  return {
    quantita: ultimo ? ultimo.quantita : 1,
    unita: ultimo ? ultimo.unita : p.unitaPredefinita,
    prezzo: ultimoPrezzo(p.id),
  };
}

function rigaDaPrendere(p) {
  const id = `spunta-${p.id}`;
  const v = valoriPrecompilati(p);
  const anteprima = formatQuantita(v.quantita, v.unita) + (v.prezzo !== null ? ` · ${formatEuro(v.prezzo)}` : '');
  return el('li', { class: 'riga' },
    el('label', { class: 'riga-principale', for: id },
      el('input', { type: 'checkbox', id, onchange: (e) => { e.target.disabled = true; spunta(p.id).catch(segnalaErrore); } }),
      el('span', { class: 'riga-testi' },
        el('span', { class: 'nome', text: p.nome }),
        el('span', { class: 'secondario', text: anteprima }))));
}

/** Riga nel carrello: togliendo la spunta il prodotto torna tra quelli da prendere; la matita apre la modifica. */
function rigaNelCarrello({ x, p, a }) {
  const id = `carrello-${a.id}`;
  return el('li', { class: 'riga spuntato' },
    el('label', { class: 'riga-principale', for: id },
      el('input', {
        type: 'checkbox', id, checked: true,
        onchange: (e) => { e.target.disabled = true; annullaSpunta(x.acquistoId).catch(segnalaErrore); },
      }),
      el('span', { class: 'riga-testi' },
        el('span', { class: 'nome', text: p.nome }),
        el('span', { class: 'secondario', text: riepilogoAcquisto(a) }))),
    el('button', {
      type: 'button', class: 'pulsante-icona', 'aria-label': `Modifica acquisto di ${p.nome}`,
      onclick: () => apriModificaAcquisto(a.id, {
        conData: false,
        extra: { testo: 'Togli dal carrello', azione: () => annullaSpunta(x.acquistoId) },
      }),
    }, icona('matita')));
}

/** Spuntare = registrare subito l'acquisto con data di oggi e valori precompilati. */
async function spunta(prodottoId) {
  if (spuntaInCorso) return;
  const p = prodottoPerId(prodottoId);
  if (!p) return;
  spuntaInCorso = true;
  try {
    const v = valoriPrecompilati(p);
    const acquisto = {
      id: nuovoId(),
      prodottoId,
      data: oggiISO(),
      quantita: v.quantita,
      unita: v.unita,
      prezzo: v.prezzo,
      negozio: '',
    };
    await salvaAcquisto(acquisto);
    const s = spesa();
    s.spuntati.push({ prodottoId, acquistoId: acquisto.id, daComprarePrima: p.daComprare === true });
    if (p.daComprare) await salvaProdotto({ ...p, daComprare: false });
    await salvaSpesa();
    renderLista();
  } finally {
    spuntaInCorso = false;
  }
}

/** Cancella l'acquisto appena registrato e riporta il prodotto tra quelli da prendere. */
async function annullaSpunta(acquistoId) {
  const s = spesa();
  const i = s.spuntati.findIndex((x) => x.acquistoId === acquistoId);
  if (i < 0) return;
  const [spuntato] = s.spuntati.splice(i, 1);
  await salvaSpesa();
  await eliminaAcquisto(acquistoId);
  if (spuntato.daComprarePrima) {
    const p = prodottoPerId(spuntato.prodottoId);
    if (p && !p.daComprare) await salvaProdotto({ ...p, daComprare: true });
  }
  renderLista();
}

/** Mette nel carrello (registra) tutti i prodotti ancora da prendere. */
async function prendiTutti() {
  if (operazioneMultipla) return;
  operazioneMultipla = true;
  try {
    for (const p of [...daPrendereCorrenti]) await spunta(p.id);
  } finally {
    operazioneMultipla = false;
    renderLista();
  }
}

/** Toglie tutti i prodotti dal carrello: tornano tra quelli da prendere. */
async function togliTuttiDalCarrello() {
  if (operazioneMultipla) return;
  operazioneMultipla = true;
  try {
    for (const x of [...spesa().spuntati]) await annullaSpunta(x.acquistoId);
  } finally {
    operazioneMultipla = false;
    renderLista();
  }
}

function fineSpesa() {
  dati.impostazioni.spesaInCorso = nuovaSpesa();
  salvaSpesa();
  nascondiMessaggio();
  renderLista();
  window.scrollTo(0, 0);
  mostraMessaggio('Spesa conclusa');
}
