/* 도장 (14번 문서 4-1). 선과 똑같이 바닥과 조각 면에 붙는다: {stamp, pts: [u, v], color, w, on, face, g}.
   톡 누르면 하나, 끌면 반 칸마다 하나씩이고 되돌리기는 한 번에 된다. 별과 하트는 없다(상으로 읽힌다). */
(function () {
  'use strict';
  var PI = window.PI, S = PI.scene, R = PI.render, C = PI.css, cfg = PI.config, UNIT = cfg.inkUnit;
  function petals() { var d = '', i, a, x, y; for (i = 0; i < 5; i++) { a = i * Math.PI * 2 / 5 - Math.PI / 2; x = Math.cos(a) * 28; y = Math.sin(a) * 28; d += 'M' + (x - 17).toFixed(1) + ' ' + y.toFixed(1) + 'a17 17 0 1 0 34 0a17 17 0 1 0-34 0Z'; } return d + 'M-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0Z'; }
  /* 100×100, 가운데가 0. 위쪽이 도장의 위 */
  var SHAPE = {
    flower: petals(),
    leaf: 'M0-48C34-26 36 12 5 28L5 47-5 47-5 28C-36 12-34-26 0-48Z',
    foot: 'M-22-46C-8-46-6-26-10-8L-32-8C-38-26-36-46-22-46ZM-32-1-10-1C-9 14-15 19-21 19S-33 14-32-1ZM21-20C35-20 38 0 32 18L10 18C6 0 7-20 21-20ZM10 25 32 25C33 40 27 45 21 45S9 40 10 25Z',
    dot: 'M-34 0a34 34 0 1 0 68 0a34 34 0 1 0-68 0Z',
    fish: 'M-46 0C-30-32 8-32 24-7L46-26 46 26 24 7C8 32-30 32-46 0ZM-28-5a5 5 0 1 0 10 0a5 5 0 1 0-10 0Z',
    bird: 'M-48-10L-31-17C-28-36-4-38 2-20L10-10C22-10 34-18 48-34 46-6 34 24 6 28L6 44-2 44-2 29C-24 26-34 10-32-6ZM-22-20a4 4 0 1 0 8 0a4 4 0 1 0-8 0Z',
    mushroom: 'M-46 0C-44-50 44-50 46 0ZM-14 6L14 6C12 20 14 32 18 42L-18 42C-14 32-12 20-14 6ZM-24-18a7 7 0 1 0 14 0a7 7 0 1 0-14 0ZM8-22a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z'
  }, KINDS = ['flower', 'leaf', 'foot', 'dot'], MORE = ['fish', 'bird', 'mushroom'], NAME = { fish: '물고기', bird: '새', mushroom: '버섯', flower: '꽃', leaf: '나뭇잎', foot: '발자국', dot: '동그라미' }, paths = {};
  var M = PI.stamp = { kind: 'flower', kinds: KINDS }, cur = null;
  M.next = function () { var l = PI.gift.has('stamps2') ? KINDS.concat(MORE) : KINDS; M.kind = l[(l.indexOf(M.kind) + 1) % l.length]; };
  M.path = shape;
  M.icon = function (color) { return '<svg viewBox="-56 -56 112 112" aria-hidden="true"><path fill="var(--c-' + color + '-light)" stroke="var(--edge)" stroke-width="9" stroke-linejoin="round" paint-order="stroke" d="' + SHAPE[M.kind] + '"/></svg>'; };
  M.label = function () { return '도장 찍기. 지금은 ' + NAME[M.kind]; };
  function shape(kind) { return paths[kind] = paths[kind] || new Path2D(SHAPE[kind] || SHAPE.dot); }

  /** 도장 하나. c에는 그 면의 좌표가 걸려 있다(draw.js의 lay). 바닥에서는 판 뒤쪽이, 벽에서는 위가 도장의 위다 */
  M.draw = function (c, s, tone) {
    c.save(); c.translate(s.pts[0], s.pts[1]);
    if (s.on === 'floor' || /^(top|tread|floor)/.test(s.face || '')) c.rotate(-Math.PI / 4); else c.scale(1, -1);
    c.scale(s.w / 100, s.w / 100); c.fillStyle = C('c-' + s.color + '-' + (tone || 'light')); c.fill(shape(s.stamp), MORE.indexOf(s.stamp) >= 0 ? 'evenodd' : 'nonzero'); c.restore();
  };
  function put(x, y) {
    var f = R.surface(x, y); if (!f.on) return;                       // 앞·옆 보기의 빈 곳과 판 밖에는 찍히지 않는다
    var p = PI.draw.toFace(f.m, x, y);
    if (cur.last && cur.last.key === f.key && Math.hypot(p[0] - cur.last.p[0], p[1] - cur.last.p[1]) < cfg.stampGap * UNIT) return;
    var s = { stamp: M.kind, pts: p, color: PI.ui.penColor(), w: cfg.stampSize * UNIT, on: f.on, g: cur.g }; if (f.face) s.face = f.face;
    cur.last = { key: f.key, p: p }; cur.n++; S.strokes = S.strokes.concat(s); R.rebuild();
  }
  M.begin = function (x, y) { cur = { before: S.snapshot(), g: Date.now(), n: 0, last: null, p: [x, y] }; put(x, y); };
  M.move = function (x, y) {
    if (!cur) return; var a = cur.p, n = Math.max(1, Math.ceil(Math.hypot(x - a[0], y - a[1]) / 8));
    for (var i = 1; i <= n; i++) put(a[0] + (x - a[0]) * i / n, a[1] + (y - a[1]) * i / n);
    cur.p = [x, y];
  };
  M.end = function (keep) {
    var q = cur; cur = null; if (!q || !q.n) return;
    if (keep) S.commit(q.before, { stroke: true }); else { S.restore(q.before); R.rebuild(); PI.draw.redraw(); }
  };
})();
