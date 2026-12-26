/* 놀이판 위에 잠깐 떠 있는 것: 놓일 칸 표시, 손에 들린 조각·인형, 빗방울. 창 전체를 덮는 투명한 층에 그린다. */
(function () {
  'use strict';
  var PI = window.PI, I = PI.iso, S = PI.scene, A = PI.art, R = PI.render, C = PI.css, K = PI.num;
  var X = PI.fx = { cell: null, held: null, off: [0, 0] };   // cell: 놓일 칸 {x,y,z}, held: {piece|doll, p:[x,y]}, demo: 시범에 나오는 조각들
  var cv, ctx, dpr = 1, drops = null, t0 = 0, puddles = [], dirty = false, inked = false;

  X.init = function (canvas) { cv = canvas; ctx = cv.getContext('2d'); PI.on('frame', function () { if (dirty) draw(performance.now()); }); };
  X.resize = function (board) {
    var f = A.fit(cv), r = board.getBoundingClientRect(); dpr = f[3]; X.off = [r.left, r.top];
    if (drops) prepare(); X.redraw();
  };
  X.redraw = function () { dirty = true; PI.kick(); };
  X.clear = function () { X.cell = X.held = null; X.redraw(); };

  /* ---------- 빗방울 ----------
     칸마다 곧게 떨어지고, 그 칸에서 가장 높은 덮는 조각(없으면 바닥)에서 멈춘다.
     앞 조각에 가려지는 구간은 비가 시작될 때 한 번만 재어 둔다. */
  var SKY = 3.6, STEPS = 36;
  function prepare() {
    drops = [];
    var n = K('rain-count'), slow = X.slow, L = R.L;
    for (var i = 0; i < n; i++) {
      var a = I.wob(i, [1, 2, 3]), e = I.wob(i, [4, 5, 6]), x = i % 6, y = Math.floor(i / 6) % 6;
      var u = .5 + e[0] * .3, v = .5 + e[1] * .3, end = 0, col = S.pieces.filter(function (b) { return b.x === x && b.y === y; });
      var top = null; col.forEach(function (b) { if (S.def(b).coversRain && (!top || b.z > top.z)) top = b; });
      if (top) end = top.z + I.topAt(top, u, v); else { var g = S.at(x, y, 0); if (g) end = I.topAt(g, u, v); }
      /* 앞 칸의 빗방울이 인형 위로 겹치면 지붕 아래인데 맞는 것처럼 보인다. 인형 위에는 인형 칸의 빗방울만 그린다 */
      var seen = [];
      for (var k = 0; k <= STEPS; k++) { var p = L.at(x + u, y + v, SKY + (end - SKY) * k / STEPS); seen.push(!R.hiddenAt(x, y, p[0], p[1]) && !R.onFig(x, y, p[0], p[1])); }
      drops.push({ a: L.at(x + u, y + v, SKY), b: L.at(x + u, y + v, end), seen: seen, end: end, x: x, y: y, wait: (a[0] + 1) / 2, period: (slow ? PI.config.dropPeriodSlow : PI.config.dropPeriod) * (SKY - end) / SKY, turn: -1 });
    }
  }
  X.rain = function (slow) {
    X.slow = !!slow; puddles = []; prepare(); t0 = performance.now();
    if (PI.reduced()) { X.redraw(); return; }           // 줄인 움직임: 멈춘 빗줄기 한 장
    PI.run(function () { dirty = true; return !!drops || puddles.length > 0; });
  };
  X.stopRain = function () { drops = null; X.redraw(); };
  X.dropInfo = function () { return drops && drops.map(function (d) { return { x: d.x, y: d.y, end: d.end, seen: d.seen.filter(Boolean).length }; }); };

  function drawRain(c, now) {
    var W = R.L.W, len = W * .24, still = PI.reduced();
    puddles = puddles.filter(function (q) { return now - q.t < 900; });
    c.fillStyle = C('puddle');
    puddles.forEach(function (q) { c.globalAlpha = 1 - (now - q.t) / 900; c.beginPath(); c.ellipse(q.p[0], q.p[1], W * .1, W * .05, 0, 0, 7); c.fill(); });
    c.globalAlpha = 1;
    if (!drops) return;
    c.strokeStyle = C('rain'); c.lineCap = 'butt'; c.lineWidth = Math.max(4, W * .042);
    c.beginPath();
    drops.forEach(function (d) {
      var t = still ? d.wait : (now - t0) / d.period - d.wait;
      if (t < 0) return;
      var k = t % 1, h = d.b[1] - d.a[1], y = d.a[1] + h * k, turn = Math.floor(t);
      if (X.slow && !still && turn > d.turn) { if (d.turn >= 0 && d.seen[STEPS]) puddles.push({ p: d.b, t: now }); d.turn = turn; }
      for (var s = 0; s < 3; s++) {
        var y1 = y - len * s / 3, y0 = y - len * (s + 1) / 3, q = Math.round(((y0 + y1) / 2 - d.a[1]) / h * STEPS);
        if (d.seen[Math.max(0, Math.min(STEPS, q))]) { c.moveTo(d.a[0], y1); c.lineTo(d.a[0], y0); }
      }
    });
    c.stroke();
  }

  function draw(now) {
    dirty = false;
    var busy = X.cell || X.held || X.demo || drops || puddles.length;
    if (!busy && !inked) return;
    var c = ctx, W = R.L.W;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    inked = !!busy;
    if (!busy) return;
    c.setTransform(dpr, 0, 0, dpr, X.off[0] * dpr, X.off[1] * dpr);
    drawRain(c, now);
    /* 가려진 뒤칸에 놓을 때는 든 조각도 비치게 하고 칸 표시를 그 위에 그린다. 안 그러면 앞에 놓이는 것처럼 보인다 */
    var back = X.held && X.cell && X.cell.by;
    if (!back) cell(c, W);
    if (X.held) {
      if (X.held.piece) { if (back) ghost(c, W, X.held.piece, X.held.p, .5); else R.pieceAt(c, X.held.piece, X.held.p); }
      else if (R.view === 'top') A[(X.held.snail ? 'snail' : 'doll') + 'Top'](c, X.held.p[0], X.held.p[1], W);
      else if (X.held.snail) A.snail(c, X.held.p[0], X.held.p[1], W, R.wet.snail);
      else A.doll(c, X.held.p[0], X.held.p[1], W, R.wet.doll);
    }
    if (back) cell(c, W);
    if (X.demo) X.demo.forEach(function (d) { ghost(c, W, d.piece, d.p, .85); });
  }
  var spare = null;
  function ghost(c, W, piece, p, alpha) {
    var n = Math.ceil(2.6 * W * dpr); spare = spare || document.createElement('canvas'); spare.width = spare.height = n;
    var t = spare.getContext('2d'); t.scale(dpr, dpr); R.pieceAt(t, piece, [1.3 * W, 1.7 * W]);
    c.globalAlpha = alpha; c.drawImage(spare, p[0] - 1.3 * W, p[1] - 1.7 * W, n / dpr, n / dpr); c.globalAlpha = 1;
  }
  function cell(c, W) {
    if (X.cell) {
      c.lineJoin = 'round';
      c.beginPath(); I.ring(c, R.floorOf(X.cell), 3);
      c.strokeStyle = C('edge'); c.lineWidth = W * .075; c.stroke();
      c.setLineDash([W * .11, W * .07]); c.strokeStyle = C('select'); c.lineWidth = W * .045; c.stroke(); c.setLineDash([]);
    }
  }
})();
