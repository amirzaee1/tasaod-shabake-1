'use strict';
// ---------- numbers ----------
const PLANS = [12000, 25000, 50000];
const PNAME = { 12000: 'طرح مصرف', 25000: 'طرح رشد', 50000: 'طرح بیزنس' };
const RATE = 1000;        // toman per point
const PCT = 0.05;         // network commission
const MONTHS = 11;
let plan = 12000;

const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = s => String(s).replace(/\d/g, d => FA[d]);
const num = n => fa(Math.round(n).toLocaleString('en-US').replace(/,/g, '٬'));
const ORD = ['', 'اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم', 'یازدهم'];
function words(n) {
  n = Math.round(n);
  if (n === 0) return '۰';
  const b = Math.floor(n / 1e9), m = Math.floor((n % 1e9) / 1e6), k = Math.round((n % 1e6) / 1e3);
  const p = [];
  if (b) p.push(num(b) + ' میلیارد');
  if (m) p.push(num(m) + ' میلیون');
  if (k && !b) p.push(num(k) + ' هزار');
  return p.join(' و ');
}
function short(n) {
  const d2 = v => fa(v.toFixed(2).replace(/\.?0+$/, '')).replace('.', '٫');
  if (n >= 1e9) return `<b>${d2(n / 1e9)}</b><small>میلیارد</small>`;
  if (n >= 1e6) return `<b>${n < 1e7 ? d2(n / 1e6) : num(n / 1e6)}</b><small>میلیون</small>`;
  return `<b>${num(n / 1e3)}</b><small>هزار</small>`;
}

// ---------- network simulation ----------
// Each member joins in month j, buys the full plan that month and half every month after.
// From month j+1 each member brings 1 new member a month until they have 5.
const nodes = [{ id: 0, parent: -1, depth: 0, month: 1, kids: [] }];
for (let t = 2; t <= MONTHS; t++) {
  const before = nodes.length;
  for (let i = 0; i < before; i++) {
    const p = nodes[i];
    if (p.month < t && p.kids.length < 5) {
      const c = { id: nodes.length, parent: i, depth: p.depth + 1, month: t, kids: [] };
      p.kids.push(c.id); nodes.push(c);
    }
  }
}
const NEW = [0, 1], ALL = [0, 1]; // ALL[m] = everyone incl. you at end of month m
for (let m = 2; m <= MONTHS; m++) { NEW[m] = nodes.filter(n => n.month === m).length; ALL[m] = ALL[m - 1] + NEW[m]; }
console.assert(ALL[MONTHS] === 944 && NEW[11] === 464 && ALL[10] === 480, 'network counts', NEW, ALL);
function stat(m, P) {
  const fresh = m >= 2 ? NEW[m] : 0, old = m >= 2 ? ALL[m - 1] - 1 : 0; // network excludes you
  const sales = fresh * P + old * P / 2;
  return { fresh, old, net: ALL[m] - 1, sales, com: sales * PCT * RATE };
}
const sumCom = (m, P) => { let s = 0; for (let k = 2; k <= m; k++) s += stat(k, P).com; return s; };
const totalCom = P => { let s = 0; for (let m = 2; m <= MONTHS; m++) s += stat(m, P).com; return s; };
console.assert(totalCom(12000) === 855e6 && totalCom(50000) === 3562.5e6, 'totals');
// "what if some people bring no one": a member only recruits in months where (id + month) is even, so about half the months
function simulate(keep) {
  const ns = [{ id: 0, month: 1, kids: 0 }], N = [0, 1], A = [0, 1];
  for (let t = 2; t <= MONTHS; t++) {
    const before = ns.length;
    for (let i = 0; i < before; i++) { const p = ns[i]; if (p.month < t && p.kids < 5 && keep(i, t)) { p.kids++; ns.push({ id: ns.length, month: t, kids: 0 }); } }
    N[t] = ns.length - before; A[t] = A[t - 1] + N[t];
  }
  const com = (m, P) => ((N[m] * P + (A[m - 1] - 1) * P / 2) * PCT * RATE);
  let tot = 0; for (let m = 2; m <= MONTHS; m++) tot += com(m, plan);
  return { team: A[MONTHS] - 1, total: tot };
}
console.assert(simulate(() => true).team === 943, 'simulate');
const MAXD = [0]; for (let m = 1; m <= MONTHS; m++) MAXD[m] = Math.max(...nodes.filter(n => n.month <= m).map(n => n.depth));

