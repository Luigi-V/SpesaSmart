// Strumenti comuni dell'interfaccia: creazione elementi, icone, finestre,
// gestione del tasto Indietro, messaggi brevi, campi con suggerimenti.
// Regola di sicurezza: i testi dell'utente entrano nella pagina solo come testo
// (textContent / nodi di testo), mai come HTML.

import { UNITA, chiaveNome, confrontaNomi } from './logica.js';

// ---------------------------------------------------------------------------
// Elementi
// ---------------------------------------------------------------------------

export function el(tag, attributi = {}, ...figli) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attributi || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (typeof v === 'boolean') e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const f of figli.flat()) {
    if (f !== null && f !== undefined && f !== false) e.append(f); // le stringhe diventano nodi di testo
  }
  return e;
}

let contatore = 0;
export function idUnico(prefisso = 'id') {
  contatore += 1;
  return `${prefisso}-${contatore}`;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const PERCORSI = {
  freccia: 'M9 5l7 7-7 7',
  indietro: 'M15 5l-7 7 7 7',
  chiudi: 'M6 6l12 12M18 6L6 18',
  matita: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
  spunta: 'M5 12l5 5 9-10',
};

export function icona(nome) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icona');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', PERCORSI[nome]);
  svg.append(path);
  return svg;
}

/** Esegue un ridisegno e rimette il fuoco sull'elemento che lo aveva (stesso id). */
export function mantieniFuoco(ridisegna) {
  const id = document.activeElement?.id;
  ridisegna();
  if (id) document.getElementById(id)?.focus();
}

// ---------------------------------------------------------------------------
// Strati (finestre e pagine) legati alla cronologia: il tasto Indietro di
// Android chiude lo strato in cima invece di uscire dall'app.
// ---------------------------------------------------------------------------

const strati = [];
// Le voci di cronologia lasciate da un'apertura precedente dell'app (es. ricarica con
// una pagina aperta) hanno un'altra sessione e vengono trattate come "nessuno strato".
const SESSIONE = `${Date.now()}-${Math.random()}`;
if (history.state?.strato) history.replaceState(null, '');

function apriStrato(onChiudi) {
  const strato = { onChiudi, inChiusura: false };
  strati.push(strato);
  history.pushState({ strato: strati.length, sessione: SESSIONE }, '');
  // Chiude questo strato e tutti quelli sopra di lui.
  return () => {
    const i = strati.indexOf(strato);
    if (i < 0 || strato.inChiusura) return;
    for (let j = i; j < strati.length; j++) strati[j].inChiusura = true;
    history.go(-(strati.length - i));
  };
}

window.addEventListener('popstate', (evento) => {
  const profondita = evento.state?.sessione === SESSIONE ? evento.state.strato : 0;
  while (strati.length > profondita) strati.pop().onChiudi();
});

/**
 * Apre un <dialog> modale. `costruisci(dlg, controllo)` lo riempie.
 * `controllo.chiudi(azione)` chiude e, a finestra chiusa, esegue `azione`.
 */
export function apriDialogo(classe, costruisci, { onChiusa = null, etichettaDa = null } = {}) {
  const dlg = el('dialog', { class: classe });
  let azioneFinale = null;
  let chiusuraRichiesta = false;
  const controllo = {
    dlg,
    chiudi(azione) {
      if (chiusuraRichiesta) return;
      chiusuraRichiesta = true;
      if (typeof azione === 'function') azioneFinale = azione;
      chiudiStrato();
    },
  };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); controllo.chiudi(); });
  const chiudiStrato = apriStrato(() => {
    chiusuraRichiesta = true;
    riportaMessaggio(dlg);
    dlg.close();
    dlg.remove();
    onChiusa?.();
    if (azioneFinale) Promise.resolve().then(azioneFinale).catch(segnalaErrore);
  });
  document.body.append(dlg);
  costruisci(dlg, controllo);
  if (etichettaDa) dlg.setAttribute('aria-labelledby', etichettaDa);
  dlg.showModal();
  return controllo;
}

/**
 * Pagina a schermo intero con titolo e tasto Indietro.
 * `costruisci(corpo, controllo)` ritorna una funzione di ridisegno, chiamata
 * di nuovo a ogni modifica dei dati finché la pagina è aperta.
 */
