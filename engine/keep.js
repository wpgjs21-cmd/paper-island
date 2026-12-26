/* 저장과 작품 보관함에 넣기·꺼내기·새 종이 (저장설계 7절, 교육설계 가-5, 단계별 시나리오 5-3). 보관함 화면은 shelf.js.
   손을 뗄 때마다 saveWork, 보관함에 넣을 때만 saveWorkNow. "넣었어"는 결과의 ok가 true일 때만 말한다.
   판을 비우거나 바꾸는 일은 지금 것이 저장된 것을 확인한 뒤에만 한다. */
(function () {
  'use strict';
  var PI = window.PI, S = PI.scene, V = PI.voice, Store = window.PaperStore;
  var P = PI.keep = { id: null, lastSave: null, found: null };
  var keptId = null;      // 지금 모습을 넣을 때 쓸 번호(그대로 다시 넣으면 같은 작품이다)
  var inside = false;     // 지금 모습이 그대로 보관함에 들어 있다
  var copyId = null;      // 꺼낸 뒤 아직 안 바꾼 사본의 번호. 이것저것 꺼내 봐도 사본이 쌓이지 않게 다시 쓴다
  var saving = false, moved = false;
  var mine = false;       // 켠 뒤 아이가 고치거나, 넣거나, 꺼내거나, 새 종이로 바꿨다. 이 뒤로는 계정의 섬으로 바꾸지 않는다
  P.root = null;          // 처음 만든 작품의 번호. 이어서 고친 것과 꺼내 고친 사본은 원래 것의 뿌리를 물려받는다(밤의 섬에 한 채로 보이게)

  P.busy = function () { return saving; };
  P.canPut = function () { return !inside && !S.empty(); };

  /** 바뀔 때마다 기기에 적고, 계정에는 store가 묶어서 쓴다 */
  P.save = function () {
    if (S.test) return;
    keptId = copyId = null; inside = false; moved = mine = true;
    write();
  };
  function rooted(w, id) { w.id = id; w.root = P.root = P.root || id; return w; }
  function write() { var w = rooted(S.toWork(), P.id); Store.saveWork(w).then(function (r) { P.lastSave = r; PI.emit('saved'); }); }
  /** 시작할 때 가장 최근 것을 불러온다 */
  P.resume = async function () {
    P.id = Store.newId();
    var r = await Promise.race([Store.resume(), new Promise(function (ok) { setTimeout(function () { ok({ found: false, confirmed: false, late: true }); }, PI.config.resumeWait); })]);
    /* 계정 저장소가 아예 없는 화면(로컬 파일)에서는 기기가 전부라, 기기에 없으면 정말 없는 것이다 */
    var sure = r.confirmed || (!r.late && Store.status().reason === 'no_platform');
    P.found = { found: r.found, confirmed: sure, source: r.source || null, late: !!r.late };
    if (!r.found || !r.work) return false;
    /* 보관함에 넣은 작품이면 그대로 두고 새 번호로 이어서 만든다. 못 읽은 조각이 있어도 원본을 덮지 않는다 */
    var lossy = S.fromWork(r.work); P.root = r.work.root || r.work.id;
    if (!r.work.kept && !lossy) P.id = r.work.id; else if (!lossy) { keptId = r.work.id; inside = true; }
    return true;
  };

  /* 켠 뒤 계정에 더 새 섬이 있다고 알려 올 때(늦은 답, 다른 기기). 아이가 아직 아무것도 안 했고 판만 보고 있을 때만 바꾼다.
     그 자리에서 true/false로 답해야 한다. false면 store가 갖고 있다가 P.ask에서 다시 묻는다 */
  Store.onNewer(function (r) {
    var w = r.work, U = PI.ui;
    if (!PI.booted || mine || S.test || saving || PI.intro.on || PI.night.on || PI.shelf.isOpen() || PI.rain.state !== 'idle' || U.dragging || U.sel || PI.input.pressing()) return false;
    if (!w || S.parse(w).lossy) return false;               // 못 읽는 조각이 있으면 건드리지 않는다
    S.fromWork(w); P.root = w.root || w.id; copyId = null; moved = false; inside = !!w.kept; keptId = inside ? w.id : null; P.id = inside ? Store.newId() : w.id;
    P.found = { found: true, confirmed: true, source: r.source, late: true };
    U.clearHold(); PI.main.refresh();
    ['cv', 'ink'].forEach(function (id) { var e = document.getElementById(id); if (e.animate) e.animate([{ opacity: .1 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' }); });
    return true;
  });
  /** 미뤄 둔 섬이 있으면 다시 묻는다. 켜진 뒤, 보관함·밤·프롤로그가 닫힐 때, 그리고 1초마다 */
  P.ask = function () { if (PI.booted) Store.askNewer(); };

  /** 지금 모습을 보관함에 넣는다 → 저장 결과. 말도 여기서 한다(quiet면 말없이) */
  P.put = async function (quiet) {
    var r = { ok: false, where: 'none', code: 'test' };
    if (saving) return r;
    if (!S.test) {
      /* 누른 순간의 모습만 떠서 넘기고, 기다리지 않고 바로 새 번호로 바꾼다.
         저장이 몇 초 걸려도 그동안 만진 것은 새 작품에 들어가고 넣은 것에는 섞이지 않는다 */
      var id = keptId || P.id, w = rooted(JSON.parse(JSON.stringify(S.toWork())), id); w.kept = true;
      P.id = Store.newId(); keptId = copyId = null; moved = false; saving = mine = true;
      try { r = await Store.saveWorkNow(w); } finally { saving = false; }
      if (!moved) { keptId = id; inside = r.ok; }            // 실패 뒤 다시 눌러도 같은 작품이다
      P.lastSave = r; PI.emit('saved');
    }
    if (!quiet) V.say(r.ok ? 'keep_done' : 'keep_not_saved');
    return r;
  };
  /** 판을 바꾸기 전에 지금 것을 넣는다. 저장이 확인되고 그사이 아무것도 안 만졌을 때만 true.
      보관함을 닫고 놀이판에 손을 대고 있으면 이미 놀고 있는 것이라 바꾸지 않는다. 보관함 위의 손가락은 뗄 때까지 기다린다 */
  async function safe(quiet) {
    if (S.test || saving) return false;
    var t0 = performance.now();
    if (!P.canPut()) moved = false; else if (!(await P.put(quiet)).ok) return false;
    while (!quiet && PI.input.pressing()) {
      if (!PI.shelf.isOpen()) return false;
      await new Promise(function (ok) { setTimeout(ok, 30); });
    }
    /* 기다리는 동안 보관함을 닫고 놀이판이나 단추를 만졌으면(조각을 고르기만 했어도) 이미 놀고 있는 것이다 */
    return !moved && !S.test && (quiet || PI.input.boardAt <= t0);
  }
  function lay() { PI.rain.reset(); PI.ui.setTool('build'); PI.ui.clearHold(); PI.main.refresh(); }
  /** 꺼내기: 넣어 둔 것은 그대로 두고 똑같은 것 하나를 새 번호로 판에 놓는다 */
  P.take = async function (work) {
    if (!(await safe())) return false;
    var id = copyId || Store.newId(), lossy = S.fromWork(work);
    P.id = id; P.root = work.root || work.id; keptId = lossy ? null : work.id; inside = !lossy; copyId = lossy ? null : id; moved = false; mine = true;
    lay(); if (!lossy) write();                              // 다음에 켰을 때도 꺼낸 것이 나오게
    return true;
  };
  /** 새 종이 */
  P.fresh = async function (quiet) {
    if (!(await safe(quiet))) return false;
    S.reset({ pieces: [], doll: null, snail: null, strokes: [] });     // 해는 있던 자리에 그대로 둔다. 달팽이는 refresh에서 빈칸에 다시 놓인다
    P.id = Store.newId(); P.root = null; keptId = copyId = null; inside = moved = false; mine = true;
    lay();
    return true;
  };
  /** 보관함에서 치운 작품이면 그 번호를 더 쓰지 않는다 */
  P.forget = function (id) { if (keptId === id) { keptId = null; inside = false; } };
})();
