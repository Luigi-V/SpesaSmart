// Dati di esempio per provare l'app velocemente (Impostazioni → Carica dati demo).
// Le date sono calcolate a partire da oggi, così ci sono sempre prodotti
// in ritardo, da comprare e senza stato.

import { aggiungiGiorni, FORMAT_VERSION } from './logica.js';

export function creaDatiDemo(oggi, adesso = new Date()) {
  const giorniFa = (n) => aggiungiGiorni(oggi, -n);
  const creatoIl = adesso.toISOString();

  let np = 0;
  const prodotto = (nome, unitaPredefinita, extra = {}) => ({
    id: `demo-p${String(++np).padStart(2, '0')}`,
    nome,
    unitaPredefinita,
    intervalloStimatoGiorni: null,
    daComprare: false,
    creatoIl,
    ...extra,
  });

  const p = {
    latte: prodotto('Latte', 'l'),
    pane: prodotto('Pane', 'pz'),
    pasta: prodotto('Pasta', 'g'),
    uova: prodotto('Uova', 'pz'),
    caffe: prodotto('Caffè', 'g'),
    olio: prodotto('Olio extravergine', 'l'),
    detersivo: prodotto('Detersivo lavatrice', 'conf', { intervalloStimatoGiorni: 45 }),
    mele: prodotto('Mele', 'kg'),
    carta: prodotto('Carta igienica', 'conf', { daComprare: true }),
    mozzarella: prodotto('Mozzarella', 'g'),
    yogurt: prodotto('Yogurt bianco', 'pz'),
  };

  // Ordine cronologico (dal più vecchio): l'id cresce come l'ordine di inserimento.
  const righe = [
    [p.olio, 60, 1, 'l', 8.9, 'Esselunga'],
    [p.carta, 50, 1, 'conf', 4.5, 'Lidl'],
    [p.caffe, 45, 250, 'g', 3.2, 'Esselunga'],
    [p.detersivo, 35, 1, 'conf', 6.99, 'Lidl'],
    [p.pasta, 30, 500, 'g', 0.99, 'Coop'],
    [p.caffe, 25, 250, 'g', 3.4, 'Coop'],
    [p.uova, 22, 6, 'pz', 2.1, 'Coop'],
    [p.olio, 20, 1, 'l', 9.1, 'Coop'],
    [p.pasta, 18, 500, 'g', 1.05, 'Lidl'],
    [p.latte, 17, 1, 'l', 1.29, 'Coop'],
    [p.uova, 16, 6, 'pz', 2.1, 'Coop'],
    [p.mele, 16, 1.5, 'kg', 3.3, 'Lidl'],
    [p.latte, 13, 1, 'l', 1.29, 'Coop'],
    [p.latte, 9, 1, 'l', 1.35, 'Lidl'],
    [p.mozzarella, 9, 125, 'g', 0.89, 'Lidl'],
    [p.pasta, 8, 500, 'g', 1.2, 'Lidl'],
    [p.uova, 8, 6, 'pz', 2.2, 'Coop'],
    [p.pane, 6, 1, 'pz', 1.5, 'Panificio'],
    [p.mele, 6, 1.2, 'kg', null, ''],
    [p.latte, 5, 1, 'l', 1.29, 'Coop'],
    [p.pane, 4, 1, 'pz', 1.5, 'Panificio'],
    [p.uova, 4, 6, 'pz', 2.3, 'Coop'],
    [p.pane, 2, 1, 'pz', 1.6, 'Panificio'],
    [p.mozzarella, 2, 125, 'g', 0.95, 'Coop'],
  ];

  const acquisti = righe.map(([prod, n, quantita, unita, prezzo, negozio], i) => ({
    id: `demo-a${String(i + 1).padStart(3, '0')}`,
    prodottoId: prod.id,
    data: giorniFa(n),
    quantita,
    unita,
    prezzo,
    negozio,
  }));

  return {
    app: 'SpesaSmart',
    formatVersion: FORMAT_VERSION,
    exportedAt: creatoIl,
    data: { prodotti: Object.values(p), acquisti },
  };
}
