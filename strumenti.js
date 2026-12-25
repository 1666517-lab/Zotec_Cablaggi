'use strict';
/* =====================================================================
   Strumenti: 1. Cerca in tutta l'app   2. Calcolatori
   ===================================================================== */

/* ---------- 1. Cerca ---------- */
const TEXT = new Map();                 // testo dei PDF, tenuto solo in memoria
// stessa lunghezza del testo originale, così le evidenziature cadono al posto giusto
const norm = s => s.replace(/[^\x00-\x7f]/g, c => (c.normalize('NFD').replace(/[\u0300-\u036f]/g, '') || c)[0]).toLowerCase();
const safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "F13", "f-13" e "F 13" sono lo stesso codice; "F1" non trova "F10"
function matchers(q) {
  const n = norm(q.trim().normalize('NFC'));
  if (!n) return [];
  const code = n.match(/^([a-z]{0,4})[\s\-.]?(\d{1,4})$/);
  if (code) return [new RegExp(`(^|[^a-z0-9])(${code[1] ? code[1] + '[\\s\\-.]?' : ''}${code[2]})(?![0-9])`, 'g')];
  return n.split(/\s+/).map(t => new RegExp(`()(${safe(t)})`, 'g'));
}
function hits(text, re) {
  const out = []; let m; re.lastIndex = 0;
  while ((m = re.exec(text))) { out.push([m.index + m[1].length, m[2].length]); if (!m[0].length) break }
  return out;
}
const matches = (res, text) => { const n = norm(text); return res.every(re => hits(n, re).length) };
// evidenzia le parole trovate in raw; con from/to ne mostra solo un pezzo
function mark(raw, res, from = 0, to = raw.length) {
  const n = norm(raw);
  const all = res.flatMap(re => hits(n, re)).sort((a, b) => a[0] - b[0]);
  let h = '', at = from;
  all.forEach(([i, l]) => { if (i >= at && i + l <= to) { h += esc(raw.slice(at, i)) + `<mark>${esc(raw.slice(i, i + l))}</mark>`; at = i + l } });
  return (from ? '…' : '') + h + esc(raw.slice(at, to)) + (to < raw.length ? '…' : '');
}
function snippet(raw, res) {
  const first = Math.min(...res.map(re => hits(norm(raw), re)[0][0]));
  return mark(raw, res, Math.max(0, first - 60), Math.min(raw.length, first + 110));
}

async function textOf(m) {
  const key = url(m);
  if (TEXT.has(key)) return TEXT.get(key);
  const data = await fetchPdf(m), lib = await pdfLib();
  const d = await lib.getDocument({data, wasmUrl: new URL('./', location.href).href}).promise;
  const pages = [];
  for (let i = 1; i <= d.numPages; i++) {
    const c = await (await d.getPage(i)).getTextContent();
    pages.push(c.items.map(x => x.str + (x.hasEOL ? ' ' : '')).join('').replace(/\s+/g, ' ').normalize('NFC'));
  }
  await d.loadingTask.destroy();
  TEXT.set(key, pages);
  return pages;
}

// parole che portano a ciascun calcolatore
const CALC_INDEX = [
  {t:'Cavo e protezioni', s:'Sezione, portata, magnetotermico e caduta di tensione', go:{tab:'drop'},
   x:'cavo cavi sezione portata magnetotermico interruttore protezione potenza corrente caduta di tensione potere di interruzione lunghezza linea posa canalina tubo interrato parete PVC EPR FS17 FG16'},
  {t:'Cavo e protezioni: linea trifase', s:'Trifase 400 V', go:{tab:'drop', sys:'3'}, x:'trifase 400 V'},
  {t:'Cavo e protezioni: linea monofase', s:'Monofase 230 V', go:{tab:'drop', sys:'1'}, x:'monofase 230 V'},
  {t:'Cavo e protezioni: linea in continua', s:'Cavo solare di stringa', go:{tab:'drop', sys:'dc'}, x:'continua stringa cavo solare H1Z2Z2-K sezionatore Isc Imp Vmp'},
  {t:'Stringhe FV', s:'Moduli in serie, fusibili e cavo di stringa', go:{tab:'str'},
   x:'stringhe stringa FV fotovoltaico moduli modulo serie parallelo inverter MPPT Voc Vmp Isc temperatura fusibile fusibili gPV cavo solare'}
];

