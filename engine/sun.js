/* 하늘의 해 (14번 문서 3절). 섬 뒤쪽 네 자리에만 붙고, 끌면 자리가 바뀌는 순간 그림자도 바뀐다.
   5회부터 톡 누르면 작은 구름이 덮고 그림자 예상 그림 둘이 뜬다. 고른 그림은 쪽지로만 쓰고 견주거나 적지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, V = PI.voice, A = PI.art, KEYS = ['lh', 'll', 'rh', 'rl'];
  /* state: off(아직 해가 없음) | out | cover(구름이 덮음) | away(비가 오는 중). g = 그림자가 자란 정도, decor = 꾸밈 그림자 */
  var U = PI.sun = { state: 'off', on: false, g: 0, decor: 1, asking: false, movedAt: 0, touched: false, places: {} };
  var el = null, stop = null, grab = null, at = [0, 0], coverAt = Infinity, asked = 0, told = 0, results = 0, timer = 0, dark = false, turn = 0;

  U.init = function () {
    el = document.getElementById('sun');
    el.innerHTML = '<svg id="sun-in" viewBox="0 0 110 110" aria-hidden="true">' + A.bigSun() + '</svg><svg id="sun-cloud" viewBox="-2 8 116 82" aria-hidden="true">' + A.whiteCloud() + '</svg>';
    setInterval(watch, 500);
  };
  /** 해가 있는 회인가(4회부터). 작품에 적힌 sun이 아니라 이야기 회로 정한다 */
  U.has = function () { return !PI.story.quiet && PI.story.visit() >= 4; };
  U.covered = function () { return U.state === 'cover'; };
  /** 해가 다 나와 있고 덮이지 않았고 비도 안 온다: 그림자를 보고 판정해도 되는 때 */
  U.lit = function () { return U.state === 'out' && U.g >= 1 && !dark && PI.rain.state === 'idle'; };
  function key() { return S.sun || 'lh'; }
  function set(state) { U.state = state; U.on = state !== 'off'; U.sync(); }
  function grow(to, ms, done) {
    if (stop) stop(); var a = U.g, d = U.decor;
    stop = PI.tween(PI.reduced() ? 0 : ms, function (_, k) { k = k === undefined ? 1 : k; U.g = a + (to - a) * k; U.decor = d * (1 - k); R.all(); }, function () { stop = null; U.g = to; U.decor = 0; R.all(); if (done) done(); });
  }
  function seen() { U.places[key()] = 1; }
  U.many = function () { return Object.keys(U.places).length > 1; };

  /** 이야기가 새로 시작될 때 */
  U.begin = function () {
    var v = U.has() && !PI.intro.on ? PI.story.visit() : 0, open = PI.story.opening();
    if (stop) stop(); stop = null; clearTimeout(timer); fold(); turn++; U.touched = false; coverAt = Infinity; dark = false; grab = null;
    if (v === 4 && open) S.sun = 'lh'; if (v === 5 && open) S.sun = 'rl'; if (v === 6 && open) S.sun = 'll';
    if (v < 4 || (v === 4 && open)) { U.g = 0; U.decor = 1; set('off'); }
    else if (v === 5 && open) { U.g = U.decor = 0; set('cover'); }
    else { U.g = 1; U.decor = 0; set('out'); seen(); }
    R.all();
  };
  /** 4회: 처음으로 떠오른다 */
  U.rise = function (done) {
    if (U.state !== 'off') { if (done) done(); return; }
    S.sun = 'lh'; U.g = 0; set('out'); seen(); grow(1, cfg.sunRise, done);
    if (!PI.reduced() && el.animate) el.animate([{ translate: '0 ' + R.L.W * 2.4 + 'px', opacity: 0 }, { opacity: 1, offset: .25 }, { translate: '0 0', opacity: 1 }], { duration: cfg.sunRise, easing: 'ease-out' });
  };

  /* ---------- 자리 ---------- */
  /** 해 자리의 한가운데(놀이판 px). 구석 단추와 판 끝을 비켜난다. 높은 것과 낮은 것은 세로로 1칸 넘게 떨어진다 */
  U.spot = function (k) {
    var L = R.L, W = L.W, a = L.at(0, 0, 0), s = k.charAt(0) === 'l' ? -1 : 1, m = cfg.sunHit + 2, b = document.getElementById('sound'), bx = b.offsetLeft + b.offsetWidth, by = b.offsetTop + b.offsetHeight;
    function fit(x) { return Math.max(m, Math.min(L.w - m, x)); }
    var hx = fit(a[0] - 1.7 * W), hy = Math.max(m, a[1] - 1.2 * W);
    if (hx - m < bx && hy - m < by) hy = by + m;                        // 소리 단추 아래로
    var ly = Math.max(a[1] + .35 * W, hy + 1.1 * W);
    return k.charAt(1) === 'h' ? [fit(a[0] + s * 1.7 * W), hy] : [fit(a[0] + s * 3.1 * W), ly];
  };
  U.sync = function () {
    if (!el || !R.L) return;
    var show = U.on && U.has() && R.view === 'iso' && !dark && !PI.intro.on;
    el.hidden = !show; el.classList.toggle('away', U.state === 'away'); el.classList.toggle('covered', U.state === 'cover'); el.classList.toggle('held', !!grab && grab.moved);
    if (!grab || !grab.moved) at = U.spot(key());
    el.style.left = at[0] + 'px'; el.style.top = at[1] + 'px';
  };
  /** 창 좌표가 해 위인가 */
  U.hit = function (x, y) { return !!el && !el.hidden && (U.state === 'out' || U.state === 'cover') && Math.hypot(x - PI.fx.off[0] - at[0], y - PI.fx.off[1] - at[1]) <= cfg.sunHit; };
  U.center = function (k) { var p = k ? U.spot(k) : at; return [p[0] + PI.fx.off[0], p[1] + PI.fx.off[1]]; };

  /* ---------- 끌기와 누르기 ---------- */
  U.grab = function (x, y) { grab = { dx: at[0] - x, dy: at[1] - y, from: key(), moved: false }; U.touched = true; };
  U.move = function (x, y) {
    if (!grab) return; grab.moved = true;
    at = [Math.max(20, Math.min(R.L.w - 20, x + grab.dx)), Math.max(20, Math.min(R.L.h - 20, y + grab.dy))];
    var best = null, far = 1e9;
    KEYS.forEach(function (k) { var p = U.spot(k), d = Math.hypot(at[0] - p[0], at[1] - p[1]) - (k === key() ? 6 : 0); if (d < far) { far = d; best = k; } });
    if (best !== key()) { S.sun = best; seen(); R.all(); }
    U.sync();
  };
  U.drop = function (moved) {
    if (!grab) return; var from = grab.from; grab = null; U.sync();
    if (key() !== from) { U.movedAt = performance.now(); PI.keep.save(); PI.emit('sun'); } else if (!moved) U.tap();
  };
  U.tap = function () {
    U.touched = true;
    if (PI.story.visit() === 4) PI.coach.teach('sun_move_show');
    else if (U.state === 'cover') U.clear(); else if (U.state === 'out') U.cover();
  };

  /* ---------- 구름이 덮고, 비킨다 ---------- */
  U.cover = function () {
    if (U.state !== 'out') return;
    fold(); turn++; set('cover'); coverAt = performance.now(); grow(0, 300);
    if (S.doll && !PI.open.on) U.ask(false);
  };
  /** 예상 그림 둘. 말은 5회의 여는 장면과 그 뒤 처음 한 번만 */
  U.ask = function (open) {
    if (U.state !== 'cover' || !S.doll) return;
    U.asking = true; coverAt = performance.now();
    PI.cards.fold(); PI.ui.setView('iso'); PI.ui.note(null); PI.ui.cards(true, 'shade');
    if (open || (!asked && !V.knows('shadow_predict_ask', cfg.fullVoiceRains))) { if (!open) asked++; V.say('shadow_predict_ask'); }
  };
  /** 고른 그림은 어느 쪽 쪽지를 붙일지에만 쓴다 */
  U.pick = function (which) {
    if (!U.asking) return;
    U.asking = false; PI.ui.note(which); clearTimeout(timer); timer = setTimeout(U.clear, PI.ms('t-card') + 200);
  };
  function fold() { if (U.asking) { U.asking = false; PI.ui.cards(false); } }
  U.clear = function (quiet) {
    if (U.state !== 'cover') return;
    clearTimeout(timer); fold(); set('out'); seen(); var me = ++turn;
    grow(1, cfg.sunGrow, function () { if (me !== turn) return; PI.emit('sunout'); if (quiet !== true) result(me); });
  };
  /** 결과를 보고 듣는 동안에는 카드를 펼치지 않는다 */
  function hush(ms) { PI.open.quiet = Math.max(PI.open.quiet, performance.now() + ms); }
  /* 무엇을 골랐든, 고르지 않았든 여기서부터 똑같다 */
  function result(me) {
    var why = results++ % cfg.whyEvery === 0; hush(why ? 9000 : 4000);
    if (told < 3) { told++; V.say('shadow_result', function (cut) { if (!cut) ask(); }); } else ask();
    function ask() { hush(why ? cfg.whyAfter + 5000 : 1500); if (why) setTimeout(function () { if (me === turn && U.lit() && !V.busy() && !PI.input.pressing()) V.say('rain_result_why'); }, cfg.whyAfter); }
  }
  /** 덮인 채 오래 두면 구름이 저절로 비킨다. 카드가 막힌 채로 남지 않게 언제나 그렇게 한다 */
  function watch() { if (U.state === 'cover' && !dark && !document.hidden && performance.now() - coverAt >= cfg.coverMax && PI.coach.rest() >= cfg.coverRest && !V.busy()) U.clear(); }
  PI.on('change', function () { if (U.asking && !S.doll) fold(); });

  /* ---------- 비와 밤 ---------- */
  U.away = function () { if (U.state === 'off' || U.state === 'away') return; clearTimeout(timer); fold(); turn++; grab = null; set('away'); grow(0, cfg.sunAway); };
  U.back = function () { if (U.state !== 'away') return; set('out'); seen(); grow(1, cfg.sunGrow, function () { PI.emit('sunout'); }); };
  U.night = function (on) {
    if (on) { clearTimeout(timer); fold(); turn++; }
    dark = on; if (U.state === 'off') return;
    if (stop) stop(); stop = null; U.state = 'out'; U.g = on ? 0 : 1; U.decor = 0; U.sync(); R.all(); if (!on) seen();
  };
  /** 작은 그림(보관함)도 해가 있는 회부터는 그 작품의 그림자로 그린다 */
  U.look = function (st, k) { st.sun = k || null; st.light = U.has(); return st; };
})();
