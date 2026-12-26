/* 종이배와 오늘의 카드 (12번 문서 6-6, 6-7). 배를 누르면 언제나 카드와 달이 나온다.
   고른 카드와 이룬 카드는 저장하지 않는다. 세지도 않는다. 이루어지면 인형이 손을 흔들 뿐이다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, G = PI.pic, V = PI.voice, Q = PI.rain;
  var K = PI.cards = { chosen: null, open: '', helped: false }, B = PI.boat = { cargo: false, pose: null };   // open: '' | cards | all | pair
  var SETS = [['card_rain_dry', 'card_boat_path', 'card_draw_wall', 'card_free'], ['card_rain_inside', 'card_three_windows', 'card_name_sign', 'card_free']];
  var RAIN = { card_rain_dry: 1, card_rain_inside: 1 }, JUDGED = { card_rain_dry: 1, card_rain_inside: 1, card_three_windows: 1 };
  var chosenAt = 0, quietAt = 0, picked = false, win = null, asked = {}, built = false, lastWin = '', folded = false, saidChoose = false, waveEnd = null;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 배 ---------- */
  B.draw = function () {
    var cv = $('boat-cv'); if (!cv || !R.L) return;
    var here = !S.doll && !(PI.ui.dragging && $('home').classList.contains('away'));
    G.on(cv, 200, 140, function (c) { G.boat(c, { doll: here ? B.pose || {} : null, cargo: B.cargo, chosen: K.open ? null : K.chosen, wet: 0 }); });
  };
  /** 인형이 팔을 들어 세 번 흔든다. 섬에 있으면 섬에서, 배에 있으면 배에서. 줄인 움직임이면 든 채로 있는다 */
  K.wave = function (done) {
    if (waveEnd) waveEnd();
    var isle = !!S.doll, t0 = 0, stop = null, over = false, ms = cfg.waveMs;
    function put(a) { var p = a === null ? null : { arm: a }; if (isle) R.setPose(p); else { B.pose = p; B.draw(); } }
    function end() { if (over) return; over = true; waveEnd = null; if (stop) stop(); clearTimeout(tm); put(null); if (done) done(); }
    waveEnd = end; put(0);
    var tm = setTimeout(end, ms + 60);
    if (!PI.reduced()) stop = PI.run(function (t) { t0 = t0 || t; if (over) return false; put(Math.sin((t - t0) / ms * Math.PI * 6) * 20); return t - t0 < ms; });
  };

  K.waving = function () { return !!waveEnd; };

  /* ---------- 펼치기 ---------- */
  K.set = function () { return SETS[((PI.story.visit() || 1) + 1) % 2]; };
  K.can = function () { return !PI.night.on && !PI.intro.on && !PI.shelf.isOpen() && !Q.locked() && Q.state !== 'predict'; };
  /** 배 옆에 자리가 모자라면(작은 화면) 배를 잠깐 숨기고 폭을 다 쓴다. 어느 때나 96px 아래로 줄이지 않는다 */
  function place() {
    var el = $('deal'), bd = $('board'), n = el.children.length, w0 = K.open === 'pair' ? 120 : 170, gap = 12, side = $('boat').offsetWidth + 24;
    var room = bd.clientWidth - side - 12, w = (room - gap * (n - 1)) / n, tight = w < 100;
    if (tight) { side = 6; room = bd.clientWidth - 12; gap = 6; w = (room - gap * (n - 1)) / n; }
    w = Math.max(96, Math.min(w0, w));
    bd.classList.toggle('tight', tight);
    el.style.left = side + 'px'; el.style.width = room + 'px'; el.style.gap = gap + 'px';
    if (K.open === 'pair' && !tight) el.style.justifyContent = 'flex-start'; else el.style.justifyContent = 'center';
    Array.prototype.forEach.call(el.children, function (b) {
      var card = !!b.dataset.card; b.style.width = Math.floor(card ? w : Math.min(120, w)) + 'px'; b.style.height = Math.floor(card ? Math.max(96, w * 190 / 170) : Math.min(120, w)) + 'px';
      var cv = b.firstChild;
      if (card) G.on(cv, 150, 150, function (c) { G.art(c, b.dataset.card); }); else G.on(cv, 120, 120, b.id === 'moon' ? G.moon : G.fan);
      b.classList.toggle('up', picked && b.dataset.card === K.chosen); if (card) b.setAttribute('aria-pressed', picked && b.dataset.card === K.chosen);
    });
  }
  var NAME = { card_rain_dry: '비 안 맞게 하기', card_boat_path: '배에서 집까지 길', card_draw_wall: '벽에 그림', card_rain_inside: '집 안에 비 오게', card_three_windows: '창문 세 개', card_name_sign: '문패', card_free: '내 마음대로' };
  K.show = function (mode) {
    if (!K.can()) return false;
    PI.ui.clearHold();
    K.open = mode; picked = false; var h = '';
    if (mode === 'pair') h = '<button id="again" aria-label="카드 또 고르기"><canvas></canvas></button>';
    else K.set().forEach(function (k) { h += '<button class="paper card" data-card="' + k + '" aria-label="' + NAME[k] + '"><canvas></canvas></button>'; });
    if (mode !== 'cards') h += '<button id="moon" aria-label="달. 밤이 온다"><canvas></canvas></button>';
    $('deal').innerHTML = h; $('deal').hidden = false; place(); PI.ui.appear($('deal')); B.draw();
    if (mode !== 'pair' && !saidChoose) { saidChoose = true; V.say('card_choose'); } else if (mode === 'pair') V.say('again_or_moon');
    return true;
  };
  K.fold = function () { if (!K.open) return; K.open = ''; $('deal').hidden = true; $('deal').innerHTML = ''; $('board').classList.remove('tight'); B.draw(); };
  K.resize = function () { if (K.open) place(); B.draw(); };
  /** 손이 닿은 곳이 카드가 아니면 조용히 접고, 만지던 일은 그대로 이어진다 */
  K.down = function (t) { folded = false; if (K.open && !(t.closest && t.closest('#deal'))) { folded = true; K.fold(); } };

  function choose(key) {
    var fresh = K.chosen !== key; K.chosen = key; picked = true; quietAt = 0;
    if (fresh) { chosenAt = performance.now(); K.helped = false; built = false; lastWin = ''; win = null; }
    place(); PI.story.done();
    V.say(key, function () { quietAt = performance.now(); });
  }
  K.press = function (el) {
    if (el.dataset.card) choose(el.dataset.card);
    else if (el.id === 'deck') { if (!folded) K.show('all'); folded = false; }
    else if (el.id === 'again') K.show('cards');
    else if (el.id === 'moon' || el.id === 'moonup') PI.night.start();
  };
  K.reset = function () { K.fold(); K.chosen = null; K.helped = false; picked = saidChoose = built = false; win = null; asked = {}; lastWin = ''; if (waveEnd) waveEnd(); B.pose = null; B.draw(); };

  /* ---------- 이루어졌나. 예상 쪽지는 보지 않는다 ---------- */
  function won() { win = win || { key: K.chosen, at: performance.now() }; }
  /** 비의 결과가 나온 때. key = 비가 시작될 때 고르고 있던 카드 */
  K.inside = function () { var d = S.doll, b = d && S.at(d.x, d.y, d.z), st = b && S.def(b).stand; return !!(st && st.inside); };
  K.judgeRain = function (key, last, inside) {
    var ok = false;
    if (!S.doll || !key || key !== K.chosen) return false;
    if (key === 'card_rain_dry') ok = last === 'dry';
    if (key === 'card_rain_inside') ok = last === 'wet' && inside;
    if (ok) won();
    return ok;
  };
  PI.on('change', function (w) {
    if (!w.built || w.undo || K.chosen !== 'card_three_windows') return;
    built = true;
    setTimeout(function () {
      var l = S.pieces.filter(function (b) { return b.id === 'window'; }).map(function (b) { return [b.x, b.y, b.z].join(); }).sort(), sig = l.join(' ');
      if (!built || K.chosen !== 'card_three_windows' || l.length < 3 || sig === lastWin || Q.busy() || PI.night.on) return;
      lastWin = sig; won(); K.wave();
    }, cfg.windowWait);
  });
  K.isRain = function () { return !!RAIN[K.chosen]; };

  /** 쉬는 동안 0.25초마다(coach가 부른다). 무언가 했으면 true */
  K.tick = function (t, touched, rested) {
    if (K.open) { if (picked && quietAt && t - Math.max(touched, quietAt) >= cfg.cardStay) K.fold(); return false; }
    if (!K.chosen || asked[K.chosen] || rested || Q.state !== 'idle' || !K.can()) return false;
    var due = JUDGED[K.chosen] ? win && t - Math.max(touched, Q.idleAt, win.at + cfg.waveMs) >= cfg.againAfter : t - chosenAt >= cfg.againLong && t - touched >= cfg.againRest;
    if (!due) return false;
    asked[K.chosen] = true;
    return K.show('pair');
  };
})();
