/* 단추·카드·쪽지·하늘 등 화면 틀. 무엇을 골랐는지(도구·색·누르고 고른 것)도 여기서 쥔다. */
(function () {
  'use strict';
  var PI = window.PI, S = PI.scene, R = PI.render, X = PI.fx, A = PI.art, V = PI.voice, cfg = PI.config;
  var U = PI.ui = { tool: 'build', eraseFrom: 'build', color: null, pen: 'blue', sel: null };   // sel: {kind:'part',id} | {kind:'piece',uid} | {kind:'doll'}
  var activeUid = 0, $ = function (id) { return document.getElementById(id); };
  var COLOR = { red: '빨강', yellow: '노랑', green: '초록', blue: '파랑', pink: '분홍', purple: '보라' };
  var TOOLS = [['v-iso', '비스듬히 보기'], ['v-top', '위에서 보기'], ['v-front', '앞에서 보기'], ['v-side', '옆에서 보기'], ['draw', '그리기'], ['erase', '지우기'], ['help', '도움 듣기'], ['keep', '작품 보관함 열기']];

  U.build = function () {
    $('views').innerHTML = TOOLS.map(function (t) { return '<button class="disc ' + (t[0].charAt(1) === '-' ? 'see' : t[0]) + '" id="' + t[0] + '" aria-label="' + t[1] + '">' + A.icons[t[0]] + '</button>'; }).join('');
    $('act').innerHTML = '<button id="undo" class="disc wide" aria-label="되돌리기">' + A.icons.undo + '</button><button id="cloud" class="disc wide" aria-label="비 내려 보기">' + A.icons.cloud + '</button>';
    $('parts').innerHTML = S.order.map(function (id) { return '<button class="slot" id="b-' + id + '" data-part="' + id + '" aria-label="' + S.defs[id].name + '"><canvas></canvas></button>'; }).join('');
    $('colors').innerHTML = S.colors.map(function (n) { return '<button class="color" id="c-' + n + '" data-color="' + n + '" aria-label="' + (COLOR[n] || n) + ' 종이"><i style="background:var(--c-' + n + '-light)"></i></button>'; }).join('');
    $('parent').innerHTML = A.icons.parent; $('handle').innerHTML = '<i>' + A.icons.handle + '</i>';
    $('sky-cloud').innerHTML = A.cloud(); $('sky-sun').innerHTML = $('n-sun').firstChild.innerHTML = A.sun(); $('skip').innerHTML = PI.pic.islandIcon; $('board').dataset.view = R.view;
    U.sync();
  };
  function press(id, on) { var e = $(id); if (e && e.getAttribute('aria-pressed') !== String(on)) e.setAttribute('aria-pressed', on); }
  /** 단추의 켜진 모습과 인형 자리·돌리기 손잡이를 지금 상태에 맞춘다 */
  U.sync = function () {
    ['iso', 'top', 'front', 'side'].forEach(function (v) { press('v-' + v, R.view === v); });
    press('draw', U.tool === 'draw'); press('erase', U.tool === 'erase');
    S.order.forEach(function (id) { press('b-' + id, !!U.sel && U.sel.id === id); });
    S.colors.forEach(function (n) { press('c-' + n, (U.tool === 'draw' ? U.pen : U.color) === n); });
    var s = $('sound'); if (s.dataset.on !== String(V.sound)) { s.dataset.on = V.sound; s.innerHTML = V.sound ? A.icons.soundOn : A.icons.soundOff; s.setAttribute('aria-label', V.sound ? '소리 끄기' : '소리 켜기'); }
    $('home').hidden = !!S.doll; PI.boat.draw(); press('home', !!U.sel && U.sel.kind === 'doll');
    placeHandle();
  };
  function placeHandle() {
    var h = $('handle'), b = activeUid && S.byUid(activeUid), L = R.L;
    var show = b && L && U.tool === 'build' && !cfg.twoFinger && S.def(b).rotatable && !U.dragging && (R.view === 'iso' || R.view === 'top');
    h.hidden = !show;
    if (!show) return;
    var p = L.at(b.x + 1.25, b.y + .1, b.z + .35), m = 48;
    h.style.left = Math.max(m, Math.min(L.w - m, p[0])) + 'px'; h.style.top = Math.max(m, Math.min(L.h - m, p[1])) + 'px';
  }
  U.active = function () { return activeUid && S.byUid(activeUid) ? activeUid : 0; };
  U.setActive = function (u) { activeUid = u || 0; placeHandle(); };

  /** 누르고 고른 것. 고른 조각은 살짝 떠 있고 그 칸에 점선이 보인다 */
  U.select = function (sel) {
    var old = U.sel;
    if (old && old.kind === 'piece') R.clearAnim(old.uid);
    U.sel = sel; X.cell = null;
    if (sel && sel.kind === 'piece') { var b = S.byUid(sel.uid); R.setAnim(sel.uid, { lift: PI.num('lift') }); X.cell = { x: b.x, y: b.y, z: b.z }; activeUid = sel.uid; }
    else if (sel) { activeUid = 0; if (sel.kind === 'doll' && S.doll) X.cell = S.doll; }
    X.redraw(); U.sync();
  };
  U.clearHold = function () { U.select(null); U.setActive(0); X.clear(); };
  U.setTool = function (t) {
    if (t === U.tool) return;
    if (t === 'erase') U.eraseFrom = U.tool;
    U.tool = t; U.clearHold();
  };
  U.penColor = function () { return U.pen; };

  /* ---------- 보기 전환: 옛 그림을 위에 얹어 서서히 옅게 한다 ---------- */
  U.setView = function (v) {
    if (v === R.view) return;
    var f = $('fade'), from = $('cv'), ink = $('ink'), ms = PI.ms('t-view');
    if (ms > 0 && f.animate) {
      f.width = from.width; f.height = from.height;
      var c = f.getContext('2d'); c.drawImage(from, 0, 0); c.drawImage(ink, 0, 0);
      f.hidden = false; f.getAnimations().forEach(function (a) { a.cancel(); });
      $('cv').animate([{ opacity: 0 }, { opacity: 1 }], ms);
      f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }).onfinish = function () { f.hidden = true; f.width = 0; };
    }
    U.clearHold(); R.setView(v); $('board').dataset.view = v; PI.main.syncDoll(); PI.draw.redraw(); U.sync();
  };

  /* ---------- 카드·쪽지·하늘 ---------- */
  U.appear = function (el) { var ms = PI.ms('t-card'); if (ms > 0 && el.animate) el.animate([{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], ms); };
  U.cards = function (on) {
    $('board').classList.toggle('asking', on);     // 예상 카드가 떠 있는 동안 배를 숨긴다
    ['p-wet', 'p-dry'].forEach(function (id) {
      var e = $(id); if (e.hidden === !on) return;
      e.hidden = !on;
      if (on) { A.dollCard(e.querySelector('canvas'), id === 'p-wet'); U.appear(e); }
    });
  };
  /** 고른 카드를 쪽지로 붙인다. 어느 카드든 같은 자리·크기·시간 */
  U.note = function (which) {
    var n = $('note'), ms = PI.ms('t-card');
    if (!which) { n.hidden = true; return; }
    var from = $('p-' + which).getBoundingClientRect(); U.cards(false);
    n.hidden = false; A.dollCard(n.querySelector('canvas'), which === 'wet');
    var to = n.getBoundingClientRect();
    if (ms > 0 && n.animate) n.animate([{ translate: (from.left + from.width / 2 - to.left - to.width / 2) + 'px ' + (from.top + from.height / 2 - to.top - to.height / 2) + 'px', scale: from.width / to.width }, { translate: '0 0', scale: 1 }], { duration: ms, easing: 'ease-out' });
  };
  U.sky = function (what) {
    ['cloud', 'sun'].forEach(function (k) { $('sky-' + k).classList.toggle('on', what === k); });
  };

  /* ---------- 자리 ---------- */
  U.center = function (id) { var r = $(id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  U.dollPoint = function () {
    if (!S.doll) return U.center('home');
    var p = R.L.at(S.doll.x + .5, S.doll.y + .5, S.standHeight(S.doll) + (R.view === 'iso' ? .38 : 0));
    return [p[0] + X.off[0], p[1] + X.off[1]];
  };
  U.thumbs = function () { S.order.forEach(function (id) { A.thumb($('b-' + id).querySelector('canvas'), id, U.color || S.defs[id].defaultColor); }); };

  /* ---------- 단추를 눌렀을 때 ---------- */
  function setColor(n) {
    var s = U.sel;
    if (s && s.kind === 'piece') {              // 고른 조각의 종이를 바꾼다
      var before = S.snapshot(), b = S.byUid(s.uid);
      if (b.color !== n) { S.patch(s.uid, { color: n }); S.commit(before, { keepSel: true }); }
      return;
    }
    if (U.tool === 'draw') { U.pen = n; U.sync(); return; }
    U.color = U.color === n ? null : n;    // 다시 누르면 조각마다 처음 색으로
    U.thumbs(); U.sync();
  }
  U.press = function (el) {
    var id = el.id, d = el.dataset;
    if (id === 'sound') { V.setSound(!V.sound); U.sync(); PI.main.saveSound(); return; }
    if (id === 'parent') { PI.diag.toggle(); return; }
    if (el.closest('#shelf')) { PI.shelf.press(el); return; }
    if (el.closest('#night')) { PI.night.press(el); return; }
    if (id === 'skip') { PI.intro.skip(); return; }
    if (id === 'deck' || id === 'moonup' || el.closest('#deal')) { if (id === 'deck') PI.story.dealt(); PI.cards.press(el); return; }
    if (d.part) {
      U.setTool('build'); if (R.view !== 'top') U.setView('iso');
      U.select(U.sel && U.sel.id === d.part ? null : { kind: 'part', id: d.part });
    } else if (d.color) setColor(d.color);
    else if (id.slice(0, 2) === 'v-') { if (PI.coach.did.view !== true) { PI.coach.did.view = true; if (!V.knows('view_show')) V.say('view_show'); } U.setView(id.slice(2)); }
    else if (id === 'draw') { U.setTool(U.tool === 'draw' ? 'build' : 'draw'); if (U.tool === 'draw' && !PI.coach.did.draw) { PI.coach.did.draw = true; if (!V.knows('draw_show')) V.say('draw_show'); } }
    else if (id === 'erase') U.setTool(U.tool === 'erase' ? U.eraseFrom : 'erase');
    else if (id === 'undo') { if (!PI.coach.did.undo) { PI.coach.did.undo = true; if (!V.knows('undo_show')) V.say('undo_show'); } S.undo(); }
    else if (id === 'cloud') PI.rain.cloud();
    else if (id === 'p-wet' || id === 'p-dry') PI.rain.pick(id.slice(2));
    else if (id === 'help') PI.coach.help();
    else if (id === 'keep') PI.shelf.open();
    else if (id === 'handle') PI.input.quarter();
    else if (id === 'home') { U.setTool('build'); if (R.view !== 'top') U.setView('iso'); U.select(U.sel && U.sel.kind === 'doll' ? null : { kind: 'doll' }); }
  };
})();
