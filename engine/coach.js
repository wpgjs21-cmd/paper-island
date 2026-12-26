/* 권유 음성, 손가락 시범, 도움 단추 (교육설계 가-4, 가-6). */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, Q = PI.rain, V = PI.voice;
  var H = PI.coach = { did: { placed: 0, removed: 0, rotated: 0, dollPlaced: false }, said: {} };
  var first = 0, touched = 0, down = false, rested = false, misses = 0, hint = 0, lookDone = 0, again = 0, anim = null, el = null, explained = false, taught = {}, pointed = 0, ghost = null, sunHint = 0;
  H.awake = 0;               // 화면이 보이는 채로 켜져 있던 시간(ms)

  function once(key) { if (H.said[key] || V.knows(key)) return false; H.said[key] = true; return true; }

  H.init = function (hand) { el = hand; el.innerHTML = PI.art.icons.hand; setInterval(tick, 250); };
  /** 이야기가 새로 시작될 때: 권유와 횟수를 처음으로 */
  H.reset = function () { H.did = { placed: 0, removed: 0, rotated: 0, dollPlaced: false }; H.said = {}; taught = {}; first = touched = performance.now(); rested = explained = false; misses = hint = lookDone = again = pointed = sunHint = 0; };
  H.press = function () { PI.story.touch(performance.now()); down = true; rested = false; H.hideHand(); };
  H.release = function () { down = false; touched = performance.now(); PI.story.touch(touched); if (!first) first = touched; };
  /** 손을 뗀 지 얼마나 됐나(누르고 있으면 0) */
  H.rest = function () { return down ? 0 : performance.now() - touched; };
  H.started = function () { return !!first; };

  /* ---------- 쉴 때 권유: 한 번 쉬는 동안 하나만 ---------- */
  function tick() {
    if (!document.hidden) H.awake += 250;
    if (!first || down || !PI.booted || S.test || V.busy() || document.hidden || PI.intro.on || PI.night.on) return;
    var t = performance.now(), rest = t - touched, sinceRain = t - Math.max(touched, Q.endAt);
    /* 예외: 젖은 채 20초 동안 아무것도 안 만지면 볼 곳을 알려 준다(비 한 번에 하나) */
    if (Q.last === 'wet' && Q.state === 'idle' && !Q.changed && !PI.cards.open && PI.cards.chosen !== 'card_rain_inside' && PI.cards.chosen !== 'card_snail_side' && lookDone !== Q.count && touched < Q.endAt && sinceRain > cfg.restLook) {
      lookDone = Q.count; rested = true; showHint(1); return;
    }
    if (PI.story.tick(t, first, touched, rested)) { rested = true; return; }
    if (rested || Q.busy() || PI.shelf.isOpen() || PI.story.holds()) return;
    var card = PI.cards.chosen, day1 = PI.story.first();
    var due = [];
    function when(ok, key, at, fn) { if (ok && t >= at) due.push({ key: key, at: at, fn: fn }); }
    when(!H.did.placed && !S.pieces.length && !H.said.piece_drag_show && !V.knows('piece_drag_show'), 'piece_drag_show', first + cfg.restDrag, demoDrag);
    when(H.did.placed >= cfg.piecesForDoll && !S.doll && !H.said.doll_place_ask, 'doll_place_ask', touched + cfg.restDoll);
    when(!day1 && S.doll && !Q.pressed && !H.said.rain_cloud_invite && !V.knows('rain_cloud_invite'), 'rain_cloud_invite', touched + cfg.restCloud);
    when(!day1 && !card && Q.last && !Q.changed && !H.said.rain_change_invite, 'rain_change_invite', Math.max(touched, Q.endAt) + cfg.restChange);
    when(!card && Q.count > 0 && Q.changed && again < cfg.againMax, 'rain_again', touched + cfg.restAgain, function () { again++; H.said.rain_again = false; });
    when(PI.cards.isRain() && Q.changed && S.doll && pointed < cfg.againMax, '', touched + cfg.restAgain, function () { pointed++; H.pointAt('cloud'); });   // 고른 비 카드가 있으면 말없이 구름을 가리킨다
    if (!due.length) return;
    due.sort(function (a, b) { return a.at - b.at; });
    var d = due[0]; rested = true; H.said[d.key] = true;
    if (d.key) V.say(d.key);
    if (d.fn) d.fn();
  }
  /** 끌기를 놓침. 두 번이면 "누르고 → 자리 누르기"를 보여 준다 */
  H.miss = function () { if (!PI.intro.on && ++misses >= cfg.missForTap && once('piece_tap_show')) { rested = true; V.say('piece_tap_show'); demoTap(); } };

  /* ---------- 도움 단추(귀) ---------- */
  H.help = function () {
    rested = true;
    var card = PI.cards, key = card.chosen;
    if (PI.sun.asking) { V.say('shadow_predict_ask'); return; }
    if (card.chosen && !card.helped && Q.state !== 'predict') { card.helped = true; V.say(card.chosen); return; }
    if (Q.state === 'predict') { V.say('rain_predict_choose'); return; }
    /* 고른 카드가 무엇을 다루나. 아니면 켠 뒤 나중에 한 것(비, 해)의 도움 */
    if (key === 'card_two_floor') { V.say('hint_floor'); H.points(['b-box', 'b-plate']); return; }
    if (card.isSun(key) || (PI.sun.has() && key !== 'card_snail_side' && PI.sun.movedAt > Q.endAt)) { sunHelp(key); return; }
    if (Q.last) {
      if (Q.sawWet && Q.sawDry && !explained) { explained = true; V.say('rain_explain'); return; }
      showHint(); if (hint === 3) explained = false; return;
    }
    if (!S.pieces.length) { V.say('piece_drag_show'); demoDrag(); return; }
    if (PI.ui.active() && !H.did.rotated) { V.say(cfg.twoFinger ? 'piece_rotate_two' : 'piece_rotate_corner'); demoTurn(); return; }
    if (!H.did.removed && !H.said.piece_remove_show && (H.said.piece_remove_show = true)) { V.say('piece_remove_show'); demoRemove(); return; }
    if (!S.doll) { V.say('doll_place_ask'); demoDoll(); return; }
    V.say('rain_cloud_invite'); point([PI.ui.center('cloud')]);
  };
  /** 해 도움: 볼 곳 → 견줄 것 → 바꿀 것 → 까닭(해를 두 자리 이상 둔 적이 있을 때만) */
  function sunHelp(key) {
    var U = PI.sun, list = key === 'card_color_doll' ? ['line', 'many', 'why'] : ['side', 'high', 'many', 'why'], what = list[sunHint % list.length];
    if (what === 'why' && !U.many()) { sunHint++; what = list[sunHint % list.length]; }
    sunHint++; PI.ui.setView('iso');
    if (what === 'why') { V.say('shadow_explain'); return; }
    if (what === 'line') { V.say('hint_color_line'); var g = S.pieces.find(function (b) { return S.def(b).glass; }); point([U.center(), g ? cellPoint([g.x, g.y], g.z + .5) : PI.ui.center('b-glass'), PI.ui.dollPoint()]); }
    if (what === 'side') { V.say('hint_shadow_side'); var e = PI.shade.longest(); point(e.len ? [U.center(), off(R.L.at(e.x, e.y))] : [U.center()]); }
    if (what === 'high') { V.say('hint_shadow_high'); var s = (S.sun || 'lh').charAt(0); point([U.center(s + 'l'), U.center(s + 'h')]); }
    if (what === 'many') { V.say('hint_shadow_many'); point([U.center(), PI.ui.center('parts'), PI.ui.dollPoint()]); }
  }
  H.demoSun = function () { PI.ui.setView('iso'); drag(PI.sun.center(), PI.sun.center((S.sun || 'lh').charAt(0) + ((S.sun || 'lh').charAt(1) === 'h' ? 'l' : 'h'))); };
  function showHint(n) {
    hint = n || hint % 3 + 1;
    if (hint === 1) { V.say('hint_look_drops'); if (Q.slow()) return; }
    else if (hint === 2) { V.say('hint_look_top'); point([PI.ui.center('v-top')]); }
    else { V.say('hint_many_ways'); point([PI.ui.center('parts'), PI.ui.dollPoint()]); }
  }

  /* ---------- 손가락 시범 ---------- */
  function off(p) { return [p[0] + PI.fx.off[0], p[1] + PI.fx.off[1]]; }
  function cellPoint(c, z) { return off(R.L.at(c[0] + .5, c[1] + .5, z || 0)); }
  function go(frames, ms, times) {
    H.hideHand();
    el.hidden = false;
    var f = frames.map(function (k) { return { transform: 'translate(' + k.p[0] + 'px,' + k.p[1] + 'px) scale(' + (k.press ? .92 : 1) + ')', offset: k.at, easing: 'ease-in-out' }; });
    if (!el.animate) { el.style.transform = f[f.length - 1].transform; setTimeout(H.hideHand, ms * times); return; }
    anim = el.animate(f, { duration: ms, iterations: times, fill: 'forwards' });
    anim.onfinish = H.hideHand;
  }
  H.hideHand = function () { if (ghost) { ghost(); ghost = null; PI.fx.demo = null; PI.fx.redraw(); } if (anim) { anim.onfinish = null; anim.cancel(); anim = null; } if (el) el.hidden = true; };
  H.handShown = function () { return !!el && !el.hidden; };
  function times() { return PI.num('hand-repeat'); }
  function drag(a, b) { go([{ p: a, at: 0 }, { p: a, press: true, at: .15 }, { p: b, press: true, at: .8 }, { p: b, at: 1 }], PI.ms('t-hand'), times()); }
  H.drag = drag;
  H.points = function (ids) { point(ids.map(PI.ui.center)); };
  function point(list) {
    var f = [], n = list.length;
    list.forEach(function (p, i) { f.push({ p: p, at: i / n }, { p: p, at: (i + .75) / n }); });
    f.push({ p: list[n - 1], at: 1 });
    go(f, cfg.handHold * n, 1);
  }
  H.pointAt = function (id) { point([PI.ui.center(id)]); };
  function demoDrag() { var c = S.freeCell(); PI.ui.setView('iso'); if (c) drag(PI.ui.center('b-box'), cellPoint(c)); }
  function demoTap() {
    var c = S.freeCell(), a = PI.ui.center('b-box'); if (!c) return;
    PI.ui.setView('iso');
    var b = cellPoint(c);
    go([{ p: a, at: 0 }, { p: a, press: true, at: .15 }, { p: a, at: .3 }, { p: b, at: .7 }, { p: b, press: true, at: .85 }, { p: b, at: 1 }], PI.ms('t-hand') * 1.4, times());
  }
  function demoRemove() {
    var b = S.pieces.reduce(function (m, q) { return !m || q.x + q.y + q.z > m.x + m.y + m.z ? q : m; }, null);
    PI.ui.setView('iso'); if (b) drag(cellPoint([b.x, b.y], b.z + .5), PI.ui.center('parts'));
  }
  function demoDoll() { var c = S.freeCell(); PI.ui.setView('iso'); if (c) drag(PI.ui.dollPoint(), cellPoint(c)); }
  H.demoDoll = demoDoll;
  /** 막히는 조작은 바로 보여 준다. 말은 켤 때마다 두 번까지, 그 뒤에는 움직임만 */
  H.teach = function (key) {
    taught[key] = (taught[key] | 0) + 1; rested = true;
    if (taught[key] <= 2) V.say(key);
    if (key === 'roof_show') demoRoof();
    if (key === 'sun_move_show') H.demoSun();
  };
  /** 빈칸에 벽(상자)을 먼저 놓고 그 위에 지붕을 얹는 움직임 한 번. 진짜로 놓이지는 않는다 */
  function demoRoof() {
    var c = S.freeCell(), X = PI.fx; if (!c) return;
    PI.ui.setView('iso');
    var a = PI.ui.center('b-box'), b = PI.ui.center('b-roof'), p = cellPoint(c, 0), q = cellPoint(c, 1), ms = PI.ms('t-hand') * 2.8, t0 = 0;
    go([{ p: a, at: 0 }, { p: a, press: true, at: .06 }, { p: p, press: true, at: .4 }, { p: p, at: .46 }, { p: b, at: .58 }, { p: b, press: true, at: .63 }, { p: q, press: true, at: .92 }, { p: q, at: 1 }], ms, 1);
    function way(m, n, k) { k = Math.max(0, Math.min(1, k)); k = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k); return [m[0] + (n[0] - m[0]) * k - X.off[0], m[1] + (n[1] - m[1]) * k - X.off[1]]; }
    ghost = PI.run(function (t) {
      t0 = t0 || t; var k = (t - t0) / ms; if (k > 1.2) return false;
      X.demo = [{ piece: { id: 'box', r: 0, color: S.defs.box.defaultColor }, p: way(a, p, (k - .06) / .34) }];
      if (k > .63) X.demo.push({ piece: { id: 'roof', r: 0, color: S.defs.roof.defaultColor }, p: way(b, q, (k - .63) / .29) });
      X.redraw(); return true;
    });
  }
  function demoTurn() {
    var b = S.byUid(PI.ui.active()), f = [], L = R.L; if (!b) return;
    for (var i = 0; i <= 6; i++) { var a = -.55 + i / 6 * Math.PI / 2; f.push({ p: off(L.at(b.x + .5 + Math.cos(a) * .9, b.y + .5 + Math.sin(a) * .9, b.z + .2)), at: i / 6, press: true }); }
    go(f, PI.ms('t-hand'), times());
  }
})();
