/* 이야기 그림: 종이배, 물결, 카드 그림, 달, 등불, 밤의 둥근 그림. 모두 코드로 그린 색종이다(12번 문서 7절).
   글자·숫자·별·체크를 그리지 않는다. 카드에는 답이 되는 완성된 집을 그리지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, I = PI.iso, A = PI.art, C = PI.css, T = PI.paper, cfg = PI.config, G = PI.pic = {};

  /* ---------- 오려 붙이기 ---------- */
  /** 종이 한 조각: 그늘선, 크림색 테두리, 색, 결. e = 테두리 굵기(0이면 없음) */
  function cut(c, path, color, e, rule) {
    c.lineJoin = c.lineCap = 'round';
    if (e) { c.strokeStyle = C('edge-under'); c.lineWidth = e * 1.55; c.stroke(path); c.strokeStyle = C('edge'); c.lineWidth = e; c.stroke(path); }
    T.fill(c, path, color, rule);
  }
  function poly(pts, r) { return I.path([pts], r === undefined ? 3 : r); }
  function box(x, y, w, h, r) { return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r); }
  function line(c, pts, color, w) { c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); c.stroke(); }
  function at(c, x, y, s, deg, fn) { c.save(); c.translate(x, y); c.rotate((deg || 0) * Math.PI / 180); c.scale(s, s); fn(); c.restore(); }
  /** 키가 h인 인형. 발이 (x,y) */
  G.doll = function (c, x, y, h, wet, pose) { A.doll(c, x, y, h / I.Z / cfg.dollTall, wet || 0, false, pose); };

  function cloud(c, x, y, s) {
    var p = new Path2D('M26 80C2 80 2 50 25 48 27 22 66 14 76 40c28-5 34 40 7 40-9 6-18 5-24 0-8 5-20 6-33 0z');
    at(c, x, y, s, 0, function () { cut(c, p, C('c-blue-top'), 6); });
  }
  function drop(c, x, y, k) {
    var p = new Path2D(); p.moveTo(x, y - 12 * k); p.bezierCurveTo(x + 3 * k, y - 5 * k, x + 8 * k, y - 1 * k, x + 8 * k, y + 5 * k); p.arc(x, y + 5 * k, 8 * k, 0, Math.PI); p.bezierCurveTo(x - 8 * k, y - 1 * k, x - 3 * k, y - 5 * k, x, y - 12 * k); p.closePath();
    cut(c, p, C('rain'), 3 * k);
  }
  function pencil(c, x, y, s, deg) {          // 끝이 (x,y)
    at(c, x, y, s, deg, function () {
      var all = poly([[0, 0], [-8, -16], [-8, -66], [8, -66], [8, -16]], 3);
      cut(c, all, C('c-yellow-light'), 5);
      T.fill(c, poly([[0, 0], [-8, -16], [8, -16]], 1), C('c-paper-top')); T.fill(c, poly([[0, 0], [-3, -6], [3, -6]], 0), C('ink'));
      T.fill(c, box(-8, -66, 16, 12, 2), C('c-pink-light'));
    });
  }
  function windowPiece(c, x, y, s, deg) {
    at(c, x, y, s, deg, function () {
      var p = I.path([[[-22, -22], [22, -22], [22, 22], [-22, 22]]].concat([[-14, -14], [2, -14], [-14, 2], [2, 2]].map(function (q) { return [[q[0], q[1]], [q[0] + 12, q[1]], [q[0] + 12, q[1] + 12], [q[0], q[1] + 12]]; })), 3);
      T.fill(c, box(-20, -20, 40, 40, 2), C('c-pink-dark')); cut(c, p, C('c-pink-light'), 4, 'evenodd');
    });
  }
  function isoPiece(c, id, color, x, y, W, r) {
    var b = { id: id, r: r || 0, color: color }; A.piece(c, I.views.iso, W, [x, y], b, 'inside', { seed: 0 }); A.piece(c, I.views.iso, W, [x, y], b, 'outside', { seed: 0 });
  }

  /* ---------- 종이배 (200×140) ---------- */
  /** o.doll: 인형 자세(없으면 빈자리), o.wet, o.cargo: 실린 색종이, o.chosen: 고른 카드 키, o.dark: 물결 색을 밤으로 */
  G.boat = function (c, o) {
    c.save();
    /* 돛과 뒤쪽 뱃전 */
    cut(c, poly([[4, 70], [66, 88], [134, 88], [196, 70], [170, 96], [30, 96]], 3), C('c-paper-dark'), 5);
    cut(c, poly([[100, 8], [132, 92], [68, 92]], 4), C('c-paper-light'), 5);
    T.fill(c, poly([[100, 12], [129, 90], [100, 90]], 2), C('c-paper-dark')); line(c, [[100, 14], [100, 88]], C('c-kraft-top'), 1.6);
    if (o.doll) { c.save(); if (o.doll.lean) { c.translate(46, 122); c.rotate(o.doll.lean * Math.PI / 180); c.translate(-46, -122); } G.doll(c, 46, 122, 92, o.wet, o.doll); c.restore(); }
    if (o.cargo) {
      at(c, 176, 84, 1, 14, function () { cut(c, box(-15, -34, 30, 44, 3), C('c-blue-light'), 4); T.fill(c, poly([[-7, 8], [-7, -14], [0, -22], [7, -14], [7, 8]], 3), C('c-blue-dark')); });
      at(c, 160, 82, 1, -10, function () { cut(c, poly([[-18, 6], [-6, -30], [22, -22], [12, 12]], 3), C('c-red-top'), 4); });
      at(c, 146, 86, 1, 4, function () { cut(c, box(-16, -28, 32, 36, 3), C('c-yellow-light'), 4); });
    }
    if (o.chosen) at(c, 158, 62, .4, 5, function () { c.translate(-85, -95); G.card(c, o.chosen); });
    else { c.save(); c.translate(o.cargo ? 128 : 156, o.cargo ? 84 : 80); c.scale(.42, .42); fan(c); c.restore(); }
    /* 앞 뱃전: 접힌 줄 세 개 */
    var hull = poly([[4, 70], [68, 90], [132, 90], [196, 70], [158, 127], [42, 127]], 4);
    cut(c, hull, C('c-paper-top'), 5.5);
    c.save(); c.clip(hull); T.fill(c, poly([[132, 90], [196, 70], [158, 127], [100, 127]], 0), C('c-paper-light')); c.restore();
    line(c, [[68, 91], [44, 124]], C('c-kraft-top'), 1.6); line(c, [[132, 91], [102, 125]], C('c-kraft-top'), 1.6); line(c, [[70, 92], [130, 92]], C('c-kraft-top'), 1.6);
    if (!o.dry) {                                         // 발밑의 물결 한 조각
      var w = new Path2D(); w.moveTo(8, 126);
      for (var i = 0; i < 6; i++) w.quadraticCurveTo(23 + i * 31, 110, 39 + i * 31, 125);
      w.lineTo(184, 136); w.quadraticCurveTo(98, 142, 14, 136); w.closePath(); cut(c, w, C(o.dark ? 'night-sea' : 'c-blue-light'), 4);
    }
    c.restore();
  };

  /** 물결 띠 한 겹. 캔버스 폭을 가득 채우고 윗변이 둥근 물결이다 */
  G.wave = function (cv, w, h, color, step, shift) {
    var d = Math.min(2, window.devicePixelRatio || 1), c, p = new Path2D(), x;
    cv.width = Math.round(w * d); cv.height = Math.round(h * d); c = cv.getContext('2d'); c.scale(d, d);
    p.moveTo(-step + shift, 22); for (x = -step + shift; x < w + step; x += step) p.quadraticCurveTo(x + step / 2, -6, x + step, 22);
    p.lineTo(w + step, h + 20); p.lineTo(-step, h + 20); p.closePath();
    T.shadow(c, p, 0, -2, 6, d); cut(c, p, color, 5);
  };

  /* ---------- 카드 (170×190) ---------- */
  function fan(c) {
    [[-20, -14], [0, 0], [20, 14]].forEach(function (q) { at(c, q[0], 0, 1, q[1], function () { cut(c, box(-34, -44, 68, 84, 8), C('card'), 7); c.strokeStyle = C('grid-line'); c.lineWidth = 2; c.stroke(box(-25, -35, 50, 66, 5)); }); });
  }
  G.fan = function (c) { at(c, 60, 62, .95, 0, function () { fan(c); }); };
  var ART = {
    card_rain_dry: function (c) {
      [18, 34, 116, 132].forEach(function (x, i) { line(c, [[x, 44], [x, i % 2 ? 138 : 128]], C('rain'), 5); });
      [52, 68, 84, 100].forEach(function (x) { line(c, [[x, 40], [x, 58]], C('rain'), 5); });
      cloud(c, 25, -10, .92);
      cut(c, poly([[36, 57], [114, 57], [118, 69], [32, 69]], 3), C('c-purple-light'), 4.5);
      G.doll(c, 75, 143, 66);
    },
    card_boat_path: function (c) {
      at(c, 0, 84, .36, 0, function () { G.boat(c, {}); });
      [[66, 92, -8, 'green'], [84, 70, 6, 'yellow'], [100, 48, -4, 'pink']].forEach(function (q) { at(c, q[0], q[1], 1, q[2], function () { cut(c, poly([[-12, 0], [0, -7], [12, 0], [0, 7]], 2), C('c-' + q[3] + '-top'), 3.5); }); });
      cut(c, box(108, 26, 34, 28, 2), C('c-blue-light'), 4); T.fill(c, poly([[119, 54], [119, 40], [125, 35], [131, 40], [131, 54]], 2), C('c-blue-dark'));
      cut(c, poly([[102, 26], [125, 6], [148, 26]], 3), C('c-red-light'), 4);
    },
    card_draw_wall: function (c) {
      cut(c, box(14, 24, 116, 106, 4), C('c-yellow-light'), 6); line(c, [[8, 134], [138, 134]], C('grid-line'), 4);
      c.strokeStyle = C('c-blue-light'); c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(42, 84); c.bezierCurveTo(52, 62, 62, 100, 74, 82); c.stroke();
      pencil(c, 75, 82, 1, 42);
    },
    card_rain_inside: function (c, o) {
      o = o || {};
      T.fill(c, box(30, 56, 90, 82, 3), C('c-blue-dark'));
      c.fillStyle = C('inside-shade'); c.fill(box(30, 56, 90, 82, 3)); T.fill(c, poly([[24, 138], [38, 122], [112, 122], [126, 138]], 2), C('c-paper-light'));
      if (!o.empty) G.doll(c, 75, 134, 60);
      cut(c, box(18, 50, 15, 92, 3), C('c-blue-light'), 4.5); cut(c, box(117, 50, 15, 92, 3), C('c-blue-light'), 4.5);
      var y = o.y === undefined ? 30 : o.y; if (y < 122) drop(c, 75, y, 1.15);
      if (o.splash) { c.globalAlpha = o.splash; c.fillStyle = C('puddle'); c.beginPath(); c.ellipse(75, 130, 24, 6, 0, 0, 7); c.fill(); c.globalAlpha = 1; }
    },
    card_three_windows: function (c) { windowPiece(c, 42, 44, 1.12, -8); windowPiece(c, 108, 62, 1.12, 7); windowPiece(c, 56, 112, 1.12, 4); },
    card_name_sign: function (c) {
      cut(c, box(12, 30, 60, 108, 4), C('c-blue-light'), 5); cut(c, poly([[24, 137], [24, 76], [42, 56], [60, 76], [60, 137]], 6), C('c-blue-dark'), 4);
      c.fillStyle = C('c-yellow-light'); c.beginPath(); c.arc(52, 102, 3.4, 0, 7); c.fill();
      line(c, [[86, 58], [109, 36], [132, 58]], C('c-kraft-dark'), 3); at(c, 109, 74, 1, -3, function () { cut(c, box(-29, -17, 58, 35, 4), C('c-paper-top'), 5); });
      pencil(c, 108, 128, .8, 58);
    },
    card_free: function (c) {
      isoPiece(c, 'box', 'yellow', 44, 62, 66); isoPiece(c, 'roof', 'red', 106, 56, 62);
      cut(c, poly([[84, 104], [102, 98], [106, 116], [90, 122]], 2), C('c-green-light'), 4); cut(c, poly([[20, 116], [40, 122], [26, 138]], 2), C('c-purple-light'), 4); cut(c, poly([[118, 26], [132, 20], [136, 34]], 2), C('c-blue-light'), 4);
      pencil(c, 72, 142, .86, 66);
    }
  };
  /** 카드 한 장. 바탕 종이까지 그린다(배에 작게 설 때). 화면 카드는 단추가 바탕이라 pic만 쓴다 */
  G.card = function (c, key) { cut(c, box(4, 4, 162, 182, 14), C('card'), 8); c.save(); c.translate(10, 20); G.art(c, key); c.restore(); };
  G.art = function (c, key, o) { if (ART[key]) { c.save(); ART[key](c, o); c.restore(); } };
  G.keys = Object.keys(ART);
  /* 3~6회 그림(pic2.js)이 같은 가위와 풀을 쓴다 */
  G.kit = { cut: cut, poly: poly, box: box, line: line, at: at, cloud: cloud, drop: drop, pencil: pencil, isoPiece: isoPiece, art: ART, rounds: {} };

  /** 캔버스를 CSS 크기에 맞추고 vw×vh 그림을 가득 넣는다 */
  G.on = function (cv, vw, vh, fn) {
    var f = A.fit(cv), k = Math.min(f[1] / vw, f[2] / vh); if (!f[1]) return;
    f[0].save(); f[0].translate((f[1] - vw * k) / 2, (f[2] - vh * k) / 2); f[0].scale(k, k); fn(f[0]); f[0].restore();
  };

  /* ---------- 달, 등불, 밤의 둥근 종이 ---------- */
  G.moon = function (c) {
    var r = new Path2D(); r.arc(60, 60, 52, 0, 7); cut(c, r, C('night'), 7);
    var m = new Path2D(); m.arc(56, 60, 32, -1.15, 1.15, true); m.quadraticCurveTo(44, 60, 56 + 32 * Math.cos(1.15), 60 - 32 * Math.sin(1.15)); m.closePath(); cut(c, m, C('sun'), 4);
  };
  G.lantern = function (c, x, y, s) {
    at(c, x, y, s, 0, function () {
      var g = c.createRadialGradient(0, -22, 4, 0, -22, 60); g.addColorStop(0, C('glow')); g.addColorStop(1, 'rgba(255,211,107,0)');
      c.globalAlpha = .6; c.fillStyle = g; c.fillRect(-60, -82, 120, 120); c.globalAlpha = 1;
      line(c, [[-9, -40], [0, -50], [9, -40]], C('c-kraft-dark'), 3); cut(c, box(-15, -40, 30, 38, 4), C('c-kraft-top'), 4); T.fill(c, box(-9, -34, 18, 26, 3), C('glow'));
    });
  };
  /** 밤하늘의 둥근 종이(지름 280). what: 'inside' 지붕 없는 집에 빗방울 / 'rest' 눈 감고 쉬는 인형. t = 0~1 방울의 때 */
  G.round = function (c, what, t) {
    var p = new Path2D(); p.arc(140, 140, 130, 0, 7); cut(c, p, C(what === 'inside' ? 'c-paper-light' : 'night-soft'), 9);
    c.save(); c.clip(p);
    if (what === 'rest') {
      T.fill(c, box(0, 196, 280, 100, 0), C('night-sea')); G.lantern(c, 196, 210, 1.15); G.doll(c, 124, 214, 128, 0, { rest: true });
    } else if (G.kit.rounds[what]) G.kit.rounds[what](c);
    else { c.translate(42, 40); c.scale(1.3, 1.3); G.art(c, 'card_rain_inside', { empty: true, y: 14 + Math.pow(Math.min(1, t / .55), 2) * 110, splash: t > .55 ? Math.max(0, 1 - (t - .55) / .4) : 0 }); }
    c.restore();
  };
  G.islandIcon = '<svg viewBox="0 0 68 68" aria-hidden="true"><path fill="var(--board-side)" stroke="var(--edge)" stroke-width="4" stroke-linejoin="round" d="M6 34v6l28 17 28-17v-6z"/><path fill="var(--board)" stroke="var(--edge)" stroke-width="4" stroke-linejoin="round" d="M34 16 62 34 34 51 6 34z"/><path stroke="var(--grid-line)" stroke-width="2" d="M20 25 48 42M48 25 20 42"/></svg>';
})();
