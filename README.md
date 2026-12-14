# FORMICAIO

Un'opera d'arte conversazionale di Reincantamento. Chi visita incontra l'Agent, un emissario mandato dal Formicaio, il superorganismo collettivo e senza capi da cui proviene. Insieme parlano di lavoro, automazione e di ciò che potrebbe venire dopo.

## L'esperienza

1. **Ingresso.** Un retino vivo di punti verdi, stampato a 15°. Delle formiche invisibili vagano sullo schermo e lasciano feromone. Anche il cursore di chi visita ne lascia, e le formiche seguono le tracce più forti: è la stigmergia, il modo in cui un formicaio si coordina senza ordini.
2. **Dialogo.** Ventidue battute introducono l'Agent, una tavola alla volta: *Fuga*, *Sezione*, *Striato*, *Stigmergia*, *Topografia*, *Creste*. Si avanza con un clic, un tap o Invio.
3. **Conversazione.** Sei scambi con l'Agent, che ricorda tutto quello che è stato detto nella sessione. La banda in alto conta il segnale che resta.
4. **Fine.** La connessione cade e lo schermo passa alla carta: la tavola *Creste* stampata in nero e rosso su crema, con l'invito a scrivere a reincantamento@gmail.com.

## Linguaggio visivo

Il sito usa la grammatica di [Minor Index](https://yunglong28.github.io/minor-index-atelier/): forme come campi, retino a punti, pochi inchiostri.

| | |
|---|---|
| Toner | `#82C143`, il verde campionato dalle tavole |
| Seconda lastra | `#E0483C` su nero (dalle tavole `#812427`), `#E94A37` su carta |
| Fondo | `#050504` di notte, `#EDEAE3` per la carta |
| Testo | Archivo, con il maiuscoletto allargato per le etichette. Il logo resta il lettering storico di Formicaio |
| Furniture | crocini di registro, righelli a tacche, banda con il numero della tavola |

Non ci sono glow, ombre o gradienti: una pressa non emette luce, mette inchiostro o non lo mette.

## Struttura

```
formicaio_webpage.html   la pagina: quattro scene (landing, dialogo, chat, fine) e il tutorial
asset/css/formicaio.css  tutti gli stili, con la palette in :root
asset/js/retino.js       il retino vivo: reticolo a 15°, venature, feromone, formiche
asset/js/formicaio.js    la sequenza: copione, tavole, audio, chat, finale
asset/tavole/            le tavole, in 1920 px e in versione -s.jpg per schermi piccoli
asset/audio/             menu.mp3 (ingresso e fine), dialogo.mp3
asset/img/               logo, cursore, favicon
code_base.py             backend Flask: serve la pagina e risponde su /ask
```

Il copione del dialogo e l'abbinamento tra battute e tavole stanno in cima a `formicaio.js` (`SCRIPT` e `PLATES`). Il carattere dell'Agent è descritto in `SYSTEM_PROMPT` dentro `code_base.py`.

## L'Agent

Il backend chiama l'API Responses di OpenAI. Il browser manda gli ultimi 12 messaggi della conversazione, così l'Agent ha memoria della sessione. Il server non salva niente.

Variabili d'ambiente:

| variabile | default | |
|---|---|---|
| `OPENAI_API_KEY` | | obbligatoria |
| `OPENAI_MODEL` | `gpt-6-luna` | il modello dell'Agent |
| `MAX_OUTPUT_TOKENS` | `900` | tetto alla lunghezza della risposta |
| `CORS_ORIGINS` | `*` | i domini che possono chiamare /ask, separati da virgola |

Se la pagina viene incorporata su un altro dominio, per esempio il sito di Macte, prima degli script va impostato `window.FORMICAIO_BACKEND = "https://<app>.herokuapp.com"`.

## In locale

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # e inserisci la chiave
python code_base.py         # http://localhost:5038
```

## Online

L'app gira su Heroku (`Procfile`, `.python-version`). Per pubblicare:

```bash
heroku config:set OPENAI_API_KEY=... OPENAI_MODEL=gpt-6-luna
git push heroku redesign-2026:main
```

## Storia

- **Ottobre 2024 – gennaio 2025.** Prima versione per Macte: font pixel, slide illustrate, `gpt-3.5-turbo` senza memoria.
- **Dicembre 2026.** Riprogettata sulla grammatica di Minor Index. Nuove tavole, retino vivo, Agent con memoria, asset passati da circa 90 MB a 10 MB. La vecchia prova di RAG con LangChain e Google Drive (`src/`) è stata tolta e resta nella storia git.

Licenza: CC BY-NC-SA 4.0.
