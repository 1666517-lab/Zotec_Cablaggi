'use strict';
/* =====================================================================
   Zotec - Cablaggi
   1. Utilità   2. Navigazione   3. Home e quadri   4. Guida
   5. Disegno   6. Gesti         7. Manuali e PDF   8. Avvio
   ===================================================================== */

/* ---------- 1. Utilità ---------- */
const $ = id => document.getElementById(id);
const COL = {M:'#754719', N:'#111', G:'#8a8a8a', B:'#1b0fe8', T:'#3a9d23'};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const get = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
const put = (k, x) => { try { localStorage.setItem(k, x) } catch (e) {} };
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p) } catch (e) {} };
const state = f => { try { const s = JSON.parse(get('stato:' + f)); return s && s.done ? s : null } catch (e) { return null } };

const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M8 9v6M13 9v6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 3v5h5"/>',
  flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  book: '<path d="M12 6C10 4 6 4 3 5v14c3-1 7-1 9 1 2-2 6-2 9-1V5c-3-1-7-1-9 1zv14"/>'
};
const icon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

let LIST = [], MAN = [];
const PROJ = {};
const json = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json() };
const project = f => PROJ[f] || (PROJ[f] = json(f).catch(e => { delete PROJ[f]; throw e }));

/* ---------- 2. Navigazione (il tasto indietro di Android funziona) ---------- */
let route = {s:'home', d:0}, screen = '';

function apply(r, push) {
  route = r;
  try { history[push ? 'pushState' : 'replaceState'](r, '') } catch (e) {}
  render();
}
function nav(s, extra) {
  const overlay = !!route.ov;               // da un pannello si sostituisce, non si aggiunge
  apply(Object.assign({s, d: overlay ? route.d : route.d + 1}, extra), !overlay);
}
const openPanel = ov => apply(Object.assign({}, route, {ov, d: route.d + 1}), true);
function back() { if (route.d > 0) history.back(); else apply({s:'home', d:0}) }
function goHome() { if (route.d > 0) history.go(-route.d); else apply({s:'home', d:0}) }
let after = null;                            // da fare appena si è tornati alla schermata principale
addEventListener('popstate', e => {
  const old = route.d;
  route = e.state || {s:'home', d:0};
  if (after) { const f = after; after = null; return f() }
  render(route.d < old);
});
// all'elenco dei quadri, e da lì "indietro" porta alla schermata principale
function toList() {
  const open = () => { route = {s:'quadri', d:1}; try { history.pushState(route, '') } catch (e) {} render(true) };
  if (route.d > 0) { after = open; history.go(-route.d) } else open();
}

function render(rev) {
  const key = [route.s, route.f, route.id, route.page, route.q].join('|');
  for (const [id, p] of [['drawer','menu'], ['steps','steps']]) $(id).classList.toggle('open', route.ov === p);
  $('veil').classList.toggle('open', !!route.ov);
  $('ask').classList.toggle('open', route.ov === 'ask');
  $('egg').hidden = route.ov !== 'egg';
  if (key === screen) return;
  screen = key;
  document.querySelectorAll('.screen').forEach(el => {
    el.classList.toggle('show', el.id === route.s);
    el.classList.toggle('rev', !!rev);
  });
  if (route.s === 'home') renderHome();
  if (route.s === 'quadri') renderList();
  if (route.s === 'guida') enterGuide(route.f);
  if (route.s === 'manuali') renderManuals();
  if (route.s === 'pdf') openPdf(route.id); else closePdf();
  if (route.s === 'elenco') renderElenco();
  if (route.s === 'cerca') enterSearch();
  if (route.s === 'calcoli') enterCalc();
  wake();
}

/* ---------- 3. Home e elenco quadri ---------- */
// sorpresa: sette tocchi di fila sul titolo
let titleTaps = 0, titleTapAt = 0;
document.querySelector('#home h1').onclick = e => {
  titleTaps = e.timeStamp - titleTapAt < 1500 ? titleTaps + 1 : 1;   // dopo una pausa si riparte da uno
  titleTapAt = e.timeStamp;
  if (titleTaps < 7) return;
  titleTaps = 0;
  $('eggfetti').innerHTML = confetti();
  buzz([60, 60, 60, 60, 120]);
  openPanel('egg');
};
$('egg').querySelector('button').onclick = back;

