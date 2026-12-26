/* 장면 상태와 규칙. 조각·인형·달팽이·선이 어디 있는지만 알고, 그리거나 소리 내지 않는다.
   조각 하나: {uid, id, x, y, z, r, color}. 바꿀 때는 새 물건으로 갈아 끼운다(되돌리기가 옛것을 그대로 쥐고 있도록). */
(function () {
  'use strict';
  var PI = window.PI, N = 6, TOP = 3, uid = 1, past = [];
  var S = PI.scene = { pieces: [], doll: null, snail: null, sun: null, strokes: [], defs: {}, colors: [], test: false };

  PI.on('ready', function (d) {
    d.pieces.pieces.forEach(function (p) { S.defs[p.id] = p; });
    S.colors = d.pieces.colors; S.order = d.pieces.pieces.map(function (p) { return p.id; });
    N = d.pieces.grid[0]; TOP = d.pieces.grid[2];
  });

  S.def = function (b) { return S.defs[b.id || b]; };
  S.inGrid = function (x, y) { return x >= 0 && y >= 0 && x < N && y < N; };
  S.at = function (x, y, z) { return S.pieces.find(function (b) { return b.x === x && b.y === y && b.z === z; }) || null; };
  S.byUid = function (u) { return S.pieces.find(function (b) { return b.uid === u; }) || null; };
  S.height = function (x, y) { var h = 0; S.pieces.forEach(function (b) { if (b.x === x && b.y === y) h = Math.max(h, b.z + 1); }); return h; };

  /** 이 칸에 놓으면 몇 층에 놓이나. 못 놓으면 -1 */
  S.placeLevel = function (id, x, y) {
    if (!S.inGrid(x, y)) return -1;
    var h = S.height(x, y), d = S.defs[id], under = h && S.def(S.at(x, y, h - 1));
    if (h >= TOP || (h && (d.groundOnly || !(under.holdsAbove || (id === 'flag' && under.isRoof))))) return -1;      // 깃발만은 지붕 위에도 꽂힌다
    return h;
  };
  /** 인형이 (x,y)의 z층에서부터 내려가 처음 서는 층. 설 수 없으면 -1 */
  S.standLevel = function (x, y, z) {
    if (!S.inGrid(x, y)) return -1;
    for (var k = Math.min(z, Math.max(0, S.height(x, y) - 1)); k >= 0; k--) {
      var b = S.at(x, y, k), d = b && S.def(b);
      if (!b) return k === 0 ? 0 : -1;
      if (!d.stand) return -1;
      if (!d.stand.inside || d.hasFloor || k === 0) return k;
    }
    return -1;
  };
  S.standHeight = function (p) { var b = S.at(p.x, p.y, p.z); return p.z + (b && S.def(b).stand ? S.def(b).stand.z : 0); };
  /** 비를 덮는 조각이 (x,y)에서 z층보다 위에 있나. 인형이 든 조각 자신은 세지 않는다 */
  S.covered = function (x, y, z) { return S.pieces.some(function (b) { return b.x === x && b.y === y && b.z > z && S.def(b).coversRain; }); };

  /* ---------- 바꾸기 ---------- */
  /* 해(sun)는 되돌리기에 넣지 않는다 */
  S.snapshot = function () { return { pieces: S.pieces, doll: S.doll, snail: S.snail, strokes: S.strokes }; };
  S.restore = function (s) { S.pieces = s.pieces; S.doll = s.doll; S.snail = s.snail || null; S.strokes = s.strokes; };
  /** 바꾸기 전 모습(before)을 되돌리기에 쌓고 알린다. 인형이 옮겨진 까닭도 함께 알린다 */
  S.commit = function (before, what) {
    /* 없어진 조각에 그린 선도 함께 없앤다(before에는 남아 있어 되돌리면 같이 돌아온다) */
    if (S.strokes.some(gone)) S.strokes = S.strokes.filter(function (s) { return !gone(s); });
    past.push(before);
    if (past.length > PI.config.undoMax) past.shift();
    tell(before, what);
  };
  function gone(s) { return typeof s.on === 'number' && !S.byUid(s.on); }
  /* built: 조각이나 인형이 바뀌었나(선만 그은 것과 구분) */
  function tell(before, what) { PI.emit('change', Object.assign({ built: before.pieces !== S.pieces || before.doll !== S.doll || before.snail !== S.snail }, what)); }
  S.canUndo = function () { return past.length > 0; };
  S.undo = function () {
    var s = past.pop();
    if (!s) return false;
    var was = S.snapshot();
    S.restore(s);
    if (!s.snail && was.snail) { S.snail = was.snail; S.settleDoll(); }      // 달팽이가 오기 전으로 되돌려도 온 달팽이는 남는다
    tell(was, { undo: true });
    return true;
  };
  /* 시험하는 동안 아이가 만들던 것을 되돌리기까지 통째로 치워 두었다가 그대로 되찾는다 */
  /* 만들던 섬을 잠시 치워 두는 곳은 여기 하나뿐이다(꽉 채우기, 프롤로그 다시 보기).
     이미 치워 둔 것이 있거나 섬을 아직 불러오지 않았으면(켜는 중) 치우지 않는다. 치워 둔 동안은 test라서 저장하지 않는다 */
  var aside = null;
  S.setAside = function () { if (aside || !PI.booted) return false; aside = S.stash(); S.test = true; return true; };
  S.bringBack = function () { if (!aside) return false; S.unstash(aside); aside = null; S.test = false; return true; };
  S.stash = function () { return { now: S.snapshot(), past: past }; };
  S.unstash = function (k) { S.restore(k.now); past = k.past; };
  S.reset = function (s) { S.restore(s); past = []; };

  S.add = function (p) {
    var b = { uid: p.uid || uid++, id: p.id, x: p.x, y: p.y, z: p.z, r: p.r || 0, color: p.color || S.defs[p.id].defaultColor };
    S.pieces = S.pieces.concat(b);
    return b;
  };
  /** 조각을 빼고, 그 위에 있던 것은 한 층씩 내려온다 */
  S.remove = function (u) {
    var g = S.byUid(u);
    if (!g) return null;
    S.pieces = S.pieces.filter(function (b) { return b.uid !== u; }).map(function (b) {
      return b.x === g.x && b.y === g.y && b.z > g.z ? Object.assign({}, b, { z: b.z - 1 }) : b;
    });
    return g;
  };
  S.patch = function (u, part) { S.pieces = S.pieces.map(function (b) { return b.uid === u ? Object.assign({}, b, part) : b; }); };

  /** 조각이 바뀐 뒤 인형이 설 자리를 다시 맞춘다. 설 수 없으면(땅에 놓인 지붕 등) 가장 가까운 빈 데로 비켜선다 */
  S.settleDoll = function () { S.doll = settled(S.doll, null, S.snail); S.snail = settled(S.snail, S.doll, S.doll); };
  /** 두 자리가 똑같은가. 같은 칸이라도 층이 다르면 다른 자리다 */
  S.same = function (a, b) { return !!a && !!b && a.x === b.x && a.y === b.y && a.z === b.z; };
  /** d가 설 자리. taken이면 그 자리에 있을 수 없고(인형이 먼저다), 비켜설 때는 other의 자리를 피한다 */
  function settled(d, taken, other) {
    if (!d) return d;
    var z = S.standLevel(d.x, d.y, d.z);
    if (z >= 0 && !S.same({ x: d.x, y: d.y, z: z }, taken)) return z !== d.z ? { x: d.x, y: d.y, z: z } : d;
    var best = null, cost = 1e9;
    for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) {
      var h = S.height(x, y), k = h ? S.standLevel(x, y, h - 1) : 0;
      if (k < 0 || (x === d.x && y === d.y) || S.same({ x: x, y: y, z: k }, other)) continue;
      var c = Math.abs(x - d.x) + Math.abs(y - d.y) + h * .6 - (x + y) * .01;
      if (c < cost) { cost = c; best = { x: x, y: y, z: k }; }
    }
    return best;
  }
  /** 달팽이를 빈칸에 놓는다. 빈칸이 없으면 설 수 있는 가장 가까운 데 */
  S.placeSnail = function () { var c = S.freeCell(); S.snail = settled(c ? { x: c[0], y: c[1], z: 0 } : { x: 2, y: 5, z: 0 }, S.doll, S.doll); return S.snail; };
  /** 아무것도 없는 판인가. 인형만 있어도, 선만 있어도 작품이다. 저장된 작품(w)도 같은 기준으로 본다 */
  S.empty = function (w) { w = w || S; return !(w.pieces || []).length && !w.doll && !(w.strokes || []).length; };
  S.freeCell = function () {       // 손가락 시범용: 인형도 달팽이도 없는 빈칸
    var list = [[4, 4], [4, 3], [3, 4], [5, 3], [2, 4], [4, 2], [1, 4], [5, 5], [0, 5], [5, 0]];
    return list.find(function (c) { return !S.height(c[0], c[1]) && ![S.doll, S.snail].some(function (d) { return d && d.x === c[0] && d.y === c[1]; }); }) || null;
  };

  /* ---------- 저장 모양 (docs/30 4절) ---------- */
  /* 선은 세 가지: 바닥 {on:'floor'}, 조각 면 {on:조각 번호, face:면 이름}, 겹친 층 {view:보기}(0차에 그린 선, 앞·옆 보기의 빈 곳).
     놀 때는 on이 uid이고, 저장할 때는 pieces 안의 순서다 */
  S.toWork = function () {
    var at = new Map(S.pieces.map(function (b, i) { return [b.uid, i]; }));
    var o = {
      kind: 'house', doll: S.doll,
      pieces: S.pieces.map(function (b) { return { x: b.x, y: b.y, z: b.z, id: b.id, dir: b.r, color: b.color }; }),
      strokes: S.strokes.map(function (s) {
        var o = { pts: s.pts, color: s.color, w: s.w };
        if (typeof s.on === 'number') { o.on = at.get(s.on); o.face = s.face; } else if (s.on) o.on = s.on; else o.view = s.view;
        if (s.stamp) o.stamp = s.stamp;
        if (s.g) o.g = s.g;
        return o;
      })
    };
    if (S.snail) o.snail = S.snail;          // 1·2회의 저장은 예전과 똑같다
    if (S.sun) o.sun = S.sun;
    return o;
  };
  /** 저장된 작품 → {pieces, doll, snail, sun, strokes, lossy}. 지금 장면은 건드리지 않는다 */
  function spot(d) { return d && S.inGrid(d.x, d.y) ? { x: d.x, y: d.y, z: d.z | 0 } : null; }
  S.parse = function (w) {
    var lossy = false, out = [], ids = {};
    (w.pieces || []).map(function (p, i) { return [p, i]; }).sort(function (a, b) { return a[0].z - b[0].z; }).forEach(function (q) {
      var p = q[0];
      var ok = p && S.defs[p.id] && S.inGrid(p.x, p.y) && p.z >= 0 && p.z < TOP && S.colors.indexOf(p.color) >= 0;
      if (!ok) { lossy = true; return; }
      ids[q[1]] = uid;
      out.push({ uid: uid++, id: p.id, x: p.x, y: p.y, z: p.z, r: (p.dir | 0) & 3, color: p.color });
    });
    return {
      lossy: lossy,
      pieces: out,
      doll: spot(w.doll), snail: spot(w.snail), sun: ['lh', 'll', 'rh', 'rl'].indexOf(w.sun) >= 0 ? w.sun : null,
      strokes: (w.strokes || []).filter(function (s) { return s && Array.isArray(s.pts); }).map(function (s) {
        return typeof s.on === 'number' ? Object.assign({}, s, { on: ids[s.on] || -1 }) : s;
      }).filter(function (s) { return s.on !== -1; })
    };
  };
  /** 저장된 작품을 판에 놓는다. 모르는 조각이 하나라도 있으면 lossy로 알린다(그때는 원본을 덮어쓰지 않는다) */
  S.fromWork = function (w) {
    var p = S.parse(w);
    S.reset({ pieces: p.pieces, doll: p.doll, snail: p.snail, strokes: p.strokes }); S.sun = p.sun;
    S.settleDoll();
    return p.lossy;
  };
  /** 성능 시험용: 6x6x3을 꽉 채운다. 저장하지 않는다(main.js가 test를 보고 막는다) */
  S.fill = function () {
    var ids = ['box', 'window', 'door'], out = [];
    for (var z = 0; z < TOP; z++) for (var x = 0; x < N; x++) for (var y = 0; y < N; y++)
      out.push({ uid: uid++, id: z === TOP - 1 ? 'roof' : ids[(x + y + z) % 3], x: x, y: y, z: z, r: (x * 3 + y) % 4, color: S.colors[(x + y * 2 + z) % S.colors.length] });
    S.reset({ pieces: out, doll: { x: 2, y: 2, z: 0 }, strokes: [] });
  };
})();
