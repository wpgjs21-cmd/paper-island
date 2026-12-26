/* 3~6회의 여는 장면 (14번 문서 2절): 달팽이가 온다 / 해가 떠오른다 / 해가 구름에 숨어 있다 / 바닥에 색이 생긴다.
   장면이 나오는 동안에도 놀이판은 만질 수 있고, 밤이나 다음 회로 끊기면 끝난 모습으로 바로 간다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, V = PI.voice, H = PI.shade;
  var O = PI.open = { on: false, endAt: 0, quiet: 0, crawling: false, slot: false }, run = 0, visit = 0, step = null, fly = null, hinted = false, taken = null;
  function later(ms, fn) { var me = run; setTimeout(function () { if (me === run) fn(); }, ms); }
  function guard(fn) { var me = run; return function () { if (me === run) fn(); }; }
  function end() { if (!O.on) return; O.on = false; O.slot = false; O.endAt = performance.now(); PI.ui.sync(); }

  O.start = function (v) { run++; visit = v; O.on = true; O.slot = false; O.endAt = O.quiet = 0; hinted = false; [snail, sun, cover, color][v - 3](); };
  /** 끊기면 끝난 모습으로 */
  O.stop = function () {
    run++; if (step) step(); if (fly) fly(); step = fly = taken = null; ghost(null); if (PI.fx.demo) { PI.fx.demo = null; PI.fx.redraw(); } O.crawling = false;
    if (!O.on) return;
    if (visit === 3) { if (!S.snail) S.placeSnail(); PI.main.syncDoll(); }
    if (visit === 4) PI.sun.rise();
    if (visit === 5) PI.sun.clear(true);
    end();
  };

  /* ---------- 3회 ---------- */
  function snail() {
    var left = 2; function part() { if (!--left) { PI.story.cloudCome(); end(); } }
    V.say('open_snail', guard(part));
    if (S.snail) { part(); return; }
    var s = S.placeSnail(), to = { x: s.x + .5, y: s.y + .5, z: S.standHeight(s), level: s.z }, y0 = 6;
    function there() { O.crawling = false; step = null; PI.main.syncDoll(); part(); }
    if (PI.reduced() || R.view !== 'iso') { there(); return; }
    O.crawling = true; R.setFig('snail', { x: to.x, y: y0, z: 0, level: 0 });
    step = PI.tween(cfg.snailWalk, function (_, k) { var y = y0 + (to.y - y0) * k, on = y < s.y + 1; R.setFig('snail', { x: to.x, y: Math.min(5.999, y), z: on ? to.z : 0, level: on ? to.level : 0 }); }, there);
  }
  /** 기어 오는 달팽이를 잡았으면 그 자리부터는 아이 손이다 */
  O.caught = function () { if (O.crawling) { O.crawling = false; if (step) step(); step = null; PI.story.cloudCome(); end(); run++; } };
  /* ---------- 4회 ---------- */
  function sun() { var left = 2; function part() { if (!--left) end(); } PI.sun.rise(guard(part)); V.say('open_sun', guard(part)); }
  /** 끝난 뒤 6초 동안 해를 안 만졌으면 끄는 시범을 한 번 보인다. 카드는 시범이 끝나고 나온다 */
  O.tick = function (t, touched) {
    if (visit !== 4 || !O.endAt || hinted || PI.cards.open || PI.cards.chosen) return false;
    if (PI.sun.touched) { hinted = true; return false; }
    if (t - Math.max(O.endAt, touched) < cfg.sunHint || PI.sun.state !== 'out' || PI.rain.state !== 'idle') return false;
    hinted = true; O.quiet = t + PI.ms('t-hand') * PI.num('hand-repeat') + 2000;
    if (!V.knows('sun_move_show')) V.say('sun_move_show'); PI.coach.demoSun(); return true;
  };
  /* ---------- 5회 ---------- */
  function cover() {
    if (PI.sun.state === 'out') PI.sun.cover();
    V.say('open_cover', guard(function () {
      if (!PI.sun.covered()) return;
      if (!S.doll) { later(cfg.coverSolo, function () { PI.sun.clear(true); }); return; }
      PI.sun.ask(true);
      later(cfg.coverHand, function point() { if (!PI.sun.asking) return; if (V.busy() || PI.input.pressing()) return later(300, point); PI.coach.points(['p-wet', 'p-dry', 'sun']); });
    }));
  }
  PI.on('sunout', function () { if (O.on && visit === 5) end(); });
  /* ---------- 6회 ---------- */
  function ghost(b) { if (H.extra === b) return; H.extra = b; H.clear(); if (R.L) R.rebuild(); }
  function color() {
    var c = S.freeCell(), b = c && { uid: -1, id: 'glass', x: c[0], y: c[1], z: 0, r: 0, color: 'blue' }, left = 2, gone = false;
    function part() { if (!--left) end(); }
    PI.ui.setView('iso'); V.say('open_color', guard(part)); if (!b) { O.slot = true; PI.ui.sync(); part(); return; }
    ghost(b); later(cfg.glassShow, away);
    /* 시범 자리에 무언가 놓으면 바로 서랍으로 간다 */
    taken = function () { if (S.height(b.x, b.y) || [S.doll, S.snail].some(function (d) { return d && d.x === b.x && d.y === b.y; })) away(); };
    function away() {
      if (gone) return; gone = true; taken = null;
      ghost(null); O.slot = true; PI.ui.sync(); var a = R.L.at(b.x + .5, b.y + .5), k0 = 0;
      requestAnimationFrame(guard(function () {
        var q = PI.ui.center('b-glass'), z = [q[0] - PI.fx.off[0], q[1] - PI.fx.off[1] + 20];
        if (PI.reduced()) { part(); return; }
        fly = PI.run(function (t) {
          k0 = k0 || t; var k = Math.min(1, (t - k0) / cfg.glassFly), e = k * k * (3 - 2 * k);
          PI.fx.demo = k < 1 ? [{ piece: b, p: [a[0] + (z[0] - a[0]) * e, a[1] + (z[1] - a[1]) * e] }] : null; PI.fx.redraw();
          if (k < 1) return true; fly = null; part(); return false;
        });
      }));
    }
  }
  PI.on('change', function () { if (taken) taken(); });
  /** 색 창이 서랍에 있나: 6회의 여는 장면에서 날아간 뒤부터 언제나 */
  O.glass = function () { var v = PI.story.visit(); return !PI.story.quiet && (v > 6 || (v === 6 && !PI.story.opening() && (!O.on || O.slot))); };
})();
