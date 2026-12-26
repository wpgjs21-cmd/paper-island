/* 좌표와 조각 모양. 디자인규격 2·3절의 식 그대로이고 화면(DOM)을 건드리지 않는다. */
(function () {
  'use strict';
  var H = .56, Z = .60, PI = window.PI, I = PI.iso = { H: H, Z: Z };
  PI.on('ready', function () { H = I.H = PI.num('iso-h'); Z = I.Z = PI.num('iso-z'); });

  I.views = {
    iso:   { see: function (n) { return n[0] + n[1] + n[2] * H / Z > .001; }, p: function (x, y, z) { return [(x - y) / 2, (x + y) / 2 * H - z * Z]; }, key: function (x, y, z) { return (x + y) * 100 + z; }, up: function () { return Z; } },
    top:   { see: function (n) { return n[2] > .001; }, p: function (x, y) { return [x, y]; }, key: function (x, y, z) { return z; }, up: function () { return 0; } },
    front: { see: function (n) { return n[1] > .001; }, p: function (x, y, z) { return [x, -z]; }, key: function (x, y, z) { return y * 100 + z; }, up: function () { return 1; } },
    side:  { see: function (n) { return n[0] > .001; }, p: function (x, y, z) { return [-y, -z]; }, key: function (x, y, z) { return x * 100 + z; }, up: function () { return 1; } }
  };

  /** 구석(tl·bl·br의 [폭, 높이])을 피해 들어가는 가장 큰 정사각형 → [왼쪽, 위, 한 변]. max = 한 변의 상한.
      좌우는 늘 같게 비워 판이 가운데 오고, 판 종이의 가장자리(칸 밖 .22칸)가 잘리지 않게 둘레를 남긴다.
      구석마다 옆으로 비키거나 위아래로 비키는 두 길이 있어 여덟 가지를 다 견준다 */
  function square(w, h, k, max) {
    var best = null, gap = 4, rim = 32;
    for (var i = 0; i < 8; i++) {
      var a = [rim, rim, rim, rim];      // 왼, 위, 오른, 아래에 비울 폭
      [['tl', 0, 1], ['bl', 0, 3], ['br', 2, 3]].forEach(function (q, n) { var c = k[q[0]], s = i >> n & 1; a[q[1 + s]] = Math.max(a[q[1 + s]], c[s] + gap); });
      a[0] = a[2] = Math.max(a[0], a[2]);
      var e = Math.min(max, w - a[0] - a[2], h - a[1] - a[3]);
      if (!best || e > best[2] + .5) best = [(w - e) / 2, Math.max(a[1], Math.min(h - a[3] - e, (h - e) / 2)), e];
    }
    return best;
  }
  /** 놀이판 크기로 칸 폭 W와 원점을 정한다. 위에서 보기는 네모라 구석 단추·카드에 닿으므로 비켜 놓는다 */
  I.layout = function (w, h, view, corner, edge) {
    if (edge === undefined) edge = 24;
    var span = { iso: [6.5, 6 * H + 3 * Z + .35], top: [6.7, 6.7], front: [6.7, 3.7], side: [6.7, 3.7] }[view];
    var W = Math.max(20, Math.min((w - edge) / span[0], (h - edge) / span[1]));
    var sq = view === 'top' && corner ? square(w, h, corner, 6 * W) : null;
    if (sq) W = Math.max(20, sq[2] / 6);
    var o = {
      iso: [w / 2, (h - span[1] * W) / 2 + (3 * Z + .12) * W],
      top: sq ? [sq[0], sq[1]] : [w / 2 - 3 * W, h / 2 - 3 * W],
      front: [w / 2 - 3 * W, h / 2 + 1.6 * W],
      side: [w / 2 + 3 * W, h / 2 + 1.6 * W]
    }[view];
    var v = I.views[view];
    return {
      W: W, o: o, w: w, h: h, view: view, v: v,
      at: function (x, y, z) { var q = v.p(x, y, z || 0); return [o[0] + q[0] * W, o[1] + q[1] * W]; },
      cell: function (x, y, z, e) {
        e = e || 0;
        return [this.at(x + e, y + e, z), this.at(x + 1 - e, y + e, z), this.at(x + 1 - e, y + 1 - e, z), this.at(x + e, y + 1 - e, z)];
      },
      /** 화면 점 → 높이 z인 평면 위의 칸 좌표 (비스듬히·위에서 보기) */
      inv: function (px, py, z) {
        var X = (px - o[0]) / W, Y = (py - o[1]) / W;
        if (view === 'top') return [X, Y];
        var d = 2 * X, s = 2 * (Y + (z || 0) * Z) / H;
        return [(s + d) / 2, (s - d) / 2];
      }
    };
  };

  /* ---------- 돌리기 ---------- */
  function turn(v, r) { var x = v[0], y = v[1], t; while (r--) { t = x; x = 1 - y; y = t; } return [x, y, v[2]]; }
  function turnN(v, r) { var x = v[0], y = v[1], t; while (r--) { t = x; x = -y; y = t; } return [x, y, v[2]]; }
  function order(list) {
    function k(f) { var a = 0, b = 0; f.poly.forEach(function (v) { a += v[0] + v[1]; b += v[2]; }); return (a + b * .001) / f.poly.length; }
    return list.map(function (f) { f.k = k(f); return f; })
      .sort(function (a, b) { return (a.decal ? 1 : 0) - (b.decal ? 1 : 0) || a.k - b.k; });
  }
  /** 면 위의 그림 좌표축: 첫 꼭짓점에서 옆(u)·위(v)로 한 칸. 돌리기 전 값이라 조각과 함께 돈다 */
  function axes(f) {
    var n = f.normal, flat = Math.abs(n[2]) > .99, l = Math.hypot(n[0], n[1]) || 1;
    var u = flat ? [1, 0, 0] : [-n[1] / l, n[0] / l, 0], v = flat ? [0, 1, 0] : [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    var o = f.poly[0], len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [o, [o[0] + u[0], o[1] + u[1], o[2] + u[2]], [o[0] + v[0] / len, o[1] + v[1] / len, o[2] + v[2] / len]];
  }
  var faceCache = {};
  /** r번 돌린 조각의 면. raw는 돌리기 전 꼭짓점(삐뚤기 값을 고정하려고) */
  I.faces = function (piece, r, angle) {
    var key = piece.id + r;
    if (!angle && faceCache[key]) return faceCache[key];
    var c = Math.cos(angle || 0), s = Math.sin(angle || 0);
    function tv(v) { v = turn(v, r); if (!angle) return v; var x = v[0] - .5, y = v[1] - .5; return [.5 + x * c - y * s, .5 + x * s + y * c, v[2]]; }
    function tn(v) { v = turnN(v, r); return angle ? [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]] : v; }
    var out = order(piece.faces.map(function (f) {
      return { id: f.id, group: f.group, color: f.color, decal: !!f.decal, normal: tn(f.normal), uv: axes(f).map(tv), poly: f.poly.map(tv), holes: f.holes.map(function (h) { return h.map(tv); }) };
    }));
    if (!angle) faceCache[key] = out;
    return out;
  };
  I.tone = function (n) { return n[0] > .01 ? 'dark' : n[0] < -.01 || n[1] < -.01 ? 'light' : n[2] > .01 ? 'top' : 'light'; };
  I.seed = function (b) { return (b.x * 7 + b.y * 13 + b.z * 5) % 4; };
  /** 꼭짓점마다 고정된 어긋남(-1~1). 빗방울 자리에도 쓴다 */
  I.wob = function (seed, v) {
    function h(k) { var s = Math.sin(seed * 37.7 + v[0] * 12.99 + v[1] * 78.23 + v[2] * 39.43 + k * 17.1) * 43758.5453; return (s - Math.floor(s) - .5) * 2; }
    return [h(1), h(2)];
  };
  /** 모서리가 둥근 닫힌 선. 얇은 면에서는 둥글기를 변 길이에 맞춰 줄인다(안 그러면 끝이 뾰족하게 튀어나온다) */
  I.ring = function (c, pts, r) {
    var n = pts.length, i, e;
    function m(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    e = m(pts[n - 1], pts[0]); c.moveTo(e[0], e[1]);
    for (i = 0; i < n; i++) { e = m(pts[i], pts[(i + 1) % n]); c.arcTo(pts[i][0], pts[i][1], e[0], e[1], Math.min(r, fit(pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]))); c.lineTo(e[0], e[1]); }
    c.closePath();
  };
  /** 두 변의 절반 안에 들어가는 가장 큰 둥글기 */
  function fit(a, p, b) {
    var ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    var k = (ax * bx + ay * by) / (la * lb || 1);
    return Math.min(la, lb) / 2 * Math.sqrt((1 - k) / Math.max(1e-6, 1 + k));
  }
  I.path = function (list, r) { var p = new Path2D(); list.forEach(function (a) { I.ring(p, a, r); }); return p; };
  I.inPoly = function (x, y, a) {
    var k = false;
    for (var i = 0, j = a.length - 1; i < a.length; j = i++)
      if ((a[i][1] > y) !== (a[j][1] > y) && x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) k = !k;
    return k;
  };
  /** 지붕·바닥판의 윗면 높이(칸 안의 u,v 자리에서). 빗방울이 멈추는 곳 */
  I.topAt = function (b, u, v) {
    if (b.id === 'roof') { var t = b.r % 2 ? u : v; return .65 * (1 - Math.abs(2 * t - 1)); }
    if (b.id === 'plate') return .12;
    if (b.id === 'bridge') return .03 + .27 * Math.sin(Math.PI * (b.r % 2 ? u : v));
    if (b.id === 'dome') return .5 * Math.sqrt(Math.max(0, 1 - 4 * ((u - .5) * (u - .5) + (v - .5) * (v - .5)) / 1.3));
    if (b.id === 'stairs') { var q = [v, 1 - u, 1 - v, u][b.r % 4]; return q > .667 ? .333 : q > .333 ? .667 : 1; }
    return 0;
  };
})();
