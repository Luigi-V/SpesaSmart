# SpesaSmart

App personale per ricordarsi cosa comprare. Registri gli acquisti, l'app impara ogni quanto ricompri ogni prodotto e ti dice quando ricomprarlo.

- È una **PWA**: si installa dal browser come un'app, a schermo intero.
- Funziona **offline** dopo la prima apertura.
- I dati restano **solo sul dispositivo** (IndexedDB): niente account, niente cloud, nessun dato inviato in rete.
- HTML, CSS e JavaScript puri: nessuna libreria e nessun passaggio di build. I file del repository sono esattamente quelli serviti.

---

## File

```
index.html              pagina dell'app
manifest.webmanifest    nome, icone e colori per l'installazione
sw.js                   service worker (cache per l'uso offline, aggiornamenti)
css/style.css           aspetto (tema scuro fisso)
js/app.js               avvio, navigazione, aggiornamenti
js/db.js                database IndexedDB e migrazioni dello schema
js/logica.js            intervalli, date previste, stati, lettura dei numeri, backup
js/ui.js                strumenti comuni dell'interfaccia
js/lista.js             sezione Lista (fasi "Prepara" e "In spesa")
js/storico.js           sezione Storico e dettaglio prodotto
js/impostazioni.js      sezione Impostazioni (backup, dati demo)
js/demo.js              dati di esempio per provare l'app
icons/                  icone PNG 192, 512, maskable 512 e SVG
test.html               test automatici da aprire nel browser
```

La cartella `.claude/` serve solo per lo sviluppo con Claude Code e non è necessaria per pubblicare l'app (puoi caricarla o no).

---

## 1. Pubblicare su GitHub Pages

### Primo caricamento (dal sito di GitHub, senza programmi)