// invito a installare: compare solo su telefono e solo se l'app e' aperta nel browser
const UA = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(UA);
const fromIcon = () => navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches);
let installer = null, installed = false, noInstall = false;
function installCard() {
  const show = (IOS || ANDROID) && !fromIcon() && !noInstall && window.top === window.self;
  $('install').hidden = !show;
  if (!show) return;
  $('install-title').textContent = installed ? 'L’app è installata' : 'Per usare l’app in full screen, installa l’app';
  $('install-how').textContent = installed ? 'Aprila dalla sua icona.' : installer ? '' :
    IOS ? 'In Safari tocca Condividi (può stare sotto i tre puntini), poi “Aggiungi alla schermata Home”.'
        : 'Apri il menu ⋮ del browser e scegli “Installa” (non “Crea scorciatoia”).';
  $('install-go').hidden = installed || !installer;
}
// Android: il browser avvisa quando si può installare, e il tasto apre la sua finestra
addEventListener('beforeinstallprompt', e => { if (!ANDROID) return; e.preventDefault(); installer = e; installed = false; installCard() });
addEventListener('appinstalled', () => { installer = null; installed = true; installCard() });
$('install-go').onclick = async () => {
  const p = installer; if (!p) return;
  installer = null;
  try { p.prompt(); await p.userChoice } catch (e) {}
  installCard();
};
$('install-no').onclick = () => { noInstall = true; installCard() };
if (navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then(l => { if (l.length) { installed = true; installCard() } }).catch(() => {});
installCard();
const progress = (n, tot) => `<div class="bar"><i style="width:${tot ? 100 * n / tot : 0}%"></i></div>`;

// le sezioni della schermata principale: per aggiungerne una basta una riga
const SECTIONS = [
  ['quadri', 'panel', 'Schemi dei quadri', 'Cablaggio passo per passo'],
  ['elenco', 'check', 'Collegamenti da spuntare', 'Elenco per quadro'],
  ['manuali', 'book', 'Manuali', 'PDF degli apparati'],
  ['calcoli', 'calc', 'Calcolatori', 'Cavi, protezioni, stringhe']
];
function renderHome() {
  const f = get('quadro'), p = LIST.find(q => q.file === f), s = p && state(f);
  const open = s && s.n && s.done.length < s.n && (s.done.length || s.sel);
  // il "riprendi" sta nell'angolo libero del riquadro degli schemi
  const resume = open ? `<button id="resume" class="resume" aria-label="Riprendi il cablaggio di ${esc(p.nome)}, passo ${s.sel + 1} di ${s.n}">` +
    `<b>Riprendi ›</b><span>Passo ${s.sel + 1}/${s.n}</span>${progress(s.done.length, s.n)}</button>` : '';
  $('sections').innerHTML = SECTIONS.map(([id, ic, name, sub]) => {
    const tile = `<button class="tile" data-go="${id}">${icon(ic)}<b>${name}</b><small>${sub}</small></button>`;
    return id === 'quadri' ? `<div class="tilewrap">${tile}${resume}</div>` : tile;
  }).join('');
  netStatus();
}
function netStatus() {
  let ready = false;
  try { ready = !!navigator.serviceWorker.controller } catch (e) {}
  $('net').textContent = !navigator.onLine ? 'Sei senza rete' : ready ? 'Pronta anche senza rete' : '';
}
addEventListener('online', netStatus);
addEventListener('offline', netStatus);

// gli elenchi dei collegamenti sono PDF come i manuali, ma hanno una sezione propria
const elencoDoc = p => ({id: 'elenco:' + p.file, nome: 'Elenco collegamenti, ' + p.nome, tipo: 'Da spuntare su carta', file: p.elenco, v: p.v || 1});
const docById = id => MAN.find(m => m.id === id) || LIST.filter(p => p.elenco).map(elencoDoc).find(m => m.id === id);

async function renderElenco() {
  const list = LIST.filter(p => p.elenco);
  const tot = await Promise.all(list.map(p => project(p.file).then(d => d.cab.length).catch(() => 0)));
  $('elist').innerHTML = list.map((p, i) =>
    `<div class="sheetcard"><b>${esc(p.nome)}</b><small>${tot[i] ? tot[i] + ' collegamenti da spuntare' : 'Collegamenti da spuntare'}</small>` +
    `<button data-open="${esc(p.file)}">Apri</button></div>`
  ).join('') || '<p>Nessun elenco disponibile.</p>';
}
async function renderList() {
  const cards = await Promise.all(LIST.map(async p => {
    let d; try { d = await project(p.file) } catch (e) {}
    const s = state(p.file), n = s ? s.done.length : 0, tot = d ? d.cab.length : 0;
    return `<button class="card" data-f="${esc(p.file)}"><b>${esc(p.nome)}</b>` +
      (d ? `${progress(n, tot)}<small>${n} di ${tot} passi fatti</small>` : '<small>Serve la rete per il primo download</small>') + '</button>';
  }));
  $('qlist').innerHTML = cards.join('') || '<p>Nessun quadro disponibile. Controlla la connessione e riapri l’app.</p>';
}

/* ---------- 4. Guida al cablaggio ---------- */
let D = null, N = 0, file = '', sel = 0, done = new Set(), mode = 'g', filter = '', shownPair = '', shownStep = '';

const save = () => { put('stato:' + file, JSON.stringify({done:[...done], sel, n:N})); put('quadro', file) };
const lbl = k => k.replace(/ (alto|basso)$/, '').replace(/\.\d$/, '');   // nasconde le note interne dei morsetti
const noSide = k => lbl(k).replace(/ (sopra|sotto)$/, '');
const C = id => D.comps.find(c => c.id === id);
const nm = e => C(e[0]).name + ' ' + lbl(e[1]);
const pos = ([i, k]) => [C(i).x + C(i).t[k][0], C(i).y + C(i).t[k][1]];
const segs = c => [c, ...(c.x || [])];
const pts = c => segs(c).flatMap(s => s.p);
const others = (c, e) => D.cab.filter(d => d !== c && !d.txt && [d.a, d.b].some(x => x + '' === e + ''));
const pair = c => [c.a[0], c.b[0]].sort().join('|');
const allDone = list => list.every(c => done.has(c.id));

async function enterGuide(f) {
  if (f !== file) {
    D = null; $('base').innerHTML = $('dyn').innerHTML = $('txt').innerHTML = $('rail').innerHTML = '';
    let d;
    try { d = await project(f) } catch (e) { $('txt').textContent = 'Non riesco a caricare lo schema: serve la rete per il primo download.'; return }
    if (route.f !== f) return;
    D = d; file = f; N = D.cab.length; filter = ''; $('rail').innerHTML = '';
    const s = state(f) || {done:[], sel:0};
    done = new Set(s.done); sel = Math.min(s.sel, N - 1) || 0;
    $('base').innerHTML = D.comps.map(c => c.img
      ? `<image href="${c.img}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}"/>`
      : `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" fill="#eee" stroke="#333"/>`).join('');
  }
  mode = 'g'; shownPair = shownStep = ''; moved = false; v = null; hideToast();
  if (route.step !== undefined) {           // si arriva dalla ricerca: apre quel passo, una volta sola
    sel = Math.max(0, Math.min(N - 1, route.step));
    delete route.step;
    try { history.replaceState(route, '') } catch (e) {}
  }
  save();
  show();
  sizeInfo();
  finish();
}

function rail() {
  const groups = [...new Set(D.cab.map(c => c.g))];
  if ($('rail').children.length !== groups.length)
    $('rail').innerHTML = groups.map(g => `<span style="flex:${D.cab.filter(c => c.g === g).length}"><i style="width:0"></i></span>`).join('');
  groups.forEach((g, i) => {
    const l = D.cab.filter(c => c.g === g), el = $('rail').children[i];
    el.className = mode === 'g' && g === D.cab[sel].g ? 'cur' : '';
    el.firstChild.style.width = 100 * l.filter(c => done.has(c.id)).length / l.length + '%';
  });
}

function info(measure) {
  const c = D.cab[sel];
  $('count').textContent = `Passo ${sel + 1} di ${N}`;
  const wires = segs(c).map(s => COL[s.c]);
  const color = wires.length > 1 ? `linear-gradient(90deg,${wires.map((w, i) => `${w} ${100 * i / wires.length}% ${100 * (i + 1) / wires.length}%`)})` : wires[0];
  $('cond').innerHTML = `<i style="background:${color}"></i><span>${esc(c.txt ? c.tag || 'L1, L2, L3, N' : c.f)}</span>` +
    (measure || done.has(c.id) ? '<em aria-label="fatto">✓</em>' : '');
  let h = '';
  if (c.txt) h = `<div>${esc(c.txt)}</div>`;
  else {
    const end = e => `<div><span>${esc(C(e[0]).name)}</span><kbd>${esc(lbl(e[1]))}</kbd></div>`;
    h = `<div class="wire" style="--w:${COL[c.c]}">${end(c.a)}${end(c.b)}</div>`;
    // morsetti con più di un cavo: un solo riquadro, una riga per morsetto
    const warn = [c.a, c.b].map(e => {
      const l = others(c, e);
      return l.length ? `<div><b>${l.length + 1} cavi in ${esc(nm(e))}</b>: inserisci anche ${l.map(d => (d.f === c.f ? '' : esc(d.f) + ' ') + 'quello per ' + esc(nm(d.a + '' === e + '' ? d.b : d.a))).join(' e ')}</div>` : '';
    }).join('');
    if (warn) h += `<div class="warn">${warn}</div>`;
  }
  $('txt').innerHTML = h;
}

// il riquadro è alto quanto il testo più lungo dello schema caricato, così il disegno non salta
function sizeInfo() {
  const el = $('info');
  if (!D || mode !== 'g' || route.s !== 'guida') return;
  const keep = sel; let h = 0; el.style.minHeight = '0';
  D.cab.forEach((c, i) => { sel = i; info(true); h = Math.max(h, el.offsetHeight) });
  sel = keep; info(); el.style.minHeight = Math.min(h, innerHeight * .55) + 'px';
}

function show(dir) {
  if (!D) return;
  const g = mode === 'g';
  $('mg').className = g ? 'on' : ''; $('ms').className = g ? '' : 'on';
  $('nav').hidden = $('info').hidden = !g;
  $('filters').hidden = g; $('chip').hidden = true;
  if (g) {
    info();
    if (dir) { const t = $('txt'); t.className = ''; void t.offsetWidth; t.className = dir < 0 ? 'slide rev' : 'slide' }
  } else filters();
  rail();
  const p = mode + (g ? pair(D.cab[sel]) : '');
  const newPair = p !== shownPair; shownPair = p;
  if (newPair) moved = false;                 // lo zoom fatto a mano resta finché i componenti non cambiano
  draw(newPair);
}

function go(i, dir) { sel = (i + N) % N; hideToast(); save(); show(dir) }

function markDone() {
  if (!D) return;
  const k = sel, c = D.cab[k], group = D.cab.filter(d => d.g === c.g), was = done.has(c.id), wasGroup = allDone(group);
  done.add(c.id);
  let i = sel;
  for (let j = 1; j <= N; j++) { const q = (sel + j) % N; if (!done.has(D.cab[q].id)) { i = q; break } }
  go(i, 1);
  buzz(25);
  const undo = () => { if (!was) done.delete(c.id); go(k, -1) };
  if (!wasGroup && allDone(group) && !allDone(D.cab)) { toast('Gruppo completato: ' + c.g.replace(/^\d+\.\s*/, ''), undo, true); buzz([40, 60, 40]) }
  else if (!allDone(D.cab)) toast(`Passo ${k + 1} fatto`, undo);
  finish();
}

let toastTimer;
function toast(text, undo, win) {
  const t = $('toast');
  t.innerHTML = `<span>${esc(text)}</span><button>Annulla</button>`;
  t.className = win ? 'win' : '';
  t.hidden = false;
  t.lastChild.onclick = () => { hideToast(); undo() };
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, win ? 4500 : 3000);
}
function hideToast() { $('toast').hidden = true }

