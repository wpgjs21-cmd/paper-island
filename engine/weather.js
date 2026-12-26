/* 섬의 대답 2: 비 실로폰, 무지개, 웅덩이, 꽃, 그리고 해와 색 (15번 문서 2절).
   비가 어디를 적시는지는 S.covered, 그림자는 PI.shade만 본다. 여기서는 읽기만 하고 아무것도 바꾸지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, L = PI.live, V = PI.voice, C = PI.css, Q = PI.rain, W = PI.alive, H = PI.shade, K = PI.pic.kit;
  var puddles = [], flowers = [], bow = null, boat = null, dries = 0, sunWait = 0, mood = {}, BAND = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'], SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  W.puddles = function () { return puddles; }; W.flowers = function () { return flowers; }; W.rainbow = function () { return bow; };
  function px(x, y, z) { return R.L.at(x, y, z); }
  function dot(x, y, r) { var p = new Path2D(); p.arc(x, y, r, 0, 7); return p; }
  PI.on('fresh', function () { puddles = []; flowers = []; bow = boat = null; mood = {}; clearTimeout(dries); });

  /* ---------- 비가 오는 동안 ---------- */
  PI.on('raining', function (w) {
    puddles = []; boat = null; bow = null; L.dirty(); if (w.slow) return;
    var cells = [], x, y; for (x = 0; x < 6; x++) for (y = 0; y < 6; y++) if (S.height(x, y)) cells.push([x, y]);
    cells.sort(function (a, b) { return a[0] - a[1] - b[0] + b[1] || a[0] - b[0]; });
    if (cells.length > 1) {                       // 왼쪽에서 오른쪽으로. 칸이 많으면 같은 줄은 함께(화음), 적으면 되풀이
      var steps = Math.floor((w.ms - 200) / cfg.xyloStep), list = cells.map(function (c) { return [c]; });
      if (list.length > steps) { var by = {}; cells.forEach(function (c) { (by[c[0] - c[1]] = by[c[0] - c[1]] || []).push(c); }); list = Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return by[k]; }); }
      for (var i = 0; i < steps; i++) (function (g, i) { W.later(150 + i * cfg.xyloStep, function () { g.forEach(ring); }); })(list[i % list.length], i);
      if (Q.count >= 2) W.later(350, function () { if (!V.knows('wow_music') && !V.busy()) V.say('wow_music'); });
    }
    if (!w.doll && S.doll) W.later(1300, function () { var b = S.at(S.doll.x, S.doll.y, S.doll.z); if (b && b.id === 'window') W.pose(1500, function (t) { return { arm: Math.sin(t * 19) * 20 }; }); });      // 안 젖고 창문 안에 있으면 손을 흔든다
    W.later(1500, W.fruit);
    PI.friend.weather(true);
  });
  function ring(c) {
    var l = S.pieces.filter(function (b) { return b.x === c[0] && b.y === c[1]; }), t = l.sort(function (a, b) { return b.z - a.z; })[0]; if (!t) return; var n = [0, 2, 3][t.z] + (S.def(t).isRoof || t.id === 'flag' ? 5 : 0);
    PI.sfx(t.id === 'dome' ? 'bell' : 'xylo', n); W.hop(t.uid, .16, 220); L.ring(px(c[0] + .5, c[1] + .5, W.top(c[0], c[1])), 'rain', .34, 420);
  }

  /* ---------- 갬 ---------- */
  PI.on('sunny', function (w) {
    var free = [], x, y; for (x = 0; x < 6; x++) for (y = 0; y < 6; y++) if (W.open(x, y) && R.wet.cells[x + ',' + y]) free.push({ x: x, y: y, big: SIDE.some(function (d) { var h = S.height(x + d[0], y + d[1]), t = h && S.at(x + d[0], y + d[1], h - 1); return !!t && S.def(t).isRoof; }) });
    /* 처마 물이 떨어진 칸이 먼저, 그다음은 흩어진 칸 셋 */
    var lake = Q.count % 3 === 0 && Q.count > 0 && !w.slow; puddles = [];
    free.filter(function (q) { return q.big; }).slice(0, 2).forEach(add); free.map(function (q) { return [Math.random(), q]; }).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (q) { if (puddles.length < cfg.puddles) add(q[1]); });
    function add(q) { if (puddles.indexOf(q) < 0) puddles.push(q); }
    if (lake && free.length > 3) {                // 세 번째 비: 웅덩이가 이어져 연못이 되고 종이배가 떠다닌다
      var c = free.map(function (q) { return [free.filter(function (a) { return Math.abs(a.x - q.x) < 2 && Math.abs(a.y - q.y) < 2; }), q]; }).sort(function (a, b) { return b[0].length - a[0].length; })[0]; puddles = c[0].map(function (q) { return Object.assign({ lake: true }, q); }); boat = { x: c[1].x, y: c[1].y, t: performance.now() }; PI.sfx('trickle');
      PI.run(function () { if (!boat || PI.reduced()) return false; L.dirty(); return performance.now() - boat.t < 14000; });
    } else if (puddles.some(function (q) { return q.big; })) PI.sfx('trickle');
    if (puddles.some(function (q) { return q.big; })) eaves();
    clearTimeout(dries); dries = setTimeout(function () { puddles = []; boat = null; L.dirty(); }, cfg.puddleStay);
    bloom(); rainbow(); PI.friend.weather(false);
    if (w.doll && S.doll) W.later(500, function () { if (PI.cards.waving()) return; PI.sfx('shake'); var p = PI.ui.dollPoint(); L.bits([p[0] - PI.fx.off[0], p[1] - PI.fx.off[1]], ['rain', 'puddle'], 12, { drop: true, wide: 1.1, up: .25 }); W.pose(620, function (t) { return { sx: 1 - Math.abs(Math.sin(t * 28)) * .3, tilt: Math.sin(t * 40) * 6 }; }); });
    if (w.snail && S.snail && !PI.input.pressing()) W.later(1100, crawl);
    W.later(100, mirror); PI.friend.wake();
  });
  function eaves() { puddles.filter(function (q) { return q.big; }).forEach(function (q) { var d = SIDE.find(function (d) { var h = S.height(q.x + d[0], q.y + d[1]), t = h && S.at(q.x + d[0], q.y + d[1], h - 1); return t && S.def(t).isRoof; }), a = px(q.x + .5 + d[0] * .55, q.y + .5 + d[1] * .55, W.top(q.x + d[0], q.y + d[1]) - .6), b = px(q.x + .5, q.y + .5, 0); L.add({ ms: 1500, draw: function (c, t) { c.fillStyle = C('rain'); for (var i = 0; i < 4; i++) { var k = t * 3 - i * .4; if (k < 0 || k > 1.6) continue; k %= 1; c.beginPath(); c.arc(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k * k, R.L.W * .035, 0, 7); c.fill(); } } }); }); }
  /** 달팽이가 반짝이는 길을 남기며 옆으로 갔다가 돌아온다. 자리는 바뀌지 않는다 */
  function crawl() {
    var s = S.snail, d = s && SIDE.find(function (q) { return W.open(s.x + q[0], s.y + q[1]) && !(S.doll && S.doll.x === s.x + q[0] && S.doll.y === s.y + q[1]); }); if (!d || s.z || S.height(s.x, s.y) || PI.reduced() || PI.input.pressing()) return; PI.sfx('rustle');
    PI.tween(4200, function (_, k) { k = k === undefined ? 1 : k; if (S.snail !== s || PI.ui.dragging) return; var m = Math.sin(k * Math.PI); R.setFig('snail', { x: s.x + .5 + d[0] * m, y: s.y + .5 + d[1] * m, z: 0, level: 0 }); }, function () { if (S.snail === s && !PI.ui.dragging) PI.main.syncDoll(); });
    L.add({ ms: 5200, draw: function (c, t) { var m = Math.min(1, t * 2.4), a = px(s.x + .5, s.y + .55, 0), b = px(s.x + .5 + d[0] * m, s.y + .55 + d[1] * m, 0); c.globalAlpha = Math.min(.8, (1 - t) * 2); c.setLineDash([R.L.W * .06, R.L.W * .05]); K.line(c, [a, b], C('card'), R.L.W * .05); } });
  }

  /* ---------- 웅덩이 ---------- */
  function live(q) { return W.open(q.x, q.y); }
  L.layer(function (c) {
    var u = R.L.W; puddles.forEach(function (q, i) {
      if (!live(q)) return; var s = q.lake ? .62 : q.big ? .46 : .34, tint = null, o = PI.sun.lit() ? H.point(q.x + .5, q.y + .5, 0) : null; if (o && o.colors.length) tint = H.mix(o.colors);
      L.at(c, q.x + .5, q.y + .5, 0, u * .62, u * .4, function (g) {
        var p = new Path2D(); p.ellipse(0, 0, u * s, u * s * .5, 0, 0, 7); if (!q.lake) p.ellipse(u * s * .55 * (i % 2 ? 1 : -1), u * s * .22, u * s * .55, u * s * .28, 0, 0, 7); g.fillStyle = C('edge'); g.globalAlpha = .7; if (!q.lake) { g.strokeStyle = C('edge'); g.lineWidth = u * .035; g.stroke(p); } g.globalAlpha = q.lake ? .75 : .9; g.fillStyle = C('puddle'); g.fill(p); if (tint) { g.globalAlpha = .75; g.fillStyle = tint; g.fill(p); }
        g.globalAlpha = .8; K.line(g, [[-u * s * .4, -u * s * .12], [-u * s * .05, -u * s * .2]], C('card'), u * .025);
      });
    });
    if (boat) { var t = PI.reduced() ? 0 : (performance.now() - boat.t) / 1000; L.at(c, boat.x + .5 + Math.sin(t * .5) * .35, boat.y + .5 + Math.cos(t * .37) * .3, 0, u * .4, u * .5, function (g) { g.rotate(Math.sin(t * 1.4) * .07); g.scale(u / 330, u / 330); g.translate(-100, -122); PI.pic.boat(g, { dry: true, bare: true, cargo: true }); }); }
    flowers.forEach(function (f) { if (!W.open(Math.floor(f.x), Math.floor(f.y))) return; L.at(c, f.x, f.y, 0, u * .25, u * .4, function (g) { flower(g, u / 210 * f.g, f.color); }); });
  });
  function flower(g, s, color) { g.scale(s, s); K.line(g, [[0, 0], [0, -30]], C('c-green-dark'), 5); var p = new Path2D(); for (var i = 0; i < 5; i++) { var a = i * Math.PI * .4 - Math.PI / 2; p.moveTo(Math.cos(a) * 13 + 10, Math.sin(a) * 13 - 38); p.arc(Math.cos(a) * 13, Math.sin(a) * 13 - 38, 10, 0, 7); } K.cut(g, p, C('c-' + color + '-light'), 5); T(g, dot(0, -38, 7), C('sun')); }
  function T(g, p, c) { PI.paper.fill(g, p, c); }
  /** 젖은 바닥의 초록 선, 나뭇잎·꽃 도장 자리에서 꽃이 핀다. 색은 이웃 조각의 색 */
  function bloom() {
    var U = cfg.inkUnit, n = 0; S.strokes.forEach(function (s) {
      if (s.on !== 'floor' || !(s.stamp ? s.stamp === 'leaf' || s.stamp === 'flower' : s.color === 'green') || flowers.length >= cfg.flowersMax) return; var m = s.stamp ? 0 : Math.floor(s.pts.length / 4) * 2, x = s.pts[m] / U, y = s.pts[m + 1] / U, cx = Math.floor(x), cy = Math.floor(y);
      if (!W.open(cx, cy) || !R.wet.cells[cx + ',' + cy] || flowers.some(function (f) { return Math.hypot(f.x - x, f.y - y) < .3; })) return; var b = null; SIDE.forEach(function (d) { b = b || S.at(cx + d[0], cy + d[1], 0); });
      var f = { x: x, y: y, color: b ? b.color : 'pink', g: PI.reduced() ? 1 : 0 }; flowers.push(f); W.later(300 + n++ * 180, function () { PI.sfx('pop'); PI.tween(PI.reduced() ? 0 : 450, function (k) { f.g = k; L.dirty(); }); });
    });
    if (n) W.later(1500, function say() { if (V.busy() || Q.state !== 'idle') { if (!V.knows('wow_flower')) W.later(600, say); return; } W.say('wow_flower'); });
  }

  /* ---------- 무지개: 해의 반대쪽 하늘 ---------- */
  function rainbow() {
    var left = !PI.sun.has() || (S.sun || 'lh').charAt(0) === 'l'; bow = { right: left, t: performance.now(), g: PI.reduced() ? 1 : 0, a: 1 }; var me = bow; W.later(700, function () { if (bow === me) PI.sfx('up'); });
    if (!PI.reduced()) PI.tween(1100, function (_, k) { me.g = k; L.dirty(); });
    W.later(cfg.rainbowStay, function () { PI.tween(PI.reduced() ? 0 : 900, function (k) { me.a = 1 - k; L.dirty(); }, function () { if (bow === me) bow = null; L.dirty(); }); });
    var n = 0; W.later(2600, function say() { if (V.knows('wow_rainbow') || bow !== me || n++ > 20) return; if (V.busy() || PI.cards.waving() || (Q.state !== 'idle' && Q.state !== 'sun')) return W.later(300, say); W.say('wow_rainbow'); });
  }
  function arch() { var W0 = R.L.W, p = bow.right ? px(3.2, -.2, 0) : px(-.2, 3.2, 0), r = Math.min(W0 * 1.95, p[1] + W0 * .1 - 8, (bow.right ? R.L.w - p[0] : p[0]) - 10); return { x: p[0], y: p[1] + W0 * .1, r: r, w: r * .064 }; }
  L.layer(function (c) {
    if (!bow) return; var a = arch(); c.globalAlpha = bow.a; c.lineCap = 'butt';
    function arc(r, w, color) { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); if (bow.right) c.arc(a.x, a.y, r, Math.PI, Math.PI * (1 + bow.g)); else c.arc(a.x, a.y, r, 0, -Math.PI * bow.g, true); c.stroke(); }
    arc(a.r - a.w * 3, a.w * 6 + R.L.W * .07, C('edge')); BAND.forEach(function (n, i) { arc(a.r - a.w * (i + .5), a.w + 1, C('c-' + n + '-light')); }); c.globalAlpha *= .8; arc(a.r - a.w * 3, a.w * 6, PI.paper.grain(c));
  }, true);
  /** 빈 데를 톡: 무지개면 종잇조각이 흩날리고, 웅덩이면 첨벙 */
  W.sky = function (x, y) {
    var g = R.L.inv(x, y, 0), cx = Math.floor(g[0]), cy = Math.floor(g[1]), q = puddles.find(function (p) { return p.x === cx && p.y === cy && live(p); });
    if (q) { PI.sfx('splash'); var p = px(q.x + .5, q.y + .5, 0); L.ring(p, 'rain', .5); W.later(120, function () { L.ring(p, 'puddle', .62); }); L.bits(p, ['rain', 'puddle'], 10, { drop: true, up: .9, wide: .55, fall: 1.2 }); if (boat) boat.t -= 2500; PI.friend.splash(q); return false; }
    if (bow && !(g[0] > -.2 && g[1] > -.2 && g[0] < 6.2 && g[1] < 6.2)) { var a = arch(), d = a.r - Math.hypot(x - a.x, y - a.y), i = Math.floor(d / a.w); if (d > -10 && d < a.w * 6 + 10 && y < a.y + 10) { i = Math.max(0, Math.min(5, i)); PI.sfx('xylo', 5 - i); W.big(1800, function () { confetti(BAND[i]); }); return true; } }
    return false;
  };
  function confetti(n) { var l = [], u = R.L.W, i, w = R.L.w, h = R.L.h; for (i = 0; i < 34; i++) l.push([Math.random() * w, -Math.random() * h * .5, Math.random() * 6, .05 + Math.random() * .05, Math.random()]); L.add({ ms: 2400, draw: function (c, t) { c.globalAlpha = Math.min(1, (1 - t) * 3); l.forEach(function (q, k) { c.save(); c.translate(q[0] + Math.sin(t * 7 + q[2]) * u * .3, q[1] + t * h * (1 + q[4] * .5)); c.rotate(q[2] + t * 5); c.scale(1, Math.cos(t * 9 + q[2])); c.fillStyle = C('c-' + n + (k % 3 ? '-light' : '-top')); c.strokeStyle = C('edge'); c.lineWidth = 2.5; c.beginPath(); c.rect(-q[3] * u, -q[3] * u * .7, q[3] * u * 2, q[3] * u * 1.4); c.stroke(); c.fill(); c.restore(); }); } }); }

  /* ---------- 해와 색 ---------- */
  function mirror() {
    if (!PI.sun.has() || !PI.sun.lit() || PI.night.on || PI.intro.on) return; L.dirty();
    var now = { shade: H.shaded('doll'), wave: !!S.doll && !H.shaded('doll') && !S.doll.z && !W.inHouse(S.doll) && (S.sun || 'lh').charAt(1) === 'l', train: H.longest().len >= 4, mix: null }, was = mood; now.mix = mix(); mood = now; if (was.first === undefined && now) { mood.first = 1; if (!mirror.go) return; } mood.first = 1;
    if (now.shade && !was.shade) { PI.sfx('rustle'); W.pose(1800, function (t) { return { arm: Math.sin(t * 40) * 16 - 6, fan: true }; }); }
    else if (now.wave && (!was.wave || was.sun !== S.sun)) shadowWave();
    if (now.train && !was.train) train(); if (now.mix && (!was.mix || was.mix.k !== now.mix.k)) W.big(1900, function () { var q = now.mix, p = px(q.x, q.y, 0); PI.sfx('one'); L.add({ ms: 2300, still: .5, draw: function (c, t) { L.butterfly(c, p[0] + Math.sin(t * 7) * R.L.W * .4, p[1] - t * R.L.W * 2.2, R.L.W / 100 * Math.min(1, t * 5), H.mix(q.colors), Math.abs(Math.sin(t * 30)), Math.sin(t * 9) * 14); } }); });
    mood.sun = S.sun;
  }
  function soon() { clearTimeout(sunWait); sunWait = setTimeout(function go() { if (PI.input.pressing() || W.walking) { sunWait = setTimeout(go, 200); return; } mirror.go = true; mirror(); mirror.go = false; }, cfg.lookAfter + 60); }
  PI.on('sun', soon); PI.on('change', function (w) { if (w.built && !w.undo) soon(); });
  /** 서로 다른 두 색 빛이 겹친 자리 */
  function mix() { var p = H.plane(0, 1), l = p.lights, x, y; if (l.length < 2) return null; for (x = .125; x < 6; x += .25) for (y = .125; y < 6; y += .25) { if (p.black.some(function (q) { return PI.iso.inPoly(x, y, q.poly); })) continue; var c = {}; l.forEach(function (q) { if (PI.iso.inPoly(x, y, q.poly)) c[q.color] = 1; }); c = Object.keys(c).sort(); if (c.length > 1) return { x: x, y: y, colors: c, k: c.join() }; } return null; }
  /** 인형은 가만히 있는데 그림자만 손을 흔든다 */
  function shadowWave() {
    var d = S.doll; PI.sfx('two', 3); L.add({ ms: 1600, draw: function (c, t) { if (S.doll !== d) return; var o = H.light(), a = Math.sin(t * 19) * .13, x = d.x + .5, y = d.y + .5, g = .55; function q(h, s) { return px(x + o.d[0] * h * o.L + o.d[1] * s, y + o.d[1] * h * o.L + o.d[0] * s, S.standHeight(d)); } var p = [q(.36, .1), q(.45, .1), q(g + .22, .38 + a), q(g + .15, .44 + a)]; c.globalAlpha = Math.min(1, t * 8, (1 - t) * 8) * .55; c.globalCompositeOperation = 'multiply'; c.fillStyle = C('shade'); c.beginPath(); p.forEach(function (v, i) { c[i ? 'lineTo' : 'moveTo'](v[0], v[1]); }); c.closePath(); c.fill(); } });
  }
  function train() {
    var q = H.longest(), o = H.light(), e = [o.d[1], o.d[0]]; W.big(2300, function () { PI.sfx('train'); L.add({ ms: 2200, draw: function (c, t) { c.globalAlpha = Math.min(1, t * 6, (1 - t) * 6) * .7; c.fillStyle = C('shade-doll'); for (var i = 0; i < 4; i++) { var s = t * 5 - 2.4 - i * .42, x = Math.min(5.8, q.x) + e[0] * s, y = Math.min(5.8, q.y) + e[1] * s; if (x < -.2 || y < -.2 || x > 6.1 || y > 6.1) continue; var h = i ? .24 : .3, a = px(x, y, 0), u = R.L.W, b = px(x + e[0] * .36, y + e[1] * .36, 0), up = -h * u; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(b[0], b[1] + up); c.lineTo(a[0], a[1] + up); c.closePath(); c.fill(); if (!i) { c.fillRect(b[0] - u * .07, b[1] + up - u * .1, u * .06, u * .12); c.beginPath(); c.arc(b[0] - u * .1 - t * u * .1, b[1] + up - u * .2, u * .06, 0, 7); c.fill(); } } } }); });
  }
})();
