// Sezione Storico: spese raggruppate per giorno, dettaglio della spesa,
// modifica degli acquisti e dettaglio del prodotto.

import {
  dati, salvaAcquisto, salvaAcquisti, eliminaAcquisto, salvaProdotto, eliminaProdotto, unisciProdotti,
  prodottoPerId, prodottoPerNome, acquistoPerId, acquistiDi, negoziUsati, confrontaRecenti,
} from './db.js';
import {
  raggruppaPerGiorno, subtotaliPerNegozio, totalePrezzi, formatData, nomeGiorno, formatEuro,
  numeroPerCampo, riepilogoAcquisto, parseQuantita, parsePrezzo, validaNegozio, validaNome,
  parseIntervallo, dataValida, infoProdotto, oggiISO, confrontaNomi, chiaveNome,
} from './logica.js';
import {
  el, icona, apriPagina, apriDialogo, pulsantiDialogo, conferma, campo, conSuggerimenti,
  selectUnita, lineaStato, mostraMessaggio, mantieniFuoco, segnalaErrore,
} from './ui.js';

let sezione;

export function initStorico(contenitore) {
  sezione = contenitore;
}

function titoloGiorno(data) {
  const g = nomeGiorno(data);
  return `${g[0].toUpperCase()}${g.slice(1)} ${formatData(data)}`;
}

/** Se il negozio è già stato usato (maiuscole/minuscole ignorate) riusa la sua grafia. */
function negozioCanonico(nome) {
  const k = chiaveNome(nome);
  return (k && negoziUsati().find((n) => chiaveNome(n) === k)) || nome;
}

const testoProdotti = (n) => (n === 1 ? '1 prodotto' : `${n} prodotti`);

export function renderStorico() {
  const giorni = raggruppaPerGiorno(dati.acquisti);
  const figli = [el('h1', { text: 'Storico' })];
  if (!giorni.length) {
    figli.push(el('p', { class: 'vuoto', text: 'Nessuna spesa registrata. Gli acquisti compaiono qui quando spunti i prodotti durante la spesa.' }));
  } else {
    // Per ogni giorno: intestazione (tocca per subtotali per negozio e negozio a più acquisti)
    // e sotto tutti i prodotti acquistati, ognuno con il pulsante Modifica a destra.
    const nomeDi = (id) => prodottoPerId(id)?.nome ?? '';
    for (const g of giorni) {
      const acquisti = [...g.acquisti].sort((x, y) => confrontaNomi(nomeDi(x.prodottoId), nomeDi(y.prodottoId)));
      figli.push(el('section', { class: 'giorno' },
        el('button', {
          type: 'button', class: 'intestazione-giorno',
          'aria-label': `${titoloGiorno(g.data)}: dettagli della spesa`,
          onclick: () => apriDettaglioSpesa(g.data),
        },
        el('span', { class: 'riga-testi' },
          el('span', { class: 'nome', text: titoloGiorno(g.data) }),
          el('span', { class: 'secondario', text: [g.negozi.join(', '), testoProdotti(g.numeroProdotti)].filter(Boolean).join(' · ') })),
        g.totale === null
          ? el('span', { class: 'totale secondario', text: 'senza prezzi' })
          : el('span', { class: 'totale', text: formatEuro(g.totale) }),
        icona('freccia')),
        el('ul', { class: 'elenco' }, acquisti.map((a) => {
          const nome = nomeDi(a.prodottoId);
          return el('li', { class: 'riga' },
            el('div', { class: 'riga-testi riga-centro riga-rientrata' },
              el('button', { type: 'button', class: 'link-prodotto', text: nome, onclick: () => apriDettaglioProdotto(a.prodottoId) }),
              el('span', { class: 'secondario', text: riepilogoAcquisto(a) })),
            el('button', {
              type: 'button', class: 'pulsante-icona', 'aria-label': `Modifica acquisto di ${nome}`,
              onclick: () => apriModificaAcquisto(a.id),
            }, icona('matita')));
        }))));
    }
  }
  sezione.replaceChildren(...figli);
}

// ---------------------------------------------------------------------------
// Dettaglio di una spesa (un giorno)
// ---------------------------------------------------------------------------