export function apriPagina(titolo, costruisci) {
  let ridisegna = null;
  const ascolta = () => ridisegna?.();
  const idTitolo = idUnico('titolo');
  return apriDialogo('pagina', (dlg, c) => {
    const h = el('h2', { class: 'pagina-titolo', id: idTitolo, text: titolo });
    const corpo = el('div', { class: 'pagina-corpo' });
    dlg.append(
      el('header', { class: 'pagina-testata' },
        el('button', { type: 'button', class: 'pulsante-icona indietro', 'aria-label': 'Indietro', onclick: () => c.chiudi() }, icona('indietro')),
        h),
      corpo);
    c.titolo = h;
    ridisegna = costruisci(corpo, c);
    document.addEventListener('dati-cambiati', ascolta);
  }, { onChiusa: () => document.removeEventListener('dati-cambiati', ascolta), etichettaDa: idTitolo });
}

export function pulsantiDialogo(controllo, testoOk, { pericolo = false } = {}) {
  return el('div', { class: 'azioni' },
    el('button', { type: 'button', class: 'pulsante', text: 'Annulla', onclick: () => controllo.chiudi() }),
    el('button', { type: 'submit', class: pericolo ? 'pulsante pericolo' : 'pulsante primario', text: testoOk }));
}

/** Chiede conferma; risolve true/false quando la finestra è già chiusa. */
export function conferma(messaggio, { titolo = 'Conferma', ok = 'Conferma', pericolo = false } = {}) {
  return new Promise((resolve) => {
    let esito = false;
    const idTitolo = idUnico('titolo');
    apriDialogo('finestra', (dlg, c) => {
      dlg.append(
        el('h2', { id: idTitolo, text: titolo }),
        el('p', { text: messaggio }),
        el('div', { class: 'azioni' },
          el('button', { type: 'button', class: 'pulsante', text: 'Annulla', onclick: () => c.chiudi() }),
          el('button', {
            type: 'button',
            class: pericolo ? 'pulsante pericolo' : 'pulsante primario',
            text: ok,
            onclick: () => { esito = true; c.chiudi(); },
          })));
    }, { onChiusa: () => resolve(esito), etichettaDa: idTitolo });
  });
}

export function avviso(titolo, messaggio) {
  return new Promise((resolve) => {
    const idTitolo = idUnico('titolo');
    apriDialogo('finestra', (dlg, c) => {
      dlg.append(
        el('h2', { id: idTitolo, text: titolo }),
        el('p', { text: messaggio }),
        el('div', { class: 'azioni' },
          el('button', { type: 'button', class: 'pulsante primario', text: 'OK', onclick: () => c.chiudi() })));
    }, { onChiusa: resolve, etichettaDa: idTitolo });
  });
}

// ---------------------------------------------------------------------------
// Messaggi brevi (con eventuale pulsante, es. "Annulla")
// ---------------------------------------------------------------------------

let timerMessaggio = null;
const boxMessaggio = () => document.getElementById('messaggio');

export function mostraMessaggio(testo, { azione = null, onAzione = null, durata = 2500 } = {}) {
  const box = boxMessaggio();
  // Se è aperta una finestra modale, il messaggio deve stare al suo interno per essere visibile.
  const aperti = document.querySelectorAll('dialog[open]');
  const contenitore = aperti.length ? aperti[aperti.length - 1] : document.body;
  if (box.parentElement !== contenitore) contenitore.append(box);
  box.classList.toggle('in-dialogo', contenitore !== document.body);
  box.replaceChildren(el('span', { class: 'messaggio-testo', text: testo }));
  if (azione) {
    box.append(el('button', {
      type: 'button',
      class: 'pulsante-testo',
      text: azione,
      onclick: () => { nascondiMessaggio(); onAzione?.(); },
    }));
  }
  box.classList.add('visibile');
  clearTimeout(timerMessaggio);
  timerMessaggio = setTimeout(nascondiMessaggio, durata);
}

export function nascondiMessaggio() {
  clearTimeout(timerMessaggio);
  const box = boxMessaggio();
  box.classList.remove('visibile');
  box.replaceChildren();
}

function riportaMessaggio(dlg) {
  const box = boxMessaggio();
  if (dlg.contains(box)) {
    document.body.append(box);
    box.classList.remove('in-dialogo');
  }
}

export function segnalaErrore(errore) {
  console.error(errore);
  mostraMessaggio('Operazione non riuscita. Riprova.', { durata: 4000 });
}