// ---------- layouts ----------
// 2D: tidy tree per month (you at the bottom, each generation one row higher). x in slots, y = depth.
const L = [null];
for (let m = 1; m <= MONTHS; m++) {
  const x = new Float32Array(nodes.length).fill(NaN); let slot = 0;
  (function lay(i) {
    const ks = nodes[i].kids.filter(k => nodes[k].month <= m);
    if (!ks.length) { x[i] = slot++; return; }
    ks.forEach(lay); x[i] = (x[ks[0]] + x[ks[ks.length - 1]]) / 2;
  })(0);
  const mid = (slot - 1) / 2; for (let i = 0; i < x.length; i++) x[i] -= mid; // you centred at 0
  L[m] = { x, span: slot };
}
// 3D: an upside-down cone. Angle by final subtree size, height = depth.
const size = new Array(nodes.length).fill(1);
for (let i = nodes.length - 1; i > 0; i--) size[nodes[i].parent] += size[i];
(function cone(i, a0, a1) {
  const n = nodes[i]; n.ang = (a0 + a1) / 2;
  let s = a0; const tot = n.kids.reduce((q, k) => q + size[k], 0);
  for (const k of n.kids) { const w = (a1 - a0) * size[k] / tot; cone(k, s, s + w); s += w; }
})(0, 0, Math.PI * 2);

// colour = how many months this member has been in
const AGECOL = a => a <= 1 ? '#D9971C' : a === 2 ? '#2F6BDB' : a === 3 ? '#1E9A63' : '#7C8697';
const YOU = '#D8433B';

// ---------- timeline ----------
const LINES = []; SCRIPT.forEach(([key, ls], si) => ls.forEach(text => LINES.push({ key, si, text })));
(function times() {
  if (TIMES && TIMES.length === LINES.length) { LINES.forEach((l, i) => l.t = TIMES[i]); return; }
  let t = 0.4; LINES.forEach((l, i) => { if (i && LINES[i - 1].si !== l.si) t += 0.8; l.t = t; t += Math.max(2, l.text.length / 10 + 0.6); });
})();
const SCN = SCRIPT.map(([key], si) => ({ key, t: LINES.find(l => l.si === si).t }));
let TOTAL = DURATION || (LINES[LINES.length - 1].t + 6);
SCN.forEach((s, i) => s.end = i + 1 < SCN.length ? SCN[i + 1].t : TOTAL);
const sceneOfMonth = m => SCN.findIndex(s => s.key === 'm' + m);

// ---------- dom ----------
const $ = s => document.querySelector(s);
const stage = $('#stage'), frame = $('#frame'), audio = $('#voice');
function fit() {
  const s = Math.min(innerWidth / 1080, innerHeight / 1920);
  stage.style.transform = `scale(${s})`; frame.style.width = 1080 * s + 'px'; frame.style.height = 1920 * s + 'px';
}
addEventListener('resize', fit); fit();

function chips(box) {
  box.innerHTML = PLANS.map(P => `<button class="chip" role="radio" data-p="${P}"><b>${PNAME[P]}</b><small>${num(P)} امتیاز</small></button>`).join('');
  box.addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) setPlan(+b.dataset.p); });
}
chips($('#plans')); chips($('#startPlans'));
const lineText = l => (PLAN_TEXT[l.text] || {})[plan] || l.text;
function setPlan(P) {
  plan = P;
  // each plan has its own voice file with the same timings: swap it and keep the place
  const src = `media/voice${P === 12000 ? '' : '-' + P / 1000}.mp3?v=6`;
  if (audio.getAttribute('src') !== src) { audio.setAttribute('src', src); audio.load(); }
  if (curLine >= 0 && PLAN_TEXT[LINES[curLine].text]) $('#cap').innerHTML = lineText(LINES[curLine]);
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-checked', +c.dataset.p === P));
  $('#rFull').textContent = `مثلاً ${PNAME[P]}: ${num(P)} امتیاز`;
  $('#rHalf').textContent = `یعنی ${num(P / 2)} امتیاز`;
  if (curMonth) renderStats(curMonth);
  if (waiting) setWaiting(true);
  renderEnd();
}
$('#legend').innerHTML = [['#D8433B', 'تو'], ['#D9971C', 'ماه اولش (تازه)'], ['#2F6BDB', 'ماه دومش'], ['#1E9A63', 'ماه سومش'], ['#7C8697', 'ماه چهارم به بعد']]
  .map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');

const monthsNav = $('#months');
monthsNav.innerHTML = `<button data-s="${SCN.findIndex(s => s.key === 'rules')}">قانون</button>` + Array.from({ length: MONTHS }, (_, i) => `<button data-s="${sceneOfMonth(i + 1)}">${fa(i + 1)}</button>`).join('') + `<button data-s="${SCN.length - 1}">جمع</button>`;
monthsNav.addEventListener('click', e => { const b = e.target.closest('button'); if (b) goScene(+b.dataset.s); });
$('#prev').onclick = () => goScene(Math.max(0, curScene - 1));
$('#next').onclick = () => goScene(Math.min(SCN.length - 1, curScene + 1));