export function apriDettaglioSpesa(data) {
  const selezionati = new Set();
  apriPagina(titoloGiorno(data), (corpo, c) => {
    const nomeDi = (id) => prodottoPerId(id)?.nome ?? '';

    const riga = (a) => {
      const nome = nomeDi(a.prodottoId);
      const idCasella = `acq-${a.id}`;
      return el('li', { class: 'riga' },
        el('label', { class: 'casella', for: idCasella },
          el('input', {
            type: 'checkbox', id: idCasella, checked: selezionati.has(a.id), 'aria-label': `Seleziona ${nome}`,
            onchange: (e) => { if (e.target.checked) selezionati.add(a.id); else selezionati.delete(a.id); ridisegna(); },
          })),
        el('div', { class: 'riga-testi riga-centro' },
          el('button', { type: 'button', class: 'link-prodotto', text: nome, onclick: () => apriDettaglioProdotto(a.prodottoId) }),
          el('span', { class: 'secondario', text: riepilogoAcquisto(a) })),
        el('button', {
          type: 'button', class: 'pulsante-icona', 'aria-label': `Modifica acquisto di ${nome}`,
          onclick: () => apriModificaAcquisto(a.id),
        }, icona('matita')));
    };

    const ridisegna = () => {
      const lista = dati.acquisti.filter((a) => a.data === data);
      if (!lista.length) { c.chiudi(); return; } // il giorno è rimasto senza acquisti
      lista.sort((x, y) => confrontaNomi(nomeDi(x.prodottoId), nomeDi(y.prodottoId)));
      for (const id of [...selezionati]) if (!lista.some((a) => a.id === id)) selezionati.delete(id);

      const totale = totalePrezzi(lista);
      const figli = [el('p', { class: 'riepilogo' },
        `${testoProdotti(new Set(lista.map((a) => a.prodottoId)).size)} · Totale `,
        el('strong', { text: totale === null ? 'non disponibile' : formatEuro(totale) }))];

      const subtotali = subtotaliPerNegozio(lista);
      if (subtotali.filter((s) => s.negozio).length >= 2) {
        figli.push(el('h3', { text: 'Subtotale per negozio' }),
          el('dl', { class: 'dati' }, subtotali.flatMap((s) => [
            el('dt', { text: s.negozio || 'Senza negozio' }),
            el('dd', { text: s.totale === null ? 'senza prezzi' : formatEuro(s.totale) }),
          ])));
      }

      figli.push(el('h3', { text: 'Acquisti' }));
      figli.push(selezionati.size
        ? el('div', { class: 'strumenti' },
          el('button', {
            type: 'button', class: 'pulsante primario', text: `Modifica selezionati (${selezionati.size})`,
            onclick: () => apriModificaSelezionati([...selezionati], () => selezionati.clear()),
          }),
          el('button', { type: 'button', class: 'pulsante', text: 'Annulla selezione', onclick: () => { selezionati.clear(); ridisegna(); } }))
        : el('p', { class: 'aiuto', text: 'Seleziona più acquisti per cambiare negozio o data a tutti insieme.' }));
      figli.push(el('ul', { class: 'elenco' }, lista.map(riga)));
      mantieniFuoco(() => corpo.replaceChildren(...figli));
    };

    ridisegna();
    return ridisegna;
  });
}

/** Modifica insieme negozio e data degli acquisti selezionati. */
function apriModificaSelezionati(ids, onFatto) {
  const acquisti = ids.map(acquistoPerId).filter(Boolean);
  if (!acquisti.length) return;
  const negozi = new Set(acquisti.map((a) => chiaveNome(a.negozio)));
  const date = new Set(acquisti.map((a) => a.data));
  const negozioComune = negozi.size === 1 ? acquisti[0].negozio || '' : '';
  const dataComune = date.size === 1 ? acquisti[0].data : '';

  apriDialogo('finestra', (dlg, c) => {
    const iNegozio = el('input', {
      type: 'text', maxlength: '40', autocapitalize: 'words', value: negozioComune,
      placeholder: negozi.size > 1 ? 'Negozi diversi: lascia vuoto per non cambiarli' : 'Es. Coop',
    });
    let negozioToccato = false;
    iNegozio.addEventListener('input', () => { negozioToccato = true; });
    const sugg = conSuggerimenti(iNegozio, { fonte: negoziUsati });
    const fNegozio = campo({
      etichetta: 'Negozio', input: iNegozio, controllo: sugg.wrapper,
      aiuto: 'Svuota il campo per togliere il negozio.',
    });
    const iData = el('input', { type: 'date', value: dataComune });
    const fData = campo({
      etichetta: 'Data', input: iData,
      aiuto: date.size > 1 ? 'Date diverse: lascia vuoto per non cambiarle.' : 'Cambiando la data, gli acquisti passano a quel giorno.',
    });

    dlg.append(el('form', {
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const n = validaNegozio(iNegozio.value);
        const cambiaNegozio = negozioToccato || iNegozio.value !== negozioComune;
        const cambiaData = iData.value !== '' && iData.value !== dataComune;
        const dataOk = iData.value === '' ? date.size > 1 : dataValida(iData.value);
        fNegozio.mostraErrore(n.ok ? '' : n.errore);
        fData.mostraErrore(dataOk ? '' : 'Inserisci una data valida');
        if (!n.ok) { iNegozio.focus(); return; }
        if (!dataOk) { iData.focus(); return; }
        const negozio = negozioCanonico(n.valore);
        const nuovi = acquisti.map((a) => ({
          ...a,
          negozio: cambiaNegozio ? negozio : a.negozio,
          data: cambiaData ? iData.value : a.data,
        }));
        c.chiudi(async () => {
          if (!cambiaNegozio && !cambiaData) return;
          onFatto();
          await salvaAcquisti(nuovi);
          mostraMessaggio(nuovi.length === 1 ? 'Acquisto aggiornato' : `${nuovi.length} acquisti aggiornati`);
        });
      },
    },
    el('h2', { text: acquisti.length === 1 ? 'Modifica 1 acquisto' : `Modifica ${acquisti.length} acquisti` }),
    fNegozio.wrapper,
    fData.wrapper,
    pulsantiDialogo(c, 'Salva')));
  });
}

