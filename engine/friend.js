/* 섬의 친구들 (15번 문서 3-2). 칸을 차지하지 않고, 그늘과 젖음 판정에 들어가지 않고, 자리를 저장하지 않는다.
   누가 있는지는 settings.play.got만 본다. 새 종이를 깔아도, 다른 작품을 꺼내도 따라온다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, L = PI.live, C = PI.css, W = PI.alive, K = PI.pic.kit, T = PI.paper, Q = PI.rain;
  var F = PI.friend = { list: [] }, NAMES = ['cat', 'butterfly', 'frog', 'bird', 'babysnail', 'rabbit', 'hedgehog', 'dog', 'firefly', 'squirrel', 'bee', 'duck'], AIR = { butterfly: 1, bird: 1, firefly: 1, bee: 1 }, had = null, raining = false, SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  F.is = function (k) { return NAMES.indexOf(k) >= 0; };
  function dot(x, y, r, ry) { var p = new Path2D(); p.ellipse(x, y, r, ry || r, 0, 0, 7); return p; }
  function eyes(c, l, r) { c.fillStyle = C('doll-eye'); l.forEach(function (e) { c.beginPath(); c.arc(e[0], e[1], r || 3, 0, 7); c.fill(); }); }
  function c1(n, t) { return C('c-' + n + '-' + (t || 'light')); }

  /* ---------- 그림. 발이 (0,0), 키가 60~80쯤. f.a = 재주의 때(0~1), f.wet = 비 오는 중 ---------- */
  var DRAW = {
    cat: function (c, f) {
      var st = f.a ? Math.sin(f.a * Math.PI) : 0, curl = f.wet === 2; K.line(c, [[-20, -10], [-36, -18 - st * 20], [-34, -40 - st * 8]], C('edge'), 14); K.line(c, [[-20, -10], [-36, -18 - st * 20], [-34, -40 - st * 8]], c1('orange'), 8);
      K.cut(c, dot(-2, curl ? -13 : -17, 25 + st * 9, curl ? 13 : 16), c1('orange'), 5); if (curl) { K.cut(c, dot(12, -20, 14), c1('orange'), 5); return; }
      var h = new Path2D(); h.moveTo(2, -40); h.lineTo(4, -64); h.lineTo(16, -54); h.lineTo(24, -54); h.lineTo(36, -64); h.lineTo(38, -40); h.bezierCurveTo(38, -20, 2, -20, 2, -40); c.save(); c.translate(st * 8, st * 10); K.cut(c, h, c1('orange', 'top'), 5); eyes(c, [[13, -40], [27, -40]]); T.fill(c, K.poly([[17, -34], [23, -34], [20, -30]], 1), c1('pink', 'dark')); K.line(c, [[14, -56], [16, -50]], c1('orange', 'dark'), 3); K.line(c, [[26, -56], [24, -50]], c1('orange', 'dark'), 3); c.restore();
    },
    butterfly: function (c, f) { L.butterfly(c, 0, -26, 1.25, C('c-' + (f.color || 'purple') + '-light'), f.wet ? .12 : f.fly || f.a ? Math.abs(Math.sin(f.t * 26)) : .85, 12); },
    frog: function (c, f) { [-1, 1].forEach(function (d) { K.cut(c, dot(d * 20, -6, 12, 7), c1('green', 'dark'), 4); }); K.cut(c, dot(0, -17, 25, 17), c1('green'), 5); [-11, 11].forEach(function (x) { K.cut(c, dot(x, -35, 9), c1('green'), 4); }); T.fill(c, dot(0, -12, 15, 9), c1('green', 'top')); eyes(c, [[-11, -36], [11, -36]], 3.6); c.strokeStyle = c1('green', 'dark'); c.lineWidth = 3; c.beginPath(); c.arc(0, -25, 9, .4, 2.7); c.stroke(); },
    bird: function (c, f) { W.littleBird(c, 0, -5, 1.35, c1('blue'), f.fly || f.a ? Math.cos(f.t * 36) : 1, 1); },
    babysnail: function (c, f) { PI.art.snail(c, 0, 0, 125, f.wet ? 1 : 0, true, f.a ? 1 : 0); },
    rabbit: function (c, f) { var e = f.wet ? 1 : 0; K.cut(c, dot(-22, -14, 8), C('card'), 4); K.cut(c, dot(-3, -17, 21, 17), c1('white'), 5); [[8, -12], [22, 12]].forEach(function (q) { c.save(); c.translate(q[0], -46); c.rotate((e ? (q[1] > 0 ? 130 : -130) : q[1]) * Math.PI / 180); K.cut(c, dot(0, -20, 7, 20), c1('white'), 4); T.fill(c, dot(0, -18, 3, 13), c1('pink')); c.restore(); }); K.cut(c, dot(15, -39, 16, 15), c1('white'), 5); eyes(c, [[9, -40], [21, -40]]); T.fill(c, dot(15, -34, 2.6), c1('pink', 'dark')); },
    hedgehog: function (c, f) { var p = new Path2D(), n = 11, i, ball = f.wet || f.a; for (i = 0; i <= n * 2; i++) { var a = Math.PI * (ball ? i / n : 1 + i / n / 2), r = i % 2 ? 22 : 31; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r - 4, Math.sin(a) * r * (ball ? .95 : 1.05) - (ball ? 28 : 6)); } p.closePath(); if (!ball) K.cut(c, new Path2D('M10-30C28-30 40-14 42-8 40 0 0 2-20 0L-20-10Z'), C('doll-face'), 5); K.cut(c, p, C('c-kraft-dark'), 5); if (!ball) { eyes(c, [[25, -15]]); eyes(c, [[41, -9]], 4); } },
    dog: function (c, f) { var w = f.a || f.fly ? Math.sin((f.t || 0) * 30) * 12 : 0; K.line(c, [[-22, -20], [-34, -36 + w]], C('edge'), 13); K.line(c, [[-22, -20], [-34, -36 + w]], C('c-kraft-top'), 7); [-14, 8].forEach(function (x) { K.cut(c, K.box(x, -14, 8, 14, 3), C('c-kraft-top'), 4); }); K.cut(c, dot(-3, -21, 23, 14), C('c-kraft-top'), 5); K.cut(c, dot(20, -40, 16, 15), C('c-paper-top'), 5); [[6, 14], [34, -14]].forEach(function (q) { c.save(); c.translate(q[0], -46); c.rotate(q[1] * Math.PI / 180); K.cut(c, dot(0, 8, 6, 13), C('c-kraft-dark'), 4); c.restore(); }); eyes(c, [[14, -42], [26, -42]]); eyes(c, [[20, -34]], 4); },
    firefly: function (c, f) { var n = f.color || 'yellow', g = c.createRadialGradient(-6, -26, 0, -6, -26, 34); g.addColorStop(0, c1(n)); g.addColorStop(1, 'rgba(255,240,180,0)'); c.fillStyle = g; c.fillRect(-42, -62, 76, 76); [-.5, .5].forEach(function (d) { c.save(); c.translate(0, -34); c.rotate(d); K.cut(c, dot(0, -9, 5, 11), C('card'), 3); c.restore(); }); K.cut(c, dot(-7, -26, 9, 7), c1(n, 'top'), 3); K.cut(c, dot(6, -27, 7), C('ink-soft'), 3); eyes(c, [[8, -28]], 2); },
    squirrel: function (c, f) { var p = new Path2D('M-10-2C-44-4-48-54-26-62-8-66-6-48-16-46-24-40-18-24-8-22Z'); K.cut(c, p, c1('orange', 'dark'), 5); K.cut(c, dot(3, -17, 14, 17), C('c-kraft-light'), 5); T.fill(c, dot(8, -14, 7, 11), C('c-paper-top')); K.cut(c, K.poly([[6, -48], [9, -60], [15, -50]], 2), C('c-kraft-light'), 4); K.cut(c, dot(13, -41, 13, 11), C('c-kraft-light'), 5); eyes(c, [[17, -43]]); if (!f.a) K.cut(c, dot(17, -20, 5, 6), C('c-kraft-dark'), 3); },
    bee: function (c, f) { c.translate(0, -28); [-.6, .3].forEach(function (d) { c.save(); c.translate(-2, -9); c.rotate(d + (f.fly || f.a ? Math.sin(f.t * 50) * .25 : 0)); K.cut(c, dot(0, -11, 7, 13), C('card'), 3); c.restore(); }); var b = dot(0, 0, 19, 13); K.cut(c, b, c1('yellow'), 5); c.save(); c.clip(b); c.fillStyle = C('ink'); [-9, 1].forEach(function (x) { c.fillRect(x - 3, -16, 6, 32); }); c.restore(); eyes(c, [[12, -3]]); },
    duck: function (c, f) { var a = f.a || 0, dive = a > 0 && !f.spin ? Math.min(1, a * 5, (1 - a) * 5) : 0; c.save(); var w = dot(0, 2, 40, 9); c.globalAlpha = .8; c.fillStyle = C('puddle'); c.fill(w); c.globalAlpha = 1; if (dive) { var clip = new Path2D(); clip.rect(-70, -120, 140, 124); c.clip(clip); } c.translate(0, -8 + dive * 4); c.rotate(dive * 2.3); if (f.spin) c.scale(Math.cos(a * Math.PI * 4), 1); K.cut(c, new Path2D('M-34-14C-30 10 22 12 26-6 20-22 0-14-10-16-20-18-28-22-34-14Z'), c1('yellow'), 5); K.cut(c, K.poly([[27, -34], [42, -29], [28, -24]], 3), c1('orange'), 4); K.cut(c, dot(17, -31, 13), c1('yellow'), 5); K.cut(c, new Path2D('M-18-10C-12 4 8 2 8-8 0-10-10-14-18-10Z'), c1('yellow', 'top'), 3); eyes(c, [[21, -34]]); c.restore(); }
  };

  /* ---------- 어디에 있을까 ---------- */
  function taken(x, y, me) { return [S.doll, S.snail].some(function (d) { return d && d.x === x && d.y === y; }) || F.list.some(function (f) { return f !== me && !AIR[f.k] && Math.floor(f.to.x) === x && Math.floor(f.to.y) === y; }); }
  /** 가까운 트인 칸. 없으면 판 가장자리 밖 */
  function ground(f, at, ok) {
    var best = null, far = 1e9, x, y; for (x = 0; x < 6; x++) for (y = 0; y < 6; y++) { if (!W.open(x, y) || taken(x, y, f) || (ok && !ok(x, y))) continue; var d = Math.abs(x + .5 - at.x) + Math.abs(y + .5 - at.y) - (x + y) * .02 + Math.random() * .3; if (d < far) { far = d; best = { x: x + .5, y: y + .5, z: 0 }; } }
    return best || (ok ? ground(f, at) : { x: 6.42, y: 1 + NAMES.indexOf(f.k) * .42, z: 0 });
  }
  function peak(x, y) { return { x: x + .5, y: y + .5, z: W.top(x, y) }; }
  function any(l) { return l[Math.floor(Math.random() * l.length)]; }
  function marks() { return S.strokes.filter(function (s) { return s.on === 'floor'; }).map(function (s) { var m = Math.floor(s.pts.length / 4) * 2; return { x: Math.min(5.9, s.pts[m] / cfg.inkUnit), y: Math.min(5.9, s.pts[m + 1] / cfg.inkUnit), z: 0 }; }).filter(function (p) { return p.x > 0 && p.y > 0 && W.open(Math.floor(p.x), Math.floor(p.y)); }); }
  function step(f) { var d = any(SIDE); return { x: f.to.x + d[0], y: f.to.y + d[1] }; }
  function home(f) {
    var l, q, b = {}; f.wet = raining ? 1 : 0;
    switch (f.k) {
      case 'cat': if (raining) { l = []; for (var x = 0; x < 6; x++) for (var y = 0; y < 6; y++) if (!S.height(x, y) && S.covered(x, y, -1)) l.push([x, y]); q = S.pieces.filter(function (p) { return p.id === 'roof' || p.id === 'dome'; }); f.wet = 2; return q.length ? ground(f, any(q)) : f.to; } l = W.houses(); return ground(f, l.length ? { x: (q = any(l)).x + .5, y: q.y + .5 } : step(f));
      case 'butterfly': if (raining) return f.to; l = marks().concat(W.flowers()); return l.length ? Object.assign({ z: 0 }, any(l)) : ground(f, step(f));
      case 'frog': if (raining) return ground(f, { x: Math.random() * 6, y: Math.random() * 6 }); l = W.puddles().filter(function (p) { return W.open(p.x, p.y); }); return l.length ? { x: (q = any(l)).x + .5, y: q.y + .5, z: 0 } : ground(f, { x: 5.5, y: 5.5 });
      case 'bird': if (raining) { q = S.pieces.find(function (p) { return p.id === 'window'; }); if (q) return { x: q.x + .8, y: q.y + 1.02, z: q.z + .22 }; } l = []; S.pieces.forEach(function (p) { if (!l.length || W.top(p.x, p.y) > W.top(l[0].x, l[0].y) + .01) l = [p]; else if (W.top(p.x, p.y) > W.top(l[0].x, l[0].y) - .01) l.push(p); }); b = (W.now.bird || {}).bird; if (b && l.length > 1) l = l.filter(function (p) { return p.x !== b.x || p.y !== b.y; }); if (!l.length) return ground(f, step(f)); q = peak((l[0]).x, l[0].y); if (b && b.x === l[0].x && b.y === l[0].y) q.x += .28; return q;
      case 'babysnail': return S.snail ? ground(f, { x: S.snail.x - .4, y: S.snail.y + .5 }) : ground(f, step(f));
      case 'rabbit': if (raining) return f.to; if (PI.sun.lit() && S.pieces.length) { q = PI.shade.longest(); return ground(f, q); } return ground(f, step(f));
      case 'hedgehog': l = S.pieces.filter(function (p) { return p.id === 'tree'; }); if (!l.length) l = S.pieces.filter(function (p) { return p.id === 'box'; }); return raining ? f.to : ground(f, l.length ? any(l) : step(f));
      case 'dog': return S.doll ? ground(f, { x: S.doll.x + .5, y: S.doll.y + .5 }) : ground(f, step(f));
      case 'firefly': q = S.pieces.filter(function (p) { return p.id === 'glass'; }); if (q.length) return { x: (q = any(q)).x + .5, y: q.y + .5, z: q.z + .15 }; return raining ? f.to : Object.assign(ground(f, step(f)), { z: .6 });
      case 'squirrel': q = S.pieces.filter(function (p) { return p.id === 'tree'; }); if (q.length) { q = any(q); return raining ? { x: q.x + .15, y: q.y + .15, z: 0 } : { x: q.x + .75, y: q.y + .75, z: 0 }; } q = S.pieces.filter(function (p) { return S.def(p).isRoof && !S.at(p.x, p.y, p.z + 1); }); return q.length ? peak((q = any(q)).x, q.y) : ground(f, step(f));
      case 'bee': l = W.flowers().concat(marks()); if (!l.length) return ground(f, step(f)); q = any(l); return { x: q.x, y: q.y, z: raining ? 0 : .35 };
    }
    return f.to;
  }
  /** 오리는 배 옆 물 위(놀이판 px) */
  function pond() { var b = document.getElementById('boat'), m = document.getElementById('moonup'), x = b.offsetLeft + b.offsetWidth + 34; if (!m.hidden && m.offsetLeft > b.offsetLeft + 60) x = m.offsetLeft + m.offsetWidth + 40; return [x, R.L.h - 20]; }

  /* ---------- 움직이기 ---------- */
  function go(f, to, ms, hops) {
    if (f.k === 'duck' || !to) return; var a = { x: f.x, y: f.y, z: f.z }, d = Math.hypot(to.x - a.x, to.y - a.y) + Math.abs(to.z - a.z), air = AIR[f.k]; f.to = to; if (d < .02) return;
    if (R.view === 'iso') { var p = R.L.at(a.x, a.y), q = R.L.at(to.x, to.y); if (Math.abs(q[0] - p[0]) > 2) f.dir = q[0] < p[0] ? -1 : 1; }
    if (PI.reduced()) { f.x = to.x; f.y = to.y; f.z = to.z; L.dirty(); return; }
    var me = f.run = {}, n = hops || Math.max(1, Math.round(d)), slow = f.k === 'babysnail' ? 3 : 1; f.fly = true;
    PI.tween(ms || Math.min(1600, 380 * n * slow), function (_, k) { if (f.run !== me) return; k = k === undefined ? 1 : k; f.t = k * 2; f.x = a.x + (to.x - a.x) * k; f.y = a.y + (to.y - a.y) * k; f.z = a.z + (to.z - a.z) * k + (air ? Math.sin(k * Math.PI) * .7 : slow > 1 ? 0 : Math.abs(Math.sin(k * Math.PI * n)) * .32); L.dirty(); }, function () { if (f.run !== me) return; f.fly = false; f.x = to.x; f.y = to.y; f.z = to.z; L.dirty(); });
  }
  function plan(f, soon) { f.next = performance.now() + (soon || cfg.friendMin + Math.random() * (cfg.friendMax - cfg.friendMin)); }
  /** 재주 */
  function act(f, ms, o, done) { o = o || {}; if (f.a) return; f.spin = !!o.spin; f.a = .001; if (PI.reduced()) { f.a = .5; L.dirty(); setTimeout(function () { f.a = 0; f.spin = false; L.dirty(); }, 700); return; } PI.tween(ms, function (_, k) { k = k === undefined ? 1 : k; f.a = Math.max(.001, k); f.t = k * ms / 1000; f.up = o.up ? Math.abs(Math.sin(k * Math.PI * (o.n || 1))) * o.up : 0; f.rot = o.rot ? k * o.rot * 360 : 0; f.sx = o.turn ? Math.cos(k * Math.PI * 2 * o.turn) : 1; f.off = o.off ? o.off(k) : null; L.dirty(); }, function () { f.a = f.up = f.rot = 0; f.sx = 1; f.spin = false; f.off = null; L.dirty(); if (done) done(); }); }
  var TRICK = {
    cat: function (f) { PI.sfx('meow'); act(f, 900); }, butterfly: function (f) { var U = PI.ui; f.color = U.tool === 'draw' ? U.pen : U.color || any(['red', 'yellow', 'green', 'blue', 'pink', 'purple'].filter(function (n) { return n !== f.color; })); PI.sfx('line', f.color, 5); act(f, 800, { up: .4 }); },
    frog: function (f) { PI.sfx('ribbit'); act(f, 900, { up: .5, n: 2 }); }, bird: function (f) { PI.sfx('song', f.n = (f.n || 0) + 1); act(f, 700, { up: .15, n: 3 }); }, babysnail: function (f) { PI.sfx('suck'); act(f, 800, { rot: f.dir < 0 ? -1 : 1 }); },
    rabbit: function (f) { PI.sfx('pop'); act(f, 800, { up: 1.2 }); }, hedgehog: function (f) { PI.sfx('rustle'); act(f, 900, { rot: 1 }); var t = ground(f, step(f)); go(f, t, 800, 1); }, dog: function (f) { PI.sfx('woof'); act(f, 900, { turn: 1 }); },
    firefly: function (f) { var l = ['yellow', 'green', 'pink', 'blue', 'orange']; f.color = l[(l.indexOf(f.color || 'yellow') + 1) % l.length]; PI.sfx('blink'); act(f, 600, { up: .3 }); }, squirrel: function (f) { PI.sfx('tok', 2); act(f, 900, { up: .15, n: 2 }); var p = R.L.at(f.x, f.y, f.z); L.add({ ms: 900, draw: function (c, t) { c.globalAlpha = Math.min(1, (1 - t) * 4); K.cut(c, dot(p[0] + (.12 + t * .4) * R.L.W * f.dir, p[1] - R.L.W * (.15 * (1 - t) + Math.abs(Math.sin(t * 9)) * .1 * (1 - t)), R.L.W * .035, R.L.W * .045), C('c-kraft-dark'), 3); } }); },
    bee: function (f) { PI.sfx('buzz'); act(f, 1500, { off: function (k) { return [Math.sin(k * Math.PI * 4) * .3, Math.sin(k * Math.PI * 8) * .16]; } }); }, duck: function (f) { PI.sfx('quack'); act(f, 1500); setTimeout(function () { PI.sfx('splash'); }, 250); }
  };
  F.trick = function (k) { var f = F.list.find(function (q) { return q.k === k; }); if (f) TRICK[k](f); return !!f; };
  function where(f) { if (f.k === 'duck') return pond(); var o = f.off || [0, 0], p = R.L.at(f.x, f.y, f.z + (f.up || 0)); return [p[0] + o[0] * R.L.W, p[1] + o[1] * R.L.W]; }
  F.where = where;
  /** 톡. 조각과 인형이 먼저 잡히고 난 빈 데에서만 불린다 */
  F.tap = function (x, y) { var best = null, far = cfg.friendHit; F.list.forEach(function (f) { var p = where(f), d = Math.hypot(x - p[0], y - p[1] + R.L.W * .14); if (d <= far) { far = d; best = f; } }); if (!best) return false; TRICK[best.k](best); plan(best); return true; };
  /** 밤에는 소리로만 대답한다 */
  var SAY = { cat: 'meow', frog: 'ribbit', bird: 'song', babysnail: 'suck', rabbit: 'pop', hedgehog: 'rustle', dog: 'woof', squirrel: 'tok', bee: 'buzz', duck: 'quack' };
  F.answer = function (x, y, s) { var f = F.list.find(function (f) { var p = where(f); return Math.hypot(x - p[0], y - p[1] + R.L.W * .14) < 30 / s; }); if (f) PI.sfx(SAY[f.k] || 'blink'); return !!f; };
  F.splash = function (q) { F.list.forEach(function (f) { if (f.k === 'frog') { go(f, { x: q.x + .5, y: q.y + .5, z: 0 }); setTimeout(function () { TRICK.frog(f); }, 600); } }); };

  /* ---------- 그리기 ---------- */
  L.layer(function (c) {
    if (PI.intro.on) return; var s = R.L.W * cfg.friendSize / 100;
    F.list.slice().sort(function (a, b) { return a.x + a.y - b.x - b.y; }).forEach(function (f) {
      function body(g) { g.scale(s * (f.sx === undefined ? 1 : f.sx) * (f.dir || 1), s); if (f.rot) { g.translate(0, -26); g.rotate(f.rot * Math.PI / 180 * (f.dir || 1)); g.translate(0, 26); } DRAW[f.k](g, f); }
      if (f.k === 'duck') { var p = pond(); c.save(); c.translate(p[0], p[1]); c.scale(Math.max(1, .62 / s) , Math.max(1, .62 / s)); body(c); c.restore(); return; }
      var o = f.off || [0, 0], h = f.up || 0, w = R.L.W * .5; if (h > .05) { var q = R.L.at(f.x, f.y, f.z); c.fillStyle = C('shadow'); c.fill(dot(q[0], q[1], R.L.W * .12, R.L.W * .05)); }
      L.at(c, f.x, f.y, f.z, w, w * 1.3 + h * R.L.W * .6, function (g) { g.translate(o[0] * R.L.W, o[1] * R.L.W - h * R.L.W * PI.iso.Z); body(g); });
    });
  });

  /* ---------- 있을 친구를 맞춘다 ---------- */
  /** from = 배에서 걸어 나올 친구. 없으면 처음부터 제자리에 있다 */
  F.sync = function (from) {
    if (!R.L) return; var got = PI.gift.all(); F.list = F.list.filter(function (f) { return f.k in got; });
    NAMES.forEach(function (k) {
      if (!(k in got) || F.list.some(function (f) { return f.k === k; })) return; var f = { k: k, x: 3, y: 3, z: 0, dir: 1, to: { x: 3 + Math.random() * 3 - 1.5, y: 3 + Math.random() * 3 - 1.5, z: 0 } }; F.list.push(f); f.to = home(f);
      if (k === from && k !== 'duck') { var b = document.getElementById('boat'), g = R.L.inv(b.offsetLeft + b.offsetWidth * .7, b.offsetTop + b.offsetHeight * .8, 0), t = f.to; f.x = g[0]; f.y = g[1]; f.to = { x: -9, y: -9, z: 0 }; go(f, t, 1700, 5); } else { f.x = f.to.x; f.y = f.to.y; f.z = f.to.z; }
      plan(f, 3500 + Math.random() * 6000); if (k === from) setTimeout(function () { TRICK[k](f); }, k === 'duck' ? 300 : 1900);
    }); L.dirty();
  };
  F.weather = function (on) { raining = on; F.list.forEach(function (f) { if (f.k === 'duck') { if (on) act(f, 1600, { spin: true }); return; } var t = home(f); go(f, t); if (f.k === 'frog' && on) setTimeout(function () { act(f, 1500, { up: .5, n: 4 }); }, 700); plan(f, on ? 60000 : 1500 + Math.random() * 4000); }); L.dirty(); };
  F.wake = function () { raining = false; F.list.forEach(function (f) { f.wet = 0; }); };
  /** 놓인 조각이 발밑에 왔으면 옆 트인 칸으로 폴짝, 앉았던 조각이 없어졌으면 다시 자리를 찾는다 */
  function shift() { F.list.forEach(function (f) { if (f.k === 'duck') return; var x = Math.floor(f.to.x), y = Math.floor(f.to.y); if (!S.inGrid(x, y)) return; var h = S.height(x, y), lone = S.at(x, y, 0); if (AIR[f.k] || f.to.z > .1 || (lone && lone.id === 'tree' && f.k === 'squirrel') ? f.to.z > .1 && Math.abs(f.to.z - W.top(x, y)) > .5 && f.k !== 'firefly' && f.k !== 'bee' : h || taken(x, y, f)) go(f, home(f)); else if (AIR[f.k] && f.to.z < .1 && h) go(f, home(f)); if (f.k === 'dog' && S.doll && Math.abs(f.to.x - S.doll.x - .5) + Math.abs(f.to.y - S.doll.y - .5) > 1.6) go(f, home(f)); }); }
  var due = 0; PI.on('change', function () { clearTimeout(due); due = setTimeout(function wait() { if (PI.input.pressing() || W.walking) { due = setTimeout(wait, 200); return; } shift(); }, cfg.lookAfter); });
  PI.on('fresh', function () { raining = false; F.list.forEach(function (f) { f.a = f.up = f.rot = 0; f.off = null; f.fly = false; f.run = null; f.wet = 0; var t = home(f); f.to = t; f.x = t.x; f.y = t.y; f.z = t.z; }); });
  setInterval(function () {
    if (!PI.booted || document.hidden) return; var got = PI.gift.all(); if (got !== had && !PI.gift.busy) { had = got; F.sync(); PI.ui.sync(); }     // 다른 기기에서 받은 것이 늦게 와도 맞춘다
    if (PI.night.on || PI.intro.on || PI.shelf.isOpen() || Q.state === 'raining') return; var t = performance.now(), n = 0;
    F.list.forEach(function (f) { if (t < f.next || n || f.k === 'duck') return; n++; go(f, home(f)); plan(f); });           // 한 번에 하나씩만
  }, 1000);
})();
