/* 프롤로그: 종이배를 밀어 빈 섬에 닿고, 인형을 내려 준다 (12번 문서 6-3).
   놀이판과 배는 놀 때 쓰는 그것이고, 그 둘레에 색종이 바다만 깐다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, V = PI.voice, G = PI.pic, C = PI.css, B = PI.boat;
  var P = PI.intro = { on: false, scene: 0 }, k = 0, k0 = 0, stop = null, clock = 0, last = 0, begun = 0, since = '', touchedOnce = false, waved = 0, shown = 0, ready = null, hush = false, run = 0;
  var BIG = 1.3, $ = function (id) { return document.getElementById(id); };
  function now() { return performance.now(); }

  /* ---------- 바다와 배 자리 ---------- */
  /** 배가 갈 길의 길이. 오른쪽 끝은 건너뛰기 단추 자리를 비운다 */
  function far() { var r = $('board').getBoundingClientRect(); return Math.max(150, innerWidth - 132 - 200 * BIG - r.left - 12); }
  function put(s) { $('boat').style.transform = k === 1 && s === 1 ? '' : 'translateX(' + (1 - k) * far() + 'px) scale(' + s + ')'; }
  function sea() {
    var r = $('boat'), b = $('board').getBoundingClientRect(), base = b.top + r.offsetTop + r.offsetHeight, w = innerWidth + 40;
    [['sea-a', .34, 'c-blue-top', 150, 0], ['sea-b', .66, 'c-blue-light', 190, 60], ['sea-c', 0, 'c-blue-dark', 170, 30]].forEach(function (q) {
      var cv = $(q[0]), y = q[0] === 'sea-c' ? base - 24 : innerHeight * q[1], h = innerHeight - y + 20;
      cv.style.top = y + 'px'; cv.style.width = w + 'px'; cv.style.height = h + 'px'; G.wave(cv, w, h, C(q[2]), q[3], q[4]);
    });
  }
  P.resize = function () { if (!P.on) return; if (P.scene < 3) { sea(); put(P.scene === 1 ? BIG : 1); } };

  /* ---------- 장면 1: 바다 ---------- */
  P.start = function (again) {
    if (!PI.booted) return;                              // 섬을 불러오기 전에는 판을 비우지 않는다
    P.stop(); PI.input.cancel(); if (S.bringBack()) PI.main.refresh(); run++; P.on = true; P.scene = 1; P.replay = !!again; k = 0; touchedOnce = false; since = new Date().toISOString(); begun = last = waved = now(); shown = 0; ready = null;
    PI.cards.fold(); PI.ui.clearHold(); PI.ui.setTool('build'); PI.ui.setView('iso'); PI.rain.reset(); PI.story.cloudGone(); V.stop();
    if (again) S.setAside();
    S.reset({ pieces: [], doll: null, strokes: [] }); PI.sun.begin(); PI.main.refresh();
    $('app').classList.add('voyage'); $('sea').hidden = $('sea-c').hidden = $('skip').hidden = false; $('sea').classList.remove('gone'); $('sea-c').classList.remove('gone');
    B.cargo = true; B.pose = null; B.draw(); sea(); put(BIG);
    clearInterval(clock); clock = setInterval(tick, 200);
  };
  function glide(to, ms, done) { if (stop) stop(); var a = k; stop = PI.tween(PI.reduced() ? 0 : ms, function (e) { k = a + (to - a) * e; put(P.scene === 1 ? BIG : BIG + (1 - BIG) * e); }, function () { stop = null; if (done) done(); }); }
  P.grab = function () { if (stop) { stop(); stop = null; } k0 = k; last = now(); };
  P.sail = function (dx) { if (P.scene !== 1) return; last = now(); k = Math.max(0, Math.min(1, k0 - dx / far())); put(BIG); near(); };
  /** 톡 누르면 남은 길의 1/3 */
  P.letGo = function (moved) { last = now(); if (P.scene === 1 && !moved) glide(k + (1 - k) / 3, 600, near); };
  function near() { if (P.scene === 1 && (1 - k) * far() <= cfg.shoreNear) arrive(); }
  /** 손을 뗄 때마다. 소리는 첫 손길이 끝나야 낼 수 있다 */
  P.touched = function () {
    last = now(); if (touchedOnce || hush) return; touchedOnce = true;   // 건너뛰기를 누른 손이면 배 이야기를 꺼내지 않는다
    if (ready) { ready(); ready = null; } else if (P.scene === 1) V.say('pro_boat');
  };
  P.press = function (skip) { last = now(); hush = skip; };
  function tick() {
    if (!P.on || document.hidden) return;
    var t = now(), hold = PI.input.pressing(); if (hold) last = t;
    if (P.scene === 1) {
      if (t - waved > cfg.shipWave && !stop) { waved = t; PI.cards.wave(); }
      if (!touchedOnce) { if (t - Math.max(begun, shown) > (shown ? 9000 : cfg.shipShow)) { shown = t; var r = $('boat').getBoundingClientRect(), y = r.top + r.height * .6, x = r.left + r.width * .5; PI.coach.drag([x, y], [Math.max(r.width * .4, x - far() * .5), y]); } }
      else if (t - last > cfg.shipAuto && !hold && !V.busy() && !stop) arrive();
    } else if (P.scene === 3 && !hold && t - begun > cfg.landMax) land();
    else if (P.scene === 3 && !hold && !V.busy() && t - last > cfg.landWait) {
      last = t; if (!shown) { shown = 1; PI.coach.demoDoll(); } else land();
    }
  }

  /* ---------- 장면 2: 도착 ---------- */
  function arrive() {
    if (P.scene !== 1) return;
    P.scene = 2; PI.coach.hideHand(); var me = ++run, left = 2;
    function part() { if (me === run && !--left) next(); }
    glide(1, 1100, function () {
      if (me !== run) return;
      $('sea').classList.add('gone'); $('sea-c').classList.add('gone'); $('app').classList.remove('voyage'); B.cargo = false; B.draw(); fly();
      setTimeout(part, PI.reduced() ? 300 : cfg.unload);
    });
    function say() { if (me === run) V.say('pro_arrive', part); }
    if (touchedOnce) say(); else ready = say;
  }
  /** 실린 종이는 서랍으로, 색은 색 자리로 */
  function fly() {
    if (PI.reduced()) return;
    var d = $('deck').getBoundingClientRect(), x = d.left + d.width / 2, y = d.top + d.height / 2;
    ['#parts canvas', '#colors i', '#tools .disc'].forEach(function (q, n) {
      document.querySelectorAll(q).forEach(function (e, i) {
        if (!e.animate) return; var r = e.getBoundingClientRect(), o = { duration: 900, delay: n * 260 + i * 70, fill: 'backwards', easing: 'cubic-bezier(.3,.1,.3,1)' };
        if (n === 2) { e.animate([{ opacity: 0 }, { opacity: 1 }], o); return; }
        e.animate([{ translate: (x - r.left - r.width / 2) + 'px ' + (y - r.top - r.height / 2) + 'px', scale: .35, opacity: 0 }, { opacity: 1, offset: .15 }, { translate: '0 0', scale: 1, opacity: 1 }], o);
      });
    });
  }
  function calm() { $('sea').hidden = $('sea-c').hidden = $('skip').hidden = true; $('app').classList.remove('voyage'); B.cargo = false; k = 1; put(1); }
  function next() { if (P.replay) P.stop(); else wish(); }
  P.skip = function () { if (P.scene !== 1 && P.scene !== 2) return; run++; if (stop) { stop(); stop = null; } PI.coach.hideHand(); touchedOnce = true; V.stop(); calm(); next(); };

  /* ---------- 장면 3: 내리기 ---------- */
  function wish() {
    calm(); P.scene = 3; shown = 0; last = begun = now(); PI.ui.sync();
    B.pose = { lean: 9 }; B.draw(); V.say('pro_wish', function () { last = now(); });
  }
  /** 두 번 기다려도 그대로면 인형이 스스로 내린다 */
  function land() {
    var c = !S.height(1, 4) ? [1, 4] : S.freeCell() || [1, 4], b = S.snapshot(), p = PI.ui.dollPoint(), g = R.L.inv(p[0] - PI.fx.off[0], p[1] - PI.fx.off[1] + 40, 0);
    PI.coach.hideHand(); PI.ui.select(null); R.setDoll({ x: g[0], y: g[1], z: 0, level: 0 });
    S.doll = { x: c[0], y: c[1], z: 0 }; S.commit(b);
  }
  PI.on('change', function () {
    if (!P.on || P.scene !== 3 || !S.doll) return;
    end(); PI.story.finishIntro(since); V.say('pro_start');
  });
  function end() { run++; P.on = false; P.scene = 0; clearInterval(clock); PI.coach.hideHand(); B.pose = null; calm(); B.draw(); }
  /** 도중에 그만두기. 다시 보기였으면 하던 섬이 그대로 돌아온다. 아무것도 적지 않는다 */
  P.stop = function () {
    if (!P.on) return;
    if (stop) { stop(); stop = null; } end();
    if (P.replay) { P.replay = false; if (S.bringBack()) PI.main.refresh(); }
    PI.keep.ask();
  };
})();