// ---------------------------------------------------------------------------
// Modifica di un acquisto
// ---------------------------------------------------------------------------

/**
 * conData: mostra anche il campo data (Storico). extra: {testo, azione} sostituisce
 * "Elimina acquisto" (usato in spesa per "Togli dal carrello").
 */
export function apriModificaAcquisto(id, { conData = true, extra = null } = {}) {
  const a = acquistoPerId(id);
  if (!a) return;
  const nome = prodottoPerId(a.prodottoId)?.nome ?? '';

  apriDialogo('finestra', (dlg, c) => {
    const iQuantita = el('input', { type: 'text', inputmode: 'decimal', value: numeroPerCampo(a.quantita, 3) });
    const iUnita = selectUnita(a.unita);
    const iPrezzo = el('input', {
      type: 'text', inputmode: 'decimal', placeholder: 'Facoltativo',
      value: a.prezzo === null || a.prezzo === undefined ? '' : numeroPerCampo(a.prezzo, 2, 2),
    });
    const iNegozio = el('input', { type: 'text', maxlength: '40', placeholder: 'Facoltativo', value: a.negozio || '', autocapitalize: 'words' });
    const sugg = conSuggerimenti(iNegozio, { fonte: negoziUsati });
    const iData = el('input', { type: 'date', value: a.data, required: true });

    const fQuantita = campo({ etichetta: 'Quantità', input: iQuantita });
    const fUnita = campo({ etichetta: 'Unità', input: iUnita });
    const fPrezzo = campo({ etichetta: 'Prezzo totale (€)', input: iPrezzo });
    const fNegozio = campo({ etichetta: 'Negozio', input: iNegozio, controllo: sugg.wrapper });
    const fData = conData ? campo({ etichetta: 'Data', input: iData }) : null;

    const salva = (e) => {
      e.preventDefault();
      const q = parseQuantita(iQuantita.value);
      const p = parsePrezzo(iPrezzo.value);
      const n = validaNegozio(iNegozio.value);
      const dataOk = !conData || dataValida(iData.value);
      fQuantita.mostraErrore(q.ok ? '' : q.errore);
      fPrezzo.mostraErrore(p.ok ? '' : p.errore);
      fNegozio.mostraErrore(n.ok ? '' : n.errore);
      fData?.mostraErrore(dataOk ? '' : 'Inserisci una data valida');
      const primoErrore = [[q.ok, iQuantita], [p.ok, iPrezzo], [n.ok, iNegozio], [dataOk, iData]].find(([ok]) => !ok);
      if (primoErrore) { primoErrore[1].focus(); return; }
      const nuovo = {
        ...a,
        quantita: q.valore,
        unita: iUnita.value,
        prezzo: p.valore,
        negozio: negozioCanonico(n.valore),
        data: conData ? iData.value : a.data,
      };
      c.chiudi(async () => {
        await salvaAcquisto(nuovo);
        mostraMessaggio('Acquisto aggiornato');
      });
    };

    const elimina = async () => {
      const ok = await conferma(`Eliminare l'acquisto di «${nome}» del ${formatData(a.data)}?`, {
        titolo: 'Elimina acquisto', ok: 'Elimina', pericolo: true,
      });
      if (ok) {
        c.chiudi(async () => {
          await eliminaAcquisto(a.id);
          mostraMessaggio('Acquisto eliminato');
        });
      }
    };

    dlg.append(el('form', { onsubmit: salva, novalidate: true },
      el('h2', { text: 'Modifica acquisto' }),
      el('p', { class: 'sottotitolo', text: nome }),
      el('div', { class: 'due-colonne' }, fQuantita.wrapper, fUnita.wrapper),
      fPrezzo.wrapper,
      fNegozio.wrapper,
      fData?.wrapper,
      extra
        ? el('button', { type: 'button', class: 'pulsante largo', text: extra.testo, onclick: () => c.chiudi(extra.azione) })
        : el('button', { type: 'button', class: 'pulsante pericolo largo', text: 'Elimina acquisto', onclick: elimina }),
      pulsantiDialogo(c, 'Salva')));
  });
}

