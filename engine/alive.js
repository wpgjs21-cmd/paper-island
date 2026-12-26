/* 섬의 대답 1: 짓기, 걷기, 누르기 (15번 문서 2절). 비·무지개·해는 weather.js, 친구는 friend.js.
   조건이 "아니다"에서 "그렇다"가 될 때 한 번 움직이고, 있는 동안의 것(불빛, 새, 빨랫줄)은 조건이 깨지면 사라진다.
   되돌리기에 쌓지 않고 작품에 저장하지 않는다. 하나만 다르다: 인형이 걸어가면 인형 자리가 정말 바뀌고, 되돌리면 길과 함께 돌아온다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, L = PI.live, V = PI.voice, C = PI.css, Q = PI.rain, K = PI.pic.kit;
  var W = PI.alive = { walking: false, off: {}, now: {}, gen: 0 }, SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]], seen = null, wait = 0, walk = null, fade = {}, peeks = 0, turns = 0, bigUntil = 0, queue = [], fruit = {}, birdAt = null, nap = false, moodStop = null;

  /* ---------- 섬을 읽는다 ---------- */
  function col(x, y) { return S.pieces.filter(function (b) { return b.x === x && b.y === y; }).sort(function (a, b) { return a.z - b.z; }); }
  function each(fn) { for (var x = 0; x < 6; x++) for (var y = 0; y < 6; y++) fn(x, y); }
  W.open = function (x, y) { return S.inGrid(x, y) && !S.height(x, y); };
  /** 그 칸 꼭대기의 높이(지붕 꼭지, 깃대 끝까지) */
  W.top = function (x, y) { var l = col(x, y), b = l[l.length - 1]; return !b ? 0 : b.z + ({ roof: .65, dome: .55, plate: .12, bridge: .3, flag: .85 }[b.id] || 1); };
  /** 집: 한 칸에 문이나 창문이 있고 맨 위가 지붕(깃발은 세지 않는다) */
  W.houses = function () {
    var out = []; each(function (x, y) {
      var l = col(x, y).filter(function (b) { return b.id !== 'flag'; }), t = l[l.length - 1], o = l.filter(function (b) { return b.id === 'door' || b.id === 'window'; });
      if (t && S.def(t).isRoof && o.length) out.push({ k: x + ',' + y, x: x, y: y, open: o, all: l });
    }); return out;
  };
  /** 길: 땅에 놓인 바닥판과 다리가 이웃으로 이어진 묶음 */
  W.paths = function () {
    var left = {}, out = []; S.pieces.forEach(function (b) { if (!b.z && (b.id === 'plate' || b.id === 'bridge')) left[b.x + ',' + b.y] = b; });
    Object.keys(left).forEach(function (k) { if (!left[k]) return; var g = [left[k]]; left[k] = null; for (var i = 0; i < g.length; i++) SIDE.forEach(function (d) { var n = (g[i].x + d[0]) + ',' + (g[i].y + d[1]); if (left[n]) { g.push(left[n]); left[n] = null; } }); out.push(g); });
    return out;
  };
  function near(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1; }
  function inHouse(d) { var b = d && S.at(d.x, d.y, d.z), s = b && S.def(b).stand; return !!(s && s.inside); }
  W.inHouse = inHouse;
  function calm() { return !PI.night.on && !PI.intro.on && !S.test; }
  /** 처음 한 번만 하는 말. 다른 말이 나오는 중이면 6초까지 기다리고, 그래도 안 되면 다음에 또 때가 온다 */
  W.say = function (key, n) { if (V.knows(key) || !calm()) return; if (!V.busy() && !Q.locked() && !PI.cards.open) V.say(key); else if ((n || 0) < 12) later(500, function () { W.say(key, (n || 0) + 1); }); };
  function later(ms, fn) { var me = W.gen; setTimeout(function () { if (me === W.gen) fn(); }, ms); }
  W.later = later;

  /** 큰 반응은 한 번에 하나, 2.5초 안. 기다리는 것은 둘까지이고 넘치면 버린다 */
  W.big = function (ms, fn) {
    var t = performance.now(); if (t < bigUntil) { if (queue.length < cfg.bigWait) { queue.push([ms, fn]); if (queue.length === 1) later(bigUntil - t + 60, next); } return; }
    bigUntil = t + Math.min(ms, cfg.bigMax); fn();
  };
  function next() { var q = queue.shift(); if (!q) return; if (queue.length) later(Math.min(q[0], cfg.bigMax) + 120, next); bigUntil = 0; W.big(q[0], q[1]); }

  /** 조각을 통통 튀긴다 */
  W.hop = function (u, h, ms) {
    if (PI.reduced() || (PI.ui.sel && PI.ui.sel.uid === u)) return;
    PI.tween(ms || 260, function (_, k) { k = k === undefined ? 1 : k; R.setAnim(u, { lift: Math.sin(k * Math.PI) * h, sq: k > .85 ? .05 : 0 }); }, function () { if (!(PI.ui.sel && PI.ui.sel.uid === u)) R.clearAnim(u); });
  };
  function squash(u) { if (PI.reduced()) return; PI.tween(240, function (_, k) { k = k === undefined ? 1 : k; R.setAnim(u, { sq: Math.sin(k * Math.PI) * .13 }); }, function () { if (!(PI.ui.sel && PI.ui.sel.uid === u)) R.clearAnim(u); else R.setAnim(u, { sq: 0 }); }); }
  function px(x, y, z) { return R.L.at(x, y, z); }

  /* ---------- 불빛 ---------- */
  /** 이 조각 안쪽에 켜진 불 → {g, color} / null (render가 부른다) */
  W.glow = function (b) { var f = fade[b.x + ',' + b.y]; return f && f.g > 0 && (b.id === 'door' || b.id === 'window') && !(PI.night.on && W.off[b.x + ',' + b.y]) ? { g: f.g, color: f.color } : null; };
  function light(q, quiet) {
    var ink = null; S.strokes.forEach(function (s) { if (typeof s.on === 'number' && !s.stamp && q.open.some(function (b) { return b.uid === s.on; })) ink = s.color; });   // 벽에 그린 선의 색이 불빛이 된다
    var color = ink ? C('c-' + ink + '-top') : C('glow'), f = fade[q.k];
    if (f && f.color === color) return; var had = !!f; fade[q.k] = f = { g: had ? 1 : quiet ? 1 : 0, color: color }; if (had) { if (!quiet) PI.sfx('blink'); R.all(); return; }
    if (!quiet) PI.tween(PI.reduced() ? 0 : 500, function (k) { f.g = k; q.open.forEach(function (b) { R.setAnim(b.uid, {}); }); }, function () { R.all(); q.open.forEach(function (b) { if (!(PI.ui.sel && PI.ui.sel.uid === b.uid)) R.clearAnim(b.uid); }); });
  }
  L.layer(function (c) {          // 집 둘레로 번지는 빛, 가로등
    var u = R.L.W; Object.keys(fade).forEach(function (k) { var p = k.split(',').map(Number), a = px(p[0] + .5, p[1] + .9, .3), g = c.createRadialGradient(a[0], a[1], 0, a[0], a[1], u * .85); g.addColorStop(0, fade[k].color); g.addColorStop(1, 'rgba(255,211,107,0)'); c.globalAlpha = .3 * fade[k].g; c.fillStyle = g; c.fillRect(a[0] - u, a[1] - u, 2 * u, 2 * u); });
    S.pieces.forEach(function (b) {
      if (b.id !== 'lamp' || !W.lampOn(b)) return; var a = px(b.x + .5, b.y + .5, .72), g = c.createRadialGradient(a[0], a[1], 0, a[0], a[1], u * .7); g.addColorStop(0, C('glow')); g.addColorStop(1, 'rgba(255,211,107,0)');
      c.globalAlpha = .75; c.fillStyle = g; c.fillRect(a[0] - u, a[1] - u, 2 * u, 2 * u); c.globalAlpha = 1; c.fillStyle = C('glow'); c.beginPath(); c.arc(a[0], a[1], u * .06, 0, 7); c.fill();
    });
  });
  W.lampOn = function (b) { return PI.night.on || (PI.sun.on && PI.shade.point(b.x + .5, b.y + .5, .02).black.length > 0); };

  /* ---------- 규칙: find가 지금 그런 것들을 찾고, on은 새로 그렇게 된 것에, gone은 없어진 것에 ---------- */
  function same3() {
    var done = {}, out = []; S.pieces.forEach(function (b) {
      if (done[b.uid]) return; var g = [b]; done[b.uid] = 1;
      for (var i = 0; i < g.length; i++) S.pieces.forEach(function (q) { var a = g[i]; if (!done[q.uid] && q.color === b.color && Math.abs(a.x - q.x) + Math.abs(a.y - q.y) + Math.abs(a.z - q.z) === 1) { done[q.uid] = 1; g.push(q); } });
      if (g.length > 2) out.push({ k: g.map(function (q) { return q.uid; }).sort().join() + b.color, g: g, color: b.color });
    }); return out;
  }
  function pairs(fn) { var h = W.houses(), out = []; h.forEach(function (a, i) { h.slice(i + 1).forEach(function (b) { var q = fn(a, b); if (q) out.push(Object.assign({ k: a.k + '/' + b.k, a: a, b: b }, q)); }); }); return out; }
  var RULES = {
    house: { find: W.houses, on: function (q) { light(q); W.big(900, function () { PI.sfx('blink'); L.bits(px(q.x + .5, q.y + .5, W.top(q.x, q.y)), ['glow', 'sun', 'card'], 9); W.say('wow_light'); }); },
      stay: function (q, quiet) { light(q, quiet); }, gone: function (q, quiet) { var f = fade[q.k]; delete fade[q.k]; R.all(); if (quiet || !f || !col(q.x, q.y).some(function (b) { return b.id === 'door' || b.id === 'window'; })) return; PI.sfx('puff'); fireflies(q); } },
    bird: { find: function () {
      var l = S.pieces.filter(function (b) { return b.id === 'window'; }); if (!l.length || (l.length < 2 && !l.some(function (b) { return S.height(b.x, b.y) >= 2; }))) return [];
      l.sort(function (a, b) { return W.top(b.x, b.y) - W.top(a.x, a.y) || b.x + b.y - a.x - a.y; }); return [{ k: 'bird', x: l[0].x, y: l[0].y }];
    }, on: function (q) { W.big(1400, function () { flyBird(q, false); PI.sfx('tweet'); }); }, stay: function (q, quiet) { if (!birdAt || birdAt.x !== q.x || birdAt.y !== q.y || Math.abs(birdAt.z - W.top(q.x, q.y)) > .01) flyBird(q, quiet || !birdAt); }, gone: function (q, quiet) { if (!quiet) birdAway(); birdAt = null; } },
    high: { find: function () { return S.doll && S.doll.z >= 1 ? [{ k: 'high' }] : []; }, on: function () { W.pose(1700, function (t) { return { both: true, arm: Math.sin(t * 9) * 10, look: Math.sin(t * 9) }; }); PI.sfx('whee'); } },
    cloud: { find: function () { var o = []; each(function (x, y) { if (S.height(x, y) >= 3) o.push({ k: x + ',' + y, x: x, y: y }); }); return o; }, on: function (q) { W.big(900, function () { PI.sfx('boom'); L.bits(px(q.x + .5, q.y + .5, W.top(q.x, q.y)), ['cloud-white'], 6); }); } },
    same: { find: same3, on: function (q) { PI.sfx('chord', q.color); q.g.sort(function (a, b) { return a.x - a.y - b.x + b.y || a.z - b.z; }).slice(0, 14).forEach(function (b, i) { later(i * 90, function () { W.hop(b.uid, .2); }); }); } },
    six: { find: function () { var n = {}; S.pieces.forEach(function (b) { n[b.color] = 1; }); return ['red', 'yellow', 'green', 'blue', 'pink', 'purple'].every(function (c) { return n[c]; }) ? [{ k: 'six' }] : []; }, on: function () { W.big(2500, parade); } },
    line: { find: function () { return pairs(function (a, b) { return near(a, b) ? {} : null; }); }, on: function () { PI.sfx('rustle'); } },
    road: { find: function () { return pairs(function (a, b) { if (near(a, b)) return null; var g = W.paths().find(function (p) { return p.some(function (q) { return near(q, a); }) && p.some(function (q) { return near(q, b); }); }); return g ? { g: g } : null; }); }, on: function (q) { roll(q); } },
    sprout: { find: function () { var o = []; each(function (x, y) { if (W.open(x, y) && SIDE.every(function (d) { var b = S.at(x + d[0], y + d[1], 0); return b && b.id === 'box'; })) o.push({ k: x + ',' + y, x: x, y: y, t: performance.now() }); }); return o; }, on: function (q) { PI.sfx('pop'); L.bits(px(q.x + .5, q.y + .5, .2), ['c-green-light', 'c-green-top'], 6); } },
    pals: { find: function () { return S.doll && S.snail && near(S.doll, S.snail) ? [{ k: 'pals' }] : []; }, on: function () { var d = S.snail.x - S.doll.x - S.snail.y + S.doll.y; PI.sfx('two'); W.pose(900, function (t) { return { look: d > 0 ? 1 : -1, tilt: Math.sin(t * Math.PI * 2) * 9 }; }); tuck(900, function (t) { return Math.abs(Math.sin(t * Math.PI * 2)) * .3; }); } }
  };
  W.rules = RULES;

  function check(quiet) {
    var was = seen, added = [], drawn; seen = { pieces: S.pieces, doll: S.doll, strokes: S.strokes };
    Object.keys(RULES).forEach(function (n) {
      var r = RULES[n], old = W.now[n] || {}, now = {}; r.find().forEach(function (q) { if (old[q.k] && old[q.k].t) q.t = old[q.k].t; now[q.k] = q; }); W.now[n] = now;
      Object.keys(old).forEach(function (k) { if (!now[k] && r.gone) r.gone(old[k], quiet); });
      Object.keys(now).forEach(function (k) { var q = now[k]; if (!old[k] && !quiet && r.on) r.on(q); else if (r.stay) r.stay(q, quiet || !old[k]); });
    });
    L.dirty(); if (quiet || !was) return;
    S.pieces.forEach(function (b) { var a = was.pieces.find(function (q) { return q.uid === b.uid; }); if (!a || a.x !== b.x || a.y !== b.y || a.z !== b.z || a.r !== b.r) added.push(b); });
    drawn = S.strokes.filter(function (s) { return was.strokes.indexOf(s) < 0; });
    if (S.doll) stroll(added, !S.same(was.doll, S.doll));
    if (drawn.length) loop(drawn);
  }
  PI.on('change', function (w) {
    if (w.walk) { if (seen) seen.doll = S.doll; }
    else { if (walk) { walk = null; W.walking = false; } if (nap) wake(); }
    if (!w.undo && !w.walk && calm() && seen) answer();
    clearTimeout(wait); wait = setTimeout(function look() { if (!calm()) return; if (PI.input.pressing() || Q.locked()) { wait = setTimeout(look, 150); return; } check(!!w.undo); }, cfg.lookAfter);
  });
  /** 손을 떼자마자: 통, 그리고 방금 그은 선의 물결 */
  function answer() {
    var was = seen, b = S.pieces.find(function (q) { return !was.pieces.some(function (a) { return a.uid === q.uid && a.x === q.x && a.y === q.y && a.z === q.z; }); });
    if (b && b.uid !== answer.last) { answer.last = b.uid; setTimeout(function () { answer.last = 0; }, cfg.lookAfter); PI.sfx('tong', b.z); setTimeout(function () { if (S.byUid(b.uid)) squash(b.uid); }, PI.ms('t-place') + 20); }
    var s = S.strokes[S.strokes.length - 1]; if (s && was.strokes.indexOf(s) < 0 && s !== answer.line) { answer.line = s; ripple(s.g ? S.strokes.filter(function (q) { return q.g === s.g; }) : [s]); }
  }
  /** 판이 통째로 바뀌었다(켜기, 새 종이, 꺼내기): 움직임 없이 있는 모습으로 시작한다 */
  W.settle = function () { W.gen++; clearTimeout(wait); walk = null; W.walking = false; queue = []; bigUntil = 0; fade = {}; W.now = {}; W.off = {}; fruit = {}; birdAt = null; nap = false; if (moodStop) moodStop(); moodStop = null; R.pose = null; R.setTuck(0); L.clear(); PI.emit('fresh'); if (R.L) check(true); };

  /* ---------- 걷기: 인형 자리가 정말 바뀐다 ---------- */
  function clear(x, y) { var h = S.height(x, y), b = S.at(x, y, 0); return h <= 1 && (!b || !!S.def(b).stand) && !(S.snail && S.snail.x === x && S.snail.y === y && !S.snail.z); }
  function stroll(added, moved) {
    var d = S.doll; if (d.z || inHouse(d) || PI.rain.state === 'predict' || walk) return;
    /* 계단: 위쪽 이웃 칸의 이층에 설 수 있으면 올라간다 */
    var on = S.at(d.x, d.y, 0), st = S.pieces.filter(function (b) { return b.id === 'stairs' && !b.z && (S.same(b, d) || near(b, d)); }).map(function (b) { var u = [[0, -1], [1, 0], [0, 1], [-1, 0]][b.r % 4]; return { b: b, x: b.x + u[0], y: b.y + u[1], z: 1 }; })
      .find(function (q) { return S.inGrid(q.x, q.y) && S.standLevel(q.x, q.y, 1) === 1 && !S.same(q, S.snail) && !S.covered(q.b.x, q.b.y, 0) && (moved || added.some(function (b) { return S.same(b, q.b) || (b.x === q.x && b.y === q.y); })); });
    if (st) { var way = S.same(st.b, d) ? [] : [{ x: st.b.x, y: st.b.y, z: 0 }]; go(way.concat({ x: st.x, y: st.y, z: 1 }), 'stairs'); return; }
    var g = W.paths().find(function (p) { return p.length > 1 && p.some(function (b) { return S.same(b, d) || near(b, d); }); }); if (!g) return;
    if (!(moved && on && g.indexOf(on) >= 0) && !added.some(function (b) { return g.indexOf(b) >= 0; })) return;
    /* 가장 먼 칸까지. 같으면 문에 가까운 쪽 */
    var from = {}, line = [], start = g.indexOf(on) >= 0 ? [on] : g.filter(function (b) { return near(b, d) && clear(b.x, b.y); }), doors = S.pieces.filter(function (b) { return b.id === 'door' && !b.z; }), best = null;
    start.slice(0, 1).forEach(function (b) { from[b.uid] = { n: 0, p: null }; line.push(b); });
    for (var i = 0; i < line.length; i++) g.forEach(function (b) { if (!from[b.uid] && near(b, line[i]) && clear(b.x, b.y)) { from[b.uid] = { n: from[line[i].uid].n + 1, p: line[i] }; line.push(b); } });
    line.forEach(function (b) { var q = { b: b, n: from[b.uid].n, d: Math.min.apply(null, [99].concat(doors.map(function (o) { return Math.abs(o.x - b.x) + Math.abs(o.y - b.y); }))) }; if (!best || q.n > best.n || (q.n === best.n && q.d < best.d)) best = q; });
    if (!best) return; var path = []; for (var b = best.b; b; b = from[b.uid].p) if (!S.same(b, d)) path.unshift({ x: b.x, y: b.y, z: 0 });
    var door = doors.find(function (o) { var f = [[0, 1], [-1, 0], [0, -1], [1, 0]][o.r % 4]; return o.x + f[0] === best.b.x && o.y + f[1] === best.b.y && S.standLevel(o.x, o.y, 0) === 0 && !(S.snail && S.same(S.snail, { x: o.x, y: o.y, z: 0 })); });
    if (door) path.push({ x: door.x, y: door.y, z: 0 }); if (path.length) go(path, door ? 'door' : 'road', door);
  }
  function put(q) { S.doll = { x: q.x, y: q.y, z: q.z }; if (seen) seen.doll = S.doll; }
  function go(path, kind, door) {
    var me = walk = { fast: 1, then: null }, i = 0, k = 0, ms = Math.min(cfg.walkStep, cfg.bigMax / path.length), a, b; W.walking = true; bigUntil = performance.now() + ms * path.length; if (moodStop) moodStop();
    if (PI.reduced()) { put(path[path.length - 1]); finish(); return; }
    function spot(q) { return { x: q.x + .5, y: q.y + .5, z: S.standHeight(q), level: q.z }; }
    a = { x: R.doll.on ? R.doll.x : S.doll.x + .5, y: R.doll.on ? R.doll.y : S.doll.y + .5, z: S.standHeight(S.doll), level: S.doll.z }; b = spot(path[0]); if (kind === 'road' || kind === 'door') W.say('wow_walk'); step();
    function step() { if (kind === 'stairs') PI.sfx('xylo', i * 2); else PI.sfx('tok'); }
    PI.run(function (_, dt) {
      if (walk !== me) return false; k += dt / ms * me.fast;
      if (k >= 1) { put(path[i]); i++; k = 0; if (i >= path.length) { R.setFig('doll', b); finish(); return false; } a = b; b = spot(path[i]); step(); }
      var up = b.z - a.z; R.setFig('doll', { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + up * Math.min(1, k * (up > .5 ? 1.6 : 1)) + Math.sin(k * Math.PI) * .16, level: k > .5 || b.level > a.level ? b.level : a.level }); return true;
    });
    function finish() { walk = null; W.walking = false; if (kind === 'door' && door) { PI.sfx('tok', 2); swing(door); } if (kind === 'stairs') PI.sfx('xylo', 4); tell(); if (me.then) me.then(); }
  }
  function tell() { PI.emit('change', { built: true, walk: true, keepSel: true }); }
  /** 손으로 무언가 잡았다: 걷던 칸에 멈춘다 */
  W.halt = function () { if (nap) wake(); if (moodStop) moodStop(); if (!walk) return; walk = null; W.walking = false; tell(); };
  /** 비를 눌렀다: 서둘러 다 걷고 나서 */
  W.hurry = function (fn) { if (walk) { walk.fast = 3; walk.then = fn; } else fn(); };
  function swing(b) { if (PI.reduced()) return; PI.tween(620, function (_, k) { k = k === undefined ? 1 : k; R.setAnim(b.uid, { sq: Math.abs(Math.sin(k * Math.PI * 3)) * .04 * (1 - k), lift: Math.abs(Math.sin(k * Math.PI * 3)) * .05 * (1 - k) }); }, function () { R.clearAnim(b.uid); }); }

  /* ---------- 몸짓 ---------- */
  /** 인형의 몸짓. fn(0~1) → 자세. 손 흔들기나 걷기 중이면 하지 않는다 */
  W.pose = function (ms, fn, done) {
    if (!S.doll || W.walking || PI.cards.waving() || PI.reduced()) return false; if (moodStop) moodStop(); var over = false;
    var stop = PI.run(function (t) { if (over) return false; fn.t = fn.t || t; var k = Math.min(1, (t - fn.t) / ms); if (PI.cards.waving()) { over = true; moodStop = null; return false; } R.setPose(Object.assign({ in: true }, fn(k))); if (k < 1) return true; end(); return false; });
    function end() { if (over) return; over = true; moodStop = null; stop(); R.setPose(null); if (done) done(); }
    moodStop = end; return true;
  };
  function tuck(ms, fn) { if (PI.reduced()) return; PI.tween(ms, function (_, k) { k = k === undefined ? 1 : k; R.setTuck(k >= 1 ? 0 : fn(k)); }); }
  /** 뛰어오르기 */
  function jump(ms, h) { var d = S.doll, z = S.standHeight(d); PI.tween(ms, function (_, k) { k = k === undefined ? 1 : k; if (S.doll !== d || W.walking || PI.ui.dragging) return; R.setFig('doll', { x: d.x + .5, y: d.y + .5, z: z + Math.abs(Math.sin(k * Math.PI * 2)) * h, level: d.z }); }, function () { if (S.doll === d && !W.walking && !PI.ui.dragging) PI.main.syncDoll(); }); }
  function wake() { nap = false; if (moodStop) moodStop(); }
  setInterval(function () {                       // 쉼: 지붕 있는 집 안의 인형이 존다
    if (!PI.booted || document.hidden || nap || !calm() || Q.state !== 'idle' || PI.input.pressing() || PI.cards.open || PI.reduced() || V.busy() || performance.now() - PI.input.boardAt < cfg.napAfter || !inHouse(S.doll) || !S.covered(S.doll.x, S.doll.y, S.doll.z)) return;
    if (!RULES.house.find().some(function (q) { return q.x === S.doll.x && q.y === S.doll.y; }) || W.napped === PI.input.boardAt) return;
    W.napped = PI.input.boardAt; nap = true; PI.sfx('sleep'); var me = W.gen;
    (function snore(n) { if (!nap || me !== W.gen || !S.doll) return; var p = px(S.doll.x + .75, S.doll.y + .25, S.doll.z + .8), i; for (i = 0; i < 3; i++) (function (i) { later(i * 350, function () { L.add({ ms: 1400, draw: function (c, t) { c.globalAlpha = Math.sin(t * Math.PI); K.cut(c, dot(p[0] + (i * .1 + t * .12) * R.L.W, p[1] - t * .4 * R.L.W, R.L.W * (.025 + i * .012)), C('card'), 3); } }); }); })(i);
      W.pose(3600, function (t) { return { rest: true, tilt: Math.sin(t * Math.PI * 4) * 5 }; }, function () { if (nap && n < 5) snore(n + 1); else nap = false; }); })(0);
  }, 1000);
  function dot(x, y, r) { var p = new Path2D(); p.arc(x, y, r, 0, 7); return p; }

  /* ---------- 짓기의 그림들 ---------- */
  function fireflies(q) { var p = px(q.x + .5, q.y + .5, W.top(q.x, q.y) - .3); L.bits(p, ['glow', 'sun'], 10, { up: 1.5, fall: -.2, ms: 1500, drop: true, wide: .7 }); }
  W.littleBird = function (c, x, y, s, color, flap, dir) {
    K.at(c, x, y, s, 0, function () { c.scale(dir || 1, 1); var b = new Path2D('M-24-16L-14-20C-10-34 14-36 17-20 19-6 8 0-4 0-14 0-20-6-24-16Z'); K.line(c, [[-3, 0], [-3, 6]], C('c-kraft-dark'), 2.5); K.line(c, [[4, 0], [4, 6]], C('c-kraft-dark'), 2.5); K.cut(c, K.poly([[15, -24], [26, -20], [15, -17]], 1), C('sun-ray'), 3); K.cut(c, b, color, 4); c.save(); c.translate(-2, -16); c.scale(1, flap); K.cut(c, new Path2D('M-14 0C-6-14 8-10 8 0 4 8-8 8-14 0Z'), C('card'), 3); c.restore(); c.fillStyle = C('doll-eye'); c.beginPath(); c.arc(10, -24, 2.4, 0, 7); c.fill(); });
  };
  function birdSpot() { return px(birdAt.x + .5, birdAt.y + .5, birdAt.z); }
  function flyBird(q, quiet) {
    var a = birdAt, from = a ? birdSpot() : [R.L.w * .86, -30]; birdAt = { x: q.x, y: q.y, z: W.top(q.x, q.y), fly: !quiet }; if (quiet) { L.dirty(); return; }
    var me = birdAt, to = birdSpot(); L.add({ ms: a ? 700 : 1300, still: 1, draw: function (c, t) { var e = 1 - Math.pow(1 - t, 2); W.littleBird(c, from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e - Math.sin(t * Math.PI) * R.L.W * .5, R.L.W / 150, C('c-yellow-light'), Math.cos(t * 40), to[0] < from[0] ? -1 : 1); }, done: function () { me.fly = false; } });
  }
  function birdAway() { if (!birdAt) return; var p = birdSpot(); L.add({ ms: 900, still: 1, draw: function (c, t) { W.littleBird(c, p[0] + t * R.L.w * .5, p[1] - t * R.L.h * .7, R.L.W / 150, C('c-yellow-light'), Math.cos(t * 40), 1); } }); }
  function parade() { PI.sfx('up'); var L0 = R.L; L.add({ ms: 2400, draw: function (c, t) { ['red', 'yellow', 'green', 'blue', 'pink', 'purple'].forEach(function (n, i) { var k = t * 1.25 - i * .045; if (k < 0 || k > 1) return; var a = -Math.PI * .75 + k * Math.PI * 2, p = L0.at(3 + Math.cos(a) * 3.6, 3 + Math.sin(a) * 3.6, 1.2 + Math.sin(k * 20) * .15); L.butterfly(c, p[0], p[1], L0.W / 115, C('c-' + n + '-light'), Math.abs(Math.sin(t * 34 + i)), Math.sin(a) * 25); }); } }); }
  function roll(q) {          // 불빛이 길을 따라 한 집에서 다른 집으로
    var from = {}, line = q.g.filter(function (b) { return near(b, q.a); }).slice(0, 1), i, end; from[line[0].uid] = true;
    for (i = 0; i < line.length; i++) q.g.forEach(function (b) { if (!from[b.uid] && near(b, line[i])) { from[b.uid] = line[i]; line.push(b); } });
    end = line.find(function (b) { return near(b, q.b); }); if (!end) return; var way = [q.b]; for (i = end; i && i !== true; i = from[i.uid]) way.unshift(i); way.unshift(q.a); for (i = 0; i < 4; i++) (function (i) { later(i * 160, function () { PI.sfx('xylo', i); }); })(i);
    L.add({ ms: Math.min(2400, way.length * 260), draw: function (c, t) { var f = t * (way.length - 1), n = Math.min(way.length - 2, Math.floor(f)), e = f - n, a = way[n], b = way[n + 1], p = px(a.x + (b.x - a.x) * e + .5, a.y + (b.y - a.y) * e + .5, .22), g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], R.L.W * .3); g.addColorStop(0, C('glow')); g.addColorStop(1, 'rgba(255,211,107,0)'); c.fillStyle = g; c.fillRect(p[0] - R.L.W, p[1] - R.L.W, 2 * R.L.W, 2 * R.L.W); K.cut(c, dot(p[0], p[1], R.L.W * .07), C('sun'), 3); } });
  }
  L.layer(function (c) {
    var u = R.L.W, now = W.now; function all(n) { return Object.keys(now[n] || {}).map(function (k) { return now[n][k]; }); }
    all('sprout').forEach(function (q) { L.at(c, q.x + .5, q.y + .5, 0, u * .4, u * .8, function (g) { g.scale(u / 100, u / 100); K.line(g, [[0, 0], [0, -34]], C('c-green-dark'), 5); K.cut(g, new Path2D('M0-32C-26-36-30-54-28-60-10-60 0-50 0-32Z'), C('c-green-light'), 4); K.cut(g, new Path2D('M0-34C24-38 30-52 30-62 10-62 0-52 0-34Z'), C('c-green-top'), 4); }); });
    all('line').forEach(function (q) {
      var a = px(q.a.x + .5, q.a.y + .5, W.top(q.a.x, q.a.y)), b = px(q.b.x + .5, q.b.y + .5, W.top(q.b.x, q.b.y)), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + u * .16];
      c.strokeStyle = C('edge'); c.lineWidth = u * .03; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(m[0], m[1], b[0], b[1]); c.stroke();
      ['red', 'yellow', 'blue'].forEach(function (n, i) { var k = .24 + i * .26, x = (1 - k) * (1 - k) * a[0] + 2 * k * (1 - k) * m[0] + k * k * b[0], y = (1 - k) * (1 - k) * a[1] + 2 * k * (1 - k) * m[1] + k * k * b[1]; K.at(c, x, y, u / 260, (i - 1) * 7, function () { K.cut(c, i === 1 ? K.poly([[-12, 0], [12, 0], [15, 34], [3, 34], [0, 14], [-3, 34], [-15, 34]], 2) : K.poly([[-10, 0], [10, 0], [22, 9], [15, 18], [11, 14], [11, 34], [-11, 34], [-11, 14], [-15, 18], [-22, 9]], 2), C('c-' + n + '-light'), 5); }); });
    });
    all('cloud').forEach(function (q) { var p = px(q.x + .5, q.y + .5, W.top(q.x, q.y)); K.at(c, p[0] - u * .02, p[1] - u * .2, u / 190, 0, function () { c.translate(-52, -38); K.cut(c, new Path2D('M26 80C2 80 2 50 25 48 27 22 66 14 76 40c28-5 34 40 7 40-9 6-18 5-24 0-8 5-20 6-33 0z'), C('cloud-white'), 6); }); });
    S.pieces.forEach(function (b) { var n = b.id === 'tree' && fruit[b.uid] || 0; for (var i = 0; i < n; i++) { var p = px(b.x + .5, b.y + .5, .62); K.cut(c, dot(p[0] + [-.17, .16, .01][i] * u, p[1] + [.03, .06, -.1][i] * u, u * .05), C('c-red-light'), 2.5); } });
    if (birdAt && !birdAt.fly) { var p = birdSpot(); W.littleBird(c, p[0], p[1] - u * .03, u / 150, C('c-yellow-light'), 1, -1); }
  });
  W.fruit = function () { S.pieces.forEach(function (b) { if (b.id === 'tree') fruit[b.uid] = Math.min(3, (fruit[b.uid] || 0) + 1); }); L.dirty(); };

  /* ---------- 그리기 ---------- */
  function points(s) { var f = R.faceOf(s), o = [], i, U = cfg.inkUnit, m = f && f.m; if (!m) return o; for (i = 0; i < s.pts.length; i += 2) o.push([m[0][0] + (m[1][0] - m[0][0]) * s.pts[i] / U + (m[2][0] - m[0][0]) * s.pts[i + 1] / U, m[0][1] + (m[1][1] - m[0][1]) * s.pts[i] / U + (m[2][1] - m[0][1]) * s.pts[i + 1] / U]); return o; }
  function ripple(list) {
    var pts = [], len = 0, s = list[0], i, u = R.L.W; list.forEach(function (q) { pts = pts.concat(points(q)); }); if (!pts.length) return;
    if (s.stamp) { PI.sfx('line', s.color); list.slice(0, 8).forEach(function (q, n) { var p = points(q)[0]; if (p) later(n * 60, function () { L.ring(p, 'c-' + s.color + '-light', .32); }); }); return; }
    for (i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    var n = Math.max(1, Math.min(6, Math.round(len / u * 1.3))); for (i = 0; i < n; i++) (function (i) { later(i * 110, function () { PI.sfx('line', s.color, [0, 2, 1, 3, 2, 4][i]); }); })(i);
    if (pts.length < 3) return; if (pts.length > 160) pts = pts.filter(function (_, i) { return i % Math.ceil(pts.length / 160) === 0; });
    L.add({ ms: 350 + n * 130, draw: function (c, t) { var a = Math.floor(pts.length * (t * 1.3 - .3)), b = Math.floor(pts.length * t * 1.3), k, q; c.strokeStyle = C('c-' + s.color + '-top'); c.lineWidth = u * .075; c.lineCap = c.lineJoin = 'round'; c.beginPath(); for (k = Math.max(0, a), q = 0; k < Math.min(pts.length, b); k++, q++) c[q ? 'lineTo' : 'moveTo'](pts[k][0], pts[k][1] - Math.sin((k - a) / Math.max(1, b - a) * Math.PI) * u * .09); c.stroke(); } });
  }
  /** 바닥에 동그랗게 닫힌 선: 그 색 물고기가 안에서 한 바퀴 헤엄친다 */
  function loop(list) {
    list.forEach(function (s) {
      if (s.on !== 'floor' || s.stamp || s.g || s.pts.length < 12) return; var p = s.pts, n = p.length, U = cfg.inkUnit, len = 0, i, x = 0, y = 0; for (i = 2; i < n; i += 2) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (len < 2 * U || Math.hypot(p[0] - p[n - 2], p[1] - p[n - 1]) > .4 * U) return;
      for (i = 0; i < n; i += 2) { x += p[i] / U; y += p[i + 1] / U; } x /= n / 2; y /= n / 2; var a = R.L.W;
      W.big(2300, function () { PI.sfx('pop'); L.add({ ms: 2200, draw: function (c, t) { var k = Math.floor(t * (n / 2 - 1)) * 2, q = Math.min(n - 2, k + 4), z = .55, x1 = x + (p[k] / U - x) * z, y1 = y + (p[k + 1] / U - y) * z, x2 = x + (p[q] / U - x) * z, y2 = y + (p[q + 1] / U - y) * z, v = px(x1, y1, .05), w = px(x2, y2, .05); c.globalAlpha = Math.min(1, t * 6, (1 - t) * 6); c.translate(v[0], v[1]); c.rotate(Math.atan2(w[1] - v[1], w[0] - v[0])); c.scale(a / 330, a / 330); if (w[0] < v[0]) c.scale(1, -1); K.cut(c, new Path2D('M46 0C30-32-8-32-24-7L-46-26-46 26-24 7C-8 32 30 32 46 0Z'), C('c-' + s.color + '-light'), 6); c.fillStyle = C('ink'); c.beginPath(); c.arc(24, -6, 5, 0, 7); c.fill(); } }); });
    });
  }

  /* ---------- 누르기 ---------- */
  /** 놀이판을 톡 눌렀다. 빈 곳에서 섬이 대답했으면 true(그때는 아무것도 고르지 않는다) */
  W.tap = function (x, y, hit) {
    if (R.view !== 'iso' || !calm()) return false; if (nap) wake();
    if (!hit) return PI.friend.tap(x, y) || W.sky(x, y);
    if (hit.kind === 'doll') { if (!W.walking && !PI.cards.waving()) [function () { PI.sfx('pop'); jump(520, .3); }, function () { PI.sfx('pop'); W.pose(700, function (t) { return { sx: Math.cos(t * Math.PI * 4) }; }); }, function () { PI.sfx('puff'); W.pose(1500, function () { return { rest: true }; }); }, function () { PI.sfx('two', 1); PI.cards.wave(); }][turns++ % 4](); }
    else if (hit.kind === 'snail') { PI.sfx('suck'); tuck(1300, function (t) { return Math.min(1, t * 6, Math.max(0, (1 - t) * 2.2)); }); }
    else { var b = S.byUid(hit.uid); if (!b) return false;
      if ((b.id === 'door' || b.id === 'window') && fade[b.x + ',' + b.y]) peek(b);
      else if (b.id === 'flag') { PI.sfx('rustle'); var l = S.colors.filter(function (n) { return PI.gift.has('colors2') || (n !== 'orange' && n !== 'white'); }), was = S.snapshot(); S.patch(b.uid, { color: l[(l.indexOf(b.color) + 1) % l.length] }); S.commit(was, { keepSel: true }); }
      else if (b.id === 'tree' && fruit[b.uid]) { var n = fruit[b.uid], p = px(b.x + .5, b.y + .5, .55); fruit[b.uid] = 0; for (var i = 0; i < n; i++) (function (i) { later(i * 120, function () { PI.sfx('tong', 2 - i); L.add({ ms: 800, still: 1, draw: function (c, t) { var k = Math.min(1, t * 1.6); c.globalAlpha = Math.min(1, (1 - t) * 4); K.cut(c, dot(p[0] + [-.17, .16, .01][i] * R.L.W * (1 + k), p[1] + (.3 * k * k + (t > .62 ? -Math.sin((t - .62) / .38 * Math.PI) * .07 : 0) + .1) * R.L.W, R.L.W * .05), C('c-red-light'), 2.5); } }); }); })(i); }
    }
    return false;
  };
  /** 불 켜진 문이나 창문 안에서 그림자가 빼꼼: 토끼 귀, 고양이 귀, 모자 */
  function peek(b) {
    var h = R.lights().filter(function (q) { return q.b === b; }); if (!h.length) return; PI.sfx('tok', 2); var kind = peeks++ % 3, area = new Path2D(), bx = [1e9, 1e9, -1e9, -1e9];
    h.forEach(function (q) { q.forEach(function (v, i) { area[i ? 'lineTo' : 'moveTo'](v[0], v[1]); bx = [Math.min(bx[0], v[0]), Math.min(bx[1], v[1]), Math.max(bx[2], v[0]), Math.max(bx[3], v[1])]; }); area.closePath(); });
    var mid = (function () { var a = h.reduce(function (m, q) { return m.concat(q); }, []).filter(function (v) { return v[0] < (bx[0] + bx[2]) / 2 || b.id === 'door'; }), x = 0; a.forEach(function (v) { x += v[0] / a.length; }); return x; })(), w = R.L.W, s = w / 190;
    L.add({ ms: 1500, still: .5, draw: function (c, t) {
      var up = Math.min(1, t * 5, (1 - t) * 5); c.clip(area); c.fillStyle = C('glow'); c.fillRect(bx[0], bx[1], bx[2] - bx[0], bx[3] - bx[1]); c.translate(mid, bx[3] - w * .06 + (1 - up) * w * .5); c.scale(s, s); c.rotate(Math.sin(t * 14) * .06); c.fillStyle = C('ink'); var p = new Path2D(); p.ellipse(0, -30, 25, 24, 0, 0, 7); p.rect(-24, -30, 48, 60);
      if (kind === 0) { p.ellipse(-11, -66, 7, 23, -.12, 0, 7); p.ellipse(11, -66, 7, 23, .12, 0, 7); } else if (kind === 1) { p.moveTo(-24, -40); p.lineTo(-21, -72); p.lineTo(-3, -52); p.closePath(); p.moveTo(24, -40); p.lineTo(21, -72); p.lineTo(3, -52); p.closePath(); } else { p.rect(-34, -50, 68, 7); p.rect(-18, -80, 36, 32); }
      c.fill(p); c.fillStyle = C('glow'); c.beginPath(); c.arc(-9, -32, 3.6, 0, 7); c.arc(9, -32, 3.6, 0, 7); c.fill();
    } });
  }
})();