function finish() {
  const all = D && done.size >= N;
  $('end').hidden = !all;
  if (all) showEnd('Cablaggio completato', 'Prima di dare tensione ricontrolla colori e serraggi.', true);
}
const confetti = () => reduced ? '' : Array.from({length:44}, (_, i) =>
    `<i style="left:${Math.random() * 100}%;background:${['#a5692f','#fff','#8a8a8a','#3b6cff','#3a9d23','#ffc61a'][i % 6]};animation-duration:${1.8 + Math.random() * 1.8}s;animation-delay:${Math.random() * .7}s"></i>`).join('');
function showEnd(title, html, party) {
  hideToast(); if (party) buzz([60, 60, 60, 60, 120]);
  $('end-title').textContent = title;
  $('end-text').innerHTML = html;
  $('end').hidden = false;
  $('confetti').innerHTML = party ? confetti() : '';
}

function resetGuide() { done.clear(); sel = 0; mode = 'g'; $('end').hidden = true; save(); shownPair = ''; show() }

// domanda di conferma; il tasto indietro del telefono la chiude
let yes = null;
function ask(title, text, label, fn) {
  $('ask-title').textContent = title; $('ask-text').textContent = text; $('ask-yes').textContent = label;
  yes = fn; openPanel('ask');
}
function askReset() {
  if (!D) return;
  ask('Azzerare la guida?', done.size > 1 ? `Si cancellano i ${done.size} passi fatti e si riparte dal passo 1.` :
    done.size ? 'Si cancella il passo fatto e si riparte dal passo 1.' : 'Si riparte dal passo 1.', 'Azzera', resetGuide);
}
// numeri dei passi raggruppati: 3, 7, 28–47
const ranges = list => list.reduce((out, x) => { const last = out[out.length - 1]; if (last && x === last[1] + 1) last[1] = x; else out.push([x, x]); return out }, [])
  .map(([a, b]) => a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`).join(', ');
function askStop() {
  if (!D) return;
  const miss = D.cab.map((c, i) => done.has(c.id) ? 0 : i + 1).filter(Boolean);
  ask('Terminare la guida?', (miss.length ? `Hai fatto ${N - miss.length} passi su ${N}. ` : `Hai fatto tutti i ${N} passi. `) +
    'La guida si chiude e la prossima volta riparte da zero.', 'Termina', () => {
    resetGuide();
    showEnd('Guida terminata', (miss.length ? `<b>${miss.length === 1 ? 'Manca il passo' : `Mancano ${miss.length} passi:`}</b> ${ranges(miss)}.<br>` : '') +
      'Prima di dare tensione ricontrolla collegamenti, colori e serraggi.');
  });
}

function stepsList() {
  $('head').textContent = `Passi dello schema: ${done.size} di ${N} fatti`;
  $('list').innerHTML = [...new Set(D.cab.map(c => c.g))].map(g => {
    const l = D.cab.map((c, i) => [c, i]).filter(q => q[0].g === g);
    return `<details ${g === D.cab[sel].g ? 'open' : ''}><summary>${esc(g)} <span>${l.filter(q => done.has(q[0].id)).length}/${l.length}</span></summary>` +
      l.map(([c, i]) => `<button data-i="${i}" class="${i === sel ? 'on' : ''}" style="border-left-color:${COL[c.c]}">${done.has(c.id) ? '✓ ' : ''}${i + 1}. ${c.txt ? esc(c.txt) : esc(c.f + ': ' + nm(c.a) + ' a ' + nm(c.b))}</button>`).join('') + '</details>';
  }).join('');
}
function openSteps() {
  if (!D) return;
  stepsList(); openPanel('steps');
  const on = $('list').querySelector('.on'); if (on) setTimeout(() => on.scrollIntoView({block:'center'}), 50);
}

// filtri dello schema completo
const KINDS = [['', 'Tutti'], ['F', 'Fase', 'M'], ['L1', 'L1', 'M'], ['L2', 'L2', 'N'], ['L3', 'L3', 'G'], ['N', 'Neutro', 'B'], ['PE', 'Terra', 'T'], ['AUX', 'Ausiliari']];
function kind(c, seg) {
  if (c.txt) return seg.c === 'M' && D.cab.some(d => d.f === 'Fase') ? 'F' : {M:'L1', N:'L2', G:'L3', B:'N', T:'PE'}[seg.c];
  const m = c.f.match(/^Fase (L\d)$/);
  return m ? m[1] : c.f === 'Fase' ? 'F' : c.f === 'Neutro' ? 'N' : c.f.startsWith('Terra') ? 'PE' : 'AUX';
}
function filters() {
  const has = k => D.cab.some(c => segs(c).some(s => kind(c, s) === k));
  $('filters').innerHTML = KINDS.filter(([k]) => !k || has(k)).map(([k, t, c]) => `<button data-k="${k}" class="${filter === k ? 'on' : ''}">${c ? `<i style="background:${COL[c]}"></i>` : ''}${t}</button>`).join('');
}

/* ---------- 5. Disegno ---------- */
let v = null, moved = false, raf = 0;
const size = () => ({w: $('s').clientWidth || 1, h: $('s').clientHeight || 1});
const ratio = () => size().h / size().w;
const unit = () => v.w / size().w;
const corners = c => {                           // ingombro di un componente, nome compreso
  const rows = c.lab || [c.name], half = 4.7 * Math.max(...rows.map(t => t.length));
  const [x, y] = c.at || [c.x + c.w / 2, c.y - 4];
  return [[c.x, c.y], [c.x + c.w, c.y + c.h], [x - half, y - 16 * rows.length], [x + half, y]];
};
const notes = () => (D.note || []).flatMap(n => [[n.x - 45, n.y - 14], [n.x + 45, n.y + 4]]);
const everything = () => D.comps.flatMap(corners).concat(D.cab.flatMap(pts), notes());

function box(p, pad, min = 0) {
  const x = p.map(q => q[0]), y = p.map(q => q[1]);
  const a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y);
  const w = Math.max(b - a + pad, (d - c + pad) / ratio(), min);
  return {x:(a + b - w) / 2, y:(c + d - w * ratio()) / 2, w};
}
function frame() {
  if (mode !== 'g') return box(everything(), 40);
  const c = D.cab[sel];          // stessa inquadratura per tutti i cavi tra gli stessi componenti
  const same = D.cab.filter(d => pair(d) === pair(c));
  const p = same.flatMap(pts).concat(corners(C(c.a[0])), corners(C(c.b[0])));
  const r = box(p, 50, 420);
  if (!underMap(same, r)) return r;
  // se la mappa coprirebbe un cavo, si lascia libera la colonna di destra
  const free = (size().w - 90) / size().w, q = box(p, 50 / free, 420);
  return {x: q.x, y: q.y - q.w * ratio() * (1 / free - 1) / 2, w: q.w / free};
}
function underMap(cables, r) {
  const u = r.w / size().w, left = r.x + r.w - 96 * u, bottom = r.y + ($('mini').clientHeight + 14 || 164) * u;
  return cables.some(c => segs(c).some(s => s.p.slice(1).some((b, i) => {
    const a = s.p[i];
    for (let k = 0; k <= 20; k++) if (a[0] + (b[0] - a[0]) * k / 20 > left && a[1] + (b[1] - a[1]) * k / 20 < bottom) return true;
    return false;
  })));
}
function view() {
  $('s').setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.w * ratio()}`);
  const r = $('mini').querySelector('.here');
  if (r) { r.setAttribute('x', v.x); r.setAttribute('y', v.y); r.setAttribute('width', v.w); r.setAttribute('height', v.w * ratio()) }
}
// spostamento morbido dell'inquadratura
function fly(to) {
  cancelAnimationFrame(raf);
  const from = v, t0 = performance.now();
  const step = t => {
    const k = Math.min(1, Math.max(0, (t - t0) / 550)), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    v = {x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e};
    view();
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

const line = (c, w, o, color, dash) => segs(c).map(s =>
  `<polyline points="${s.p.join(' ')}" fill="none" stroke="${color || COL[s.c]}" stroke-width="${w}" opacity="${o}" stroke-linejoin="round" ${dash ? 'stroke-dasharray="7 5"' : ''}/>`).join('');

function draw(animate) {
  if (!D || route.s !== 'guida') return;
  cancelAnimationFrame(raf);
  const from = v;
  if (!moved || !v) v = frame();
  paint();
  view();
  const to = v;
  if (animate && from && !reduced && !moved) { v = from; view(); fly(to) }
  const step = mode === 'g' ? file + sel : '';
  if (step && step !== shownStep && !reduced) {   // il cavo si disegna da "Da" ad "A"
    $('dyn').querySelectorAll('.live polyline').forEach(el => {
      const L = el.getTotalLength();
      if (el.animate) el.animate([{strokeDasharray:`${L} ${L}`, strokeDashoffset:L}, {strokeDasharray:`${L} ${L}`, strokeDashoffset:0}], {duration:650, easing:'ease-out'});
    });
  }
  shownStep = step;
}

function paint() {
  const g = mode === 'g', cur = D.cab[sel], u = unit();
  // nomi dei componenti (anche su due righe o di lato) e didascalie delle linee esterne
  const fs = Math.max(10, Math.min(16, 12 * u));
  const text = (x, y, t, color) => `<text x="${x}" y="${y}" font-size="${fs}" font-weight="600" text-anchor="middle" fill="${color}" stroke="#fff" stroke-width="${3 * u}" paint-order="stroke">${esc(t)}</text>`;
  const names = D.comps.map(c => {
    const rows = c.lab || [c.name], [x, y] = c.at || [c.x + c.w / 2, c.y - 4];
    return rows.map((t, i) => text(x, y - (rows.length - 1 - i) * fs * 1.1, t, '#17232b')).join('');
  }).join('') + (D.note || []).map(n => text(n.x, n.y, n.t, '#56666f')).join('');
  let h = '';
  if (!g) {
    D.cab.forEach(c => segs(c).forEach(s => {
      const on = !filter || kind(c, s) === filter;
      h += `<polyline points="${s.p.join(' ')}" fill="none" stroke="${COL[s.c]}" stroke-width="${Math.max(2.5, 1.5 * u) * (filter && on ? 1.8 : 1)}" opacity="${on ? 1 : .08}" stroke-linejoin="round"/>`;
    }));
    if (u < 1) D.comps.forEach(c => { for (const k in c.t) { const [x, y] = pos([c.id, k]); h += `<text x="${x}" y="${y - 7}" font-size="7" text-anchor="middle" stroke="#fff" stroke-width="2" paint-order="stroke">${esc(noSide(k))}</text>` } });
    $('dyn').innerHTML = h + names; $('mini').style.display = 'none';
    return;
  }
  D.cab.forEach(c => { if (c !== cur && done.has(c.id)) h += line(c, 3, .3) });
  h += names;
  if (!cur.txt) [cur.a, cur.b].forEach(e => others(cur, e).forEach(c => h += line(c, 4, .8, 0, true)));
  h += `<g class="live">${line(cur, 13, 1, '#ffc61a')}${line(cur, 6, 1)}</g>`;
  if (!reduced) h += segs(cur).map(s => `<polyline class="flow" points="${s.p.join(' ')}"/>`).join('');
  if (!cur.txt) [cur.a, cur.b].forEach(e => {
    const [x, y] = pos(e), low = y < C(e[0]).y + C(e[0]).h / 2;
    h += `<circle class="pulse" cx="${x}" cy="${y}" r="${9 * u}" stroke="#14232d" stroke-width="${2 * u}"/>` +
      `<circle cx="${x}" cy="${y}" r="${9 * u}" fill="none" stroke="#14232d" stroke-width="${2.5 * u}"/>` +
      `<text x="${x}" y="${low ? y + 24 * u : y - 14 * u}" font-size="${15 * u}" font-weight="800" text-anchor="middle" fill="#14232d" stroke="#fff" stroke-width="${5 * u}" paint-order="stroke">${esc(noSide(e[1]))}</text>`;
  });
  $('dyn').innerHTML = h;
  mini();
}

function mini() {
  const p = everything(), x = p.map(q => q[0]), y = p.map(q => q[1]);
  const a = Math.min(...x), b = Math.min(...y), w = Math.max(...x) - a, H = Math.max(...y) - b, c = D.cab[sel];
  $('mini').style.display = '';
  $('mini').setAttribute('viewBox', `${a - 20} ${b - 20} ${w + 40} ${H + 40}`);
  $('mini').innerHTML = D.comps.map(k => `<rect x="${k.x}" y="${k.y}" width="${k.w}" height="${k.h}" rx="8" fill="${k.id === c.a[0] || k.id === c.b[0] ? '#ffc61a' : '#b8c2c7'}"/>`).join('') +
    line(c, 22, 1, '#d21f1f') + '<rect class="here" fill="none" stroke="#14232d" stroke-width="14"/>';
}

function overview() { moved = !moved; cancelAnimationFrame(raf); const to = moved ? box(everything(), 40) : frame(); const from = v; v = to; paint(); v = from; if (reduced) { v = to; view() } else fly(to) }

/* ---------- 6. Gesti sul disegno: trascina, pizzica, doppio tocco ---------- */
const P = new Map();
let tap = 0, start = null, chipTimer;
const dist = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
const mid = a => [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2];
function zoom(k, cx, cy) {
  const r = $('s').getBoundingClientRect(), w = Math.max(100, Math.min(2500, v.w * k)), du = unit() - w / r.width;
  v.x += (cx - r.left) * du; v.y += (cy - r.top) * du; v.w = w; moved = true;
}
function pan(dx, dy) { v.x -= dx * unit(); v.y -= dy * unit(); moved = true }

function componentAt(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform($('s').getScreenCTM().inverse());
  return [...D.comps].reverse().find(c => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
}
function chip(c) {
  clearTimeout(chipTimer);
  if (!c || mode !== 'g') { $('chip').hidden = true; return }
  const m = MAN.find(x => (x.comp || []).includes(c.id));
  $('chip').innerHTML = `<b>${esc(c.name)}</b>${m ? '<button>Apri il manuale</button>' : ''}`;
  $('chip').hidden = false;
  if (m) $('chip').lastChild.onclick = () => nav('pdf', {id: m.id});
  chipTimer = setTimeout(() => $('chip').hidden = true, 4000);
}

const svg = $('s');
svg.onpointerdown = e => {
  if (!D) return;
  cancelAnimationFrame(raf);
  svg.setPointerCapture(e.pointerId);
  P.set(e.pointerId, [e.clientX, e.clientY]);
  start = P.size === 1 ? [e.clientX, e.clientY] : null;
};
svg.onpointermove = e => {
  if (!P.has(e.pointerId)) return;
  if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 8) return;
  start = null;
  const old = [...P.values()], was = P.get(e.pointerId);
  P.set(e.pointerId, [e.clientX, e.clientY]);
  const now = [...P.values()];
  if (now.length === 1) pan(e.clientX - was[0], e.clientY - was[1]);
  else { const a = mid(old), b = mid(now); zoom(dist(old) / (dist(now) || 1), a[0], a[1]); pan(b[0] - a[0], b[1] - a[1]) }
  view();
};
svg.onpointerup = e => {
  if (!P.delete(e.pointerId)) return;
  if (!start) { if (!P.size) paint(), view(); return }
  if (e.timeStamp - tap < 300) { tap = 0; $('chip').hidden = true; overview() }
  else { tap = e.timeStamp; chip(componentAt(e)) }
};
svg.onpointercancel = e => P.delete(e.pointerId);
svg.onwheel = e => { e.preventDefault(); if (!D) return; cancelAnimationFrame(raf); zoom(e.deltaY > 0 ? 1.15 : .87, e.clientX, e.clientY); paint(); view() };
let lastSize = '';
new ResizeObserver(() => { const s = size().w + 'x' + size().h; if (s !== lastSize) { lastSize = s; draw() } }).observe(svg);
addEventListener('resize', sizeInfo);

/* schermo sempre acceso mentre si usa la guida */
let lock = null, keepOn = get('schermo') !== 'no';
async function wake() {
  $('wake').firstElementChild.textContent = 'Schermo sempre acceso: ' + (keepOn ? 'sì' : 'no');
  $('wake').setAttribute('aria-checked', keepOn);
  try {
    const want = keepOn && ['guida', 'pdf'].includes(route.s) && document.visibilityState === 'visible';
    if (lock) { const l = lock; lock = null; await l.release() }
    if (want && navigator.wakeLock) lock = await navigator.wakeLock.request('screen');
  } catch (e) {}
}
document.addEventListener('visibilitychange', wake);

/* ---------- 7. Manuali e lettore PDF ---------- */
const STORE = 'manuali-v1';
const url = m => m.file + '?v=' + (m.v || 1);
async function store() { try { return await caches.open(STORE) } catch (e) { return null } }

async function status(m) {
  if (!m.file) return m.link ? 'link' : 'missing';
  const c = await store();
  if (c && await c.match(url(m), {ignoreVary:true})) return 'local';
  if (!navigator.onLine) return 'offline';
  try { const r = await fetch(url(m), {method:'HEAD', cache:'no-store'}); return r.ok ? 'remote' : m.link ? 'link' : 'missing' }
  catch (e) { return 'offline' }
}
const STATUS = {local:'Sul telefono', remote:'Da scaricare', missing:'Non ancora caricato', offline:'Serve la rete', link:'Sito del produttore'};

async function renderManuals() {
  $('all').disabled = false; $('all').textContent = 'Scarica tutti per usarli senza rete';
  const row = (m, s) => {
    const inner = `<span><b>${esc(m.nome)}</b><small>${esc(m.tipo || '')}</small></span><em class="${s}">${STATUS[s] || ''}</em>`;
    return s === 'link'
      ? `<a class="card man" style="color:inherit;text-decoration:none;background:var(--card);border:1px solid var(--line);border-radius:10px" href="${esc(m.link)}" target="_blank" rel="noopener">${inner}</a>`
      : `<button class="card man ${s === 'missing' ? 'missing' : ''}" data-m="${esc(m.id)}">${inner}</button>`;
  };
  $('mlist').innerHTML = MAN.map(m => row(m, '')).join('') || '<p>Nessun manuale in elenco.</p>';
  const list = await Promise.all(MAN.map(status));
  if (route.s !== 'manuali') return;
  $('mlist').innerHTML = MAN.map((m, i) => row(m, list[i])).join('') || '<p>Nessun manuale in elenco.</p>';
  $('all').hidden = !list.includes('remote');
}

async function fetchPdf(m) {
  const c = await store(), key = url(m);
  let r = c && await c.match(key, {ignoreVary:true});
  if (!r) {
    r = await fetch(key, {cache:'reload'});
    if (!r.ok) throw new Error(r.status === 404 ? 'missing' : 'net');
    if (c) {
      try {
        await c.put(key, r.clone());
        const here = new URL(key, location.href);
        for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname === here.pathname && u.search !== here.search) await c.delete(k) }
      } catch (e) {}
    }
  }
  return r.arrayBuffer();
}

