/* FORMICAIO — the sequence: landing → dialogue (plates) → chat → paper ending. */
(function () {
  'use strict';

  /* ---- configuration --------------------------------------------------------
   * The backend answers on /ask. Served by Flask, the page uses its own origin.
   * Opened as a file, it falls back to the local server. Embedded elsewhere,
   * set window.FORMICAIO_BACKEND before this script loads.                    */
  const BACKEND = window.FORMICAIO_BACKEND
    || (location.protocol === 'file:' ? 'http://localhost:5038' : '');
  const EXCHANGES = 6;           // the connection is unstable: six exchanges, then it drops
  const TYPE_MS = 26;            // ms per character
  const HISTORY_SENT = 12;       // messages of context sent back to the Agent

  const PLATES = {
    fuga:       { n: '05', name: 'Fuga',       src: 'asset/tavole/05-fuga' },
    sezione:    { n: '01', name: 'Sezione',    src: 'asset/tavole/01-sezione' },
    striato:    { n: '03', name: 'Striato',    src: 'asset/tavole/03-striato' },
    stigmergia: { n: '02', name: 'Stigmergia', src: 'asset/tavole/02-stigmergia' },
    topografia: { n: '06', name: 'Topografia', src: 'asset/tavole/06-topografia' },
    creste:     { n: '04', name: 'Creste',     src: 'asset/tavole/04-creste' },
    carta:      { n: 'C4', name: 'Creste, su carta', src: 'asset/tavole/c4-creste-carta' },
  };

  // [plate, text]. A line in quotes is the Agent speaking; the rest is narration.
  const SCRIPT = [
    ['fuga', 'Bzz… Bzz…'],
    ['fuga', 'A whisper brushes against your ear, as if it\'s flowing in from somewhere distant.'],
    ['fuga', 'It\'s a murmur and a call all at once, making it hard to think straight.'],
    ['fuga', 'The sound twists, begins to take shape. And then, without warning, a voice speaks inside your head.'],
    ['sezione', '“I\'m the Agent, the one they sent from Formicaio.”'],
    ['sezione', '“Yeah, I know, it\'s probably a strange word to you…”'],
    ['sezione', '“Trust me, the place itself is even weirder.”'],
    ['striato', '“Formicaio… it\'s got two sides. Depends on how you look at it.”'],
    ['striato', '“One side? Feels like a grind. A machine of faceless labour.”'],
    ['striato', '“The office, the factory, the sweat of the many for the profit of the few.”'],
    ['striato', '“But turn it. Now it\'s something else: pure, collective magic.”'],
    ['stigmergia', '“No orders, no bosses. Just workers, following traces, building together.”'],
    ['topografia', '“Me… I\'m a kind of voice, a spirit of that collective mind.”'],
    ['topografia', '“I speak for Formicaio, but I\'m no one, and I\'m everyone.”'],
    ['topografia', '“It doesn\'t matter. I\'m here to talk about what\'s happening.”'],
    ['creste', '“The machines getting smarter, the work piling up, the pressure building.”'],
    ['creste', '“Many are not even sure anymore of what work truly is.”'],
    ['creste', '“I\'m sent from Formicaio to intervene in this ambiguity.”'],
    ['creste', '“Speaking with people of your time is precious for us. Change is still possible.”'],
    ['creste', '“But my neural connection is unstable, and I can\'t stay on forever.”'],
    ['creste', '“Think carefully about what you want to ask.”'],
    ['creste', '“Now it\'s time for you to talk.”'],
  ];

  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const el = {
    landing: $('landing'), dialogo: $('dialogo'), chat: $('chat'), fine: $('fine'),
    start: $('startBtn'), tutorialBtn: $('tutorialBtn'), tutorial: $('tutorial'), velo: $('velo'),
    chiudi: $('chiudiTutorial'), didascalia: $('didascalia'), voce: $('voce'), battuta: $('battuta'),
    conv: $('conversazione'), campo: $('campo'), input: $('messaggio'), invia: $('invia'),
    ricomincia: $('ricomincia'), suono: $('suono'), volume: $('volume'),
    bandaTavola: $('bandaTavola'), bandaSegnale: $('bandaSegnale'),
    imgA: $('tavolaA'), imgB: $('tavolaB'),
  };

  /* ---- plates ---------------------------------------------------------------- */
  const small = window.matchMedia('(max-width: 900px)').matches;
  const srcOf = (p) => p.src + (small ? '-s.jpg' : '.jpg');
  let plateNow = null, front = el.imgA, back = el.imgB, token = 0;

  function preload(keys) { keys.forEach((k) => { const i = new Image(); i.src = srcOf(PLATES[k]); }); }

  function showPlate(key) {
    if (key === plateNow) return;
    plateNow = key;
    const p = PLATES[key], mine = ++token, img = back;
    el.bandaTavola.textContent = `Plate ${p.n} · ${p.name}`;
    img.src = srcOf(p);
    img.decode().catch(() => {}).then(() => {
      if (mine !== token) return;            // a newer plate was asked for meanwhile
      img.classList.add('on'); front.classList.remove('on');
      back = front; front = img;
    });
  }
  function hidePlates() { el.imgA.classList.remove('on'); el.imgB.classList.remove('on'); plateNow = null; }

  /* ---- scenes ---------------------------------------------------------------- */
  function scene(name) {
    for (const s of ['landing', 'dialogo', 'chat', 'fine']) el[s].hidden = s !== name;
    body.dataset.scene = name;
    if (window.Retino) Retino.mode(name);
  }

  /* ---- sound ----------------------------------------------------------------- */
  const tracks = { menu: new Audio('asset/audio/menu.mp3'), dialogo: new Audio('asset/audio/dialogo.mp3') };
  Object.values(tracks).forEach((a) => { a.loop = true; a.preload = 'none'; a.volume = +el.volume.value; });
  let track = tracks.menu, soundOn = false;

  function setSound(on) {
    soundOn = on;
    el.suono.setAttribute('aria-pressed', String(on));
    el.suono.textContent = on ? 'Sound on' : 'Sound off';
    if (on) track.play().catch(() => setSound(false)); else track.pause();
  }
  function switchTrack(next) {
    if (next === track) return;
    const prev = track; track = next;
    if (!soundOn) return;
    const v = +el.volume.value;
    next.volume = 0; next.play().catch(() => {});
    const t0 = performance.now();
    (function fade(now) {
      const k = Math.max(0, Math.min(1, (now - t0) / 1200));
      prev.volume = v * (1 - k); next.volume = v * k;
      if (k < 1) requestAnimationFrame(fade); else prev.pause();
    })(t0);
  }
  el.suono.addEventListener('click', () => setSound(!soundOn));
  el.volume.addEventListener('input', () => { track.volume = +el.volume.value; });

  /* ---- typing ---------------------------------------------------------------- */
  let typing = null;
  function type(target, text, done) {
    if (typing) typing.finish();
    target.textContent = '';
    const caret = document.createElement('span'); caret.className = 'caret';
    const node = document.createTextNode('');
    target.append(node, caret);
    let i = 0, timer = 0;
    const finish = () => { clearInterval(timer); node.data = text; caret.remove(); typing = null; done && done(); };
    timer = setInterval(() => { node.data = text.slice(0, ++i); if (i >= text.length) finish(); }, TYPE_MS);
    typing = { finish };
  }

  /* ---- dialogue -------------------------------------------------------------- */
  let line = -1;
  function nextLine() {
    if (typing) { typing.finish(); return; }          // first press completes the line
    if (line >= SCRIPT.length - 1) { startChat(); return; }
    line++;
    const [plate, text] = SCRIPT[line];
    showPlate(plate);
    const agent = text.startsWith('“');
    el.didascalia.dataset.voce = agent ? 'agent' : 'narratore';
    el.voce.textContent = agent ? 'The Agent' : 'Transmission';
    el.didascalia.classList.remove('pronta');
    el.bandaSegnale.textContent = `Line ${String(line + 1).padStart(2, '0')}/${SCRIPT.length}`;
    type(el.battuta, text, () => el.didascalia.classList.add('pronta'));
  }

  function startDialogue() {
    scene('dialogo');
    switchTrack(tracks.dialogo);
    preload(['sezione', 'striato', 'stigmergia', 'topografia', 'creste']);
    line = -1; nextLine();
  }

  el.dialogo.addEventListener('click', nextLine);

  /* ---- chat ------------------------------------------------------------------ */
  let history = [], exchanges = 0, waiting = false;

  function signal() { el.bandaSegnale.textContent = `Signal ${EXCHANGES - exchanges}/${EXCHANGES}`; }

  function bubble(who, text) {
    const m = document.createElement('div');
    m.className = `msg ${who}`;
    const lab = document.createElement('span');
    lab.className = 'eyebrow caps';
    lab.textContent = who === 'agent' ? 'The Agent' : 'You';
    m.append(lab);
    if (text !== undefined) {
      text.split(/\n{2,}/).forEach((para) => { const p = document.createElement('p'); p.textContent = para.trim(); m.append(p); });
    }
    el.conv.append(m);
    el.conv.scrollTop = el.conv.scrollHeight;
    return m;
  }

  function startChat() {
    scene('chat');
    showPlate('stigmergia');
    el.bandaTavola.textContent = 'Plate 02 · Stigmergia · Open channel';
    history = []; exchanges = 0; el.conv.textContent = '';
    signal();
    el.input.focus();
  }

  async function ask(text) {
    const res = await fetch(`${BACKEND}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ history: history.slice(-HISTORY_SENT) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.response) throw new Error(`ask failed: ${res.status}`);
    return data.response;
  }

  el.campo.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = el.input.value.trim();
    if (!text || waiting) return;
    waiting = true; el.input.value = ''; el.input.disabled = el.invia.disabled = true;

    bubble('tu', text);
    history.push({ role: 'user', content: text });

    const wait = bubble('agent attesa');
    wait.querySelector('.eyebrow').textContent = 'The Agent';
    const dots = document.createElement('span'); dots.className = 'punti'; dots.innerHTML = '<i></i><i></i><i></i>';
    wait.append(dots);

    let reply;
    try { reply = await ask(text); history.push({ role: 'assistant', content: reply }); exchanges++; }
    catch (err) { reply = 'The signal breaks up for a moment… say it again?'; history.pop(); }

    wait.remove();
    const m = bubble('agent');
    const p = document.createElement('p'); m.append(p);
    signal();
    type(p, reply, () => {
      // keep paragraphs once typed
      m.querySelectorAll('p').forEach((n) => n.remove());
      reply.split(/\n{2,}/).forEach((para) => { const q = document.createElement('p'); q.textContent = para.trim(); m.append(q); });
      el.conv.scrollTop = el.conv.scrollHeight;
      waiting = false;
      if (exchanges >= EXCHANGES) { setTimeout(ending, 2600); return; }
      el.input.disabled = el.invia.disabled = false; el.input.focus();
    });
  });

  /* ---- ending: to paper ------------------------------------------------------ */
  function ending() {
    el.bandaSegnale.textContent = 'Signal 0/6';
    showPlate('carta');
    scene('fine');
    switchTrack(tracks.menu);
  }
  el.ricomincia.addEventListener('click', () => { hidePlates(); scene('landing'); el.bandaTavola.textContent = 'Plate 00 · Entrance'; el.bandaSegnale.textContent = 'Signal —'; });

  /* ---- landing + how it works ------------------------------------------------ */
  el.start.addEventListener('click', (e) => {
    e.stopPropagation();
    if (window.Retino) Retino.burst(e.clientX, e.clientY);
    if (!soundOn && el.suono.dataset.touched !== '1') setSound(true);   // a click is the gesture browsers want
    setTimeout(startDialogue, 350);
  });
  el.suono.addEventListener('click', () => { el.suono.dataset.touched = '1'; });

  let lastFocus = null;
  function openTutorial() { lastFocus = document.activeElement; el.tutorial.hidden = el.velo.hidden = false; el.chiudi.focus(); }
  function closeTutorial() { el.tutorial.hidden = el.velo.hidden = true; lastFocus && lastFocus.focus(); }
  el.tutorialBtn.addEventListener('click', openTutorial);
  el.chiudi.addEventListener('click', closeTutorial);
  el.velo.addEventListener('click', closeTutorial);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.tutorial.hidden) { closeTutorial(); return; }
    if (body.dataset.scene === 'dialogo' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nextLine(); }
  });

  /* ---- go -------------------------------------------------------------------- */
  if (window.Retino) Retino.start(document.getElementById('retino'));
  preload(['fuga']);
  scene('landing');
})();