// ---------- scenes ----------
let curKey = null, curMonth = 0, curScene = -1, curLine = -1;
function enter(si) {
  const key = SCN[si].key;
  const el = key === 'intro' ? $('#sc-intro') : key === 'rules' ? $('#sc-rules') : key === 'end' ? $('#sc-end') : $('#sc-net');
  $('#real').classList.remove('show');
  document.querySelectorAll('.scene').forEach(s => s.classList.toggle('on', s === el));
  curKey = key;
  monthsNav.querySelectorAll('button').forEach(b => { const s = +b.dataset.s; b.classList.toggle('cur', s === si); b.classList.toggle('done', s < si); });
  if (key[0] === 'm') { curMonth = +key.slice(1); $('#mNum').textContent = fa(curMonth); renderStats(curMonth); }
  else curMonth = 0;
  $('#head').classList.toggle('nomonth', key[0] !== 'm');
  if (key === 'end') renderEnd(true);
}
const tw = {};
function tween(id, to, fmt) {
  const el = document.getElementById(id), from = tw[id] ? tw[id].v : 0, t0 = performance.now();
  tw[id] = { v: from, to };
  (function step(now) {
    const k = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e;
    tw[id].v = v; el.textContent = fmt(v);
    if (k < 1 && tw[id].to === to) requestAnimationFrame(step);
  })(t0);
}
function renderStats(m) {
  const s = stat(m, plan);
  tween('sAll', s.net, num); tween('sCom', s.com, num);
  const pn = m > 1 ? ALL[m - 1] - 1 : 0;
  $('#sGrow').innerHTML = m < 2 ? 'فعلاً فقط خودتی' : pn ? `ماه قبل ${num(pn)} · <b>${s.net / pn >= 1.8 ? 'تقریباً ×۲' : '×' + fa((s.net / pn).toFixed(1)).replace('.', '٫')}</b>` : 'اولین همکارت!';
  $('#sCom').style.fontSize = (num(s.com).length > 11 ? 36 : num(s.com).length > 9 ? 42 : 46) + 'px';
}
function renderEnd(animate) {
  const vals = []; for (let m = 2; m <= MONTHS; m++) vals.push(stat(m, plan).com);
  const max = Math.max(...vals);
  $('#chart').innerHTML = vals.map((v, i) => `<div class="col"><div class="v">${short(v)}</div><div class="b" data-h="${(v / max * 90).toFixed(1)}"></div><div class="m">ماه ${fa(i + 2)}</div></div>`).join('');
  const go = () => document.querySelectorAll('#chart .col').forEach((c, i) => setTimeout(() => { c.querySelector('.b').style.height = c.querySelector('.b').dataset.h + '%'; c.querySelector('.v').style.opacity = 1; }, animate ? 150 + i * 220 : 0));
  animate ? setTimeout(go, 50) : go();
  const col = P => P === plan ? ' class="sel"' : '';
  $('#totals').innerHTML =
    `<tr><th></th>${PLANS.map(P => `<th${col(P)}>${PNAME[P]}<br><small>${num(P)}</small></th>`).join('')}</tr>` +
    `<tr><td>کل پورسانتِ ۱۱ ماه</td>${PLANS.map(P => `<td${col(P)}>${words(totalCom(P))} تومان</td>`).join('')}</tr>` +
    `<tr><td>پورسانتِ ماه ۱۱</td>${PLANS.map(P => `<td${col(P)}>${words(stat(11, P).com)} تومان</td>`).join('')}</tr>` +
    `<tr><td>خرید خودت در ۱۱ ماه</td>${PLANS.map(P => `<td${col(P)}>${num(P + 10 * P / 2)} امتیاز</td>`).join('')}</tr>`;
}

// ---------- month choreography ----------
// Inside a month: camera starts on you, climbs one generation at a time (each row's people grow
// one month older as the camera passes; new people pop in on their row), then pulls back to show all.
const THREE_D = 8; // from this month a 3D cone view can be turned on (button)
function plan_(m, dur) {
  const md = MAXD[m], a = Math.min(1.6, dur * 0.12), walkEnd = Math.max(a + 0.5, dur * (m >= THREE_D ? 0.45 : 0.66));
  const step = md ? (walkEnd - a) / md : 0;
  return { a, walkEnd, step, rowT: d => a + d * step };
}

// ---------- canvas ----------
const cv = $('#net'), ctx = cv.getContext('2d');
const CW = 1080, CH = 1150;
const cam = { cx: 0, cy: 0, sx: 340, sy: 400 }; let camInit = false, morph = 0, orbit = 0, tilt = 0, dragAt = -1e9;

