/* 살아 있는 층: 섬의 대답(불빛, 새, 무지개, 웅덩이)과 친구들을 그린다. 놀이판 그림 위의 투명한 종이(#live)와 뒤의 하늘(#back).
   움직이는 것이 있을 때만 그리고, 무엇이 있든 놀이판의 판정(비, 그림자)과 저장에는 닿지 않는다. 비스듬히 볼 때만 보인다. */
(function () {
  'use strict';
  var PI = window.PI, R = PI.render, A = PI.art, L = PI.live = { ms: 0 }, cv, c, bk, k, dpr = 1, dirty = false, items = [], layers = [], backs = [], inked = false;
  L.init = function () { cv = document.getElementById('live'); bk = document.getElementById('back'); PI.on('frame', function () { if (dirty) draw(performance.now()); }); };
  L.resize = function () { if (!cv) return; dpr = Math.min(2, A.fit(cv)[3]); [cv, bk].forEach(function (e) { e.width = Math.round(e.clientWidth * dpr); e.height = Math.round(e.clientHeight * dpr); }); c = cv.getContext('2d'); k = bk.getContext('2d'); L.dirty(); };
  L.dirty = function () { if (!cv || dirty) return; dirty = true; PI.kick(); };
  /** 늘 있는 것: fn(그리개, 지금). back이면 섬 뒤의 하늘에 */
  L.layer = function (fn, back) { (back ? backs : layers).push(fn); };
  /** 잠깐 있는 것: {ms, draw(그리개, 0~1, 지난 ms), done, back}. 줄인 움직임이면 끝 모습 한 장만 잠깐 보인다. 돌려주는 함수를 부르면 그만둔다 */
  L.add = function (o) {
    var still = PI.reduced(); o.t0 = 0; items.push(o); L.dirty();
    function end(quiet) { var i = items.indexOf(o); if (i < 0) return; items.splice(i, 1); L.dirty(); if (!quiet && o.done) o.done(); }
    if (still) { o.k = o.still === undefined ? .6 : o.still; setTimeout(end, Math.min(o.ms, 1200)); return function () { end(true); }; }
    PI.run(function (t) { if (items.indexOf(o) < 0) return false; o.t0 = o.t0 || t; o.k = Math.min(1, (t - o.t0) / o.ms); dirty = true; if (o.step) o.step(o.k); if (o.k < 1) return true; end(); return false; });
    return function () { end(true); };
  };
  L.clear = function () { items = []; L.dirty(); };
  L.count = function () { return items.length; };
  function draw(now) {
    dirty = false; if (!R.L) return; var t0 = performance.now(), on = R.view === 'iso';
    if (!on && !inked) return;
    [[c, cv, layers, false], [k, bk, backs, true]].forEach(function (q) {
      var g = q[0]; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, q[1].width, q[1].height); if (!on) return; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      q[2].forEach(function (f) { g.save(); f(g, now); g.restore(); });
      items.forEach(function (o) { if (!!o.back !== q[3]) return; g.save(); o.draw(g, o.k || 0, (o.k || 0) * o.ms); g.restore(); });
    });
    inked = on; L.ms = performance.now() - t0;
  }
  /** 섬 위의 자리 (x,y,z)에 선 것을, 앞 조각과 인형에 가려지게 그린다. w,h = 발에서 잰 반폭과 키(px) */
  L.at = function (g, x, y, z, w, h, fn) {
    var p = R.L.at(x, y, z); PI.shade.layer(g, [p[0] - w, p[1] - h, p[0] + w, p[1] + w * .7], function (t) { t.save(); t.translate(p[0], p[1]); fn(t, p); t.restore(); R.mask(t, x, y, z); }, 1);
  };

  /* ---------- 자주 쓰는 것 ---------- */
  /** 종잇조각이 튀어 흩어진다. p = 화면 자리 */
  L.bits = function (p, colors, n, o) {
    o = o || {}; var W = R.L.W, l = [], i; for (i = 0; i < n; i++) l.push({ a: Math.random() * 6.3, v: .35 + Math.random() * .65, s: .05 + Math.random() * .05, r: Math.random() * 6, c: colors[i % colors.length] });
    L.add({ ms: o.ms || 800, draw: function (c, t) {
      c.globalAlpha = Math.min(1, (1 - t) * 2.5);
      l.forEach(function (q) {
        var e = 1 - Math.pow(1 - t, 2), x = p[0] + Math.cos(q.a) * q.v * W * (o.wide || .6) * e, y = p[1] + Math.sin(q.a) * q.v * W * (o.wide || .6) * .6 * e - W * (o.up === undefined ? .5 : o.up) * e + W * (o.fall === undefined ? .7 : o.fall) * t * t, s = q.s * W;
        c.save(); c.translate(x, y); c.rotate(q.r + t * 6); c.fillStyle = PI.css(q.c); c.strokeStyle = PI.css('edge'); c.lineWidth = 2; c.beginPath(); if (o.drop) c.arc(0, 0, s * .6, 0, 7); else c.rect(-s, -s * .7, s * 2, s * 1.4); c.stroke(); c.fill(); c.restore();
      });
    } });
  };
  /** 번지는 물결 고리 */
  L.ring = function (p, color, size, ms) { L.add({ ms: ms || 600, draw: function (c, t) { c.globalAlpha = 1 - t; c.strokeStyle = PI.css(color); c.lineWidth = R.L.W * .035; c.beginPath(); c.ellipse(p[0], p[1], R.L.W * size * (.3 + t * .7), R.L.W * size * .5 * (.3 + t * .7), 0, 0, 7); c.stroke(); } }); };
  /** 종이 나비 하나. f = 날갯짓(0~1) */
  L.butterfly = function (c, x, y, s, color, f, deg) {
    var K = PI.pic.kit, w = new Path2D(); w.ellipse(13, -9, 12, 10, -.5, 0, 7); w.ellipse(10, 8, 9, 8, .5, 0, 7);
    K.at(c, x, y, s, deg || 0, function () { [1, -1].forEach(function (d) { c.save(); c.scale(d * (.35 + .65 * f), 1); K.cut(c, w, color, 4); c.restore(); }); K.line(c, [[0, -13], [0, 13]], PI.css('ink'), 4); });
  };
})();