const LIMIT = 5;
let searchRun = 0, searched = '';

async function search(q, download) {
  const run = ++searchRun, out = $('results'), res = matchers(q);
  searched = q.trim();
  $('q').value = $('hq').value = searched;
  out.innerHTML = '';
  if (!res.length) { $('sstatus').textContent = 'Scrivi una parola o un codice e tocca Cerca.'; return }
  $('sstatus').textContent = 'Cerco…';

  // un riquadro per ogni voce del menu principale, nello stesso ordine
  const box = {};
  SECTIONS.forEach(([id, ic, name]) => {
    const el = document.createElement('section');
    el.hidden = true;
    el.innerHTML = `<h3 class="from">${icon(ic)}<span>${name}</span><em></em></h3><div></div>`;
    out.append(el);
    box[id] = {el, list: el.lastChild, n: 0, name};
  });
  const add = (id, title, sub, go) => {
    const b = box[id], btn = document.createElement('button');
    btn.className = 'hit';
    btn.innerHTML = `<b>${title}</b><span>${sub}</span>`;
    btn.onclick = () => go();
    b.list.append(btn);
    b.n++; b.el.hidden = false; b.el.querySelector('em').textContent = b.n;
    return btn;
  };
  // oltre 5 risultati, il resto si apre a richiesta
  const fold = id => {
    const b = box[id], rest = [...b.list.children].slice(LIMIT);
    if (rest.length < 2) return;
    rest.forEach(x => x.hidden = true);
    const more = document.createElement('button');
    more.className = 'link'; more.textContent = `Mostra tutti (${b.n})`;
    more.onclick = () => { rest.forEach(x => x.hidden = false); more.remove() };
    b.list.append(more);
  };

  // 1. schemi: quadri, componenti, passi
  for (const p of LIST) {
    let d; try { d = await project(p.file) } catch (e) { continue }
    if (run !== searchRun) return;
    const C = id => d.comps.find(c => c.id === id), name = e => C(e[0]).name + ' ' + lbl(e[1]);
    const open = step => () => nav('guida', {f: p.file, step});
    if (matches(res, p.nome + ' quadro schema cablaggio')) add('quadri', mark(p.nome, res), 'Apri la guida al cablaggio', open());
    d.comps.forEach(c => {
      const i = d.cab.findIndex(w => !w.txt && (w.a[0] === c.id || w.b[0] === c.id));
      if (i >= 0 && matches(res, c.name)) add('quadri', mark(c.name, res), `Componente di ${esc(p.nome)}, primo collegamento al passo ${i + 1}`, open(i));
    });
    d.cab.forEach((w, i) => {
      const what = w.txt ? w.txt : `${name(w.a)} → ${name(w.b)}`, full = `${w.f} ${what} ${w.g}`;
      if (matches(res, full)) add('quadri', `Passo ${i + 1}: ${mark(w.f, res)}`, mark(what, res), open(i));
    });
  }
  fold('quadri');

  // 2 e 3. PDF: elenchi dei collegamenti e manuali
  const docs = [...LIST.filter(p => p.elenco).map(p => ['elenco', elencoDoc(p)]), ...MAN.map(m => ['manuali', m])];
  const states = await Promise.all(docs.map(x => status(x[1])));
  if (run !== searchRun) return;
  let away = 0;
  for (const [k, [sec, m]] of docs.entries()) {
    const here = states[k] === 'local' || (states[k] === 'remote' && (download || sec === 'elenco'));
    const meta = `${m.nome} ${m.tipo || ''}`;
    const open = page => () => nav('pdf', page ? {id: m.id, page, q: searched} : {id: m.id});
    const named = matches(res, meta);
    if (named) add(sec, mark(m.nome, res), mark(m.tipo || '', res) + (STATUS[states[k]] && states[k] !== 'local' ? ` · ${STATUS[states[k]]}` : ''), open());
    if (!here) { if (states[k] === 'remote') away++; continue }
    $('sstatus').textContent = `Cerco in ${m.nome}…`;
    let pages;
    try { pages = await textOf(m) } catch (e) { continue }
    if (run !== searchRun) return;
    if (pages.join('').length < 20 * pages.length) {
      box[sec].el.hidden = false;
      box[sec].list.insertAdjacentHTML('beforeend', `<p class="notice">${esc(m.nome)} è una scansione senza testo: va sfogliato a mano.</p>`);
      continue;
    }
    const found = pages.map((raw, i) => [i + 1, raw]).filter(x => matches(res, x[1]));
    found.slice(0, 25).forEach(([page, raw]) => add(sec, `${esc(m.nome)}, pagina ${page}`, snippet(raw, res), open(page)));
    if (found.length > 25) box[sec].list.insertAdjacentHTML('beforeend', `<p class="source">E altre ${found.length - 25} pagine: scrivi qualche parola in più.</p>`);
  }
  fold('elenco'); fold('manuali');

  // 4. calcolatori: se c'è una voce precisa (es. trifase) si mostra quella
  let calc = CALC_INDEX.filter(c => matches(res, `${c.t} ${c.s} ${c.x}`));
  const exact = calc.filter(c => c.go.sys);
  if (exact.length) calc = calc.filter(c => c.go.sys || c.go.tab !== 'drop');
  calc.forEach(c => add('calcoli', mark(c.t, res), mark(c.s, res), () => nav('calcoli', Object.assign({}, c.go))));

  if (away) {                            // in cima, perché non sfugga
    const b = document.createElement('button');
    b.className = 'wide';
    b.textContent = away === 1 ? '1 manuale non è sul telefono: scaricalo e cerca' : `${away} manuali non sono sul telefono: scaricali e cerca`;
    b.onclick = () => search(searched, true);
    out.prepend(b);
  }
  const total = Object.values(box).filter(b => b.n);
  $('sstatus').textContent = total.length ? 'Trovato in: ' + total.map(b => `${b.name} (${b.n})`).join(', ') : away ? `Niente per “${searched}” in quello che è sul telefono.` : `Nessun risultato per “${searched}”.`;
}