// ---------------------------------------------------------------------------
// Dettaglio prodotto
// ---------------------------------------------------------------------------

function testoIntervallo(info) {
  if (info.intervallo === null) return info.dettaglio;
  const base = info.intervallo === 1 ? 'ogni giorno' : `ogni ${info.intervallo} giorni`;
  return info.numeroDate >= 2 ? base : `${base} (stimato da te)`;
}

export function apriDettaglioProdotto(id) {
  const iniziale = prodottoPerId(id);
  if (!iniziale) return;

  apriPagina(iniziale.nome, (corpo, c) => {
    const boxInfo = el('div');
    const boxAcquisti = el('div');

    // Modulo dei dati (costruito una volta: i ridisegni non cancellano ciò che si sta scrivendo)
    const iNome = el('input', { type: 'text', maxlength: '60', value: iniziale.nome, autocapitalize: 'sentences' });
    const iUnita = selectUnita(iniziale.unitaPredefinita);
    const iIntervallo = el('input', {
      type: 'text', inputmode: 'numeric', placeholder: 'Facoltativo',
      value: iniziale.intervalloStimatoGiorni ?? '',
    });
    const fNome = campo({ etichetta: 'Nome', input: iNome });
    const fUnita = campo({ etichetta: 'Unità predefinita', input: iUnita });
    const fIntervallo = campo({
      etichetta: 'Intervallo stimato (giorni)', input: iIntervallo,
      aiuto: 'Facoltativo. Serve per prevedere il riacquisto quando c\'è un solo acquisto.',
    });

    async function salva(e) {
      e.preventDefault();
      const p = prodottoPerId(id);
      if (!p) return;
      const n = validaNome(iNome.value);
      const int = parseIntervallo(iIntervallo.value);
      fNome.mostraErrore(n.ok ? '' : n.errore);
      fIntervallo.mostraErrore(int.ok ? '' : int.errore);
      if (!n.ok) { iNome.focus(); return; }
      if (!int.ok) { iIntervallo.focus(); return; }
      const altro = prodottoPerNome(n.valore);
      if (altro && altro.id !== id) {
        // Rinomina verso un nome già esistente: proponiamo di unire.
        const ok = await conferma(
          `Esiste già un prodotto chiamato «${altro.nome}». Vuoi unire «${p.nome}» con «${altro.nome}»? ` +
          `Tutti gli acquisti passeranno a «${altro.nome}» e «${p.nome}» verrà eliminato.`,
          { titolo: 'Nome già esistente', ok: 'Unisci', pericolo: true });
        if (ok) await eseguiUnione(id, altro.id, c);
        return;
      }
      await salvaProdotto({ ...p, nome: n.valore, unitaPredefinita: iUnita.value, intervalloStimatoGiorni: int.valore });
      iNome.value = n.valore;
      mostraMessaggio('Modifiche salvate');
    }

    async function elimina() {
      const p = prodottoPerId(id);
      if (!p) return;
      const n = acquistiDi(id).length;
      const testo = n === 0
        ? `Eliminare «${p.nome}»?`
        : `Eliminare «${p.nome}» e ${n === 1 ? 'il suo acquisto' : `tutti i suoi ${n} acquisti`}? L'operazione non si può annullare.`;
      if (!await conferma(testo, { titolo: 'Elimina prodotto', ok: 'Elimina', pericolo: true })) return;
      await eliminaProdotto(id);
      c.chiudi();
      mostraMessaggio(`«${p.nome}» eliminato`);
    }

    corpo.append(
      boxInfo,
      el('form', { class: 'scheda', novalidate: true, onsubmit: (e) => salva(e).catch(segnalaErrore) },
        el('h3', { text: 'Dati del prodotto' }),
        fNome.wrapper, fUnita.wrapper, fIntervallo.wrapper,
        el('button', { type: 'submit', class: 'pulsante largo', text: 'Salva modifiche' })),
      boxAcquisti,
      el('div', { class: 'scheda strumenti-verticali' },
        el('button', { type: 'button', class: 'pulsante largo', text: 'Unisci con…', onclick: () => apriUnisci(id, c) }),
        el('button', { type: 'button', class: 'pulsante pericolo largo', text: 'Elimina prodotto', onclick: () => elimina().catch(segnalaErrore) })));

    const ridisegna = () => {
      const p = prodottoPerId(id);
      if (!p) { c.chiudi(); return; }
      c.titolo.textContent = p.nome;
      const acquisti = acquistiDi(id).sort(confrontaRecenti);
      const info = infoProdotto(p, acquisti, oggiISO());

      mantieniFuoco(() => {
        boxInfo.replaceChildren(el('div', { class: 'scheda' },
          el('p', { class: 'stato-grande' }, lineaStato(info)),
          el('dl', { class: 'dati' },
            el('dt', { text: 'Intervallo calcolato' }), el('dd', { text: testoIntervallo(info) }),
            el('dt', { text: 'Ultimo acquisto' }), el('dd', { text: info.ultimaData ? formatData(info.ultimaData) : '—' }),
            el('dt', { text: 'Data prevista' }), el('dd', { text: info.dataPrevista ? formatData(info.dataPrevista) : '—' })),
          el('button', {
            type: 'button', id: `da-comprare-${id}`,
            class: p.daComprare ? 'pulsante primario largo' : 'pulsante largo',
            'aria-pressed': String(p.daComprare === true),
            text: p.daComprare ? '✓ Da comprare (tocca per togliere)' : 'Segna da comprare',
            onclick: () => salvaProdotto({ ...p, daComprare: !p.daComprare }).catch(segnalaErrore),
          })));

        boxAcquisti.replaceChildren(el('div', { class: 'scheda' },
          el('h3', { text: `Acquisti (${acquisti.length})` }),
          acquisti.length
            ? el('ul', { class: 'elenco' }, acquisti.map((a) => el('li', {},
              el('button', { type: 'button', class: 'riga-acquisto', onclick: () => apriModificaAcquisto(a.id) },
                el('span', { class: 'riga-testi' },
                  el('span', { class: 'nome', text: formatData(a.data) }),
                  el('span', { class: 'secondario', text: riepilogoAcquisto(a) })),
                icona('matita')))))
            : el('p', { class: 'vuoto', text: 'Nessun acquisto registrato.' })));
      });
    };

    ridisegna();
    return ridisegna;
  });
}

