/* 손가락·펜. 첫 손가락만 따라간다(두 손가락 돌리기 시험을 켰을 때만 둘째를 받는다).
   끌기와 "누르고 → 자리 누르기"가 같은 규칙으로 놓인다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, X = PI.fx, U = PI.ui, K = PI.draw, H = PI.coach;
  var N = PI.input = {}, cur = null, second = null, board = null, walks = {};

  N.init = function (el) {
    board = el;
    addEventListener('pointerdown', down, true); addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', function (e) { if (cur && (e.pointerId === cur.pid || (second && e.pointerId === second.pid))) { abort(); H.release(); } }, true);
    addEventListener('blur', function () { if (cur) { abort(); H.release(); } });
    addEventListener('contextmenu', function (e) { e.preventDefault(); });
    addEventListener('dragstart', function (e) { e.preventDefault(); });
    addEventListener('click', function (e) {           // 글자판으로 누른 단추(손가락은 pointerup에서 처리)
      var b = e.target.closest && e.target.closest('button');
      if (b && e.detail === 0 && !b.closest('.native') && PI.booted && !PI.rain.locked() && (!PI.intro.on || b.id === 'skip') && (!PI.night.on || b.closest('#night'))) U.press(b);
    });
  };
  /** 하던 손길을 없던 일로(부모 줄이 판을 바꾸기 전에). 끌던 조각은 제자리로 돌아간다 */
  N.cancel = function () { if (cur) { abort(); H.release(); } };
  N.boardAt = 0;                                        // 보관함·부모 줄 밖을 마지막으로 만진 때
  N.pressing = function () { return !!cur; };
  function here(e) { return [e.clientX - X.off[0], e.clientY - X.off[1]]; }

  /* ---------- 눌렀을 때 ---------- */
  function down(e) {
    PI.diag.pointer(e);
    if (e.pointerType === 'mouse' && e.button) return;
    if (cur) {
      var stale = e.isPrimary && e.pointerType === cur.type, pen = e.pointerType === 'pen' && cur.type === 'touch';   // 펜이 닿으면 손바닥보다 펜이 먼저다
      if (stale || pen) abort();
      else { if (cfg.twoFinger && !second) twist(e); return; }
    }
    H.press();
    var t = e.target, b = t.closest ? t.closest('button') : null;
    if (t.closest && t.closest('.native')) { cur = base(e, 'native'); return; }
    if (!PI.booted && !PI.cards.waving()) PI.cards.wave();       // 켜는 동안 만지면 인형이 손을 흔든다. 멈춘 것이 아니다
    if (!(b && (b.id === 'sound' || b.id === 'parent')) && !(t.closest && t.closest('#shelf'))) N.boardAt = performance.now();
    if (b && (b.id === 'sound' || b.id === 'parent')) { cur = base(e, 'btn'); cur.el = b; return; }
    if (!PI.booted || PI.rain.locked()) { cur = base(e, 'none'); return; }
    if (PI.night.on && !(b && b.closest('#night'))) { cur = base(e, b ? 'none' : 'night'); return; }
    if (PI.intro.on) {                               // 프롤로그: 배 밀기와 인형 내리기만 된다
      PI.intro.press(!!b && b.id === 'skip');
      if (b && b.id === 'skip') { cur = base(e, 'btn'); cur.el = b; return; }
      if (PI.intro.scene === 1) { cur = base(e, 'sail'); PI.intro.grab(); return; }
      if (PI.intro.scene !== 3 || (b ? b.id !== 'home' : !board.contains(t))) { cur = base(e, 'none'); return; }
    }
    PI.cards.down(t);
    if (!b && PI.sun.hit(e.clientX, e.clientY)) {     // 겹친 데는 조각과 인형이 먼저 잡힌다
      var q0 = here(e); if (!N.hit(q0[0], q0[1])) { cur = base(e, 'sun'); PI.sun.grab(e.clientX - X.off[0], e.clientY - X.off[1]); return; }
    }
    if (b) {
      if (b.id === 'handle') { startTurn(e); return; }
      cur = base(e, 'btn'); cur.el = b;
      if (b.dataset.part) { cur.drag = 'part'; cur.id = b.dataset.part; } else if (b.id === 'home') cur.drag = 'doll';
      return;
    }
    if (!board.contains(t)) { cur = base(e, 'none'); return; }
    var p = here(e);
    if (U.tool === 'draw') { cur = base(e, 'draw'); K.begin(p[0], p[1], U.penColor()); return; }
    if (U.tool === 'stamp') { cur = base(e, 'stamp'); PI.stamp.begin(p[0], p[1]); return; }
    if (U.tool === 'erase') { cur = base(e, 'erase'); cur.before = S.snapshot(); rub(p, true); return; }
    cur = base(e, 'board');
    if (R.view === 'front' || R.view === 'side') return;
    var hit = N.hit(p[0], p[1]);
    cur.hit = hit;
    if (hit) { cur.drag = hit.kind; cur.uid = hit.uid; }
  }
  function base(e, kind) { return { pid: e.pointerId, type: e.pointerType, kind: kind, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false }; }
  /** 놀이판의 점 아래에 무엇이 있나: 인형 먼저, 그다음 맨 앞 조각.
      위에서 보기에서는 덮는 조각이 위에 있을 때만 인형이 안 보이고 안 잡힌다(render의 dollTop과 같은 조건) */
  N.hit = function (x, y) {
    var b = R.view === 'iso' ? R.pickPiece(x, y) : topPiece(x, y);
    var best = null, far = b ? cfg.dollHitTight : cfg.dollHit;
    ['doll', 'snail'].forEach(function (who) {        // 둘이 겹치면 가까운 쪽
      var s = S[who]; if (!s || (R.view !== 'iso' && S.covered(s.x, s.y, s.z))) return;
      var p = U[who + 'Point'](), d = Math.hypot(x - p[0] + X.off[0], y - p[1] + X.off[1]);
      if (d <= far) { far = d - .01; best = { kind: who }; }
    });
    if (best) return best;
    return b ? { kind: 'piece', uid: b.uid } : null;
  };
  function topPiece(x, y) { var g = R.L.inv(x, y, 0), cx = Math.floor(g[0]), cy = Math.floor(g[1]), h = S.height(cx, cy); return h ? S.at(cx, cy, h - 1) : null; }

  /* ---------- 움직일 때 ---------- */
  function move(e) {
    PI.diag.pointer(e);
    if (!cur) return;
    if (cur.kind === 'twist' && (e.pointerId === cur.pid || e.pointerId === second.pid)) { turnTwist(e); return; }
    if (e.pointerId !== cur.pid) return;
    cur.x = e.clientX; cur.y = e.clientY;
    if (!cur.moved && Math.hypot(cur.x - cur.x0, cur.y - cur.y0) >= cfg.dragStart) { cur.moved = true; if (cur.drag) lift(); }
    if (cur.held) carry();
    else if (cur.kind === 'sun') { if (cur.moved) PI.sun.move(cur.x - X.off[0], cur.y - X.off[1]); }
    else if (cur.kind === 'stamp') { var h = here(e); PI.stamp.move(h[0], h[1]); }
    else if (cur.kind === 'sail') { if (cur.moved) PI.intro.sail(cur.x - cur.x0); }
    else if (cur.kind === 'draw') {
      var all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (all.length ? all : [e]).forEach(function (q) { var p = here(q); K.move(p[0], p[1]); });
    } else if (cur.kind === 'erase' && cur.moved) rub(here(e));
    else if (cur.kind === 'turn') turnMove(e);
  }

  /* ---------- 끌기 ---------- */
  function fig(k) { return k === 'doll' || k === 'snail'; }
  function other(k) { return S[k === 'doll' ? 'snail' : 'doll']; }
  function lift() {
    PI.alive.halt(); U.setTool('build'); U.clearHold();
    if (R.view === 'front' || R.view === 'side') U.setView('iso');
    cur.before = S.snapshot(); cur.held = cur.drag; U.dragging = true;
    /* 잡은 자리를 기억해 처음에는 제자리에 있다가, 손가락이 움직이는 만큼 손가락 위로 떠오른다.
       곧장 띄우면 살짝 떨기만 해도 한 칸 뒤로 튄다 */
    if (cur.held === 'snail') PI.open.caught();
    var foot = null, b0 = cur.uid && S.byUid(cur.uid), iso = R.view === 'iso';
    var f0 = fig(cur.held) && S[cur.held]; if (f0) foot = R.L.at(f0.x + .5, f0.y + .5, S.standHeight(f0));
    else if (b0) foot = R.L.at(b0.x + .5, b0.y + .5, iso ? b0.z : 0);
    cur.grab = foot ? [foot[0] + X.off[0] - cur.x0, foot[1] + X.off[1] - cur.y0] : [0, 0]; cur.far = 0;
    if (cur.held === 'part') cur.piece = { id: cur.id, r: 0, color: U.color || S.defs[cur.id].defaultColor };
    else if (cur.held === 'piece') { cur.piece = S.byUid(cur.uid); S.remove(cur.uid); S.settleDoll(); R.rebuild(); PI.main.syncDoll(); }
    else if (cur.held === 'doll') document.getElementById('home').classList.add('away');
    cur.mark = null; U.sync();
  }
  function carry() {
    cur.far = Math.max(cur.far, Math.hypot(cur.x - cur.x0, cur.y - cur.y0));
    var k = Math.min(1, cur.far / cfg.dragLift);
    var p = [cur.x - X.off[0] + cur.grab[0] * (1 - k), cur.y - X.off[1] + cur.grab[1] * (1 - k) - cfg.dragLift * k];
    /* 손끝 떨림으로 칸이 바뀌지 않게, 칸이 정해진 자리에서 조금은 움직여야 다시 고른다 */
    if (!cur.mark || Math.hypot(p[0] - cur.mark[0], p[1] - cur.mark[1]) >= cfg.hysteresis) {
      cur.mark = p;
      cur.target = fig(cur.held) ? R.pickDoll(p[0], p[1], true) : R.pickTarget(p[0], p[1], cur.piece.id, true);
      R.setPeek(cur.target && cur.target.by || []);        // 가려진 뒤칸이면 앞 조각을 옅게
    }
    var t = cur.target && !cur.target.blocked ? cur.target : null;
    X.cell = t;
    if (fig(cur.held)) {
      if (t && R.view === 'iso') { X.held = null; walkTo({ x: t.fx, y: t.fy, z: S.standHeight(t), level: t.z }, null, cur.held); }
      else { stopWalk(cur.held); R.setFig(cur.held, null); X.held = { doll: cur.held === 'doll', snail: cur.held === 'snail', p: p }; }
    } else X.held = { piece: cur.piece, p: p };
    X.redraw();
  }
  /** 인형을 (칸 좌표) 자리로 부드럽게 옮긴다. 그리는 순서는 지나가는 칸마다 다시 정해진다 */
  function walkTo(to, done, who) {
    who = who || 'doll'; var D = R[who];
    if (!D.on || PI.reduced()) { R.setFig(who, to); walks[who] = null; if (done) done(); return; }
    var fresh = !walks[who]; walks[who] = { to: to, done: done };
    if (fresh) PI.run(function (_, dt) {
      var walk = walks[who]; if (!walk) return false;
      var g = walk.to, k = 1 - Math.exp(-dt / 55), dx = g.x - D.x, dy = g.y - D.y, dz = g.z - D.z;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < .01) { var fin = walk.done; R.setFig(who, g); walks[who] = null; if (fin) fin(); return false; }
      R.setFig(who, { x: D.x + dx * k, y: D.y + dy * k, z: D.z + dz * k, level: g.level });
      return true;
    });
  }
  function stopWalk(who) { if (who) walks[who] = null; else walks = {}; }
  N.walkTo = walkTo;
  N.walking = function () { return !!(walks.doll || walks.snail) || PI.alive.walking; };

  /* ---------- 손을 뗐을 때 ---------- */
  function up(e) {
    PI.voice.unlock();
    if (!cur) return;
    if (cur.kind === 'twist' && (e.pointerId === cur.pid || e.pointerId === second.pid)) { var tw = cur; cur = second = null; finishTurn(tw.uid, tw.angle, true); H.release(); PI.main.firstTouch(); return; }
    if (e.pointerId !== cur.pid) return;
    var c = cur; cur = null; H.release();
    if (c.kind === 'sail') PI.intro.letGo(c.moved);
    PI.main.firstTouch();
    if (c.held) { cur = c; settle(); cur = null; }
    else if (c.kind === 'sun') PI.sun.drop(c.moved);
    else if (c.kind === 'night') { if (!c.moved) PI.night.tap(c.x, c.y); }
    else if (c.kind === 'stamp') PI.stamp.end(true);
    else if (c.kind === 'btn') {
      var r = c.el.getBoundingClientRect(), m = cfg.buttonSlop;
      if (e.clientX >= r.left - m && e.clientX <= r.right + m && e.clientY >= r.top - m && e.clientY <= r.bottom + m) U.press(c.el);
    } else if (c.kind === 'draw') { var b = S.snapshot(); if (K.end(true)) S.commit(b, { stroke: true }); }
    else if (c.kind === 'erase') { if (c.rubbed) S.commit(c.before); else if (!c.moved && U.eraseFrom === 'build') { var g = N.hit(c.x - X.off[0], c.y - X.off[1]); erase(g && g.kind === 'piece' ? S.byUid(g.uid) : under(c)); } }
    else if (c.kind === 'turn') { if (!c.moved) quarter(c.uid); else finishTurn(c.uid, c.angle); }
    else if (c.kind === 'board' && !c.moved) tap(c);
  }
  function under(c) { var x = c.x - X.off[0], y = c.y - X.off[1]; return R.view === 'iso' ? R.pickPiece(x, y) : R.view === 'top' ? topPiece(x, y) : null; }

  function settle() {        // 끌던 것을 놓는다
    var t = cur.target, ok = t && !t.blocked, kind = cur.held, before = cur.before;
    cur.held = null; U.dragging = false; X.clear(); R.setPeek(ok && t.by || [], cfg.peekHold);     // 뒤칸에 놓았으면 잠깐 더 비쳐 둔다
    document.getElementById('home').classList.remove('away');
    if (fig(kind)) {
      stopWalk(kind);
      if (ok && S.same(t, other(kind))) PI.main.syncDoll();            // 인형과 달팽이는 똑같은 자리에 못 선다. 있던 데로
      else if (ok) place(kind, t, before);
      else if (t && t.roof) { PI.main.syncDoll(); H.teach('roof_show'); }
      else if (t || kind === 'snail' || !before.doll) {        // 달팽이는 판 밖에 놓아도 있던 자리로 돌아온다
        PI.main.syncDoll(); if (kind === 'doll' && !before.doll) H.miss(); }
      else { S.doll = null; S.commit(before); }                 // 판 밖에 놓으면 제자리로 돌아가 쉰다
    } else if (ok && onDoll(cur.piece, t)) { S.restore(before); R.rebuild(); PI.main.syncDoll(); H.teach('roof_show'); }
    else if (ok) placePiece(cur.piece, t, before, kind === 'part');
    else if (kind === 'part') H.miss();
    else if (t) { S.restore(before); R.rebuild(); PI.main.syncDoll(); H.miss(); }     // 놓을 수 없는 칸: 원래 자리로
    else { H.did.removed++; S.commit(before); }                 // 판 밖으로 치우면 빠진다
    U.sync();
  }
  /** 땅에 선 인형이나 달팽이 위에 지붕만 얹으려는 것인가. 놓지 않고 벽부터 세우는 길을 보여 준다 */
  function onDoll(p, t) { return !!S.def(p).isRoof && t.z === 0 && [S.doll, S.snail].some(function (d) { return d && d.x === t.x && d.y === t.y; }); }
  function placePiece(p, t, before, isNew) {
    var same = !isNew && p.x === t.x && p.y === t.y && p.z === t.z;
    if (same) { S.restore(before); R.rebuild(); PI.main.syncDoll(); R.drop(p.uid); U.setActive(p.uid); return; }
    var b = S.add({ uid: p.uid, id: p.id, r: p.r, color: p.color, x: t.x, y: t.y, z: t.z });
    if (isNew) H.did.placed++;
    S.settleDoll(); S.commit(before); R.drop(b.uid); U.setActive(b.uid);
  }
  function place(who, t, before) {
    S[who] = { x: t.x, y: t.y, z: t.z };
    if (who === 'doll') H.did.dollPlaced = true;
    if (S.same(before[who], t)) { S[who] = before[who]; PI.main.syncDoll(true); } else S.commit(before);
    if (t.fell) H.teach('floor_show');
  }
  function erase(b) {
    if (b) { var before = S.snapshot(); S.remove(b.uid); S.settleDoll(); H.did.removed++; S.commit(before); R.leave(b); }
  }
  function rub(p, start) {   // 선 지우기. 조각을 짓다가 지우개를 들었으면 조각이 먼저다
    if (start && U.eraseFrom === 'build' && R.view === 'iso' && R.pickPiece(p[0], p[1])) { cur.piecefirst = true; return; }
    if (cur && !cur.piecefirst && K.eraseAt(p[0], p[1])) cur.rubbed = true;
  }

  /* ---------- 누르고 → 자리 누르기 ---------- */
  function tap(c) {
    if (R.view === 'front' || R.view === 'side') return;
    var x = c.x - X.off[0], y = c.y - X.off[1], s = U.sel, hit = c.hit, before, t;
    if (!s || (hit && ((s.kind === hit.kind && fig(s.kind)) || (s.uid && s.uid === hit.uid)))) { if (PI.alive.tap(x, y, hit)) return; }     // 섬이 대답한다. 고르는 일은 그대로 이어진다
    if (!s) {
      if (hit) U.select(hit); else U.setActive(0);
      return;
    }
    if (s.kind === 'part') {
      t = R.pickTarget(x, y, s.id);
      if (t && !t.blocked && onDoll({ id: s.id }, t)) { U.select(null); H.teach('roof_show'); return; }
      if (t && !t.blocked) { before = S.snapshot(); U.select(null); R.setPeek(t.by || [], cfg.peekHold); placePiece({ id: s.id, r: 0, color: U.color }, t, before, true); }
      else U.select(t && hit ? hit : null);
      return;
    }
    if (fig(s.kind)) {
      t = R.pickDoll(x, y); U.select(null);
      if (t && !t.blocked && S.same(t, other(s.kind))) return;
      if (t && !t.blocked) place(s.kind, t, S.snapshot()); else if (t && t.roof) H.teach('roof_show');
      return;
    }
    if (hit && hit.uid === s.uid) { U.select(null); U.setActive(s.uid); return; }
    before = S.snapshot(); var b = S.byUid(s.uid); U.select(null);
    S.remove(b.uid); R.rebuild(); t = R.pickTarget(x, y, b.id);
    if (t && !t.blocked && onDoll(b, t)) { S.restore(before); R.rebuild(); PI.main.syncDoll(); H.teach('roof_show'); return; }
    if (t && !t.blocked) { R.setPeek(t.by || [], cfg.peekHold); placePiece(b, t, before, false); return; }
    S.restore(before); R.rebuild(); PI.main.syncDoll();
    if (t && hit) U.select(hit);
  }

  /* ---------- 돌리기 ---------- */
  function around(b, x, y) { var g = R.L.inv(x, y, R.view === 'iso' ? b.z : 0); return Math.atan2(g[1] - b.y - .5, g[0] - b.x - .5); }
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function startTurn(e) {
    var u = U.active(); U.select(null); U.setActive(u);
    cur = base(e, 'turn'); cur.uid = u; cur.angle = 0;
    cur.last = around(S.byUid(u), e.clientX - X.off[0], e.clientY - X.off[1]);
  }
  function turnMove(e) {
    var b = S.byUid(cur.uid), p = here(e); if (!b) return;
    var a = around(b, p[0], p[1]); cur.angle += wrap(a - cur.last); cur.last = a;
    if (cur.moved) R.setAnim(b.uid, { angle: cur.angle || .0001 });
  }
  /** 손을 떼면 가까운 90도에 맞는다 */
  function finishTurn(u, angle, two) {
    var q = Math.PI / 2, n = Math.round(angle / q), b = S.byUid(u); if (!b) return;
    if (n % 4) { var before = S.snapshot(); H.did.rotated++; S.patch(u, { r: ((b.r + n) % 4 + 4) % 4 }); S.commit(before); U.setActive(u); }
    var rest = angle - n * q;
    PI.tween(PI.ms('t-turn'), function (k) { R.setAnim(u, { angle: rest * (1 - k) }); }, function () { R.clearAnim(u); });
    N.lastTurn = { by: two ? '두 손가락' : '귀퉁이', steps: n };
  }
  function quarter(u) {      // 손잡이를 톡 누르기만 해도 한 번 돈다(덤)
    var b = S.byUid(u); if (!b) return;
    var before = S.snapshot(); H.did.rotated++; S.patch(u, { r: (b.r + 1) % 4 }); S.commit(before); U.setActive(u);
    PI.tween(PI.ms('t-turn'), function (k) { R.setAnim(u, { angle: -Math.PI / 2 * (1 - k) }); }, function () { R.clearAnim(u); });
  }
  N.quarter = function () { quarter(U.active()); };
  /** 둘째 손가락이 닿음: 첫 손가락이 누른 조각(없으면 방금 놓은 조각)을 비튼다 */
  function twist(e) {
    if (cur.kind !== 'board') return;
    var u = cur.uid || U.active();
    if (cur.held) { if (cur.held !== 'piece') return; giveBack(); }
    var b = u && S.byUid(u); if (!b || !S.def(b).rotatable) return;
    U.select(null); U.setActive(u);
    second = { pid: e.pointerId, x: e.clientX, y: e.clientY };
    cur.kind = 'twist'; cur.uid = u; cur.angle = 0; cur.drag = null; cur.last = Math.atan2(second.y - cur.y, second.x - cur.x);
  }
  function turnTwist(e) {
    var q = e.pointerId === cur.pid ? cur : second; q.x = e.clientX; q.y = e.clientY;
    var a = Math.atan2(second.y - cur.y, second.x - cur.x); cur.angle += wrap(a - cur.last); cur.last = a;
    R.setAnim(cur.uid, { angle: cur.angle || .0001 });
  }

  /* ---------- 끊김 ---------- */
  function giveBack() {      // 끌던 것을 원래대로
    S.restore(cur.before); cur.held = null; U.dragging = false; stopWalk(); X.clear(); R.setPeek([]);
    document.getElementById('home').classList.remove('away');
    R.rebuild(); PI.main.syncDoll(); U.sync();
  }
  function abort() {
    if (!cur) return;
    if (cur.held) giveBack();
    else if (cur.kind === 'sail') PI.intro.letGo(true);
    else if (cur.kind === 'sun') PI.sun.drop(true);
    else if (cur.kind === 'stamp') PI.stamp.end(false);
    else if (cur.kind === 'draw') K.end(false);
    else if (cur.kind === 'erase' && cur.rubbed) S.commit(cur.before);
    else if (cur.kind === 'turn' || cur.kind === 'twist') R.clearAnim(cur.uid);
    cur = second = null;
  }
})();