function enterSearch() {
  if (route.term !== undefined) searched = route.term;
  search(searched);
}
const submit = (input, go) => e => { e.preventDefault(); const q = $(input).value.trim(); if (!q) return; $(input).blur(); go(q) };
const newSearch = q => { searched = q; if (route.s === 'cerca') { if (route.term !== undefined) { delete route.term; try { history.replaceState(route, '') } catch (e) {} } search(q) } else nav('cerca') };
$('sform').onsubmit = submit('q', newSearch);
$('hform').onsubmit = submit('hq', newSearch);
$('quick').onclick = e => { const b = e.target.closest('button'); if (b) newSearch(b.textContent) };

// evidenzia le parole cercate sulla pagina aperta
async function highlight(page, viewport, ctx, q) {
  const lib = await pdfLib(), res = matchers(q), content = await page.getTextContent();
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#ffd23f';
  content.items.forEach(it => {
    if (!it.str) return;
    const raw = it.str.normalize('NFC'), n = norm(raw), t = lib.Util.transform(viewport.transform, it.transform);
    const h = Math.hypot(t[2], t[3]), w = it.width * viewport.scale;
    ctx.font = `${h}px sans-serif`;                       // stima dove cade la parola dentro la riga
    const full = ctx.measureText(raw).width || 1, at = i => w * ctx.measureText(raw.slice(0, i)).width / full;
    res.forEach(re => hits(n, re).forEach(([i, l]) => ctx.fillRect(t[4] + at(i), t[5] - h * .9, at(i + l) - at(i), h * 1.15)));
  });
  ctx.restore();
}

