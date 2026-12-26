/* 3~6회의 그림: 카드 12장, 그림자 예상 두 장, 밤의 둥근 종이 다섯 (14번 문서 8절).
   pic.js와 같은 색종이 가위질을 쓴다. 카드에는 답이 되는 모습을 그리지 않고 해도 그리지 않는다. 글자·숫자·별·반짝임 없음. */
(function () {
  'use strict';
  var PI = window.PI, I = PI.iso, A = PI.art, C = PI.css, T = PI.paper, G = PI.pic, H = PI.shade, cfg = PI.config, K = G.kit, ART = K.art, NIGHT = K.rounds;
  var cut = K.cut, poly = K.poly, box = K.box, line = K.line, at = K.at;

  /** 바닥의 칸 좌표 → 그림 자리. o = 원점, W = 칸 폭 */
  function flat(o, W) { return function (x, y) { return [o[0] + (x - y) / 2 * W, o[1] + (x + y) / 2 * I.H * W]; }; }
  function dim(c, pts, r) { c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = C('shade'); c.fill(I.path([pts], r === undefined ? 2 : r)); c.restore(); }
  function many(p, list) { return list.map(function (q) { return p(q[0], q[1]); }); }
  function snail(c, x, y, wide, wet) { A.snail(c, x, y, wide / cfg.snailWide, wet || 0); }
  function ground(c, o, W, n) { var p = flat(o, W); cut(c, poly(many(p, [[0, 0], [n, 0], [n, n], [0, n]]), 6), C('board'), 5); }
  /** 덧칠해 물들이거나 어둡게 한 인형 */
  function tinted(c, x, y, h, color, a, pose) { H.layer(c, [x - h * .6, y - h * 1.1, x + h * .6, y + h * .2], function (t) { G.doll(t, x, y, h, 0, Object.assign({ bare: true }, pose)); t.globalCompositeOperation = 'source-atop'; t.globalAlpha = a; t.fillStyle = color; t.fillRect(x - h, y - h * 1.2, h * 2, h * 1.6); }, 1); }

  Object.assign(ART, {
    card_snail_side: function (c) { K.cloud(c, 27, -12, .92); [40, 110].forEach(function (x) { K.drop(c, x, 72, .7); }); G.doll(c, 46, 144, 66); snail(c, 107, 143, 58); },
    card_two_floor: function (c) {
      line(c, [[32, 92], [32, 124]], C('c-kraft-top'), 5); line(c, [[118, 92], [118, 124]], C('c-kraft-top'), 5); line(c, [[75, 118], [75, 146]], C('c-kraft-top'), 5);
      K.isoPiece(c, 'plate', 'green', 75, 73, 98); G.doll(c, 75, 93, 74, 0, { bare: true });
    },
    card_one_color: function (c) { K.isoPiece(c, 'box', 'green', 42, 48, 60); K.isoPiece(c, 'roof', 'green', 104, 42, 60); K.isoPiece(c, 'window', 'green', 76, 106, 60); },
    card_shadow_long: function (c) { var p = flat([34, 48], 46); dim(c, many(p, [[0, 0], [4, 0], [4, 1], [0, 1]])); K.isoPiece(c, 'box', 'yellow', 34, 48, 46); },
    card_shadow_touch: function (c) {
      var p = flat([42, 60], 54); dim(c, many(p, [[0, 0], [1.6, 0], [2.2, .5], [1.6, 1], [0, 1]]));
      K.isoPiece(c, 'box', 'blue', 42, 60, 54); K.isoPiece(c, 'roof', 'red', 42, 60 - 54 * I.Z, 54, 1); G.doll(c, 124, 145, 52, 0, { bare: true });
    },
    card_shadow_draw: function (c) {
      dim(c, [[36, 66], [98, 60], [112, 110], [30, 118]], 14); c.lineJoin = 'round';
      line(c, [[42, 66], [44, 36], [62, 62]], C('c-pink-light'), 7); line(c, [[72, 61], [90, 34], [96, 60]], C('c-pink-light'), 7);
      c.strokeStyle = C('c-pink-light'); c.lineWidth = 7; c.beginPath(); c.moveTo(110, 100); c.bezierCurveTo(132, 104, 138, 84, 124, 78); c.stroke();
      K.pencil(c, 121, 80, .6, 20);
    },
    card_shadow_short: function (c) {
      var p = flat([62, 74], 62); dim(c, many(p, [[0, 0], [1.36, 0], [1.36, 1], [0, 1]]));
      K.isoPiece(c, 'box', 'pink', 62, 74, 62); K.isoPiece(c, 'roof', 'purple', 62, 74 - 62 * I.Z, 62, 1);
    },
    card_shade_both: function (c) { ground(c, [75, 32], 138, 1); dim(c, many(flat([75, 32], 138), [[.06, .06], [.94, .06], [.94, .94], [.06, .94]]), 4); tinted(c, 54, 96, 76, C('shade-doll'), .6, { rest: true }); H.layer(c, [60, 30, 145, 110], function (t) { snail(t, 101, 90, 46); t.globalCompositeOperation = 'source-atop'; t.globalAlpha = .6; t.fillStyle = C('shade-doll'); t.fillRect(50, 20, 100, 100); }, 1); },
    card_stamp_path: function (c) {
      ground(c, [75, 24], 142, 1); [['flower', 46, 66, 'red'], ['leaf', 78, 90, 'green'], ['flower', 108, 60, 'blue']].forEach(function (q) { at(c, q[1], q[2], 1, 0, function () { PI.stamp.draw(c, { stamp: q[0], pts: [0, 0], color: q[3], w: 34, on: 'floor' }); }); });
    },
    card_color_doll: function (c) { ground(c, [75, 40], 138, 1); c.save(); c.globalAlpha = PI.num('light'); c.fillStyle = C('c-yellow-light'); c.fill(I.path([many(flat([75, 40], 138), [[.1, .1], [.9, .1], [.9, .9], [.1, .9]])], 4)); c.restore(); tinted(c, 75, 92, 84, C('c-yellow-light'), .5); },
    card_shadow_animal: function (c) { ground(c, [75, 30], 144, 1.1); dim(c, [[47, 98], [42, 72], [49, 50], [61, 64], [88, 64], [101, 50], [107, 74], [101, 98]], 6); },
    card_garden: function (c) {
      ground(c, [75, 40], 146, 1); K.isoPiece(c, 'box', 'yellow', 66, 54, 40); K.isoPiece(c, 'roof', 'red', 66, 54 - 40 * I.Z, 40); K.pencil(c, 104, 94, .78, 40);
    }
  });
  G.keys = Object.keys(ART);

  /** 그림자 예상: 인형과 왼쪽 아래(left) 또는 오른쪽 아래로 뻗은 그림자. 두 장은 길이가 같고 서로 뒤집은 모양이다 */
  G.shadeCard = function (cv, left) {
    G.on(cv, 124, 136, function (c) {
      var s = left ? -1 : 1, x = 62, y = 84, W = 66;
      dim(c, H.BODY.doll.map(function (q) { var n = q[1] * 1.9; return [x + s * n * W / 2 - s * q[0] * W / 2, y + n * W / 2 * I.H + q[0] * W / 2 * I.H]; }), 3);
      G.doll(c, x, y, 74, 0, { bare: true });
    });
  };

  /* ---------- 밤의 둥근 종이(지름 280, 바탕은 옅은 밤색) ---------- */
  function sea(c) { T.fill(c, box(0, 206, 280, 90, 0), C('night-sea')); }
  function big(c, x, y, s, color, rim) { var p = new Path2D('M26 80C2 80 2 50 25 48 27 22 66 14 76 40c28-5 34 40 7 40-9 6-18 5-24 0-8 5-20 6-33 0z'); at(c, x, y, s, 0, function () { if (rim) { c.lineJoin = 'round'; c.strokeStyle = rim; c.lineWidth = 15; c.stroke(p); } cut(c, p, color, rim ? 0 : 4); }); }
  function disc(c, x, y, r, color, e) { var p = new Path2D(); p.arc(x, y, r, 0, 7); cut(c, p, color, e); }
  NIGHT.snail = function (c) {
    sea(c);
    [[118, 150, 104, 104], [150, 150, 168, 102]].forEach(function (h) { line(c, [[h[0], h[1] + 40], [h[2], h[3]]], C('edge'), 19); line(c, [[h[0], h[1] + 40], [h[2], h[3]]], C('snail-body'), 11); disc(c, h[2], h[3], 9, C('snail-body'), 5); });
    [[26, 250, -26, 118], [66, 252, 8, 142], [104, 254, -14, 116], [140, 254, 12, 124], [178, 254, -8, 138], [214, 252, 18, 116], [246, 246, 26, 104]].forEach(function (g, i) {
      var p = new Path2D(); p.moveTo(g[0] - 21, g[1]); p.quadraticCurveTo(g[0] - 12 + g[2] * .2, g[1] - g[3] * .6, g[0] + g[2], g[1] - g[3]); p.quadraticCurveTo(g[0] + 20 + g[2] * .4, g[1] - g[3] * .5, g[0] + 21, g[1]); p.closePath(); cut(c, p, C(i % 2 ? 'c-green-light' : 'c-green-dark'), 5);
    });
  };
  NIGHT.sun = function (c) { sea(c); big(c, 36, 28, 1.95, C('c-blue-dark'), C('glow')); };
  NIGHT.hide = function (c) { sea(c); at(c, 176, 78, 1.25, 0, function () { for (var i = 0; i < 8; i++) at(c, 0, 0, 1, i * 45 + 4, function () { cut(c, poly([[-10, -33], [0, -50], [10, -33]], 2), C('sun-ray'), 4); }); disc(c, 0, 0, 29, C('sun'), 5); }); big(c, 124, 48, 1.28, C('cloud-white')); G.doll(c, 88, 226, 118, 0, { bare: true }); };
  NIGHT.color = function (c) {
    disc(c, 140, 140, 74, C('card'), 7); var p = new Path2D(); p.arc(140, 140, 74, -.62, .62); p.quadraticCurveTo(178, 140, 140 + 74 * Math.cos(.62), 140 - 74 * Math.sin(.62)); p.closePath(); T.fill(c, p, C('c-red-light'));
  };
  NIGHT.real = function (c) {
    T.fill(c, box(0, 128, 280, 170, 0), C('c-green-dark'));
    dim(c, [[92, 150], [104, 146], [176, 196], [204, 196], [226, 216], [216, 238], [184, 240], [164, 222], [164, 206]], 9);
    cut(c, poly([[90, 154], [93, 96], [105, 96], [108, 154]], 3), C('c-kraft-dark'), 5);
    [[74, 84, 30], [122, 82, 31], [98, 54, 35]].forEach(function (q) { disc(c, q[0], q[1], q[2], C('c-green-light'), 6); }); [[74, 84, 29], [122, 82, 30], [98, 60, 36]].forEach(function (q) { disc(c, q[0], q[1], q[2], C('c-green-light'), 0); });
  };
})();