// ---------------------------------------------------------------------------
// Campi dei moduli
// ---------------------------------------------------------------------------

/** Etichetta + controllo + messaggio di errore accanto al campo. */
export function campo({ etichetta, input, controllo = null, aiuto = null }) {
  const id = input.id || idUnico('campo');
  input.id = id;
  const idErrore = `${id}-errore`;
  const idAiuto = `${id}-aiuto`;
  const errore = el('p', { class: 'errore', id: idErrore, hidden: true });
  input.setAttribute('aria-describedby', aiuto ? `${idAiuto} ${idErrore}` : idErrore);
  const wrapper = el('div', { class: 'campo' },
    el('label', { for: id, text: etichetta }),
    controllo || input,
    aiuto && el('p', { class: 'aiuto', id: idAiuto, text: aiuto }),
    errore);
  const mostraErrore = (messaggio) => {
    errore.textContent = messaggio || '';
    errore.hidden = !messaggio;
    input.setAttribute('aria-invalid', messaggio ? 'true' : 'false');
  };
  input.addEventListener('input', () => mostraErrore(''));
  return { wrapper, input, mostraErrore };
}

const NOMI_UNITA = { pz: 'pz (pezzi)', kg: 'kg', g: 'g', l: 'l', ml: 'ml', conf: 'conf (confezioni)' };

export function selectUnita(valore = 'pz') {
  const select = el('select', {}, UNITA.map((u) => el('option', { value: u, text: NOMI_UNITA[u] })));
  select.value = UNITA.includes(valore) ? valore : 'pz';
  return select;
}

/**
 * Aggiunge a un campo di testo un elenco di suggerimenti (autocompletamento).
 * `fonte()` ritorna i testi possibili. Ritorna {wrapper, chiudi}.
 */
export function conSuggerimenti(input, { fonte, onScelta = null, massimo = 6 }) {
  const idLista = idUnico('suggerimenti');
  const lista = el('ul', { class: 'suggerimenti', id: idLista, role: 'listbox', hidden: true });
  input.setAttribute('role', 'combobox');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', idLista);
  input.setAttribute('aria-expanded', 'false');
  const wrapper = el('div', { class: 'con-suggerimenti' }, input, lista);

  const chiudi = () => {
    lista.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  };
  const aggiorna = () => {
    const q = chiaveNome(input.value);
    if (!q) return chiudi();
    const trovati = fonte()
      .map((t) => ({ t, k: chiaveNome(t) }))
      .filter((x) => x.k.includes(q))
      .sort((a, b) => (b.k.startsWith(q) - a.k.startsWith(q)) || confrontaNomi(a.t, b.t))
      .slice(0, massimo);
    if (!trovati.length || (trovati.length === 1 && trovati[0].k === q)) return chiudi();
    lista.replaceChildren(...trovati.map(({ t }) => el('li', { role: 'option' },
      el('button', {
        type: 'button',
        class: 'suggerimento',
        text: t,
        onclick: () => { input.value = t; chiudi(); onScelta?.(t); },
      }))));
    lista.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  // Evita che il campo perda il fuoco (e la tastiera si chiuda) toccando un suggerimento.
  lista.addEventListener('mousedown', (e) => e.preventDefault());
  input.addEventListener('input', aggiorna);
  input.addEventListener('blur', (e) => { if (!lista.contains(e.relatedTarget)) chiudi(); });
  lista.addEventListener('focusout', (e) => { if (e.relatedTarget !== input && !lista.contains(e.relatedTarget)) chiudi(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !lista.hidden) { e.preventDefault(); e.stopPropagation(); chiudi(); }
  });
  return { wrapper, chiudi };
}

// ---------------------------------------------------------------------------
// Stato di un prodotto: pallino + scritta (mai solo il colore)
// ---------------------------------------------------------------------------

export function lineaStato(info) {
  const riga = el('span', { class: 'stato' });
  if (info.stato) {
    const ritardo = info.stato === 'ritardo';
    riga.append(
      el('span', { class: `pallino ${ritardo ? 'rosso' : 'arancio'}`, 'aria-hidden': 'true' }),
      el('span', { class: 'etichetta', text: ritardo ? 'In ritardo' : 'Da comprare' }));
    if (info.giorni !== null) riga.append(el('span', { text: `· ${info.dettaglio}` }));
  } else {
    riga.append(el('span', { text: info.dettaglio }));
  }
  return riga;
}