/* ---------- 2. Calcolatori (non salvano nulla) ---------- */
const SEZIONI = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120];
// Portate in A, cavi in rame (IEC 60364-5-52, tab. B.52.2-5): [due conduttori caricati, tre]
// riferimento 30 °C in aria, 20 °C interrato
const PORTATE = {
  pvc: {
    A2: [[14,18.5,25,32,43,57,75,92,110,139,167,192], [13,17.5,23,29,39,52,68,83,99,125,150,172]],
    B1: [[17.5,24,32,41,57,76,101,125,151,192,232,269], [15.5,21,28,36,50,68,89,110,134,171,207,239]],
    B2: [[16.5,23,30,38,52,69,90,111,133,168,201,232], [15,20,27,34,46,62,80,99,118,149,179,206]],
    C:  [[19.5,27,36,46,63,85,112,138,168,213,258,299], [17.5,24,32,41,57,76,96,119,144,184,223,259]],
    D1: [[22,29,37,46,60,78,99,119,140,173,204,231], [18,24,30,38,50,64,82,98,116,143,169,192]]
  },
  epr: {
    A2: [[18.5,25,33,42,57,76,99,121,145,183,220,253], [16.5,22,30,38,51,68,89,109,130,164,197,227]],
    B1: [[23,31,42,54,75,100,133,164,198,253,306,354], [20,28,37,48,66,88,117,144,175,222,269,312]],
    B2: [[22,30,40,51,69,91,119,146,175,221,265,305], [19.5,26,35,44,60,80,105,128,154,194,233,268]],
    C:  [[24,33,45,58,80,107,138,171,209,269,328,382], [22,30,40,52,71,96,119,147,179,229,278,322]],
    D1: [[25,33,43,53,71,91,116,139,164,203,239,271], [21,28,36,44,58,75,96,115,135,167,197,223]]
  }
};
// cavo solare H1Z2Z2-K, due cavi affiancati su superficie, a 60 °C (EN 50618, tab. A.3)
const SOLARE = [24,33,44,57,79,107,142,176,221,278,333,390];
// coefficienti per la temperatura e per più circuiti raggruppati
const T_ARIA = {pvc:{10:1.22,15:1.17,20:1.12,25:1.06,30:1,35:.94,40:.87,45:.79,50:.71,55:.61,60:.5},
                epr:{10:1.15,15:1.12,20:1.08,25:1.04,30:1,35:.96,40:.91,45:.87,50:.82,55:.76,60:.71}};
const T_SUOLO = {pvc:{10:1.1,15:1.05,20:1,25:.95,30:.89,35:.84,40:.77,45:.71,50:.63,55:.55,60:.45},
                 epr:{10:1.07,15:1.04,20:1,25:.96,30:.93,35:.89,40:.85,45:.8,50:.76,55:.71,60:.65}};
const T_SOLARE = {60:1, 70:.92, 80:.84, 90:.75};
const GRUPPI = [[1,1],[2,.8],[3,.7],[4,.65],[5,.6],[6,.57],[7,.54],[8,.52],[9,.5],[12,.45],[16,.41],[20,.38]];
const INTERRUTTORI = [6,10,13,16,20,25,32,40,50,63,80,100,125];
const FUSIBILI = [10,12,15,16,20,25,30,32];
const RHO = 0.0225, LAMBDA = 0.00008;      // rame in esercizio (ohm mm²/m), reattanza (ohm/m)

