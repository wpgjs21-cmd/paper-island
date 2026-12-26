/* 자라는 섬: 카드를 해내면 손 흔들기 → 1초 뒤 선물 (15번 문서 3절). 한 카드에 하나, 언제나 같은 것이 온다. 뽑기가 아니다.
   받은 것은 settings.play.got에만 적는다. 못 받은 것은 어디에도 보이지 않고, 몇 개인지 세지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, L = PI.live, V = PI.voice, Q = PI.rain, C = PI.css, K = PI.cards;
  var GIFT = { card_rain_dry: 'cat', card_boat_path: 'bridge', card_draw_wall: 'butterfly', card_rain_inside: 'frog', card_three_windows: 'bird', card_name_sign: 'flag', card_snail_side: 'babysnail', card_two_floor: 'dome', card_one_color: 'colors2', card_shadow_long: 'tree', card_shadow_touch: 'rabbit', card_shadow_draw: 'hedgehog', card_shadow_short: 'lamp', card_shade_both: 'dog', card_stamp_path: 'stamps2', card_color_doll: 'firefly', card_shadow_animal: 'squirrel', card_garden: 'bee', card_free: 'duck' };
  var G = PI.gift = { busy: false, of: GIFT }, NONE = {}, hide = null, saidAgain = false, todo = null, timer = 0, count = null, last = null, wait = 0;
  var $ = function (id) { return document.getElementById(id); };
  G.all = function () { var p = PI.story && PI.story.play; return !PI.story || PI.story.quiet || !p || !p.intro ? NONE : p.got || NONE; };
  G.has = function (k) { return k in G.all() && hide !== k; };
  G.any = function () { return ['bridge', 'flag', 'dome', 'tree', 'lamp'].some(G.has); };

  /* ---------- 온다 ---------- */
  PI.on('won', function (card) {
    var k = GIFT[card], rain = K.isRain(), t0 = performance.now(); if (!k || PI.story.quiet) return; clearInterval(timer); todo = k;
    timer = setInterval(function () {             // 손 흔들기가 끝나고, 비 카드는 해가 난 뒤에. 말이 이어지면 조금 더 기다린다
      if (PI.night.on || PI.intro.on) { if (performance.now() - t0 > 60000) clearInterval(timer); return; }
      if (K.waving() || (rain && (Q.locked() || Q.state === 'result')) || (V.busy() && performance.now() - t0 < 12000)) return;
      clearInterval(timer); setTimeout(function () { if (todo === k) { todo = null; G.give(k); } }, cfg.giftAfter);
    }, 200);
  });
  function drop(k, done) {                       // 새 종이가 하늘에서 내려와 서랍으로 간다
    var to = PI.ui.center('drawer'), o = PI.fx.off, w = R.L.w, h = R.L.h, side = to[0] - o[0] < 0, e = side ? [-R.L.W * .6, h * .5] : [w * .5, h + R.L.W * .5], a = [w * .5, -R.L.W * .6], m = [w * .5, h * .34];
    L.add({ ms: 2100, still: .45, done: done, draw: function (c, t) {
      var q = t < .4 ? Math.sin(t / .4 * Math.PI / 2) : 1, z = t > .66 ? Math.pow((t - .66) / .34, 2) : 0, x = a[0] + (m[0] - a[0]) * q + (e[0] - m[0]) * z + Math.sin(t * 9) * R.L.W * .12 * (1 - z), y = a[1] + (m[1] - a[1]) * q + (e[1] - m[1]) * z; c.translate(x, y); c.rotate(Math.sin(t * 8) * .1);
      if (k === 'colors2') [['orange', -.3], ['white', .3]].forEach(function (n) { c.save(); c.translate(n[1] * R.L.W, 0); c.rotate(n[1] * .5); PI.pic.kit.cut(c, PI.pic.kit.box(-R.L.W * .27, -R.L.W * .27, R.L.W * .54, R.L.W * .54, 6), C('c-' + n[0] + '-light'), 7); c.restore(); });
      else if (k === 'stamps2') ['fish', 'bird', 'mushroom'].forEach(function (n, i) { c.save(); c.translate((i - 1) * R.L.W * .5, 0); c.scale(R.L.W / 230, R.L.W / 230); var p = PI.stamp.path(n); c.strokeStyle = C('edge'); c.lineWidth = 12; c.lineJoin = 'round'; c.stroke(p); c.fillStyle = C('c-' + ['blue', 'yellow', 'red'][i] + '-light'); c.fill(p, 'evenodd'); c.restore(); });
      else R.pieceAt(c, { id: k, r: 0, color: S.defs[k].defaultColor }, [0, 0]);
    } });
  }
  function bounce(id) { var e = $(id); PI.sfx('tong', 1); if (e && !e.hidden && e.animate && !PI.reduced()) e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18) translateY(-10px)' }, { transform: 'scale(.94)' }, { transform: 'scale(1.1) translateY(-5px)' }, { transform: 'scale(1)' }], 900); }
  function button(k) { return k === 'colors2' ? 'c-orange' : k === 'stamps2' ? 'stamp' : 'b-' + k; }
  function say(l) { var n = 0; (function go() { if (V.busy() && n++ < 40) { setTimeout(go, 250); return; } if (l.length > 1) V.chain(l); else V.say(l[0]); })(); }
  G.give = function (k) {
    var pal = PI.friend.is(k), first = !Object.keys(G.all()).some(PI.friend.is);
    if (!PI.story.got(k)) {                       // 또 했다: 친구는 재주를, 새 종이는 서랍에서 통통
      if (pal) PI.friend.trick(k); else { if (k in S.defs) PI.ui.showPart(k); bounce(button(k)); } if (!saidAgain) { saidAgain = true; say(['gift_again']); } return;
    }
    if (pal) { PI.friend.sync(k); PI.sfx('up'); say(first && !V.knows('friend_ask') ? ['friend_' + k, 'friend_ask'] : ['friend_' + k]); return; }
    hide = k; G.busy = true; PI.sfx('up'); say([k === 'colors2' ? 'gift_color' : k === 'stamps2' ? 'gift_stamp' : 'gift_piece']);
    function done() { if (hide !== k) return; hide = null; G.busy = false; PI.ui.sync(); if (k in S.defs) PI.ui.showPart(k); bounce(button(k)); }
    drop(k, done); setTimeout(done, 2600);
  };

  /* ---------- 했으면 온다(3-1): 잘했는지 보지 않고 손을 움직인 만큼만 센다 ---------- */
  var DO = {
    card_boat_path: function (n) { return n.path + n.floor + n.floorStamp >= 3; }, card_draw_wall: function (n) { return n.line + n.stamp >= 3; }, card_shadow_draw: function (n) { return n.line + n.stamp >= 3; }, card_name_sign: function (n) { return n.line + n.stamp >= 2; },
    card_one_color: function (n) { return Object.keys(n.color).some(function (c) { return Object.keys(n.color[c]).length >= 3; }); }, card_stamp_path: function (n) { return n.stamp >= 5; }, card_shadow_animal: function (n) { return n.sun + n.piece + n.line + n.stamp >= 3; },
    card_garden: function (n) { return n.floor + n.floorStamp >= 3; }, card_free: function (n) { return n.sun + n.all >= 5; }
  };
  function start() { count = { path: 0, floor: 0, floorStamp: 0, line: 0, stamp: 0, piece: 0, sun: 0, all: 0, color: {}, won: false }; last = { pieces: S.pieces, strokes: S.strokes }; clearTimeout(wait); }
  PI.on('card', start); PI.on('fresh', function () { if (count) start(); });
  function look() { clearTimeout(wait); if (!count || count.won || !DO[K.chosen] || !DO[K.chosen](count)) return; wait = setTimeout(function go() { if (PI.input.pressing() || Q.busy() || K.open || K.waving() || PI.input.walking() || PI.night.on) { wait = setTimeout(go, 400); return; } if (count.won || !DO[K.chosen]) return; count.won = true; K.did(); }, cfg.didAfter); }
  PI.on('change', function (w) {
    if (!count) return; var a = last, seen = {}; last = { pieces: S.pieces, strokes: S.strokes }; if (w.undo || w.walk) return; count.all++;
    S.pieces.forEach(function (b) { var o = a.pieces.find(function (q) { return q.uid === b.uid; }); if (o === b) return; if (!o || o.x !== b.x || o.y !== b.y || o.z !== b.z || o.color !== b.color) count.piece++; if ((!o || o.x !== b.x || o.y !== b.y) && (b.id === 'plate' || b.id === 'bridge')) count.path++; if (!o || o.color !== b.color) (count.color[b.color] = count.color[b.color] || {})[b.uid] = 1; });
    S.strokes.forEach(function (s) { if (a.strokes.indexOf(s) >= 0) return; if (s.stamp) { count.stamp++; if (s.on === 'floor') count.floorStamp++; return; } var id = s.g || s; if (s.g && seen[s.g]) return; if (s.g) seen[id] = 1; count.line++; if (s.on === 'floor') count.floor++; }); look();
  });
  PI.on('sun', function () { if (count) { count.sun++; look(); } });
})();
