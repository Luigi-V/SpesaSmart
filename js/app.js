// Avvio dell'app, navigazione tra le sezioni, service worker e aggiornamenti.

import { inizializza } from './db.js';
import { initLista, renderLista } from './lista.js';
import { initStorico, renderStorico } from './storico.js';
import { initImpostazioni, renderImpostazioni } from './impostazioni.js';
import { segnalaErrore } from './ui.js';

// Da aumentare a ogni pubblicazione, insieme a CACHE in sw.js.
const VERSIONE_APP = '1.1.0';

const viste = {
  lista: { id: 'vista-lista', render: () => renderLista() },
  storico: { id: 'vista-storico', render: () => renderStorico() },
  impostazioni: { id: 'vista-impostazioni', render: () => renderImpostazioni() },
};
let vistaCorrente = 'lista';
let registrazione = null;

function mostraVista(nome) {
  vistaCorrente = nome;
  for (const [n, v] of Object.entries(viste)) document.getElementById(v.id).hidden = n !== nome;
  for (const b of document.querySelectorAll('.navigazione button')) {
    if (b.dataset.vista === nome) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  viste[nome].render();
  window.scrollTo(0, 0);
}

function registraServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let aggiornamentoRichiesto = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (aggiornamentoRichiesto) location.reload();
  });

  const banner = document.getElementById('banner-aggiornamento');
  const mostraBanner = (nuovoWorker) => {
    banner.hidden = false;
    banner.onclick = () => {
      aggiornamentoRichiesto = true;
      banner.disabled = true;
      banner.textContent = 'Aggiornamento in corso…';
      nuovoWorker.postMessage('skipWaiting');
    };
  };

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    registrazione = reg;
    if (reg.waiting && navigator.serviceWorker.controller) mostraBanner(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nuovo = reg.installing;
      if (!nuovo) return;
      nuovo.addEventListener('statechange', () => {
        if (nuovo.state === 'installed' && navigator.serviceWorker.controller) mostraBanner(nuovo);
      });
    });
  }).catch((errore) => console.warn('Service worker non registrato', errore));
}

async function chiediArchiviazionePersistente() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* non supportato: nessun problema */ }
}

async function avvia() {
  window.addEventListener('unhandledrejection', (e) => segnalaErrore(e.reason));
  registraServiceWorker();
  try {
    await inizializza();
  } catch (errore) {
    console.error(errore);
    const main = document.getElementById('contenuto');
    main.replaceChildren();
    const p = document.createElement('p');
    p.className = 'vuoto';
    p.textContent = `Impossibile aprire i dati dell'app: ${errore.message || errore}. Prova a chiudere e riaprire l'app.`;
    main.append(p);
    return;
  }
  chiediArchiviazionePersistente();

  initLista(document.getElementById('vista-lista'));
  initStorico(document.getElementById('vista-storico'));
  initImpostazioni(document.getElementById('vista-impostazioni'), VERSIONE_APP);

  for (const b of document.querySelectorAll('.navigazione button')) {
    b.addEventListener('click', () => mostraVista(b.dataset.vista));
  }
  document.addEventListener('dati-cambiati', () => viste[vistaCorrente].render());
  // Al ritorno nell'app: la data di oggi può essere cambiata e può esserci una nuova versione.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    viste[vistaCorrente].render();
    registrazione?.update().catch(() => {});
  });

  mostraVista('lista');
}

avvia();
