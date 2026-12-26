/* 시작과 연결. 순서: 자료 읽기 → 화면 틀 → 저장된 섬 불러오기 → 놀기 */
(function () {
  'use strict';
  var PI = window.PI, S = PI.scene, R = PI.render, U = PI.ui, X = PI.fx, V = PI.voice, Store = window.PaperStore;
  var M = PI.main = {}, touched = false, greeted = false, settings = null;
  PI.booted = false;

  /** 원본 JSON을 먼저 읽고, 안 되면 내장 사본(data.js). 로컬 파일(file://)은 fetch가 늘 막혀 바로 사본을 쓴다 */
  async function load() {
    PI.dataFrom = '내장 사본';
    if (location.protocol === 'file:') return PI.builtin;
    try {
      var r = await Promise.all(['data/pieces.json', 'voice/ko.json'].map(function (u) { return fetch(u).then(function (q) { if (!q.ok) throw new Error(q.status); return q.json(); }); }));
      PI.dataFrom = '원본 파일';
      return { pieces: r[0], ko: r[1] };
    } catch (e) { return PI.builtin; }
  }

  /** 인형 그림을 장면의 인형 자리에 맞춘다. glide면 미끄러지듯 옮긴다 */
  M.syncDoll = function (glide) {
    ['doll', 'snail'].forEach(function (who) {
      var d = S[who];
      if (!d) { R.setFig(who, null); return; }
      if (who === 'snail' && PI.open.crawling) return;
      if (who === 'doll' && PI.alive.walking) return;
      var to = { x: d.x + .5, y: d.y + .5, z: S.standHeight(d), level: d.z };
      if (glide && R.view === 'iso' && R[who].on) PI.input.walkTo(to, null, who); else R.setFig(who, to);
    });
  };
  M.refresh = function () { PI.story.snail(); R.rebuild(); M.syncDoll(); PI.draw.redraw(); U.sync(); PI.alive.settle(); };

  PI.on('change', function (w) {
    if (U.sel && !w.keepSel) U.select(null);
    R.rebuild(); M.syncDoll(true); PI.draw.redraw(); U.sync();
    PI.keep.save();                                  // 손을 뗄 때마다
  });

  function resize() {
    var b = document.getElementById('board');
    R.resize(); PI.live.resize(); PI.draw.resize(); X.resize(b); M.syncDoll(); U.thumbs(); U.sync(); PI.shelf.resize(); PI.cards.resize(); PI.story.resize(); PI.sun.sync(); PI.intro.resize(); PI.night.resize();
  }

  /** 첫 손길 뒤에만 말한다. 저장된 섬을 정말 불러왔을 때만 "다시 왔구나" 쪽 문장. 프롤로그 중이면 프롤로그가 말한다 */
  M.firstTouch = function () { touched = true; if (PI.intro.on) PI.intro.touched(); else greet(); };
  M.greeted = function () { greeted = true; };
  M.greetAgain = function () { greeted = touched = false; };
  function greet() {
    if (greeted || !touched || !PI.booted) return;
    greeted = true; PI.story.greet();
  }
  /* 설정은 통째로 넘겨야 하므로 불러온 값에 칸만 더한다. heard = 들은 안내(음성 키 → 들은 횟수) */
  M.saveSettings = function (part) {
    if (!known) { waiting = Object.assign({}, waiting, part); return Promise.resolve(); }     // 원래 설정을 모르는 채 덮지 않는다
    if (later) later = Object.assign({}, later, { sound: V.sound });      // 미뤄 둔 설정이 방금 누른 소리 단추를 되돌리지 않게
    settings = Object.assign({}, settings, { sound: V.sound, heard: Object.assign({}, V.heard) }, part); return Store.saveSettings(settings);
  };
  var known = false, waiting = null;                  // 설정을 읽기 전에는 모르는 것이다. 켜는 중의 소리 단추도 waiting에 모인다
  /** 설정이 늦으면 모르는 채로 시작하고, 온 뒤에 그동안의 것을 더해 적는다 */
  async function readSettings(asked) {
    var s = await Promise.race([asked, new Promise(function (ok) { setTimeout(ok, PI.config.settingsWait); })]);
    if (s) { known = true; return s; }
    (async function () {
      var late = await asked;
      while (!late.play && Store.status().db === 'connecting') late = await Store.loadSettings();
      settings = late; known = true; if (late.sound === false) V.setSound(false);
      Object.keys(late.heard || {}).forEach(function (k) { V.heard[k] = (V.heard[k] || 0) + late.heard[k]; });
      if (!take(late)) later = late;
      if (waiting) M.saveSettings(waiting);
    })();
    return {};
  }
  /** 켠 뒤에 온 설정을 받아 쓴다. 지금 받을 수 없으면 false. 그동안 이쪽에서 적은 것은 store가 칸별로 합친다 */
  var later = null;
  function take(s) {
    if (!known || !PI.story.canAdopt(s.play)) return false;
    settings = s; V.setSound(s.sound !== false);
    Object.keys(s.heard || {}).forEach(function (k) { V.heard[k] = Math.max(V.heard[k] || 0, s.heard[k]); });
    PI.story.adopt(s.play); U.sync(); return true;
  }
  Store.onSettings(function (s) { var ok = take(s); later = ok ? null : s; return ok; });
  function again() { PI.keep.ask(); if (later && take(later)) later = null; }
  M.saveSound = function () { return M.saveSettings(); };
  PI.on('heard', M.saveSound);

  async function boot() {
    var $ = function (id) { return document.getElementById(id); };
    PI.emit('ready', await load());
    PI.paper.init();
    U.build();
    R.init($('cv')); PI.draw.init($('ink')); X.init($('fx')); PI.live.init(); PI.shelf.init(); PI.sun.init(); PI.diag.init($('diag')); PI.coach.init($('hand'));
    PI.input.init($('board'));
    resize();
    new ResizeObserver(resize).observe($('board'));
    await Store.init();
    var asked = Store.loadSettings();
    await PI.keep.resume();
    settings = await readSettings(asked); V.setSound(settings.sound !== false && V.sound);
    Object.keys(settings.heard || {}).forEach(function (k) { V.heard[k] = (V.heard[k] || 0) + settings.heard[k]; });
    await PI.story.boot(settings, known);
    if (known && waiting) M.saveSettings(waiting);
    M.refresh();
    PI.booted = true; $('app').classList.remove('waiting'); PI.diag.show(); PI.story.start(); again(); setInterval(again, 1000);
    document.documentElement.dataset.ready = '1';
    greet();
  }
  boot();
})();