const val = id => { const x = parseFloat(String($(id).value).replace(',', '.')); return Number.isFinite(x) ? x : null };
const it = (x, d = 1) => x.toLocaleString('it-IT', {maximumFractionDigits: d, minimumFractionDigits: d});
const short = x => x.toLocaleString('it-IT', {maximumFractionDigits: 1});
const verdict = (ok, text) => `<p class="res ${ok ? 'good' : 'bad'}"><b>${ok ? '✓' : '✗'}</b><span>${text}</span></p>`;
const hint = text => `<p class="source">${text}</p>`;
const big = (label, value, extra) => `<div class="choice"><small>${label}</small><b>${value}</b>${extra ? `<span>${extra}</span>` : ''}</div>`;
const rows = list => `<dl>${list.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
// temperatura tra due valori di tabella: si prende quella più alta (a favore di sicurezza)
const tempFactor = (table, t) => { const k = Object.keys(table).map(Number).sort((a, b) => a - b).find(x => x >= t); return k === undefined ? null : table[k] };
const groupFactor = n => (GRUPPI.find(g => g[0] >= n) || GRUPPI[GRUPPI.length - 1])[1];

// compila e restituisce i dati del calcolo; la scelta del cavo è qui
function cable() {
  const sys = $('c-sys').value, dc = sys === 'dc', met = $('c-met').value, ins = $('c-ins').value;
  document.querySelectorAll('#calc-drop [data-ac]').forEach(el => el.hidden = dc);
  document.querySelectorAll('#calc-drop [data-dc]').forEach(el => el.hidden = !dc);
  const byPower = $('c-by').value === 'kw';
  $('c-load-label').textContent = byPower ? 'Potenza (kW)' : 'Corrente (A)';
  const refT = dc ? 60 : met === 'D1' ? 20 : 30, defLim = dc ? 2 : 4;
  $('c-temp').placeholder = refT; $('c-lim').placeholder = defLim;
  $('c-temp-label').textContent = met === 'D1' && !dc ? 'Temperatura del terreno (°C)' : 'Temperatura ambiente (°C)';

  const out = $('c-out'), L = val('c-len');
  const temp = val('c-temp') ?? refT, circ = Math.max(1, Math.round(val('c-grp') || 1)), lim = val('c-lim') ?? defLim;
  const cos = dc ? 1 : Math.min(1, Math.max(.1, val('c-cos') || 1));
  let Ib, base, design, drop;
  if (dc) {
    const vmp = val('c-vdc'), imp = val('c-imp'), isc = val('c-isc');
    if (!(vmp > 0 && imp > 0 && isc > 0 && L > 0)) return out.innerHTML = hint('Compila tensione, Imp, Isc e lunghezza.');
    Ib = imp; base = vmp; design = 1.25 * isc;
    drop = s => 2 * RHO * L / s * imp;
  } else {
    const load = val('c-load');
    if (!(load > 0 && L > 0)) return out.innerHTML = hint(`Compila ${byPower ? 'potenza' : 'corrente'} e lunghezza.`);
    Ib = !byPower ? load : sys === '3' ? load * 1000 / (Math.sqrt(3) * 400 * cos) : load * 1000 / (230 * cos);
    base = 230;
    const b = sys === '3' ? 1 : 2, sin = Math.sqrt(1 - cos * cos);
    drop = s => b * (RHO * L / s * cos + LAMBDA * L * sin) * Ib;
  }
  const kT = tempFactor(dc ? T_SOLARE : met === 'D1' ? T_SUOLO[ins] : T_ARIA[ins], temp);
  if (kT === null) return out.innerHTML = verdict(false, `Temperatura fuori tabella: massimo ${dc ? 90 : 60} °C.`);
  const table = dc ? SOLARE : PORTATE[ins][met][sys === '3' ? 1 : 0];
  const Iz = i => table[i] * kT * groupFactor(circ);

  // protezione: Ib ≤ In ≤ Iz (per i magnetotermici basta questo, CEI 64-8 art. 433.2)
  const In = dc ? null : INTERRUTTORI.find(x => x >= Ib - 1e-9);
  if (!dc && !In) return out.innerHTML = verdict(false, `Corrente di ${it(Ib)} A: oltre i 125 A serve un calcolo dedicato.`);
  const need = dc ? design : In;
  const pct = s => 100 * drop(s) / base;
  const fits = (s, i) => Iz(i) >= need - 1e-9 && pct(s) <= lim + 1e-9;
  const chosen = $('c-sec').value;
  const min = dc ? 4 : 2.5;
  const auto = SEZIONI.findIndex((s, i) => s >= min && fits(s, i));
  const i = chosen ? SEZIONI.indexOf(+chosen) : auto;
  if (i < 0) return out.innerHTML = verdict(false, 'Nessuna sezione fino a 120 mm² va bene: dividi la linea o accorciala.');
  const S = SEZIONI[i], volts = sys === '3' ? drop(S) * Math.sqrt(3) : drop(S);
  const carry = Iz(i) >= need - 1e-9, low = pct(S) <= lim + 1e-9;

  const poles = sys === '3' ? '4 poli' : '2 poli';
  const big33 = $('c-33').checked || (sys === '3' && Math.sqrt(3) * 400 * Ib > 33000);
  const kA = sys !== '3' ? 6 : big33 ? 15 : 10;           // CEI 0-21, art. 5.1.3
  let h = big(dc ? 'Cavo solare H1Z2Z2-K' : `Cavo in rame ${ins === 'pvc' ? 'PVC' : 'EPR'}`, `${short(S)} mm²`, chosen ? 'sezione scelta da te' : '');
  h += dc ? big('Sezionatore in continua', `almeno ${it(design)} A`, 'fusibile di linea non necessario')
          : big('Magnetotermico', `C${In}`, `${poles}, potere di interruzione ${kA} kA`);
  h += rows([
    [dc ? 'Corrente di lavoro' : 'Corrente di impiego Ib', `${it(Ib)} A`],
    ['Portata del cavo Iz', `${it(Iz(i))} A`],
    ['Caduta di tensione', `${it(pct(S), 2)} % (${it(volts)} V)`]
  ]);
  if (dc) h += verdict(carry, carry ? `Portata sufficiente: 1,25 × Isc = ${it(design)} A ≤ ${it(Iz(i))} A` : `Portata insufficiente: servono almeno ${it(design)} A`);
  else h += verdict(carry, carry ? `Protezione coordinata: ${it(Ib)} ≤ ${In} ≤ ${it(Iz(i))} A` : `Il cavo regge ${it(Iz(i))} A, meno dei ${In} A dell’interruttore`);
  h += verdict(low, `Caduta ${low ? 'entro' : 'oltre'} il limite del ${short(lim)} %`);
  if (!(carry && low) && auto >= 0) h += `<p>Sezione che va bene: <b>${short(SEZIONI[auto])} mm²</b></p>`;
  out.innerHTML = h;
}

function strings() {
  const g = id => val('s-' + id);
  const [voc, vmp, isc, fmax, bv, gp, n, tmin, tmax, vmax, mppt, imax] =
    ['voc','vmp','isc','fmax','beta','gamma','n','tmin','tmax','vmax','mppt','imax'].map(g);
  const par = Math.max(1, Math.round(g('par') || 1));
  const out = $('s-out'); let h = '';
  const cold = voc > 0 && bv !== null && tmin !== null ? voc * (1 - Math.abs(bv) / 100 * (tmin - 25)) : null;
  const hot = vmp > 0 && gp !== null && tmax !== null ? vmp * (1 - Math.abs(gp) / 100 * (tmax - 25)) : null;
  if (cold) {
    if (n > 0) h += big(`Voc della stringa a ${short(tmin)} °C`, `${it(cold * n)} V`);
    if (vmax > 0) {
      if (n > 0) h += verdict(cold * n <= vmax, `${cold * n <= vmax ? 'Sotto' : 'Sopra'} i ${it(vmax, 0)} V massimi dell’inverter`);
      h += `<p>Massimo moduli in serie: <b>${Math.floor(vmax / cold)}</b></p>`;
    }
  }
  if (hot) {
    if (n > 0) h += big(`Vmp della stringa a ${short(tmax)} °C`, `${it(hot * n)} V`);
    if (mppt > 0) {
      if (n > 0) h += verdict(hot * n >= mppt, `${hot * n >= mppt ? 'Sopra' : 'Sotto'} il minimo MPPT di ${it(mppt, 0)} V`);
      h += `<p>Minimo moduli in serie: <b>${Math.ceil(mppt / hot)}</b></p>`;
    }
  }
  if (isc > 0) {
    if (imax > 0) {
      const i = isc * par * 1.25;
      h += verdict(i <= imax, `Isc × ${par} × 1,25 = ${it(i)} A, ${i <= imax ? 'entro' : 'oltre'} i ${it(imax)} A dell’ingresso MPPT`);
    }
    // protezione delle stringhe (CEI EN 62548): serve se (Np − 1) × Isc supera il fusibile massimo del modulo
    let fuse = null, unknown = false, none = false;
    if (par > 2 && !(fmax > 0)) unknown = true;
    else if (par > 1 && fmax > 0 && (par - 1) * isc > fmax) {
      fuse = FUSIBILI.find(x => x >= 1.5 * isc && x <= Math.min(2.4 * isc, fmax));
      none = !fuse;
    }
    if (unknown) h += hint('Inserisci il fusibile massimo del modulo per sapere se servono fusibili di stringa.');
    else if (none) h += verdict(false, 'Servono fusibili, ma nessuna taglia rispetta i limiti: meno stringhe in parallelo.');
    else h += fuse ? big('Fusibile su ogni stringa, sui due poli', `gPV ${fuse} A`, cold && n > 0 ? `almeno ${Math.ceil(cold * n)} V in continua` : '')
                   : big('Fusibili di stringa', 'non servono', '');
    // cavo di stringa a 70 °C sul tetto (CEI 64-8 art. 712.433.1: almeno 1,25 × Isc)
    const need = fuse ? Math.max(1.25 * isc, fuse) : 1.25 * isc * Math.max(1, none || unknown ? 1 : par - 1);
    const i = SEZIONI.findIndex((s, k) => s >= 4 && SOLARE[k] * T_SOLARE[70] >= need);
    if (i >= 0 && !unknown && !none) h += big('Cavo di stringa H1Z2Z2-K', `${short(SEZIONI[i])} mm²`, `porta ${it(SOLARE[i] * T_SOLARE[70], 0)} A a 70 °C, ne servono ${it(need)}`);
  }
  out.innerHTML = h || hint('Compila i dati del modulo e dell’inverter, presi dalle schede tecniche.');
}

function showCalc(tab) {
  document.querySelectorAll('[data-calc]').forEach(x => x.className = x.dataset.calc === tab ? 'on' : '');
  $('calc-drop').hidden = tab !== 'drop'; $('calc-str').hidden = tab !== 'str';
}
function enterCalc() {
  if ($('c-sec').children.length < 2)
    $('c-sec').innerHTML = '<option value="">Automatica</option>' + SEZIONI.map(s => `<option value="${s}">${short(s)}</option>`).join('');
  if (route.tab) {                       // si arriva dalla ricerca
    showCalc(route.tab);
    if (route.sys) $('c-sys').value = route.sys;
    delete route.tab; delete route.sys;
    try { history.replaceState(route, '') } catch (e) {}
  }
  cable(); strings();
}
$('calc-drop').oninput = cable;
$('calc-str').oninput = strings;
document.querySelectorAll('[data-calc]').forEach(b => b.onclick = () => showCalc(b.dataset.calc));
