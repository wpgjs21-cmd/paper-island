/* "비 내려 보기" 진행 (교육설계 가-2, 가-3).
   고른 예상은 쪽지 그림을 띄우는 데만 쓴다. 결과와 견주지 않고, 세지 않고, 저장하지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, X = PI.fx, V = PI.voice;
  /* state: idle | predict(카드) | kept(쪽지 붙는 중) | raining | result | sun | slow(도움 1의 느린 비) */
  var Q = PI.rain = { state: 'idle', count: 0, told: 0, last: null, endAt: 0, changed: false, sawWet: false, sawDry: false, pressed: false, idleAt: 0 };
  var run = 0, timers = [], stopDry = null, stopWet = [], askedNoDoll = false, choseSaid = false, keptSaid = false, sunSaid = false;

  function later(ms, fn) { var me = run; timers.push(setTimeout(function () { if (me === run) fn(); }, ms)); }
  function cancel() { run++; timers.forEach(clearTimeout); timers = []; stopWet.forEach(function (f) { f(); }); stopWet = []; if (stopDry) { stopDry(); stopDry = null; } }
  function guard(fn) { var me = run; return function (cut) { setTimeout(function () { if (me === run) fn(cut); }, 0); }; }

  Q.locked = function () {                 // 비가 오는 3초 동안은 놀이판을 만져도 아무 일이 없다
    if (Q.state === 'slow') { cancel(); X.stopRain(); sun(); return false; }   // 도움 비는 만지면 바로 그친다
    return Q.state === 'kept' || Q.state === 'raining';
  };
  Q.busy = function () { return Q.state !== 'idle'; };

  /** 구름 단추 */
  Q.cloud = function () {
    if (Q.state === 'kept' || Q.state === 'raining' || Q.state === 'slow') return;
    Q.pressed = true;
    if (!S.doll) {
      if (!askedNoDoll) { askedNoDoll = true; V.say('doll_place_ask'); return; }
      start(false); return;
    }
    if (Q.state === 'predict') start(true); else predict();
  };

  function predict() {
    cancel(); dryNow();
    PI.ui.note(null);
    Q.state = 'predict'; Q.changed = false;
    PI.ui.setView('iso'); PI.ui.cards(true);
    var day1 = PI.story.first();
    if (Q.told < (day1 ? 1 : cfg.fullVoiceRains) && !V.knows('rain_predict_ask', cfg.fullVoiceRains)) V.say('rain_predict_ask');
    if (day1) later(cfg.predictHand, function show() { if (V.busy() || PI.input.pressing()) return later(250, show); PI.coach.points(['p-wet', 'p-dry', 'cloud']); });
    else if (!choseSaid && !V.knows('rain_predict_choose')) later(cfg.chooseAfter, function ask() {
      if (V.busy() || PI.input.pressing()) return later(250, ask);
      choseSaid = true; V.say('rain_predict_choose');
    });
  }
  /** 카드를 고름. which는 어느 그림을 쪽지로 붙일지일 뿐이다 */
  Q.pick = function (which) {
    if (Q.state !== 'predict') return;
    cancel(); Q.state = 'kept';
    PI.ui.note(which);
    function go() { start(true); }
    if (!PI.story.first() && !keptSaid && V.can() && !V.knows('rain_predict_kept')) { keptSaid = true; V.say('rain_predict_kept', guard(go)); } else later(PI.ms('t-card') + cfg.keptHold, go);
  };

  function look() {                        // 지금 장면에서 어디가 젖나
    var cells = {}, floors = {};
    for (var x = 0; x < 6; x++) for (var y = 0; y < 6; y++) if (!S.covered(x, y, -1)) cells[x + ',' + y] = 1;
    S.pieces.forEach(function (b) { if (S.def(b).hasFloor && !S.covered(b.x, b.y, b.z)) floors[b.uid] = 1; });
    R.wet.cells = cells; R.wet.floors = floors;
    return !!S.doll && !S.covered(S.doll.x, S.doll.y, S.doll.z);
  }
  function wet(part, v) { R.wet[part] = v; R.all(); if (part === 'doll' && X.held) X.redraw(); }
  function pour(slow, ms, wets) {
    PI.ui.setView('iso'); PI.ui.clearHold(); R.setPeek([]); PI.ui.cards(false); PI.ui.sky(PI.story.cloudHere() ? null : 'cloud');   // 섬 위에 온 구름이 있으면 그 구름에서 온다
    X.rain(slow); V.rainOn(ms);
    stopWet.push(PI.tween(PI.reduced() ? 0 : ms * .5, function (k) { wet('ground', k); }));
    if (wets) later(cfg.wetAt, function () { stopWet.push(PI.tween(PI.ms('t-wet'), function (k) { wet('doll', k); })); });
  }

  function start(withDoll) {
    cancel(); dryNow();
    var wets = look(), ms = PI.ms('t-rain');
    Q.state = 'raining'; Q.count++; Q.changed = false;
    var card = PI.cards.chosen;              // 비가 시작될 때 고르고 있던 카드
    if (withDoll) { Q.told++; if (Q.told <= (PI.story.first() ? 1 : cfg.fullVoiceRains) && !V.knows('rain_start', cfg.fullVoiceRains)) V.say('rain_start'); }
    pour(false, ms, wets);
    later(ms, function () {
      X.stopRain(); PI.story.cloudGone(); Q.endAt = performance.now(); PI.emit('rained');
      if (withDoll) result(wets, card); else { Q.last = null; sun(); }
    });
  }

  /* 젖든 안 젖든, 예상과 같든 다르든 여기부터 길이 하나뿐이다. 다른 것은 문장 한 줄과 인형 그림뿐 */
  function result(wets, card) {
    var inside = PI.cards.inside();         // 말하는 동안 인형을 옮겨도 비가 끝난 때의 자리로 본다
    Q.state = 'result'; Q.last = wets ? 'wet' : 'dry';
    if (wets) Q.sawWet = true; else Q.sawDry = true;
    var t0 = performance.now();
    function next() { later(Math.max(cfg.sunAfter, cfg.resultMin - (performance.now() - t0)), sun); }
    V.say(wets ? 'rain_result_wet' : 'rain_result_dry', guard(function (cut) {
      /* 고른 카드가 이루어졌으면 인형이 손을 흔들고, 그다음은 언제나 같은 차례다 */
      if (PI.cards.judgeRain(card, wets ? 'wet' : 'dry', inside)) PI.cards.wave(guard(function () { after(cut); })); else after(cut);
    }));
    function after(cut) {
      if (cut || (Q.told - 1) % cfg.whyEvery) return next();
      later(cfg.whyAfter, function () {
        if (PI.input.pressing() || V.busy()) return next();
        V.say('rain_result_why', guard(next));
      });
    }
  }

  function sun() {
    Q.state = 'sun'; PI.story.cloudGone(); PI.ui.sky('sun');
    if (!PI.story.first() && !sunSaid && !V.knows('rain_stop') && !PI.input.pressing() && !V.busy()) { sunSaid = true; V.say('rain_stop'); }
    var g = R.wet.ground, d = R.wet.doll;
    stopDry = PI.tween(PI.ms('t-dry'), function (_, k) { k = k === undefined ? 1 : k; R.wet.ground = g * (1 - k); wet('doll', d * (1 - k)); }, function () {
      stopDry = null; later(PI.reduced() ? 1500 : 200, function () { PI.ui.sky(null); Q.state = 'idle'; Q.idleAt = performance.now(); });
    });
  }
  function dryNow() { R.wet.ground = R.wet.doll = 0; R.all(); PI.ui.sky(null); }

  /** 도움 1: 느린 비. 물방울이 멈춘 자리에 물 자국이 잠깐 남는다. 결과를 말하지 않고 비 횟수에도 넣지 않는다 */
  Q.slow = function () {
    if (Q.locked() || Q.state === 'predict') return false;
    cancel(); dryNow();
    var ms = PI.ms('t-rain-slow'), wets = look();
    Q.state = 'slow'; pour(true, ms, wets);
    later(ms, function () { X.stopRain(); sun(); });
    return true;
  };

  PI.on('change', function (w) {
    if (!w.built) return;
    Q.changed = true;
    if (Q.state === 'predict') { if (!S.doll) { cancel(); PI.ui.cards(false); Q.state = 'idle'; } return; }
    PI.ui.note(null);
  });
  /** 이야기가 새로 시작될 때 횟수와 '한 번만' 표시를 비운다 */
  Q.forget = function () { Q.count = Q.told = 0; Q.last = null; Q.changed = Q.sawWet = Q.sawDry = Q.pressed = askedNoDoll = choseSaid = keptSaid = sunSaid = false; };
  Q.reset = function () { cancel(); X.stopRain(); dryNow(); PI.ui.cards(false); PI.ui.note(null); Q.state = 'idle'; Q.last = null; };
})();