1. Accedi a [github.com](https://github.com) e crea un nuovo repository: pulsante **New**.
   - Nome, ad esempio `spesasmart` (farà parte dell'indirizzo).
   - Visibilità: **Public**.
   - Non aggiungere README o altri file: c'è già tutto.
2. Nella pagina del repository vuoto scegli **uploading an existing file**.
3. Trascina nella pagina **il contenuto** della cartella `SpesaSmart`: i file `index.html`, `manifest.webmanifest`, `sw.js`, `test.html`, `README.md` e le cartelle `css`, `js`, `icons`.
   `index.html` deve trovarsi nella radice del repository, non dentro una sottocartella.
4. Premi **Commit changes**.
5. Vai in **Settings → Pages**.
   - In *Build and deployment*, alla voce *Source* scegli **Deploy from a branch**.
   - Alla voce *Branch* scegli **main** e la cartella **/ (root)**, poi premi **Save**.
6. Aspetta uno o due minuti e ricarica la pagina delle impostazioni: comparirà l'indirizzo dell'app, del tipo
   `https://<tuo-utente>.github.io/spesasmart/`

### In alternativa, con Git

```powershell
git init
```
```powershell
git add index.html manifest.webmanifest sw.js test.html README.md css js icons
```
```powershell
git commit -m "Prima versione di SpesaSmart"
```
```powershell
git branch -M main
```
```powershell
git remote add origin https://github.com/<tuo-utente>/spesasmart.git
```
```powershell
git push -u origin main
```

Poi attiva Pages come al punto 5.

---

## 2. Installare l'app su Android

1. Apri **Chrome** sul telefono e vai all'indirizzo dell'app (`https://<tuo-utente>.github.io/spesasmart/`).
2. Aspetta che la pagina sia caricata del tutto (serve qualche secondo, la prima volta, per salvare i file per l'uso offline).
3. Chrome propone **"Installa app"** in un banner in basso. Se il banner non compare: menu **⋮** in alto a destra → **Installa app** (in alcune versioni **Aggiungi a schermata Home** → **Installa**).
4. L'icona **SpesaSmart** (carrello su fondo verde) compare nella schermata Home e nel cassetto delle app. Aprendola, l'app parte a schermo intero, senza la barra degli indirizzi.

Da questo momento l'app funziona anche in modalità aereo.

> **I dati restano sul telefono.** Disinstallare l'app o cancellare i dati di Chrome per il sito *github.io* cancella anche i dati di SpesaSmart. Fai ogni tanto **Impostazioni → Esporta backup**: l'app te lo ricorda se l'ultimo backup ha più di 7 giorni.

### Su computer (Chrome o Edge)

Apri lo stesso indirizzo e usa l'icona di installazione a destra nella barra degli indirizzi (oppure menu → *Installa SpesaSmart*). I dati del computer sono separati da quelli del telefono: per passarli da un dispositivo all'altro usa **Esporta backup** su uno e **Importa backup** sull'altro.

---

## 3. Pubblicare una nuova versione

Quando modifichi uno o più file:

1. In `sw.js` aumenta il numero della cache: `const CACHE = 'spesasmart-v1';` → `'spesasmart-v2'`.
2. In `js/app.js` aggiorna `const VERSIONE_APP = '1.0.0';` (es. `'1.1.0'`): è il numero mostrato in Impostazioni.
3. Se hai **aggiunto un nuovo file** (es. un nuovo `.js`), aggiungilo anche all'elenco `FILE` in `sw.js`, altrimenti non funzionerà offline.
4. Carica i file modificati su GitHub (dal sito: *Add file → Upload files*, oppure `git commit` e `git push`).

Alla successiva apertura dell'app (GitHub Pages può impiegare qualche minuto a pubblicare) compare il banner **"Nuova versione disponibile – tocca per aggiornare"**. Toccandolo l'app si ricarica con la nuova versione. I dati non vengono toccati.

### Se cambi la struttura dei dati

In `js/db.js` aumenta `VERSIONE_SCHEMA` e aggiungi all'oggetto `MIGRAZIONI` una nuova voce che converta i dati esistenti (nel file c'è un esempio commentato). Non modificare mai le migrazioni già pubblicate. Se cambia anche il formato del backup, aumenta `FORMAT_VERSION` in `js/logica.js` e aggiungi in `validaBackup` la conversione dei backup vecchi.

---

## 4. Provare l'app sul computer prima di pubblicarla

Il service worker funziona solo da un indirizzo `http://localhost` o `https`, non aprendo il file con un doppio clic. Dalla cartella `SpesaSmart`:

```powershell
python -m http.server 8765
```

poi apri `http://localhost:8765/` in Chrome.

Durante lo sviluppo ricorda che il service worker serve i file dalla cache: per vedere le modifiche aumenta il numero della cache in `sw.js` (comparirà il banner), oppure in Chrome apri *Strumenti per sviluppatori → Application → Service workers* e spunta **Update on reload**.

---

## 5. Test automatici

Apri `test.html` dallo stesso indirizzo dell'app, ad esempio `http://localhost:8765/test.html` oppure `https://<tuo-utente>.github.io/spesasmart/test.html`.

La pagina esegue i test sulla logica di riacquisto (intervalli, media mobile, date previste, stati 🟠/🔴, ordinamento), sulla lettura di prezzi e quantità (`2.3`, `2,3`, `€ 2,30`, migliaia, valori non validi), sulla pulizia dei testi, sulla validazione dei backup e sul contrasto dei colori. In cima mostra il riepilogo, ad esempio *"44 test superati su 44 – tutto OK"*.

---

## 6. Come si usa, in breve

- **Prova veloce.** In **Impostazioni → Carica dati demo** trovi prodotti e acquisti di esempio (sostituiscono i dati attuali).
- **Lista → Prepara.** Scrivi un prodotto in *Aggiungi prodotto*: viene aggiunto subito alla lista (unità predefinita *pz*, modificabile nel dettaglio del prodotto). In alto i prodotti 🔴 *In ritardo* (già selezionati) e 🟠 *Da comprare*, in fondo *Altri prodotti*. Scegli cosa comprare e premi **Genera lista della spesa**.
- **Lista → In spesa.** Spunta ciò che metti nel carrello: l'acquisto viene registrato subito con la data di oggi e con quantità, unità e prezzo dell'ultima volta. Togliendo la spunta a un prodotto nel carrello, torna tra quelli *Da prendere*. **Seleziona tutti** mette nel carrello tutti i prodotti da prendere; quando sono già tutti nel carrello diventa **Deseleziona tutti**. Con la matita a destra correggi quantità, prezzo o negozio. **Condividi lista** manda come testo semplice (es. su WhatsApp) i prodotti ancora da prendere. Alla fine premi **Fine spesa**.
- **Storico.** Gli acquisti riga per riga, raggruppati per data. La matita a destra di ogni riga apre *Modifica acquisto*; il nome apre il dettaglio del prodotto. Toccando l'intestazione di un giorno vedi il subtotale per negozio; selezionando più acquisti, **Modifica selezionati** cambia insieme il negozio e la data.
- **Dettaglio prodotto** (freccia › nella Lista, o il nome nello Storico): intervallo calcolato, data prevista, tasto **Da comprare**, rinomina, unisci, elimina.
- **Impostazioni.** Esporta e importa il backup, carica i dati demo, cancella tutti i dati, versione dell'app.
