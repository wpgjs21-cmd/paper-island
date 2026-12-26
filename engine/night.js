/* 밤: 섬이 어두워지고, 멀리서 큰 섬을 보고, 액자와 해가 나오고, 밤하늘에 그림 한 장이 뜬다 (12번 문서 6-8).
   눌리는 것은 액자, 해, 소리, 부모 줄뿐이다. 빈자리와 개수를 보이지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, I = PI.iso, cfg = PI.config, S = PI.scene, R = PI.render, V = PI.voice, G = PI.pic, C = PI.css, A = PI.art, T = PI.paper, Store = window.PaperStore;
  var M = PI.night = { on: false, step: 0, count: 0 }, run = 0, timers = [], cv, c, dpr, W, H, near = null, boat = null, tiles = [], mine = -1, farK = 0, stop = null, said = {}, dropStop = null, waits = 0, eye = { s: 1, x: 0, y: 0 }, sparks = [], signs = [], smokeAt = 0;
  var NEXT = { 1: 'inside', 2: 'snail', 3: 'sun', 4: 'hide', 5: 'color', 6: 'real' };
  var SPOT = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2], [2, 2], [3, 0], [3, 1], [3, 2]], STEP = 6.36, MINI = 64;
  var $ = function (id) { return document.getElementById(id); };
  function later(ms, fn) { var me = run; timers.push(setTimeout(function () { if (me === run) fn(); }, ms)); }
  function frames(fn) { var me = run; requestAnimationFrame(function () { requestAnimationFrame(function () { if (me === run) fn(); }); }); }
  function canvas(w, h) { var e = document.createElement('canvas'); e.width = Math.max(1, Math.round(w * dpr)); e.height = Math.max(1, Math.round(h * dpr)); return e; }

  /* ---------- 그림 재료 ---------- */
  /** 곱해서 어둡게 한다. 위에 덧칠하면 노란 종이가 회색으로 죽는다. 빈 곳은 빈 채로 남긴다 */
  function shade(q) {
    var e = q.canvas, m = document.createElement('canvas'); m.width = e.width; m.height = e.height; m.getContext('2d').drawImage(e, 0, 0);
    q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'multiply'; q.fillStyle = C('night-tint'); q.fillRect(0, 0, e.width, e.height);
    q.globalCompositeOperation = 'destination-in'; q.drawImage(m, 0, 0); q.restore();
  }
  /** 그려진 곳만 짙은 남색으로 물들이고, 문·창에 불을 켠다. q에는 그 놀이판의 좌표가 걸려 있다 */
  function dusk(q, w, h, lamp, spot) {
    shade(q);
    var u = R.L.W, holes = R.lights(), here = !!lamp, W0 = PI.alive;
    if (here) glows(q, u);
    holes.forEach(function (p) {
      var lit = here && W0.glow(p.b), tone = lit ? lit.color : C('glow'); if (here && W0.off[p.b.x + ',' + p.b.y]) return;
      var x = 0, y = 0; p.forEach(function (a) { x += a[0] / p.length; y += a[1] / p.length; });
      var g = q.createRadialGradient(x, y, 0, x, y, u * .42); g.addColorStop(0, tone); g.addColorStop(1, 'rgba(255,211,107,0)');
      q.globalAlpha = .4; q.fillStyle = g; q.fillRect(x - u, y - u, 2 * u, 2 * u); q.globalAlpha = .92; q.fillStyle = tone; q.fill(I.path([p], 2)); q.globalAlpha = 1;
    });
    if (holes.length) return;
    var d = S.doll || spot, a = d ? R.L.at(d.x + .5, d.y + .5, S.standHeight(d)) : lamp ? null : R.L.at(3, 3);
    if (a) G.lantern(q, a[0] + u * .34, a[1] + u * .06, u / 150);
  }
  /** 가로등과 반딧불의 빛 */
  function glows(q, u) {
    function at(x, y, r) { var g = q.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, C('glow')); g.addColorStop(1, 'rgba(255,211,107,0)'); q.globalAlpha = .8; q.fillStyle = g; q.fillRect(x - r, y - r, 2 * r, 2 * r); q.globalAlpha = 1; }
    S.pieces.forEach(function (b) { if (b.id === 'lamp') { var a = R.L.at(b.x + .5, b.y + .5, .72); at(a[0], a[1], u * .75); } });
    PI.friend.list.forEach(function (f) { if (f.k === 'firefly') { var a = PI.friend.where(f); at(a[0], a[1] - u * .13, u * .4); } });
  }
  function shoot() {
    var o = PI.fx.off, q, r = $('boat').getBoundingClientRect(), lit;
    near = canvas(W, H); q = near.getContext('2d'); q.scale(dpr, dpr); q.translate(o[0], o[1]);
    q.drawImage($('cv'), 0, 0, R.L.w, R.L.h); q.drawImage($('ink'), 0, 0, R.L.w, R.L.h); q.drawImage($('live'), 0, 0, R.L.w, R.L.h);
    dusk(q, R.L.w, R.L.h, true);
    lit = !S.doll && !R.lights().length;
    boat = canvas(220, 160); q = boat.getContext('2d'); q.scale(dpr, dpr); q.translate(10, 14); G.boat(q, { doll: S.doll ? null : {}, dark: true });
    shade(q); if (lit) G.lantern(q, 92, 104, .9);
    boat.at = [r.left, r.top];
  }

  /* ---------- 이어진 섬 ---------- */
  /** 이 이야기에서 넣은 작품들. 같은 뿌리는 가장 나중 것 하나만, 자리는 처음 만든 차례 */
  async function load() {
    var me = run, since = PI.story.play && PI.story.play.since || '', root = PI.keep.root || PI.keep.id, by = {}, list, i, w, r;
    function layout() {
      if (me !== run) return;
      var l = Object.keys(by).map(function (k) { return by[k]; }).filter(function (g) { return g.root === root ? !S.empty() : !!g.work; });
      if (!S.empty() && !by[root]) l.push({ root: root, first: 'z', late: 'z' });
      if (!l.length) l.push({ root: root, first: 'z', late: 'z' });
      l.sort(function (a, b) { return (b.root === root) - (a.root === root) || (a.late < b.late ? 1 : -1); }); l = l.slice(0, SPOT.length);
      l.sort(function (a, b) { return a.first < b.first ? -1 : a.first > b.first ? 1 : 0; });
      tiles = l.map(function (g, n) { return { root: g.root, at: SPOT[n], img: g.root === root ? null : g.img, g: g }; });
      mine = tiles.findIndex(function (t) { return t.root === root; }); M.count = tiles.length;
    }
    layout();
    try { list = await Store.listWorks(); } catch (e) { return; }
    list = list.filter(function (q) { return q.createdAt && q.createdAt >= since; });
    for (i = 0; i < list.length; i++) {
      if (me !== run || M.late) return;
      w = await Store.loadWork(list[i].id); if (me !== run || M.late) return; if (!w || S.empty(w)) continue;
      r = w.root || w.id; var g = by[r] = by[r] || { root: r, first: w.createdAt, late: '' };
      if (w.createdAt < g.first) g.first = w.createdAt;
      if (w.kept && w.updatedAt > g.late) { g.late = w.updatedAt; g.work = w; g.img = null; }
      if (i % 3 === 2 || i === list.length - 1) { paintMinis(by, root); layout(); if (farK >= 1) draw(); }
    }
  }
  function paintMinis(by, root) {
    Object.keys(by).forEach(function (k) {
      var g = by[k]; if (!g.work || g.img || g.root === root) return;
      var w = MINI * 6.5 + 8, h = MINI * 5.7 + 8, e = document.createElement('canvas');
      var st = S.parse(g.work), was = st.doll; st.doll = st.snail = null;        // 인형은 지금 판이나 배에만 있다. 옛 판에는 불빛만
      R.mini(e, st, { w: w, h: h, dpr: 1.5, paint: function (q) { dusk(q, w, h, false, was); g.o = R.L.o.slice(); g.W = R.L.W; } });
      e.size = [w, h]; g.img = e;
    });
  }

  /* ---------- 그리기: farK 0 = 가까이, 1 = 멀리 ---------- */
  function mix(a, b, k) { return a + (b - a) * k; }
  function draw() {
    var k = farK, i, L = R.L, o = PI.fx.off;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = C('night'); c.fillRect(0, 0, W, H); c.fillStyle = T.grain(c); c.fillRect(0, 0, W, H);
    c.fillStyle = C('night-dot'); for (i = 0; i < 26; i++) { var a = I.wob(i, [2, 5, 9]); c.beginPath(); c.arc((a[0] + 1) / 2 * W, (a[1] + 1) / 2 * H * .42, 2 + i % 3, 0, 7); c.fill(); }
    /* 섬들의 자리 */
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    tiles.forEach(function (t) { var p = I.views.iso.p(t.at[0] * STEP, t.at[1] * STEP, 0); t.p = p; x0 = Math.min(x0, p[0] - 3.3); x1 = Math.max(x1, p[0] + 3.3); y0 = Math.min(y0, p[1] - 1.4); y1 = Math.max(y1, p[1] + 6 * I.H + .4); });
    var u = Math.min(W * .6 / (x1 - x0), H * .52 / (y1 - y0), L.W * .72), ox = W / 2 - (x0 + x1) / 2 * u, oy = H * .56 - (y0 + y1) / 2 * u;
    if (k > 0) {                                     // 밤바다
      c.globalAlpha = k; var top = oy + (y0 + y1) / 2 * u - u * .2;
      [[0, 'night-soft', 210], [.5, 'night-sea', 170]].forEach(function (q) { var y = mix(top, H, q[0]), p = new Path2D(), x; p.moveTo(-40, y + 16); for (x = -40; x < W + 40; x += q[2]) p.quadraticCurveTo(x + q[2] / 2, y - 14, x + q[2], y + 16); p.lineTo(W + 40, H + 20); p.lineTo(-40, H + 20); p.closePath(); c.fillStyle = C(q[1]); c.fill(p); c.fillStyle = T.grain(c); c.fill(p); });
      c.globalAlpha = 1;
    }
    function others(front) {
      tiles.map(function (t, n) { return [t, n]; }).sort(function (a, b) { return a[0].at[0] + a[0].at[1] - b[0].at[0] - b[0].at[1]; }).forEach(function (q) {
        var t = q[0], g = t.g, d = mine < 0 ? 0 : t.at[0] + t.at[1] - tiles[mine].at[0] - tiles[mine].at[1];
        if (q[1] === mine || !g.img || (mine >= 0 && d > 0 !== front)) return;
        var s = u / g.W; c.globalAlpha = k; c.drawImage(g.img, ox + t.p[0] * u - g.o[0] * s, oy + t.p[1] * u - g.o[1] * s, g.img.size[0] * s, g.img.size[1] * s); c.globalAlpha = 1;
      });
    }
    if (k > 0) others(false);
    if (mine >= 0) {
      var s1 = u / L.W, m = tiles[mine].p, s = mix(1, s1, k), tx = mix(0, ox + m[0] * u - (L.o[0] + o[0]) * s1, k), ty = mix(0, oy + m[1] * u - (L.o[1] + o[1]) * s1, k);
      c.drawImage(near, tx, ty, W * s, H * s); eye = { s: s, x: tx, y: ty }; smoke();
    } else if (k < 1) { c.globalAlpha = 1 - k; c.drawImage(near, 0, 0, W, H); c.globalAlpha = 1; }
    if (k > 0) others(true);
    var bs = mix(1, Math.max(.36, Math.min(.7, u / 110)), k), bx = mix(boat.at[0], Math.max(8, ox + x0 * u - 30), k), by = mix(boat.at[1], Math.min(H - 150 * bs, oy + y1 * u - 90 * bs), k);
    c.drawImage(boat, bx - 10 * bs, by - 14 * bs, 220 * bs, 160 * bs); stars();
  }

  /* ---------- 밤에 누르기, 굴뚝 연기 (15번 문서 38~40) ---------- */
  function onScreen(x, y, z) { var a = R.L.at(x, y, z), o = PI.fx.off; return [eye.x + (a[0] + o[0]) * eye.s, eye.y + (a[1] + o[1]) * eye.s]; }
  /** 집이 셋이면 굴뚝 연기가 집마다 다른 모양으로 */
  function smoke() {
    var l = PI.alive.houses(); if (l.length < 3 || !smokeAt) return; var t = PI.reduced() ? .4 : (performance.now() - smokeAt) / 2600, u = R.L.W * eye.s;
    l.slice(0, 8).forEach(function (h, n) { var p = onScreen(h.x + .5, h.y + .5, PI.alive.top(h.x, h.y)); for (var i = 0; i < 3; i++) { var k = (t + i / 3 + n * .13) % 1, s = u * (.05 + k * .08); c.save(); c.globalAlpha = Math.sin(k * Math.PI) * .75; c.translate(p[0] + Math.sin(k * 5 + n) * u * .08, p[1] - k * u * .9); c.fillStyle = C('cloud-white'); c.beginPath(); if (n % 3 === 0) c.arc(0, 0, s, 0, 7); else if (n % 3 === 1) { c.arc(-s * .8, 0, s * .7, 0, 7); c.arc(0, -s * .4, s * .9, 0, 7); c.arc(s * .8, 0, s * .7, 0, 7); } else { c.ellipse(0, 0, s * 1.2, s * .7, 0, 0, 7); c.moveTo(-s, 0); c.lineTo(-s * 1.9, -s * .7); c.lineTo(-s * 1.9, s * .7); } c.fill(); c.restore(); } });
  }
  var SIGN = [[[-60, 0], [-20, -32], [30, -26], [58, 0], [30, 26], [-20, 32], [-60, 0], [-92, -30], [-92, 30], [-60, 0]], [[-50, 48], [-50, -8], [-68, -8], [0, -62], [68, -8], [50, -8], [50, 48], [-50, 48]], [[-90, -34], [-34, -30], [0, 4], [34, -30], [90, -34], [40, 0], [0, 30], [-40, 0], [-90, -34]]];
  function spark(x, y, r) { var g = c.createRadialGradient(x, y, 0, x, y, r * 3); g.addColorStop(0, C('glow')); g.addColorStop(1, 'rgba(255,211,107,0)'); c.fillStyle = g; c.fillRect(x - r * 3, y - r * 3, r * 6, r * 6); c.fillStyle = C('card'); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  function stars() {
    signs.forEach(function (g) { var l = SIGN[g.n].map(function (p) { return [g.x + p[0] * g.s, g.y + p[1] * g.s]; }), n = Math.max(1, Math.ceil(l.length * g.k)); c.strokeStyle = C('glow'); c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); l.slice(0, n).forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); c.stroke(); l.slice(0, n).forEach(function (p) { spark(p[0], p[1], 4); }); });
    sparks.forEach(function (p) { spark(p[0], p[1], 5); });
  }
  /** 창 좌표. 집이면 불을 끄고 켜고, 친구면 소리로 대답하고, 하늘이면 불씨 */
  M.tap = function (x, y) {
    if (!M.on || !near || (M.step === 2 && farK < 1) || $('night').hidden) return; var o = PI.fx.off, bx = (x - eye.x) / eye.s - o[0], by = (y - eye.y) / eye.s - o[1], hit = null, far = 30 / eye.s;
    if (mine >= 0) R.lights().forEach(function (h) { var cx = 0, cy = 0; h.forEach(function (p) { cx += p[0] / h.length; cy += p[1] / h.length; }); var d = Math.hypot(bx - cx, by - cy); if (d < far || I.inPoly(bx, by, h)) { far = Math.min(far, d); hit = h.b; } });
    if (hit) { var k = hit.x + ',' + hit.y, off = PI.alive.off; if (off[k]) delete off[k]; else off[k] = true; PI.sfx('tok'); R.all(); frames(function () { shoot(); draw(); }); return; }
    if (mine >= 0 && PI.friend.answer(bx, by, eye.s)) return;
    if (y > H * .45) return;
    sparks.push([x, y]); PI.sfx('xylo', 4 + sparks.length);
    if (sparks.length > 2) {
      var g = { n: M.signs = ((M.signs === undefined ? -1 : M.signs) + 1) % 3, x: 0, y: 0, s: Math.min(1, H / 700), k: 0 }; sparks.forEach(function (p) { g.x += p[0] / 3; g.y += p[1] / 3; }); g.x = Math.max(100, Math.min(W - 100, g.x)); g.y = Math.max(75, g.y); sparks = []; signs.push(g); if (signs.length > 4) signs.shift();
      PI.tween(PI.reduced() ? 0 : 900, function (k) { g.k = k; if (M.on && near) draw(); }, function () { g.k = 1; if (M.on && near) draw(); }); later(200, function () { PI.sfx('chord', 'blue'); });
    } else draw();
  };
  function setup() {
    cv = $('n-cv'); var f = A.fit(cv); dpr = Math.min(2, f[3]); W = f[1]; H = f[2]; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); c = cv.getContext('2d');
  }

  /* ---------- 차례 ---------- */
  M.start = function () {
    if (M.on || PI.intro.on || PI.rain.locked()) return;
    run++; timers = []; sparks = []; signs = []; eye = { s: 1, x: 0, y: 0 }; smokeAt = 0; PI.alive.off = {}; M.on = true; M.late = false; M.step = 1; farK = 0; tiles = []; mine = -1;
    PI.cards.fold(); PI.rain.reset(); PI.story.cloudGone(); PI.ui.clearHold(); PI.ui.setTool('build'); PI.ui.setView('iso'); PI.coach.hideHand(); PI.open.stop(); PI.sun.night(true); V.stop();
    load();
    frames(function () {
      $('night').hidden = false; $('app').classList.add('dark'); setup(); shoot(); if (PI.alive.houses().length > 2) puffing(); draw();
      if (!PI.reduced() && $('night').animate) $('night').animate([{ opacity: 0 }, { opacity: 1 }], 900);
      V.say('night_come'); var n = 0; later(cfg.nightNear, function wait() { if (V.busy() && n++ < 40) return later(200, wait); away(); });   // 음성이 끝나지 않아도 8초 뒤에는 간다
    });
  };
  function puffing() { var me = run, last = 0; smokeAt = performance.now(); PI.sfx('puff'); if (!PI.reduced()) PI.run(function (t) { if (me !== run || !near) return false; if (t - last > 60 && (farK === 0 || farK === 1)) { last = t; draw(); } return performance.now() - smokeAt < 40000; }); }
  function away() {
    M.step = 2;
    stop = PI.tween(PI.reduced() ? 0 : cfg.nightZoom, function (k) { farK = k; draw(); }, function () { stop = null; farK = 1; draw(); });
    later(cfg.nightLoad, function () { M.late = true; });
    later(cfg.nightLook, choices);
  }
  function choices() {
    M.step = 3; waits = 0; var can = PI.keep.canPut();
    $('n-sun').hidden = false; PI.ui.appear($('n-sun')); $('n-keep').hidden = !can;
    if (!can) { later(1200, picture); return; }
    R.mini($('n-keep').firstChild, S.snapshot()); PI.ui.appear($('n-keep')); V.say('keep_ask');
    later(cfg.nightKeep, picture);
  }
  function picture() {
    if (M.step > 3) return;
    if ((V.busy() || PI.keep.busy()) && waits++ < 40) return later(250, picture);   // 말과 저장을 기다리되 10초까지만
    M.step = 4; var n = PI.story.visit(), what = NEXT[n] || 'rest', inside = n === 1, e = $('n-next'), t0 = 0;
    function show(t) { G.on(e.firstChild, 280, 280, function (q) { G.round(q, what, t); }); }
    e.hidden = false; show(inside ? .3 : 0); PI.ui.appear(e);
    if (what === 'rest') return;                      // 7회부터는 없는 것을 예고하지 않는다. 말없이 쉬는 인형
    if (!said[what]) { said[what] = true; V.say('next_' + what); }
    if (inside && !PI.reduced()) dropStop = PI.run(function (t) { t0 = t0 || t; if (!M.on) return false; var n = (t - t0) / 2200; if (n >= 4) { show(.3); return false; } show(n % 1); return true; });
  }
  M.press = async function (el) {
    if (el.id === 'n-sun') { M.end(); return; }
    if (el.id !== 'n-keep' || PI.keep.busy()) return;
    var me = run; el.classList.add('wait');
    var r = await PI.keep.put(); el.classList.remove('wait');
    if (me !== run || !r.ok) return;                    // 실패하면 액자가 남아 다시 누를 수 있다
    el.hidden = true; later(600, picture);
  };
  M.end = function () {
    if (!M.on) return;
    run++; timers.forEach(clearTimeout); timers = []; if (stop) stop(); if (dropStop) dropStop(); stop = dropStop = null; M.on = false; M.step = 0; near = boat = null; tiles = [];
    V.stop(); ['night', 'n-keep', 'n-sun', 'n-next'].forEach(function (id) { $(id).hidden = true; }); $('n-keep').classList.remove('wait'); $('app').classList.remove('dark'); cv && (cv.width = 0);
    PI.alive.off = {}; R.all(); PI.sun.night(false); PI.ui.sync(); PI.coach.release(); PI.cards.resize(); PI.keep.ask();
  };
  M.resize = function () {
    if (!M.on || M.step < 1) return;
    frames(function () { if ($('night').hidden) return; setup(); shoot(); draw(); if (!$('n-keep').hidden) R.mini($('n-keep').firstChild, S.snapshot()); });
  };
})();
