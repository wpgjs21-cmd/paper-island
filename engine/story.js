/* 이야기의 흐름: 몇 회인지, 언제 구름이 오고 카드가 펼쳐지는지 (12번 문서 6-1, 6-2, 6-5).
   settings.play = {intro, since, visit, day, done, skip}. 이야기 회 = visit - skip(14번 문서 1-1). 예상·맞음·카드·횟수·며칠 연속은 적지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, V = PI.voice, Q = PI.rain, A = PI.art;
  var N = PI.story = { play: null, mode: '', quiet: false }, F = {}, spent = 0, lastTouch = 0, moonSaid = false;   // quiet: 옛 기능만 확인할 때 이야기를 끈다
  var $ = function (id) { return document.getElementById(id); };

  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function save(p) { N.play = p; PI.main.saveSettings({ play: p }); }
  /** skip이 없던 저장: 1·2회만 있던 판에서 날이 지나 visit만 커졌을 수 있다. 3회(달팽이)를 건너뛰지 않게 store의 규칙으로 한 번 정해 준다 */
  function full(p) { return p && p.intro && (p.skip === undefined || p.skip === null) ? Object.assign({}, p, { skip: window.PaperStore.storySkip(p) }) : p; }
  function visitOf(p) { p = full(p); return p && p.intro ? p.visit - p.skip : 0; }
  N.visit = function () { return visitOf(N.play); };
  /** 카드 묶음의 회(1~6). 7회부터는 3·4·5·6을 되풀이한다 */
  N.round = function () { var v = N.visit(); return v <= 2 ? v || 1 : (v - 3) % 4 + 3; };
  /** 여는 장면을 아직 안 했나 */
  N.opening = function () { return !!F.open && !F.shown; };
  /** 3회부터는 달팽이가 언제나 판에 있다(3회의 첫 장면에서는 기어 온다). 놓기만 하고, 아이가 무언가 바꾸기 전에는 저장하지 않는다 */
  N.snail = function () { if (!N.quiet && N.visit() >= 3 && !S.snail && !S.test && !PI.intro.on && F.start && !(N.visit() === 3 && N.opening())) S.placeSnail(); };
  /** 말을 줄이는 1회인가 */
  N.first = function () { return !N.quiet && N.visit() === 1; };
  /** 그 회를 논 것으로 친다: 비가 한 번 그침, 카드를 고름, 만진 시간 8분 */
  N.done = function () { if (N.play && N.play.intro && !N.play.done) save(Object.assign({}, N.play, { done: true, day: today() })); };
  function roll() {
    var p = N.play; if (!p || !p.intro || !p.done || p.day === today()) return false;
    save(Object.assign({}, p, { visit: p.visit + 1, done: false, day: today() })); return true;
  }
  PI.on('rained', N.done);
  /** 선물을 받았다고 적는다. 이미 받은 것이면 false. 줄지 않고, 비우는 길은 '처음부터 시작'뿐이다 */
  N.got = function (k) {
    var p = N.play, had = p && p.got || {}, one = {}; if (!p || !p.intro || k in had) return false;
    one[k] = today(); save(Object.assign({}, p, { got: Object.assign({}, had, one) })); return true;
  };

  /* ---------- 켤 때 ---------- */
  N.boot = async function (settings, known) {
    var f = PI.keep.found, old = settings.play || null; N.play = known ? full(old) : old;
    if (!known) { N.mode = f.found ? 'kept' : 'plain'; return; }      // 프롤로그를 봤는지 아직 모른다. 틀지도, 적지도 않는다
    if (N.play && N.play.intro) { N.mode = 'go'; if (!roll() && N.play !== old) save(N.play); }
    else if (!f.found && !f.confirmed) N.mode = 'plain';             // 못 읽었을 뿐일 수 있다. 프롤로그를 틀지 않는다
    else if (f.found && !(await PI.keep.fresh(true))) N.mode = 'kept';  // 있던 섬을 소리 없이 액자에 넣지 못했으면 다음에
    else N.mode = 'intro';
  };
  /* 다른 기기의 설정이 켠 뒤에 왔을 때. 회가 달라지면 그 회의 카드로 맞추되, 카드를 펼쳤거나 골라 놀고 있으면 그대로 둔다 */
  N.canAdopt = function (p) {
    if (!PI.booted || PI.intro.on) return false;
    return visitOf(p) === N.visit() || !(PI.cards.open || PI.cards.chosen || S.test || PI.night.on || PI.shelf.isOpen() || Q.state !== 'idle');
  };
  N.adopt = function (p) {
    var other = visitOf(p) !== N.visit(), hi = F.greeted;
    N.play = full(p) || null; if (N.play !== (p || null)) save(N.play);
    if (!other) return;
    N.mode = N.visit() ? 'go' : 'plain'; roll(); PI.cards.reset(); begin(); F.greeted = hi;
  };
  N.start = function () { if (N.mode === 'intro') PI.intro.start(); else begin(); };
  /** 첫 손길 뒤의 인사 */
  N.greet = function () {
    if (N.mode === 'intro') return;
    var found = PI.keep.found && PI.keep.found.found;
    V.say(found ? 'welcome_back' : 'free_play_start', function () { F.greeted = true; });
  };
  function begin() {
    var p = N.play || {}, now = performance.now();
    F = { start: now, placed: PI.coach.did.placed, rains: Q.count, open: !!p.intro && !p.done && N.visit() <= 6, shown: false, cloud: '', cloudAt: 0, dealt: false, greeted: false, hand: false };
    Q.pressed = false; leave(); PI.open.stop(); PI.open.endAt = 0; PI.sun.begin(); N.snail(); PI.main.syncDoll(); PI.ui.sync(); R.all();
  }
  N.finishIntro = function (since) {
    save({ intro: true, since: since, visit: 1, day: today(), done: false, skip: 0, got: {} });
    N.mode = 'go'; PI.coach.reset(); PI.cards.reset(); begin(); F.greeted = true; PI.main.greeted();
  };

  /* ---------- 부모 줄 ---------- */
  N.line = function () { var p = N.play; return p && p.intro ? '지금 ' + N.visit() + '회 · 다음 날 켜면 ' + (N.visit() + (p.done ? 1 : 0)) + '회' : '아직 프롤로그를 안 봄'; };
  N.nextVisit = function () {
    if (!N.play || !N.play.intro) return false;
    PI.night.end(); PI.intro.stop(); Q.reset(); Q.forget(); save(Object.assign({}, N.play, { visit: N.play.visit + 1, done: false, day: today() }));
    PI.coach.reset(); PI.cards.reset(); moonSaid = false; begin(); N.greet();
    return true;
  };
  /** 처음부터: 지금 섬을 액자에 넣고, 저장이 확인된 뒤에만 이야기와 들은 안내를 비운다 */
  N.restart = async function () {
    PI.night.end(); PI.intro.stop(); PI.shelf.close(); PI.cards.fold();
    if (!(await PI.keep.fresh(true))) return false;
    V.stop(); V.heard = {}; N.play = null; Q.forget(); PI.coach.reset(); PI.cards.reset(); moonSaid = false; PI.coach.awake = 0; spent = 0; $('moonup').hidden = true;
    PI.main.saveSettings({ play: null }); N.mode = 'intro'; PI.intro.start();
    return true;
  };

  /* ---------- 구름이 온다 ---------- */
  function come() {
    var g = $('guest'), p = R.L.at(0, 0, 2.1), a = PI.ui.center('cloud'), w = Math.max(96, Math.min(170, R.L.W * 1.3));
    F.cloud = 'here'; F.cloudAt = performance.now();
    if (!g.firstChild) g.innerHTML = '<svg viewBox="0 6 90 86" aria-hidden="true">' + A.cloud() + '</svg>';
    g.style.width = w + 'px'; g.style.left = p[0] + 'px'; g.style.top = Math.max(w * .5, p[1]) + 'px'; g.hidden = false;
    if (PI.reduced() || !g.animate) return;
    var r = g.getBoundingClientRect();
    g.animate([{ translate: (a[0] - r.left - r.width / 2) + 'px ' + (a[1] - r.top - r.height / 2) + 'px', scale: .4 }, { translate: '0 0', scale: 1 }], { duration: 1600, easing: 'ease-out' });
  }
  function leave() { $('guest').hidden = true; if (F.cloud === 'here') F.cloud = 'gone'; }
  N.cloudGone = leave; N.cloudCome = function () { if (!Q.pressed && !N.cloudHere()) come(); };
  N.cloudHere = function () { return !$('guest').hidden; };
  N.resize = function () { if (!$('guest').hidden) { var p = R.L.at(0, 0, 2.1), g = $('guest'); g.style.left = p[0] + 'px'; g.style.top = Math.max(g.offsetHeight * .7, p[1]) + 'px'; } };

  /** 손길. 10초 안에 이어진 시간만 만진 시간으로 친다 */
  N.touch = function (t) { if (lastTouch && t - lastTouch < 10000) spent += t - lastTouch; lastTouch = t; if (spent >= cfg.playedEnough) N.done(); };

  /** 쉬는 동안 0.25초마다(coach가 부른다). 이번 쉼을 썼으면 true */
  N.tick = function (t, first, touched, rested) {
    if (N.quiet || !N.play || !N.play.intro || PI.intro.on || PI.night.on || PI.shelf.isOpen()) return false;
    var rest = t - touched, idle = Q.state === 'idle', d = PI.cards;
    if (PI.coach.awake >= cfg.moonAfter && $('moonup').hidden) { $('moonup').hidden = false; PI.pic.on($('moonup').firstChild, 120, 120, PI.pic.moon); PI.ui.appear($('moonup')); }
    if (F.open && N.visit() >= 3) {                                  // 3~6회의 여는 장면(open.js)
      if (!F.shown && idle && F.greeted && rest >= cfg.openWait && !PI.ui.dragging) { PI.open.start(N.visit()); F.shown = true; return true; }
      if (PI.open.on || PI.open.tick(t, touched)) return true;
    }
    if (F.open && N.visit() <= 2 && !F.cloud) {
      if (Q.pressed) { F.cloud = 'gone'; F.cloudAt = t; }            // 먼저 눌렀으면 오는 장면을 건너뛴다
      else if (N.visit() === 1 ? idle && rest >= cfg.openRest && (PI.coach.did.placed - F.placed >= cfg.openPieces || t - F.start >= cfg.openAfter) : idle && F.greeted) {
        come(); if (N.visit() === 1) { V.say('open_cloud', function () { F.cloudAt = performance.now(); }); return true; }
      }
    }
    if (F.cloud === 'here' && N.visit() === 1 && !F.hand && idle && t - Math.max(touched, F.cloudAt) >= cfg.openHand) { F.hand = true; PI.coach.pointAt('cloud'); return true; }
    if (d.open) { d.tick(t, touched, rested); return true; }
    if (!idle || PI.ui.dragging) return false;
    if (!F.dealt && !d.chosen) {
      var go, from = Math.max(first, F.start);
      if (F.open && N.visit() === 1) go = Q.count > F.rains ? !rested && t - Math.max(touched, Q.idleAt) >= cfg.dealRest : F.cloudAt && t - F.cloudAt >= cfg.dealLong && rest >= cfg.dealRest;
      else if (F.open && N.visit() >= 3) go = PI.open.endAt && t - PI.open.endAt >= cfg.dealAfter && t >= PI.open.quiet && t - Math.max(touched, Q.idleAt) >= cfg.dealRest;
      else go = F.greeted && !rested && t >= PI.open.quiet && t - from >= cfg.dealAfter && t - Math.max(touched, Q.idleAt) >= cfg.dealRest;
      if (go && d.show('cards')) { F.dealt = true; return true; }
    }
    if (d.tick(t, touched, rested)) return true;
    if (!moonSaid && !rested && !$('moonup').hidden && rest >= cfg.dealRest) { moonSaid = true; V.say('moon_ask'); return true; }
    return false;
  };
  /** 2회부터는 카드가 첫 권유다. 그때까지 다른 권유가 그 쉼을 먼저 쓰지 않는다 */
  N.holds = function () { return !N.quiet && N.visit() > 0 && !(F.open && N.visit() === 1) && !F.dealt && !PI.cards.chosen; };
  /** 아이가 스스로 카드를 펼쳤으면 저절로 다시 펼치지 않는다 */
  N.dealt = function () { F.dealt = true; };
  /* 끄지 않고 화면만 껐다 다음 날 켠 때도 새 회로 넘어간다 */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !PI.booted || N.quiet || PI.intro.on || !roll()) return;
    PI.night.end(); Q.reset(); Q.forget(); PI.coach.reset(); PI.cards.reset(); PI.coach.awake = 0; moonSaid = false; $('moonup').hidden = true; begin(); PI.main.greetAgain();
  });
})();
