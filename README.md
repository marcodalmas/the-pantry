# The Pantry

Lista della spesa di casa, condivisa in famiglia, con lettura dei codici a barre. Pagina statica (GitHub Pages) più Supabase per la condivisione; senza account funziona comunque, sul singolo telefono.

## Messa in funzione
1. Supabase, progetto The Ledger: SQL Editor, New query, incolla `supabase.sql`, Run. In fondo ogni tabella deve risultare «protetta».
2. GitHub, Settings, Pages: Deploy from a branch, `main`, `/ (root)`.
3. Apri l'app in Safari, aggiungila alla schermata Home, aprila da lì e premi «Accedi». Per partire da una lista esistente: «Parti da una lista incollata».

Facoltativo: in Supabase, Authentication, URL Configuration, aggiungi l'indirizzo dell'app ai Redirect URLs. Altrimenti il link di conferma dell'email apre il sito principale del progetto: l'account viene confermato lo stesso.

## Com'è fatta
- `js/model.js` reparti, lettura delle liste, previsioni; `js/store.js` archivio sul telefono; `js/sync.js` condivisione; `js/scan.js` fotocamera; `js/swipe.js` trascinamento delle righe; `js/app.js` schermate.
- Indirizzo e chiave del progetto non sono nel repository: si inseriscono nell'app o arrivano con l'invito.
- I nomi dei prodotti si leggono da Open Food Facts (licenza ODbL). Lettore di codici: zxing-wasm (MIT). Carattere: Archivo (OFL).
- Nuova versione: cambia il numero in `version.json`, `js/app.js` e `sw.js`.
