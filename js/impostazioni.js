// Sezione Impostazioni: backup (esporta / importa), cancellazione dati, informazioni.

import { dati, salvaImpostazione, sostituisciTutto, cancellaTutto } from './db.js';
import { creaBackup, validaBackup, oggiISO, formatDataOra } from './logica.js';
import { el, conferma, avviso, mostraMessaggio, segnalaErrore } from './ui.js';
import { creaDatiDemo } from './demo.js';

let sezione;
let versione = '';

export function initImpostazioni(contenitore, versioneApp) {
  sezione = contenitore;
  versione = versioneApp;
}

export function renderImpostazioni() {
  const ub = dati.impostazioni.ultimoBackup;
  const inputFile = el('input', {
    type: 'file', hidden: true, 'aria-hidden': 'true', tabindex: '-1',
    onchange: (e) => importaBackup(e.target).catch(segnalaErrore),
  });
  sezione.replaceChildren(
    el('h1', { text: 'Impostazioni' }),
    el('section', { class: 'scheda' },
      el('h2', { text: 'Backup' }),
      el('p', { text: `Ultimo backup: ${ub ? formatDataOra(ub) : 'mai'}` }),
      el('button', { type: 'button', class: 'pulsante primario largo', text: 'Esporta backup', onclick: () => esportaBackup().catch(segnalaErrore) }),
      el('p', { class: 'aiuto', text: 'Scarica un file con tutti i dati nella cartella Download.' }),
      el('button', { type: 'button', class: 'pulsante largo', text: 'Importa backup', onclick: () => inputFile.click() }),
      el('p', { class: 'aiuto', text: 'Sostituisce tutti i dati di questo dispositivo con quelli di un file di backup.' }),
      inputFile),
    el('section', { class: 'scheda' },
      el('h2', { text: 'Dati' }),
      el('p', { class: 'aiuto', text: 'I dati sono salvati solo su questo dispositivo. Ogni dispositivo ha i propri dati.' }),
      el('button', { type: 'button', class: 'pulsante largo', text: 'Carica dati demo', onclick: () => caricaDemo().catch(segnalaErrore) }),
      el('p', { class: 'aiuto', text: "Carica prodotti e acquisti di esempio per provare l'app. Sostituisce i dati attuali." }),
      el('button', { type: 'button', class: 'pulsante pericolo largo', text: 'Cancella tutti i dati', onclick: () => cancellaDati().catch(segnalaErrore) })),
    el('section', { class: 'scheda' },
      el('h2', { text: 'Informazioni' }),
      el('p', { text: `Versione dell'app: ${versione}` })));
}

export async function esportaBackup() {
  const backup = creaBackup(dati.prodotti, dati.acquisti);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: `spesasmart-backup-${oggiISO()}.json`, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  await salvaImpostazione('ultimoBackup', new Date().toISOString());
  mostraMessaggio('Backup salvato nei Download');
}

async function importaBackup(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    await avviso('Importazione non riuscita', 'Il file è troppo grande per essere un backup di SpesaSmart. I dati attuali non sono stati modificati.');
    return;
  }
  let contenuto;
  try {
    contenuto = JSON.parse(await file.text());
  } catch {
    await avviso('Importazione non riuscita', 'Il file scelto non è un backup di SpesaSmart (non è un file JSON valido). I dati attuali non sono stati modificati.');
    return;
  }
  const risultato = validaBackup(contenuto);
  if (!risultato.ok) {
    await avviso('Importazione non riuscita', `${risultato.errore} I dati attuali non sono stati modificati.`);
    return;
  }
  const ok = await conferma(
    `Il backup contiene ${risultato.prodotti.length} prodotti e ${risultato.acquisti.length} acquisti. ` +
    'Tutti i dati attuali verranno sostituiti.',
    { titolo: 'Importa backup', ok: 'Sostituisci i dati', pericolo: true });
  if (!ok) return;
  await sostituisciTutto(risultato.prodotti, risultato.acquisti);
  mostraMessaggio('Backup importato');
}

async function caricaDemo() {
  // Passa dalla stessa validazione dei backup importati.
  const risultato = validaBackup(creaDatiDemo(oggiISO()));
  if (!risultato.ok) { await avviso('Dati demo non validi', risultato.errore); return; }
  const ok = await conferma(
    `Verranno caricati ${risultato.prodotti.length} prodotti e ${risultato.acquisti.length} acquisti di esempio. ` +
    'Tutti i dati attuali verranno sostituiti.',
    { titolo: 'Carica dati demo', ok: 'Carica i dati demo', pericolo: true });
  if (!ok) return;
  await sostituisciTutto(risultato.prodotti, risultato.acquisti);
  mostraMessaggio('Dati demo caricati');
}

async function cancellaDati() {
  const primo = await conferma('Vuoi cancellare tutti i prodotti, gli acquisti e la spesa in corso?', {
    titolo: 'Cancella tutti i dati', ok: 'Continua', pericolo: true,
  });
  if (!primo) return;
  const secondo = await conferma("Sei sicuro? L'operazione non si può annullare. Se non hai un backup, i dati andranno persi.", {
    titolo: 'Conferma definitiva', ok: 'Cancella tutto', pericolo: true,
  });
  if (!secondo) return;
  await cancellaTutto();
  mostraMessaggio('Tutti i dati sono stati cancellati');
}
