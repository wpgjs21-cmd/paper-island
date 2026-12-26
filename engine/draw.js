/* 선 긋기. 손가락 아래에 보이는 면에 붙는다: 조각 면이면 그 조각에, 바닥이면 바닥에.
   좌표는 그 면의 첫 꼭짓점에서 잰 값이고 한 칸이 150이라, 화면 크기가 바뀌거나 조각을 돌려도 제자리에 있다.
   앞·옆 보기의 빈 곳에 그은 선과 0차에 저장된 선은 예전처럼 그 보기에서만 보이는 겹친 한 층(#ink)이다. */
(function () {
  'use strict';
  var PI = window.PI, S = PI.scene, R = PI.render, A = PI.art, C = PI.css, cfg = PI.config, U = cfg.inkUnit;
  var K = PI.draw = {}, cv, ctx, dpr = 1, cur = null;      // cur: {color, parts:[선], raw:[화면 점], at:지금 면}

  K.init = function (canvas) { cv = canvas; ctx = cv.getContext('2d'); };
  K.resize = function () { dpr = A.fit(cv)[3]; K.redraw(); };
  /** 선 하나. c에는 그 면의 좌표가 걸려 있다. tone은 같은 색 종이 위에서 묻히지 않게 바꾼 밝기 */
  K.line = function (c, s, tone) {
    if (s.stamp) { PI.stamp.draw(c, s, tone); return; }
    var p = s.pts, n = p.length;
    c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = C('c-' + s.color + '-' + (tone || 'light')); c.lineWidth = s.w;
    c.beginPath();
    if (n <= 2) { c.arc(p[0], p[1], s.w / 2, 0, 7); c.fill(); return; }
    c.moveTo(p[0], p[1]);                          // 점 사이 가운데를 잇는 곡선이라 각지지 않는다
    for (var i = 2; i < n; i += 2) c.quadraticCurveTo(p[i - 2], p[i - 1], (p[i - 2] + p[i]) / 2, (p[i - 1] + p[i + 1]) / 2);
    c.lineTo(p[n - 2], p[n - 1]); c.stroke();
  };
  /** 면의 화면 자리 m = [원점, 옆으로 한 칸, 위로 한 칸] */
  K.lay = function (c, m) { c.transform((m[1][0] - m[0][0]) / U, (m[1][1] - m[0][1]) / U, (m[2][0] - m[0][0]) / U, (m[2][1] - m[0][1]) / U, m[0][0], m[0][1]); };
  function toFace(m, x, y) {
    var a = m[1][0] - m[0][0], b = m[1][1] - m[0][1], c = m[2][0] - m[0][0], d = m[2][1] - m[0][1], k = a * d - b * c, px = x - m[0][0], py = y - m[0][1];
    return [(px * d - py * c) / k * U, (py * a - px * b) / k * U].map(function (v) { return Math.round(v * 10) / 10; });
  }
  function toScreen(m, u, v) { return [0, 1].map(function (i) { return m[0][i] + (m[1][i] - m[0][i]) * u / U + (m[2][i] - m[0][i]) * v / U; }); }
  /** 겹친 층의 선(지금 보기 것만)을 c에 그린다 */
  K.over = function (c) {
    c.save(); K.lay(c, R.viewFace().m);
    S.strokes.forEach(function (s) { if (!s.on && (s.view || 'iso') === R.view) K.line(c, s); });
    c.restore();
  };
  K.redraw = function () {
    if (!cv || !R.L) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); K.over(ctx);
    if (cur) live(2);
  };
  /* 긋는 동안에는 화면 위에 바로 긋고, 손을 떼면 면에 붙인다 */
  function live(from) {
    var p = cur.raw, i = Math.max(2, from), n = p.length;
    ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = C('c-' + cur.color + '-light'); ctx.lineWidth = cfg.inkWidth * R.L.W / U;
    ctx.beginPath();
    if (n <= 2) { ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, 7); ctx.fill(); return; }
    ctx.moveTo(p[i - 2], p[i - 1]); for (; i < n; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke();
  }
  function part(f, x, y) {
    var s = { pts: toFace(f.m, x, y), color: cur.color, w: cfg.inkWidth };
    if (f.on) { s.on = f.on; if (f.face) s.face = f.face; } else s.view = R.view;
    cur.parts.push(s); cur.at = f;
  }
  function push(x, y) { var p = cur.parts[cur.parts.length - 1].pts, q = toFace(cur.at.m, x, y); if (Math.abs(q[0] - p[p.length - 2]) + Math.abs(q[1] - p[p.length - 1]) >= 1.5) p.push(q[0], q[1]); }
  K.toFace = toFace;
  K.begin = function (x, y, color) { cur = { color: color, parts: [], raw: [x, y], at: null }; part(R.surface(x, y), x, y); live(2); };
  K.move = function (x, y) {
    if (!cur) return;
    var n = cur.raw.length, x0 = cur.raw[n - 2], y0 = cur.raw[n - 1], far = Math.hypot(x - x0, y - y0), steps = Math.max(1, Math.ceil(far / 6));
    if (far < 1.2) return;
    for (var i = 1; i <= steps; i++) {
      var px = x0 + (x - x0) * i / steps, py = y0 + (y - y0) * i / steps, f = R.surface(px, py);
      if (f.key !== cur.at.key) {                  // 다른 면으로 넘어감: 두 면 모두 경계 너머까지 그어 두면 면 모양대로 잘려 이어진다
        push(px, py); part(f, x0 + (x - x0) * (i - 1) / steps, y0 + (y - y0) * (i - 1) / steps);
      }
      if (i === steps || f.key !== cur.last) push(px, py);
      cur.last = f.key;
    }
    cur.raw.push(x, y); live(n);
  };
  K.end = function (keep) {
    var s = cur; cur = null;
    if (s && keep) {                                // 여러 면에 걸친 한 획은 같은 묶음 번호를 달아 함께 지운다
      if (s.parts.length > 1) { var g = Date.now(); s.parts.forEach(function (q) { q.g = g; }); }
      S.strokes = S.strokes.concat(s.parts);
    }
    K.redraw();
    return !!(s && keep);
  };
  /** 손가락 아래의 선 하나를 지운다. 다른 조각에 가려진 선은 지우지 않는다 */
  K.eraseAt = function (x, y) {
    for (var i = S.strokes.length - 1; i >= 0; i--) {
      var s = S.strokes[i], f = R.faceOf(s);
      if (!f) continue;
      var p = s.pts, lim = cfg.eraseHit + s.w / 2 * R.L.W / U, a = null, best = lim, hit = null;
      for (var j = 0; j < p.length; j += 2) {
        var b = toScreen(f.m, p[j], p[j + 1]); a = a || b;
        var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
        var q = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(x - q[0], y - q[1]);
        if (d <= best && (!s.on || R.surface(q[0], q[1]).key === f.key)) { best = d; hit = q; }
        a = b;
      }
      if (hit) { S.strokes = S.strokes.filter(function (o) { return o !== s && !(s.g && o.g === s.g); }); R.rebuild(); K.redraw(); return true; }
    }
    return false;
  };
})();
