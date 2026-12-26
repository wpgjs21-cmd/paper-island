/* 해가 만드는 그림자와 색 빛의 계산 (14번 문서 3-4, 4-2). 그림(render)과 판정(cards)이 모두 여기 하나만 본다.
   좌표는 판의 칸 좌표이고 화면(DOM)을 건드리지 않는다. 빛은 칸 방향으로만 가므로 같은 줄끼리만 영향을 준다. */
(function () {
  'use strict';
  var PI = window.PI, I = PI.iso, S = PI.scene, H = PI.shade = { extra: null, BODY: null };      // extra: 판에 없는데 빛만 내는 조각(6회의 시범)
  var EPS = 1e-6, TREAD = [[.667, 1, .333], [.333, .667, .667], [0, .333, 1]];        // 계단: y0, y1, 높이 (돌리기 전)
  var BODY = { doll: [[-.13, 0], [.13, 0], [.08, .34], [.18, .4], [.17, .6], [.1, .73], [0, .76], [-.1, .73], [-.17, .6], [-.18, .4], [-.08, .34]], snail: [[-.2, 0], [.2, 0], [.2, .12], [.11, .3], [0, .35], [-.11, .3], [-.2, .12]] };

  H.BODY = BODY;
  /** 해의 자리 → 빛이 가는 방향과 높이 1의 그림자 길이 */
  H.light = function (key) { key = key || S.sun || 'lh'; return { d: key.charAt(0) === 'l' ? [1, 0] : [0, 1], L: key.charAt(1) === 'h' ? 1 : 2 }; };

  /* ---------- 빛을 막는 몸: 볼록한 덩어리의 꼭짓점들 ---------- */
  function boxOf(b, x0, y0, x1, y1, h) { var o = []; [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(function (q) { o.push([b.x + q[0], b.y + q[1], b.z], [b.x + q[0], b.y + q[1], b.z + h]); }); return o; }
  function turned(x0, y0, x1, y1, r) { var a = [x0, y0], c = [x1, y1], t; while (r-- > 0) { t = a[0]; a = [1 - a[1], t]; t = c[0]; c = [1 - c[1], t]; } return [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])]; }
  H.solids = function (b) {
    if (b.id === 'plate') return [boxOf(b, 0, 0, 1, 1, .12)];
    if (b.id === 'stairs') return TREAD.map(function (t) { var q = turned(0, t[0], 1, t[1], b.r); return boxOf(b, q[0], q[1], q[2], q[3], t[2]); });
    if (b.id === 'bridge') return [boxOf(b, 0, 0, 1, 1, .3)];
    if (b.id === 'dome') return [boxOf(b, 0, 0, 1, 1, .5)];
    if (b.id === 'tree') return [boxOf(b, .1, .1, .9, .9, 1)];
    if (S.def(b).thin) return [];                    // 깃발·가로등: 가는 그림자만 그리고 그늘로 치지 않는다
    if (b.id !== 'roof') return [boxOf(b, 0, 0, 1, 1, 1)];
    var v = [], had = {};
    I.faces(S.def(b), b.r).forEach(function (f) { f.poly.forEach(function (p) { var k = p.join(); if (!had[k]) { had[k] = 1; v.push([b.x + p[0], b.y + p[1], b.z + p[2]]); } }); });
    return [v];
  };
  /** 둘러싼 볼록한 모양. 도는 방향이 늘 같아 여러 개를 한 길로 칠해도 이음매가 없다 */
  function hull(p) {
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function half(l) { var o = []; l.forEach(function (q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= EPS) o.pop(); o.push(q); }); o.pop(); return o; }
    return half(p).concat(half(p.slice().reverse()));
  }
  /** 덩어리 하나가 높이 k인 평면에 만드는 그림자. k 위로 올라온 데가 없으면 null.
      k가 덩어리 가운데를 지나면 그 높이에서 자른 모양부터 센다(경사진 지붕이 제 밑면만큼 넓게 나오지 않게) */
  function cast(v, k, d, L) {
    var up = v.filter(function (q) { return q[2] > k + EPS; }), low = v.filter(function (q) { return q[2] <= k + EPS; }), out;
    if (!up.length) return null;
    out = up.map(function (q) { var s = (q[2] - k) * L; return [q[0] + d[0] * s, q[1] + d[1] * s]; });
    low.forEach(function (a) { up.forEach(function (b) { var t = (k - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }); });
    /* 평면보다 위에 떠 있는 덩어리는 low가 없다. 밑면도 up에 들어 있어 그대로 맞다 */
    return hull(out);
  }

  /** 높이 k인 평면의 그림자 → {black: [{b, poly}], lights: [{b, color, poly}]}. grow = 자라는 중의 길이(0~1), skip = 세지 않을 조각 */
  H.plane = function (k, grow, skip) {
    var o = H.light(), L = o.L * (grow === undefined ? 1 : grow), out = { black: [], lights: [] };
    (H.extra ? S.pieces.concat(H.extra) : S.pieces).forEach(function (b) {
      if (b.uid === skip) return;
      H.solids(b).forEach(function (v) { var p = cast(v, k, o.d, L); if (p) { if (S.def(b).glass) out.lights.push({ b: b, color: b.color, poly: p }); else out.black.push({ b: b, poly: p }); } });
    });
    return out;
  };
  function inside(x, y, l) { return l.filter(function (q) { return I.inPoly(x, y, q.poly); }); }
  /** 한 점이 무엇 안에 있나 → {black: 그늘을 만든 조각들, colors: 색 빛들(그늘이면 비어 있다)} */
  H.point = function (x, y, k, skip) { var p = H.plane(k, 1, skip), b = inside(x, y, p.black); return { black: b.map(function (q) { return q.b; }), colors: b.length ? [] : inside(x, y, p.lights).map(function (q) { return q.color; }) }; };
  /** 판에 선 것(인형·달팽이)의 발밑: 선 칸의 가운데 점, 선 높이의 평면 */
  H.under = function (p) { return H.point(p.x + .5, p.y + .5, S.standHeight(p)); };
  H.shaded = function (who) { return !!S[who] && H.under(S[who]).black.length > 0; };
  H.tinted = function (who) { return !!S[who] && H.under(S[who]).colors.length > 0; };

  /** 가장 긴 그림자 → {len, x, y}: 기둥마다 min(꼭대기 높이 × L, 그 뒤로 판 끝까지 남은 칸). x,y는 그림자 끝(칸 좌표) */
  H.longest = function () {
    var o = H.light(), top = {}, best = { len: 0, x: 3, y: 3 };
    S.pieces.forEach(function (b) { if (S.def(b).glass || S.def(b).thin) return; var k = b.x + ',' + b.y; top[k] = Math.max(top[k] || 0, b.z + (b.id === 'roof' ? .65 : b.id === 'plate' ? .12 : b.id === 'bridge' ? .3 : b.id === 'dome' ? .5 : 1)); });
    Object.keys(top).forEach(function (k) {
      var c = k.split(',').map(Number), n = Math.min(top[k] * o.L, 5 - (o.d[0] ? c[0] : c[1]));
      if (n > best.len) best = { len: n, x: c[0] + (o.d[0] ? 1 + n : .5), y: c[1] + (o.d[1] ? 1 + n : .5) };
    });
    return best;
  };

  /* ---------- 조각의 위를 보는 면 ---------- */
  var memo = new Map(), memoKey = null;
  H.clear = function () { memo.clear(); };
  /** 조각 b의 면마다 무엇이 지나 → {sig, faces: {면 이름: {all, black, lights}}} / null. 상자 바닥과 바닥판 윗면은 모양대로(그 칸 기준 좌표),
      지붕 경사면과 계단 디딤판은 면 가운데 한 점으로 통째로 정한다 */
  H.of = function (b) {
    if (memoKey !== S.sun) { memo.clear(); memoKey = S.sun; }
    if (memo.has(b.uid)) return memo.get(b.uid);
    var id = b.id, out = null, faces = {}, sig = '';
    if (id === 'box' || id === 'plate') {
      var p = H.plane(b.z + (id === 'plate' ? .12 : 0), 1), f = { black: near(p.black), lights: near(p.lights) };
      if (f.black.length || f.lights.length) { faces[id === 'box' ? 'floor' : 'top'] = f; sig = JSON.stringify(f); }
    } else if (id === 'roof' || id === 'stairs') {
      var t = H.light();
      I.faces(S.def(b), b.r).forEach(function (f) {
        if (f.normal[2] < .1) return;
        var m = [0, 0, 0]; f.poly.forEach(function (v) { for (var i = 0; i < 3; i++) m[i] += v[i] / f.poly.length; });
        /* 지붕은 제 몸을 빼고 보고, 해를 등진 면이면 그늘이다 */
        var away = id === 'roof' && f.normal[0] * t.d[0] + f.normal[1] * t.d[1] - f.normal[2] / t.L >= 0, q = H.point(b.x + m[0], b.y + m[1], b.z + m[2], id === 'roof' ? b.uid : undefined);
        if (away || q.black.length) faces[f.id] = { all: true }; else if (q.colors.length) faces[f.id] = { all: true, colors: q.colors }; else return;
        sig += f.id + (faces[f.id].colors || 1);
      });
    }
    if (sig) out = { sig: sig, faces: faces };
    memo.set(b.uid, out);
    return out;
    function near(l) {
      return l.filter(function (q) { var a = 1e9, c = -1e9, e = 1e9, g = -1e9; q.poly.forEach(function (v) { a = Math.min(a, v[0]); c = Math.max(c, v[0]); e = Math.min(e, v[1]); g = Math.max(g, v[1]); }); return a < b.x + 1 - EPS && c > b.x + EPS && e < b.y + 1 - EPS && g > b.y + EPS; })
        .map(function (q) { return { color: q.color, poly: q.poly.map(function (v) { return [+(v[0] - b.x).toFixed(3), +(v[1] - b.y).toFixed(3)]; }) }; });
    }
  };
  /** 눕힌 몸 모양: 발이 (x,y), 발 높이 h, 평면 k. 그늘로 치지 않는 그림이다 */
  H.lying = function (who, x, y, h, k, grow) {
    var o = H.light(), L = o.L * grow, up = Math.max(0, h - k);
    return BODY[who].map(function (q) { var s = (up + q[1]) * L; return [x + o.d[0] * s + o.d[1] * q[0], y + o.d[1] * s + o.d[0] * q[0]]; });
  };
  /** 가는 것(깃발·가로등)의 그림자 */
  H.thin = function (b, grow) {
    var o = H.light(), L = o.L * grow, a = [b.x + .5, b.y + .5], h = b.z + .85, w = .035, s = [o.d[1] * w, o.d[0] * w];
    function q(k, m) { return [a[0] + o.d[0] * k * L + s[0] * m, a[1] + o.d[1] * k * L + s[1] * m]; }
    return [q(b.z, -1), q(b.z, 1), q(h - .3, 1), q(h - .3, 4), q(h, 4), q(h, -4), q(h - .3, -4), q(h - .3, -1)];
  };
  /** 색 여러 개를 곱한 색 */
  H.mix = function (names) {
    var o = [1, 1, 1];
    names.forEach(function (n) { var v = parseInt(PI.css('c-' + n + '-light').slice(1), 16); [v >> 16 & 255, v >> 8 & 255, v & 255].forEach(function (a, i) { o[i] *= a / 255; }); });
    return 'rgb(' + o.map(function (a) { return Math.round(a * 255); }).join() + ')';
  };

  /* ---------- 칠하기 ---------- */
  var spare = null;
  /** 딴 종이에 그려 한꺼번에 얹는다. box = 화면 자리 [왼, 위, 오른, 아래](CSS px), c의 좌표를 그대로 쓴다 */
  H.layer = function (c, box, draw, alpha, how) {
    var m = c.getTransform(), a = m.a, x = Math.floor(box[0] * a + m.e), y = Math.floor(box[1] * a + m.f), w = Math.ceil((box[2] - box[0]) * a) + 2, h = Math.ceil((box[3] - box[1]) * a) + 2;
    var x1 = Math.min(c.canvas.width, x + w), y1 = Math.min(c.canvas.height, y + h); x = Math.max(0, x); y = Math.max(0, y); w = x1 - x; h = y1 - y; if (w < 1 || h < 1) return;
    spare = spare || document.createElement('canvas'); spare.width = w; spare.height = h;
    var t = spare.getContext('2d'); t.setTransform(a, 0, 0, a, m.e - x, m.f - y); draw(t);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha *= alpha; c.globalCompositeOperation = how || 'source-over'; c.drawImage(spare, x, y); c.restore();
  };
  function pathOf(list, at) { var p = new Path2D(); list.forEach(function (q) { (q.poly || q).forEach(function (v, i) { v = at(v[0], v[1]); p[i ? 'lineTo' : 'moveTo'](v[0], v[1]); }); p.closePath(); }); return p; }
  function boxAll(list, at) { var o = [1e9, 1e9, -1e9, -1e9]; list.forEach(function (q) { (q.poly || q).forEach(function (v) { v = at(v[0], v[1]); o = [Math.min(o[0], v[0]), Math.min(o[1], v[1]), Math.max(o[2], v[0]), Math.max(o[3], v[1])]; }); }); return o; }
  H.boxOf = boxAll;
  /** 평면 하나를 칠한다: 색 빛(겹치면 곱하고, 까만 데는 비운다) → 까만 그림자. at = 칸 좌표를 화면 점으로 */
  H.paint = function (c, p, at) {
    var black = p.black.length ? pathOf(p.black, at) : null;
    if (p.lights.length) H.layer(c, boxAll(p.lights, at), function (t) {
      t.globalCompositeOperation = 'multiply'; p.lights.forEach(function (q) { t.fillStyle = PI.css('c-' + q.color + '-light'); t.fill(pathOf([q], at)); });
      if (black) { t.globalCompositeOperation = 'destination-out'; t.fill(black); }
    }, PI.num('light'));
    if (black) { c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = PI.css('shade'); c.fill(black); c.restore(); }
  };
  /** 눕힌 몸들. 이미 까만 데에는 겹쳐 칠하지 않는다 */
  H.paintBodies = function (c, list, p, at) {
    if (!list.length) return;
    H.layer(c, boxAll(list, at), function (t) { t.fillStyle = PI.css('shade'); list.forEach(function (q) { t.fill(pathOf([q], at)); }); if (p.black.length) { t.globalCompositeOperation = 'destination-out'; t.fill(pathOf(p.black, at)); } }, 1, 'multiply');
  };
  /** 조각의 한 면(A.piece가 부른다). path = 면의 길, at = 그 칸 기준 좌표를 화면 점으로 */
  H.paintFace = function (c, f, path, at) {
    c.save(); c.clip(path, 'evenodd');
    if (!f.all) H.paint(c, f, at);
    else if (f.colors) { c.globalAlpha = PI.num('light'); c.fillStyle = H.mix(f.colors); c.fill(path); }
    else { c.globalCompositeOperation = 'multiply'; c.fillStyle = PI.css('shade'); c.fill(path); }
    c.restore();
  };
})();
