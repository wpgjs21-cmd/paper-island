/* 단추·카드·쪽지·하늘 등 화면 틀. 무엇을 골랐는지(도구·색·누르고 고른 것)도 여기서 쥔다. */
(function () {
  'use strict';
  var PI = window.PI, S = PI.scene, R = PI.render, X = PI.fx, A = PI.art, V = PI.voice, cfg = PI.config;
  var U = PI.ui = { tool: 'build', eraseFrom: 'build', color: null, pen: 'blue', sel: null };   // sel: {kind:'part',id} | {kind:'piece',uid} | {kind:'doll'} | {kind:'snail'}
  var BASE = { box: 1, roof: 1, door: 1, window: 1, stairs: 1, plate: 1 }, page = 0;
  var activeUid = 0, $ = function (id) { return document.getElementById(id); };
  var COLOR = { red: '빨강', yellow: '노랑', green: '초록', blue: '파랑', pink: '분홍', purple: '보라', orange: '주황', white: '하양' };
  var TOOLS = [['v-iso', '비스듬히 보기'], ['v-top', '위에서 보기'], ['v-front', '앞에서 보기'], ['v-side', '옆에서 보기'], ['draw', '그리기'], ['erase', '지우기'], ['stamp', '도장 찍기'], ['help', '도움 듣기'], ['keep', '작품 보관함 열기']];

  U.build = function () {
    $('views').innerHTML = TOOLS.map(function (t) { return '<button class="disc ' + (t[0].charAt(1) === '-' ? 'see' : t[0]) + (t[0] === 'stamp' ? ' wide' : '') + '"' + (t[0] === 'stamp' ? ' hidden' : '') + ' id="' + t[0] + '" aria-label="' + t[1] + '">' + A.icons[t[0]] + '</button>'; }).join('');
    $('act').innerHTML = '<button id="undo" class="disc wide" aria-label="되돌리기">' + A.icons.undo + '</button><button id="cloud" class="disc wide" aria-label="비 내려 보기">' + A.icons.cloud + '</button>';
    $('parts').innerHTML = S.order.map(function (id) { return '<button class="slot" id="b-' + id + '" data-part="' + id + '"' + (id in BASE ? '' : ' hidden') + ' aria-label="' + S.defs[id].name + '"><canvas></canvas></button>'; }).join('') + '<button id="turn-parts" class="slot" aria-label="다른 조각 보기" hidden>' + A.icons.turn + '</button>';
    $('colors').innerHTML = S.colors.map(function (n) { return '<button class="color" id="c-' + n + '" data-color="' + n + '" aria-label="' + (COLOR[n] || n) + ' 종이"><i style="background:var(--c-' + n + '-light)"></i></button>'; }).join('');
    $('parent').innerHTML = A.icons.parent; $('handle').innerHTML = '<i>' + A.icons.handle + '</i>';
    $('sky-cloud').innerHTML = A.cloud(); $('sky-sun').innerHTML = $('n-sun').firstChild.innerHTML = A.sun(); $('skip').innerHTML = PI.pic.islandIcon; $('board').dataset.view = R.view;
    U.sync();
  };
  function press(id, on) { var e = $(id); if (e && e.getAttribute('aria-pressed') !== String(on)) e.setAttribute('aria-pressed', on); }
  /** 단추의 켜진 모습과 인형 자리·돌리기 손잡이를 지금 상태에 맞춘다 */
  U.sync = function () {
    ['iso', 'top', 'front', 'side'].forEach(function (v) { press('v-' + v, R.view === v); });
    stage(); press('draw', U.tool === 'draw'); press('erase', U.tool === 'erase'); press('stamp', U.tool === 'stamp');
    S.order.forEach(function (id) { press('b-' + id, !!U.sel && U.sel.id === id); });
    S.colors.forEach(function (n) { press('c-' + n, (U.tool === 'draw' || U.tool === 'stamp' ? U.pen : U.color) === n); });
    var s = $('sound'); if (s.dataset.on !== String(V.sound)) { s.dataset.on = V.sound; s.innerHTML = V.sound ? A.icons.soundOn : A.icons.soundOff; s.setAttribute('aria-label', V.sound ? '소리 끄기' : '소리 켜기'); }
    $('home').hidden = !!S.doll; PI.boat.draw(); press('home', !!U.sel && U.sel.kind === 'doll');
    placeHandle(); PI.sun.sync();
  };
  /** 서랍에 보일 조각: 처음 여섯, 색 창(6회부터), 그리고 받은 것만. 칸이 모자라면 마지막 칸이 넘기는 단추가 된다 */
  function drawer() {
    var ids = S.order.filter(function (id) { return id in BASE || (id === 'glass' ? PI.open.glass() : PI.gift.has(id)); });
    S.colors.forEach(function (n) { if (n === 'orange' || n === 'white') $('c-' + n).hidden = !PI.gift.has('colors2'); });
    var box = $('parts'), per = ids.length;
    if (ids.length > 7 || (ids.length > 6 && PI.gift.has('colors2'))) {
      var hit = PI.num('hit'), gap = PI.num('gap'), cols = Math.max(1, getComputedStyle(box).gridTemplateColumns.split(' ').length), n = S.colors.length - (PI.gift.has('colors2') ? 0 : 2);
      var wide = innerWidth >= innerHeight, rows = wide ? Math.floor((innerHeight - 2 * PI.num('pad') + gap) / (hit + gap)) - Math.ceil(n / cols) : 1; per = Math.max(wide ? 2 : 1, rows) * cols;
    }
    var pages = ids.length > per ? Math.ceil(ids.length / (per - 1)) : 1; if (page >= pages) page = 0;
    var seen = pages > 1 ? ids.slice(page * (per - 1), page * (per - 1) + per - 1) : ids;
    U.pages = pages; $('turn-parts').hidden = pages < 2;
    S.order.forEach(function (id) { var e = $('b-' + id), no = seen.indexOf(id) < 0; if (e.hidden === no) return; e.hidden = no; if (!no) A.thumb(e.querySelector('canvas'), id, U.color || S.defs[id].defaultColor); });
  }
  /** 이 조각이 든 쪽을 펼친다(새로 받은 것을 보여 줄 때) */
  U.showPart = function (id) { for (var i = 0; $('b-' + id).hidden && i < (U.pages || 1); i++) { page = (page + 1) % U.pages; drawer(); } };
  /** 회가 지나며 생기는 것: 도장 단추(5회부터), 색 창(6회부터) */
  var face = '';
  function stage() {
    var v = PI.story.quiet ? 0 : PI.story.visit(), st = $('stamp'), more = v >= 5 || PI.gift.has('colors2') || PI.gift.any(), now = PI.stamp.kind + U.pen;
    st.hidden = v < 5; $('app').classList.toggle('more', more);
    if (now !== face) { face = now; st.innerHTML = PI.stamp.icon(U.pen); st.setAttribute('aria-label', PI.stamp.label()); }
    drawer();
  }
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
    else if (sel) { activeUid = 0; if (sel.kind !== 'part' && S[sel.kind]) X.cell = S[sel.kind]; }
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
  var look = 'doll', LABEL = { doll: ['젖은 인형 그림', '안 젖은 인형 그림'], snail: ['젖은 달팽이 그림', '안 젖은 달팽이 그림'], shade: ['그림자가 왼쪽 아래로 뻗은 그림', '그림자가 오른쪽 아래로 뻗은 그림'] };
  function draw(cv, first) { if (look === 'doll') A.dollCard(cv, first); else if (look === 'snail') A.snailCard(cv, first); else PI.pic.shadeCard(cv, first); }
  /** what: 'doll' | 'snail' | 'shade'. 자리·크기·쪽지는 무엇이든 같다 */
  U.cards = function (on, what) {
    if (on) look = what || 'doll';
    $('board').classList.toggle('asking', on);     // 예상 카드가 떠 있는 동안 배를 숨긴다
    ['p-wet', 'p-dry'].forEach(function (id, i) {
      var e = $(id); if (on) e.setAttribute('aria-label', LABEL[look][i]); if (e.hidden === !on) return;
      e.hidden = !on;
      if (on) { draw(e.querySelector('canvas'), id === 'p-wet'); U.appear(e); }
    });
  };
  /** 고른 카드를 쪽지로 붙인다. 어느 카드든 같은 자리·크기·시간 */
  U.note = function (which) {
    var n = $('note'), ms = PI.ms('t-card');
    if (!which) { n.hidden = true; return; }
    var from = $('p-' + which).getBoundingClientRect(); U.cards(false);
    n.hidden = false; draw(n.querySelector('canvas'), which === 'wet');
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
  U.snailPoint = function () { var d = S.snail, p = R.L.at(d.x + .5, d.y + .5, S.standHeight(d) + (R.view === 'iso' ? .26 : 0)); return [p[0] + X.off[0], p[1] + X.off[1]]; };
  U.thumbs = function () { S.order.forEach(function (id) { A.thumb($('b-' + id).querySelector('canvas'), id, U.color || S.defs[id].defaultColor); }); };

  /* ---------- 단추를 눌렀을 때 ---------- */
  function setColor(n) {
    var s = U.sel;
    if (s && s.kind === 'piece') {              // 고른 조각의 종이를 바꾼다
      var before = S.snapshot(), b = S.byUid(s.uid);
      if (b.color !== n) { S.patch(s.uid, { color: n }); S.commit(before, { keepSel: true }); }
      return;
    }
    if (U.tool === 'draw' || U.tool === 'stamp') { U.pen = n; U.sync(); return; }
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
    if (id === 'turn-parts') { page++; drawer(); PI.sfx('tok'); return; }
    if (d.part) {
      U.setTool('build'); if (R.view !== 'top') U.setView('iso');
      U.select(U.sel && U.sel.id === d.part ? null : { kind: 'part', id: d.part });
    } else if (d.color) setColor(d.color);
    else if (id.slice(0, 2) === 'v-') { if (PI.coach.did.view !== true) { PI.coach.did.view = true; if (!V.knows('view_show')) V.say('view_show'); } U.setView(id.slice(2)); }
    else if (id === 'draw') { U.setTool(U.tool === 'draw' ? 'build' : 'draw'); if (U.tool === 'draw' && !PI.coach.did.draw) { PI.coach.did.draw = true; if (!V.knows('draw_show')) V.say('draw_show'); } }
    else if (id === 'stamp') {                // 누를 때마다 모양이 바뀐다. 연필이나 조각을 누르면 나온다
      if (U.tool === 'stamp') PI.stamp.next(); else U.setTool('stamp'); U.sync();
      if (!PI.coach.did.stamp) { PI.coach.did.stamp = true; if (!V.knows('stamp_show')) V.say('stamp_show'); }
    } else if (id === 'sun') PI.sun.tap();
    else if (id === 'erase') U.setTool(U.tool === 'erase' ? U.eraseFrom : 'erase');
    else if (id === 'undo') { if (!PI.coach.did.undo) { PI.coach.did.undo = true; if (!V.knows('undo_show')) V.say('undo_show'); } S.undo(); }
    else if (id === 'cloud') PI.rain.cloud();
    else if (id === 'p-wet' || id === 'p-dry') (PI.sun.asking ? PI.sun : PI.rain).pick(id.slice(2));
    else if (id === 'help') PI.coach.help();
    else if (id === 'keep') PI.shelf.open();
    else if (id === 'handle') PI.input.quarter();
    else if (id === 'home') { U.setTool('build'); if (R.view !== 'top') U.setView('iso'); U.select(U.sel && U.sel.kind === 'doll' ? null : { kind: 'doll' }); }
  };
})();