function apriUnisci(id, controlloDettaglio) {
  const altri = dati.prodotti.filter((p) => p.id !== id).sort((a, b) => confrontaNomi(a.nome, b.nome));
  if (!altri.length) { mostraMessaggio('Non ci sono altri prodotti con cui unire'); return; }
  const corrente = prodottoPerId(id);

  apriDialogo('finestra', (dlg, c) => {
    const filtro = el('input', { type: 'search', placeholder: 'Cerca un prodotto' });
    const elenco = el('ul', { class: 'elenco-scelta' });
    const disegna = () => {
      const q = chiaveNome(filtro.value);
      const trovati = altri.filter((p) => chiaveNome(p.nome).includes(q));
      elenco.replaceChildren(...(trovati.length
        ? trovati.map((p) => el('li', {}, el('button', {
          type: 'button', class: 'scelta', text: p.nome,
          onclick: () => c.chiudi(async () => {
            const ok = await conferma(
              `Tutti gli acquisti di «${corrente.nome}» passeranno a «${p.nome}» e «${corrente.nome}» verrà eliminato.`,
              { titolo: 'Unisci prodotti', ok: 'Unisci', pericolo: true });
            if (ok) await eseguiUnione(id, p.id, controlloDettaglio);
          }),
        })))
        : [el('li', { class: 'vuoto', text: 'Nessun prodotto trovato.' })]));
    };
    filtro.addEventListener('input', disegna);
    disegna();
    dlg.append(
      el('h2', { text: `Unisci «${corrente.nome}» con…` }),
      el('p', { class: 'aiuto', text: 'Scegli il prodotto che resterà: riceverà tutti gli acquisti.' }),
      campo({ etichetta: 'Cerca', input: filtro }).wrapper,
      elenco,
      el('div', { class: 'azioni' }, el('button', { type: 'button', class: 'pulsante', text: 'Annulla', onclick: () => c.chiudi() })));
  });
}

async function eseguiUnione(daId, aId, controlloDettaglio) {
  const da = prodottoPerId(daId);
  const a = prodottoPerId(aId);
  if (!da || !a) return;
  await unisciProdotti(daId, aId);
  controlloDettaglio.chiudi();
  mostraMessaggio(`«${da.nome}» unito a «${a.nome}»`);
}