$('all').onclick = async () => {
  $('all').disabled = true;
  const todo = [];
  for (const m of MAN) if (await status(m) === 'remote') todo.push(m);
  let k = 0, failed = 0;
  for (const m of todo) {
    $('all').textContent = `Scarico ${++k} di ${todo.length}…`;
    try { await fetchPdf(m) } catch (e) { failed++ }
  }
  await renderManuals();
  if (failed) { $('all').hidden = false; $('all').disabled = false; $('all').textContent = `${failed} non scaricati. Riprova` }
};

let doc = null, watcher = null, K = 1, pdfRun = 0;
async function pdfLib() {
  const lib = await import(new URL('pdfjs.js', location.href).href);
  lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-worker.js', location.href).href;
  return lib;
}
function closePdf() {
  pdfRun++;
  if (watcher) watcher.disconnect();
  if (doc) { doc.loadingTask.destroy(); doc = null }
  $('pages').innerHTML = ''; $('pnum').textContent = '';
}
async function openPdf(id) {
  closePdf();
  const run = pdfRun, m = docById(id), msg = t => { $('pmsg').textContent = t; $('pmsg').hidden = !t };
  $('ptitle').textContent = m ? m.nome : 'Manuale';
  K = 1; $('pages').style.width = '100%';
  if (!m || !m.file) return msg('Questo manuale non è ancora stato caricato.');
  msg('Apro il manuale…');
  try {
    const data = await fetchPdf(m);
    const lib = await pdfLib();
    const d = await lib.getDocument({data, wasmUrl: new URL('./', location.href).href}).promise;
    if (run !== pdfRun) return d.loadingTask.destroy();
    doc = d;
    const first = (await d.getPage(1)).getViewport({scale:1});
    $('pages').innerHTML = Array.from({length: d.numPages}, (_, i) => `<div class="sheet" data-n="${i + 1}" style="aspect-ratio:${first.width}/${first.height}"></div>`).join('');
    $('scroller').scrollTop = 0; $('pnum').textContent = `1 di ${d.numPages}`;
    msg('');
    if (route.page) {                       // si arriva dalla ricerca
      const el = $('pages').children[route.page - 1];
      if (el) $('scroller').scrollTop = el.getBoundingClientRect().top - $('scroller').getBoundingClientRect().top;
    }
    watchPages();
  } catch (e) {
    if (run === pdfRun) msg(e.message === 'missing' ? 'Questo manuale non è ancora stato caricato.' : 'Non riesco ad aprire il manuale. La prima volta serve la rete.');
  }
}
// disegna solo le pagine vicine allo schermo, per non riempire la memoria
function watchPages() {
  if (watcher) watcher.disconnect();
  watcher = new IntersectionObserver(list => list.forEach(e => {
    const el = e.target;
    if (e.isIntersecting) renderPage(el);
    else { const c = el.querySelector('canvas'); if (c) { c.width = 0; c.remove() } el.dataset.k = '' }
  }), {root: $('scroller'), rootMargin: '80% 0px'});
  $('pages').querySelectorAll('.sheet').forEach(el => watcher.observe(el));
}
async function renderPage(el) {
  const run = pdfRun, d = doc, key = String(K);
  if (!d || el.dataset.k === key) return;
  el.dataset.k = key;
  try {
    const page = await d.getPage(+el.dataset.n), one = page.getViewport({scale:1});
    const scale = Math.min(el.clientWidth * Math.min(devicePixelRatio, 2.5), 2600) / one.width;
    const vp = page.getViewport({scale}), c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height;
    await page.render({canvas: c, canvasContext: c.getContext('2d'), viewport: vp}).promise;
    if (route.q) await highlight(page, vp, c.getContext('2d'), route.q);
    if (run === pdfRun && el.dataset.k === key) { el.style.aspectRatio = `${one.width}/${one.height}`; el.replaceChildren(c) }
  } catch (e) { el.dataset.k = '' }
}
const sc = $('scroller');
sc.onscroll = () => {
  if (!doc) return;
  const y = sc.getBoundingClientRect().top + sc.clientHeight / 2;
  const el = [...$('pages').children].find(p => p.getBoundingClientRect().bottom > y);
  if (el) $('pnum').textContent = `${el.dataset.n} di ${doc.numPages}`;
};
function pdfZoom(k, cx, cy) {
  k = Math.max(1, Math.min(4, k));
  const r = sc.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, f = k / K;
  const nx = (sc.scrollLeft + x) * f - x, ny = (sc.scrollTop + y) * f - y;
  K = k; $('pages').style.width = k * 100 + '%';
  sc.scrollLeft = nx; sc.scrollTop = ny;
}
let pinch = null, lastTap = 0, moving = false;
sc.addEventListener('touchstart', e => { moving = false; if (e.touches.length === 2) pinch = {d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), k: K} }, {passive:true});
sc.addEventListener('touchmove', e => {
  moving = true;
  if (!pinch || e.touches.length < 2) return;
  e.preventDefault();
  const [a, b] = e.touches;
  pdfZoom(pinch.k * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
}, {passive:false});
sc.addEventListener('touchend', e => {
  if (pinch) { if (e.touches.length < 2) { pinch = null; if (doc) watchPages() } return }
  if (moving || e.touches.length) return;
  if (e.timeStamp - lastTap < 300) { const t = e.changedTouches[0]; pdfZoom(K > 1 ? 1 : 2.2, t.clientX, t.clientY); if (doc) watchPages(); lastTap = 0 }
  else lastTap = e.timeStamp;
});

/* ---------- 8. Comandi e avvio ---------- */
document.querySelectorAll('.back').forEach(b => { b.innerHTML = icon('back'); b.onclick = back });
document.querySelectorAll('[data-close]').forEach(b => b.onclick = back);
$('veil').onclick = back;
$('menu').innerHTML = icon('menu');
$('menu').onclick = () => openPanel('menu');
$('open').onclick = $('rail').onclick = openSteps;
$('sections').onclick = e => {
  if (e.target.closest('#resume')) return nav('guida', {f: get('quadro')});
  const b = e.target.closest('[data-go]'); if (b) nav(b.dataset.go);
};
$('qlist').onclick = e => { const b = e.target.closest('[data-f]'); if (b) nav('guida', {f: b.dataset.f}) };
$('mlist').onclick = e => { const b = e.target.closest('[data-m]'); if (b) nav('pdf', {id: b.dataset.m}) };
$('gohome').onclick = goHome;
$('tohome').onclick = goHome;
$('swap').onclick = toList;
$('elist').onclick = e => {
  const b = e.target.closest('[data-open]'), p = b && LIST.find(q => q.file === b.dataset.open);
  if (p) nav('pdf', {id: elencoDoc(p).id});
};
$('wake').onclick = () => { keepOn = !keepOn; put('schermo', keepOn ? 'si' : 'no'); wake() };
$('azzera').innerHTML = icon('restart') + '<span>Azzera</span>';
$('termina').innerHTML = icon('flag') + '<span>Termina</span>';
$('azzera').onclick = askReset;
$('termina').onclick = askStop;
$('ask-no').onclick = back;
$('ask-yes').onclick = () => { const fn = yes; yes = null; if (fn) { back(); fn() } };
$('list').onclick = e => {
  const b = e.target.closest('[data-i]'); if (!b) return;
  const i = +b.dataset.i; mode = 'g'; $('end').hidden = true; go(i, i < sel ? -1 : 1); back();
};
$('mg').onclick = () => { mode = 'g'; show(); sizeInfo() };
$('ms').onclick = () => { mode = 's'; hideToast(); show() };
$('see').onclick = () => { $('end').hidden = true; mode = 's'; show() };
$('again').onclick = resetGuide;
$('filters').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { filter = b.dataset.k; filters(); paint(); view() } };
$('mini').onclick = overview;
$('prev').onclick = () => { if (D) go(sel - 1, -1) };
$('next').onclick = () => { if (D) go(sel + 1, 1) };
$('done').onclick = markDone;

(async () => {
  try { history.replaceState(route, '') } catch (e) {}
  [LIST, MAN] = await Promise.all([
    json('progetti.json').catch(() => []),
    json('manuali.json').then(x => x.manuali).catch(() => [])
  ]);
  render();
  // tiene sul telefono gli schemi e i documenti segnati "auto"
  LIST.forEach(p => project(p.file).catch(() => {}));
  LIST.filter(p => p.elenco).forEach(p => fetchPdf(elencoDoc(p)).catch(() => {}));
})();

if ('serviceWorker' in navigator) {
  try {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) $('update').hidden = false; netStatus() });
    navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
    $('update').lastElementChild.onclick = () => location.reload();
  } catch (e) {}
}