// touch / mouse: 1 finger moves the tree (turns it in 3D), 2 fingers or the wheel zoom.
// Zooming in on the 3D tree flattens it back to 2D so the month labels can be read.
let gateK = 0;
const view = { z: 1, zy: 1, px: 0, py: 0 }; let viewAt = -1e9, zyMax = 1, zMax = 8;
const ptrs = new Map();
cv.style.touchAction = 'none';
const cvPt = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * CW / r.width, y: (e.clientY - r.top) * CH / r.height }; };
function touched() { viewAt = dragAt = performance.now(); $('#hint').classList.add('gone'); }
function zoomAt(mx, my, r) {
  const z2 = Math.max(0.6, Math.min(zMax, view.z * r)), zy2 = Math.min(z2, Math.max(1, zyMax));
  const rx = z2 / view.z, ry = zy2 / view.zy;
  view.px = mx - CW / 2 - (mx - CW / 2 - view.px) * rx; view.py = my - CH / 2 - (my - CH / 2 - view.py) * ry;
  view.z = z2; view.zy = zy2; touched();
}
cv.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, cvPt(e)); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  const q = ptrs.get(e.pointerId); if (!q) return;
  const p = cvPt(e);
  if (ptrs.size === 1) {
    const dx = p.x - q.x, dy = p.y - q.y;
    if (morph > 0.5) { orbit += dx * 0.006; tilt = Math.max(-0.35, Math.min(0.7, tilt + dy * 0.004)); }
    else { view.px += dx; view.py += dy; }
  } else if (ptrs.size === 2) {
    const o = [...ptrs.entries()].find(([k]) => k !== e.pointerId)[1];
    const d0 = Math.hypot(q.x - o.x, q.y - o.y), d1 = Math.hypot(p.x - o.x, p.y - o.y);
    const mx = (p.x + o.x) / 2, my = (p.y + o.y) / 2;
    view.px += (p.x - q.x) / 2; view.py += (p.y - q.y) / 2;
    if (d0 > 10) zoomAt(mx, my, d1 / d0);
  }
  ptrs.set(e.pointerId, p); touched();
});
const endPtr = e => ptrs.delete(e.pointerId);
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('wheel', e => { e.preventDefault(); const p = cvPt(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
$('#zin').onclick = () => zoomAt(CW / 2, CH / 2, 1.8);
$('#zout').onclick = () => zoomAt(CW / 2, CH / 2, 1 / 1.8);
$('#zfit').onclick = () => { view.z = view.zy = 1; view.px = view.py = 0; touched(); };
// the 3D cone is optional (moving pictures tire older eyes); it only turns while it is on
const AUTO_3D = 9, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let threeUser = null, youRaw = null, gsNow = 1; // null = automatic: 3D from month 9
const threeOn = m => threeUser ?? (m >= AUTO_3D && !calm);
$('#z3d').onclick = () => { threeUser = !threeOn(curMonth); view.z = view.zy = 1; view.px = view.py = 0; touched(); };
$('#zme').onclick = () => {
  if (!youRaw) return;
  threeUser = false;
  const z = Math.min(zMax, Math.max(3, 140 / Math.min(cam.sx, cam.sy))), zy = Math.min(z, Math.max(1, zyMax));
  view.z = z; view.zy = zy;
  view.px = -(youRaw.x - CW / 2) * z * gsNow; view.py = CH * 0.55 / gsNow - CH / 2 - (youRaw.y - CH / 2) * zy;
  touched();
};
const ease = k => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
function rowBox(m, d, ids) {
  let lo = Infinity, hi = -Infinity;
  for (const n of nodes) if (n.month <= m && (d < 0 || n.depth === d) && (!ids || ids.has(n.id))) { const x = L[m].x[n.id]; if (x < lo) lo = x; if (x > hi) hi = x; }
  return { lo, hi };
}
let lastDraw = 0;
function draw(now) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000 || 0.016); lastDraw = now;
  ctx.clearRect(0, 0, CW, CH);
  if (!curMonth) return;
  const m = curMonth, sc = SCN[curScene], dur = sc.end - sc.t, local = clock - sc.t, P = plan_(m, dur);
  const prev = m > 1 ? L[m - 1] : L[1], cur = L[m], lk = ease(local / 1.0);
  const X = i => isNaN(prev.x[i]) ? cur.x[i] : prev.x[i] + (cur.x[i] - prev.x[i]) * lk;

  // camera target (2D)
  let T;
  const fitAll = () => { const b = rowBox(m, -1); const span = b.hi - b.lo + 1.3, md = MAXD[m];
    return { cx: (b.lo + b.hi) / 2, cy: md / 2, sx: Math.min(340, 980 / span), sy: Math.min(400, 980 / (md + 1.2)) }; };
  if (local < P.a || MAXD[m] === 0) T = { cx: 0, cy: m === 1 ? 0 : 0.55, sx: 340, sy: 400 };
  else if (local < P.walkEnd + P.step * 0.6) {
    const d = Math.min(MAXD[m], Math.max(0, Math.floor((local - P.a) / P.step + 0.35)));
    const b = rowBox(m, d); const span = b.hi - b.lo + 1.4;
    T = { cx: (b.lo + b.hi) / 2, cy: d - 0.25, sx: Math.min(340, 980 / span), sy: 400 };
  } else T = fitAll();
  if (m >= THREE_D) T = fitAll();
  const f = camInit ? 1 - Math.exp(-dt * 2.6) : 1; camInit = true;
  for (const k in T) cam[k] += (T[k] - cam[k]) * f;

  gateK += ((waiting ? 1 : 0) - gateK) * (1 - Math.exp(-dt * 5));
  const gs = 1 - 0.4 * gateK;
  // user view: eases back to the auto camera 6 s after the last touch while playing
  if (playing && now - viewAt > 6000) { const k = 1 - Math.exp(-dt * 1.5); view.z += (1 - view.z) * k; view.zy += (1 - view.zy) * k; view.px *= 1 - k; view.py *= 1 - k; }
  zMax = Math.max(8, 300 / cam.sx); zyMax = Math.max(1, 420 / cam.sy);
  // 3D morph and orbit (zooming in flattens the tree back to 2D)
  const target3 = threeOn(m) && m >= THREE_D && view.z < 1.6 ? 1 : 0;
  $('#z3d').style.display = m >= THREE_D ? '' : 'none'; $('#z3d').classList.toggle('on', threeOn(m)); gsNow = gs;
  morph += (target3 - morph) * (1 - Math.exp(-dt * 1.6));
  if (morph > 0.02 && !ptrs.size && now - dragAt > 4000) orbit += dt * 0.22;
  const hint = $('#hint');
  hint.textContent = morph > 0.5 ? '👆 با انگشت بچرخونش' : '👆 با انگشت جابه‌جا کن · با + و − بزرگ و کوچیک کن';
  hint.classList.toggle('show', waiting);
  const md = Math.max(1, MAXD[m]), R3 = 480 / md, H3 = 820 / (md + 0.6), phi = (0.42 + tilt) * morph, D3 = 2600;
  const sx2 = cam.sx, sy2 = cam.sy;
  function proj(i, n) {
    const x2 = CW / 2 + (X(i) - cam.cx) * sx2, y2 = CH * 0.56 - (n.depth - cam.cy) * sy2;
    if (morph < 0.01) return [x2, y2, 0];
    const a = n.ang + orbit, rho = n.depth * R3;
    const x3 = rho * Math.cos(a), z3 = rho * Math.sin(a), h = n.depth * H3 - md * H3 / 2;
    const yr = h * Math.cos(phi) - z3 * Math.sin(phi), depthZ = h * Math.sin(phi) + z3 * Math.cos(phi);
    const p = D3 / (D3 + depthZ);
    const sxp = CW / 2 + x3 * p, syp = CH * 0.52 - yr * p;
    return [x2 + (sxp - x2) * morph, y2 + (syp - y2) * morph, depthZ * morph];
  }

  // who is visible, how old each one looks, when new ones pop
  const vis = [];
  for (const n of nodes) {
    if (n.month > m) continue;
    const rt = P.rowT(n.depth), passed = local >= rt;
    if (n.month === m && !passed) continue;
    const age = m - n.month + (passed ? 1 : 0);
    const [rx, ry, z] = proj(n.id, n), zy = view.zy + (view.z - view.zy) * morph;
    if (n.id === 0) youRaw = { x: rx, y: ry };
    const x = CW / 2 + (rx - CW / 2) * view.z * gs + view.px, y = (CH / 2 + (ry - CH / 2) * zy + view.py) * gs;
    vis.push({ n, x, y, z, age, born: n.month === m ? local - rt : 9, bump: passed ? local - rt : 9 });
  }
  vis.sort((a, b) => b.z - a.z);
  const pos = new Map(vis.map(v => [v.n.id, v]));
  const unit = Math.min(cam.sx * view.z, cam.sy * view.zy * 0.8);
  let dotR = Math.max(3, Math.min(58, unit * 0.26)) * (1 - morph) + Math.min(58, Math.max(3, Math.min(9, 140 / Math.sqrt(vis.length))) * view.z) * morph;
  dotR *= gs;

  // edges: parent (below) to child (above)
  ctx.lineWidth = Math.max(1, Math.min(5, dotR * 0.16)); ctx.strokeStyle = 'rgba(28,35,51,.30)';
  ctx.beginPath();
  for (const v of vis) if (v.n.parent >= 0) {
    const p = pos.get(v.n.parent); if (!p) continue;
    const k = Math.min(1, Math.max(0, v.born / 0.45));
    const ex = p.x + (v.x - p.x) * k, ey = p.y + (v.y - p.y) * k;
    ctx.moveTo(p.x, p.y);
    if (morph < 0.5) { const my = (p.y + ey) / 2; ctx.bezierCurveTo(p.x, my, ex, my, ex, ey); } else ctx.lineTo(ex, ey);
  }
  ctx.stroke();

  // dots
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  for (const v of vis) {
    const isYou = v.n.depth === 0;
    const k = Math.min(1, v.born / 0.45), pop = k < 1 ? Math.sin(k * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) : 1;
    let r = (isYou ? dotR * 1.35 : dotR) * Math.max(0.01, pop) * (v.bump < 0.5 ? 1 + 0.25 * Math.sin(v.bump / 0.5 * Math.PI) : 1);
    const col = isYou ? YOU : AGECOL(v.age);
    if (v.born < 1.4 && v.born >= 0) { ctx.fillStyle = col + '40'; ctx.beginPath(); ctx.arc(v.x, v.y, r * (1.5 + v.born), 0, 7); ctx.fill(); }
    ctx.globalAlpha = morph > 0.1 ? Math.max(0.45, 1 - v.z / 1400) : 1;
    ctx.fillStyle = col; ctx.beginPath();
    if (isYou || r < 9 || morph > 0.5) ctx.arc(v.x, v.y, r, 0, 7);
    else { ctx.arc(v.x, v.y - r * 0.42, r * 0.42, 0, 7); ctx.moveTo(v.x - r * 0.78, v.y + r); ctx.quadraticCurveTo(v.x - r * 0.78, v.y + r * 0.06, v.x, v.y + r * 0.06); ctx.quadraticCurveTo(v.x + r * 0.78, v.y + r * 0.06, v.x + r * 0.78, v.y + r); ctx.closePath(); }
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // words on the dots while the camera is close
  const fs = Math.min(46, dotR * 0.78) * (document.body.classList.contains('big') ? 1.15 : 1);
  const onScreen = vis.filter(v => v.x > -60 && v.x < CW + 60 && v.y > -60 && v.y < CH + 60).length;
  if (fs >= 17 && onScreen <= 160) {
    for (const v of vis) {
      if (v.born < 0.2 && v.n.month === m) continue;
      const isYou = v.n.depth === 0, r = isYou ? dotR * 1.35 : dotR;
      if (v.x < -100 || v.x > CW + 100 || v.y < -100 || v.y > CH + 100) continue;
      // month label above
      ctx.font = `900 ${Math.round(fs)}px V`;
      const t = 'ماه ' + ORD[v.age], w = ctx.measureText(t).width + fs * 0.9, yy = v.y - r - fs * 0.95;
      ctx.fillStyle = isYou ? YOU : AGECOL(v.age); ctx.beginPath(); ctx.roundRect(v.x - w / 2, yy - fs * 0.72, w, fs * 1.44, fs * 0.72); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(t, v.x, yy + 1);
      // under: who and what they buy
      if (isYou) { ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(r * 0.62)}px V`; ctx.fillText('من', v.x, v.y - r * 0.12); ctx.font = `700 ${Math.round(r * 0.32)}px V`; ctx.fillText('YOU', v.x, v.y + r * 0.42); }
      if (fs >= 24 && ALL[m] <= 16) {
        const full = v.age === 1, txt = `${full ? 'خرید کامل' : 'خرید نصف'} ${num(full ? plan : plan / 2)}`;
        ctx.font = `700 ${Math.round(fs * 0.62)}px V`;
        const w2 = ctx.measureText(txt).width + fs * 0.7, y2 = v.y + r + fs * 0.75;
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.strokeStyle = full ? '#D9971C' : '#2F6BDB'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(v.x - w2 / 2, y2 - fs * 0.5, w2, fs, fs * 0.5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1C2333'; ctx.fillText(txt, v.x, y2 + 1);
        if (v.n.id === 1) { ctx.font = `900 ${Math.round(fs * 0.6)}px V`; ctx.fillStyle = '#1C2333'; ctx.fillText('خانم مهری', v.x, y2 + fs * 1.05); }
      }
    }
  } else if (morph < 0.5) {
    // tiny tree: keep "you" findable
    const y = pos.get(0); ctx.fillStyle = YOU; ctx.font = '900 30px V'; ctx.fillText('من', y.x, y.y + dotR * 1.35 + 26);
  }
  if (morph > 0.5) {
    const y = pos.get(0); ctx.fillStyle = YOU; ctx.font = '900 32px V'; ctx.fillText('من', y.x, y.y + 34);
  }
}

// ---------- clock ----------
let clock = 0, playing = false, lastNow = 0, useAudio = false, started = false, waiting = false, pendingWait = false;
// a scene is narrated only the first time; heard scenes and going back show the finished picture
const heard = new Set();
function goScene(i, listen) {
  if (!listen && (heard.has(i) || i < curScene)) {
    setWaiting(false); pause(); clock = Math.min(TOTAL, SCN[i].end) - 0.05; if (useAudio) audio.currentTime = clock;
    curScene = -1; curLine = -1; pendingWait = true; return;
  }
  heard.add(i); seek(SCN[i].t + 0.01);
}
audio.addEventListener('loadedmetadata', () => { useAudio = isFinite(audio.duration) && audio.duration > 5; if (useAudio) { audio.currentTime = clock; if (playing) audio.play().catch(() => {}); } });
audio.addEventListener('error', () => { useAudio = false; });
audio.addEventListener('ended', () => { playing = false; ui(); });
function play() { playing = true; lastNow = performance.now(); if (useAudio) { audio.currentTime = clock; audio.play().catch(() => { useAudio = false; }); } ui(); }
function pause() { playing = false; if (useAudio) audio.pause(); ui(); }
function seek(t) {
  setWaiting(false); clock = Math.max(0, Math.min(TOTAL - 0.05, t)); if (useAudio) audio.currentTime = clock;
  curScene = -1; curLine = -1; if (!playing) play();
}
function ui() { $('#pp').innerHTML = playing ? '❚❚' : '▶'; }
$('#pp').onclick = () => (playing ? pause() : waiting ? goNext() : play());
// questions at the end of some months: check what they understood, or let them guess before the reveal
const QUIZ = {
  m2: { q: 'این ماه، خودت چند نفر آوردی؟', opts: [1, 5, 16], ans: 1, kind: 'check' },
  m3: { q: 'حدس بزن: ماه چهارم، تیمت چند نفر می‌شه؟', opts: [4, 7, 20], ans: 7, kind: 'guess' },
  m6: { q: 'تو کلاً، خودت چند نفر آوردی؟', opts: [1, 5, 31], ans: 5, kind: 'check' },
  m7: { q: 'حدس بزن: ماه هشتم، تیمت چند نفر می‌شه؟', opts: [70, 123, 500], ans: 123, kind: 'guess' },
  m10: { q: 'حدس بزن: ماه آخر، تیمت چند نفر می‌شه؟', opts: [500, 943, 2000], ans: 943, kind: 'guess' },
};
const answered = {};
function feedback(Q, pick) {
  if (Q.kind === 'check') return pick === Q.ans ? `✓ آفرین! درسته: <b>${num(Q.ans)} نفر</b>.` : `جوابش <b>${num(Q.ans)} نفر</b>ه. کار تو همینه: ماهی فقط یه نفر.`;
  return pick === Q.ans ? '✓ آفرین! درست حدس زدی. بیا ببینیم.' : pick < Q.ans ? 'بیشترِ آدم‌ها هم کمتر حدس می‌زنن! بیا ببینیم.' : 'یه کم کمتره. بیا ببینیم.';
}
$('#gQuiz').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; answered[SCN[curScene].key] = +b.dataset.v; setWaiting(true); });
const buses = n => Math.max(5, Math.round(n / 45 / 5) * 5);
function setWaiting(on) {
  waiting = on;
  const k = SCN[curScene] ? SCN[curScene].key : '', last = curScene >= SCN.length - 1, Q = QUIZ[k], ask = on && Q && answered[k] === undefined;
  if (on) {
    const m = k[0] === 'm' ? +k.slice(1) : 0, st = m ? stat(m, plan) : null;
    $('#gTitle').textContent = ask ? Q.q : last ? '✓ تموم شد' : k === 'intro' ? '✓ هر خونه، دو برابرِ قبلی' : k === 'rules' ? '✓ قانون‌ها رو دیدی' : `✓ ماه ${ORD[m]} تموم شد`;
    $('#gQuiz').innerHTML = ask ? Q.opts.map(v => `<button data-v="${v}">${num(v)} نفر</button>`).join('') : '';
    const fb = Q && !ask ? `<span class="fb">${feedback(Q, answered[k])}</span><br>` : '';
    $('#gSum').innerHTML = ask ? 'یکی رو انتخاب کن 👇' : fb + (last ? 'هر وقت خواستی، دوباره از اول ببین.' : k === 'intro' ? 'تیمِ تو هم همین‌جوری بزرگ می‌شه.' : k === 'rules' ? 'حالا ماه به ماه با هم جلو می‌ریم.'
      : m === 1 ? 'فعلاً فقط خودتی. هنوز تیمی نداری.'
      : `تیمت: <b>${num(st.net)} نفر</b>${st.net >= 200 ? ` (حدودِ ${num(buses(st.net))} تا اتوبوس پر!)` : ''} · سهمِ این ماه: <b>${words(st.com)} تومان</b><br>جمعِ سهمِ تو تا اینجا: <b>${words(sumCom(m, plan))} تومان</b>`);
    $('#nextBig').innerHTML = last ? '↻ از اول' : k === 'intro' ? 'قانون‌ها ◀' : k === 'rules' ? 'شروع، ماه اول ◀' : m === 11 ? 'جمعِ پورسانت ◀' : `برو ماه ${ORD[m + 1]} ◀`;
  }
  $('#gBtns').style.display = ask ? 'none' : '';
  // on the last scene only the buttons show, in place of the closing line, so the chart and table stay visible
  const slim = on && last;
  $('#gate').classList.toggle('slim', slim); $('#sc-end').classList.toggle('done', slim);
  $('#gate').classList.toggle('show', on);
}
function goNext() { if (curScene >= SCN.length - 1) { heard.clear(); goScene(0); } else goScene(curScene + 1); }
$('#nextBig').onclick = goNext;
$('#replay').onclick = () => goScene(curScene, true);
$('#again').onclick = () => { if (curLine < 0) return; const t = LINES[curLine].t; setWaiting(false); clock = t + 0.01; if (useAudio) audio.currentTime = clock; curLine = -1; if (!playing) play(); };
$('#big').onclick = () => { document.body.classList.toggle('big'); $('#big').classList.toggle('on'); };
$('#realX').onclick = () => $('#real').classList.remove('show');
$('#realBtn').onclick = () => {
  const r = simulate((i, t) => (i + t) % 2 === 0), full = { team: ALL[MONTHS] - 1, total: totalCom(plan) };
  $('#realBody').innerHTML = `<h3>اگه هر کسی، فقط نصفِ ماه‌ها یه نفر بیاره:</h3>
    <table><tr><th></th><th>همه بیارن</th><th>نصفِ ماه‌ها</th></tr>
    <tr><td>تیمِ تو</td><td>${num(full.team)} نفر</td><td><b>${num(r.team)} نفر</b></td></tr>
    <tr><td>جمعِ سهمِ تو (${PNAME[plan]})</td><td>${words(full.total)} تومان</td><td><b>${words(r.total)} تومان</b></td></tr></table>
    <p>هر چی آدم‌های تیمت کمتر بیارن، تیم کندتر بزرگ می‌شه. ولی باز هم، کار تو فقط ماهی یه نفره.</p>`;
  $('#real').classList.add('show');
};
// one-page summary picture to save or send (e.g. to the children)
$('#cardBtn').onclick = async () => {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d');
  await document.fonts.ready;
  g.fillStyle = '#ECE7DF'; g.fillRect(0, 0, 1080, 1350); g.textAlign = 'center'; g.direction = 'rtl'; g.fillStyle = '#1C2333';
  const line = (t, y, f, col) => { g.font = f; g.fillStyle = col || '#1C2333'; g.fillText(t, 540, y); };
  line('تصاعدِ شبکه', 140, '900 92px V');
  line('کارِ تو هر ماه فقط یه نفره…', 270, '700 54px V'); line('ولی تیمت هر ماه تقریباً دو برابر می‌شه.', 350, '700 54px V', '#D8433B');
  const box = (y, label, val) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(90, y, 900, 170, 36); g.fill(); g.strokeStyle = '#1C2333'; g.lineWidth = 4; g.stroke(); line(label, y + 60, '400 36px V', 'rgba(28,35,51,.6)'); line(val, y + 132, '900 60px V'); };
  box(430, 'تیمِ تو بعد از ۱۱ ماه', num(ALL[MONTHS] - 1) + ' نفر');
  box(630, `سهمِ تو در ماهِ ۱۱ (${PNAME[plan]})`, words(stat(11, plan).com) + ' تومان');
  box(830, 'جمعِ سهمِ تو در ۱۱ ماه', words(totalCom(plan)) + ' تومان');
  line('این حساب وقتیه که هر نفر، ماهی یه نفر بیاره (تا ۵ نفر).', 1110, '400 34px V', 'rgba(28,35,51,.7)');
  line('amirzaee1.github.io/tasaod-shabake-1', 1250, '700 34px V', '#2F6BDB');
  c.toBlob(async blob => {
    const file = new File([blob], 'tasaod-khoolase.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'تصاعد شبکه' }); return; } catch (e) { /* cancelled: fall back to download */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  });
};
$('#bar').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); seek((1 - (e.clientX - r.left) / r.width) * TOTAL); };
$('#go').onclick = () => { $('#start').classList.add('gone'); started = true; goScene(0); };
document.addEventListener('keydown', e => { if (e.code === 'Space' && started) { e.preventDefault(); $('#pp').click(); } });

function frameLoop(now) {
  if (playing) {
    if (useAudio && !audio.paused) clock = audio.currentTime;
    else clock += (now - lastNow) / 1000;
    if (clock >= TOTAL) { clock = TOTAL; pause(); setWaiting(true); }
    else if (curScene >= 0 && curScene < SCN.length - 1 && clock >= SCN[curScene].end - 0.04) { clock = SCN[curScene].end - 0.04; pause(); setWaiting(true); }
  }
  lastNow = now;
  if (started) {
    let si = SCN.length - 1; while (si > 0 && clock < SCN[si].t) si--;
    if (si !== curScene) { curScene = si; enter(si); }
    if (pendingWait) { pendingWait = false; setWaiting(true); }
    let li = -1; for (let i = 0; i < LINES.length; i++) if (LINES[i].t <= clock) li = i;
    if (li !== curLine) {
      curLine = li; const cap = $('#cap'), txt = li >= 0 ? lineText(LINES[li]) : '';
      cap.classList.add('out'); setTimeout(() => { cap.innerHTML = txt; cap.classList.remove('out'); }, 180);
    }
    if (curKey === 'intro') {
      const f = LINES.findIndex(l => l.key === 'intro'), li = curLine - f, L1 = LINES[f + 1], L2 = LINES[f + 2], L3 = LINES[f + 3];
      const frac = (a, b) => Math.max(0, Math.min(1, (clock - a.t) / (b.t - a.t)));
      const shown = li < 1 ? 0 : li === 1 ? Math.max(1, Math.ceil(frac(L1, L2) * 3)) : li === 2 ? 3 + Math.ceil(frac(L2, L3) * 5) : 8;
      document.querySelectorAll('#board .sq').forEach((q, i) => q.classList.toggle('on', i < shown));
      $('#core').classList.toggle('on', li >= 3);
    }
    if (curKey === 'rules') { const f = LINES.findIndex(l => l.key === 'rules'); document.querySelectorAll('.rule').forEach(r => r.classList.toggle('on', curLine - f >= RULE_AT[+r.dataset.k])); }
    $('#bar i').style.width = (clock / TOTAL * 100) + '%';
  }
  draw(now);
  requestAnimationFrame(frameLoop);
}
$('#board').innerHTML = Array.from({ length: 8 }, (_, i) => { const n = 2 ** i; return `<div class="sq${(i + (i >> 2)) % 2 ? ' dk' : ''}"><small>خونه‌ی ${fa(i + 1)}</small><b>${num(n)}</b><span>${'<i></i>'.repeat(Math.min(n, 32))}</span></div>`; }).join('');
setPlan(12000); ui(); requestAnimationFrame(frameLoop);
