/* 보관함 화면. 종이 선반에 넣어 둔 작품(kept)이 작은 그림으로 놓인다. 맨 앞은 액자이고, 아직 안 넣은 지금 모습이 보인다.
   작은 그림은 파일로 저장하지 않고 그 자리에서 그린다. 한 화면 분량만 읽고 그린다. 개수·날짜·평가를 보이지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, S = PI.scene, R = PI.render, V = PI.voice, A = PI.art, P = PI.keep, Store = window.PaperStore;
  var F = PI.shelf = {}, $ = function (id) { return document.getElementById(id); };
  var on = false, tidy = false, items = [], starts = [0], page = 0, next = -1, show = [], big = null, turn = 0, kinds = {}, asked = false, thrown = null, busy = false;
  var FW = 236, FH = 200, GAP = 24;

  F.init = function () {
    $('sh-close').innerHTML = A.icons.close; $('sh-fresh').innerHTML = A.icons.fresh; $('sh-prev').innerHTML = A.icons.prev; $('sh-next').innerHTML = A.icons.next;
    $('sh-take').innerHTML = A.icons.take; $('sh-back').innerHTML = A.icons.close;
    PI.on('change', function () { asked = false; });
  };
  F.isOpen = function () { return on; };
  /** parent: 부모 줄에서 열면 치우기 단추가 함께 나온다 */
  F.open = async function (parent) {
    if (on) return;
    PI.ui.clearHold(); on = true; tidy = !!parent; thrown = null; big = null; $('shelf').hidden = false; $('sh-big').hidden = true;
    PI.ui.appear($('shelf-in')); starts = [0]; page = 0; frame(); tools();
    if (P.canPut() && !asked && !tidy) { asked = true; V.say('keep_ask'); if (!PI.coach.said.frame) { PI.coach.said.frame = true; PI.coach.pointAt('keepcard'); } }
    await reload();
  };
  F.close = function () {
    if (!on) return;
    on = false; turn++; $('shelf').hidden = true; $('sh-grid').querySelectorAll('.work').forEach(function (e) { e.remove(); }); show = []; P.ask();
  };
  function size() {
    var g = $('sh-grid'), c = Math.max(1, Math.floor((g.clientWidth + GAP) / (FW + GAP))), r = Math.max(1, Math.floor((g.clientHeight + GAP) / (FH + GAP)));
    return c * r;
  }
  /** 맨 앞 액자. 넣을 것이 없으면(빈 판이거나 이미 그대로 들어 있으면) 빈 액자다 */
  function frame() {
    var k = $('keepcard'), can = P.canPut();
    k.hidden = page > 0; k.classList.toggle('blank', !can); k.setAttribute('aria-disabled', !can);
    if (page) return;
    if (can) R.mini(k.querySelector('canvas'), PI.sun.look(S.snapshot(), S.sun)); else A.fit(k.querySelector('canvas'));
  }
  function tools() { $('sh-prev').hidden = !page; $('sh-next').hidden = next < 0; $('sh-undo').hidden = !thrown; $('sh-toss').hidden = !tidy; $('sh-fresh').hidden = tidy; }
  async function reload() { var me = ++turn; items = await Store.listWorks(); if (me === turn) await fill(); }
  /** 넣어 둔 작품인가. 목록에는 이 구분이 없어 하나씩 열어 보고, 본 것은 기억해 둔다 */
  async function open(it) {
    var k = it.id + it.updatedAt; if (kinds[k] === false) return null;
    var w = await Store.loadWork(it.id); kinds[k] = !!(w && w.kept) && !S.empty(w);
    return kinds[k] ? w : null;
  }
  async function fill() {
    var me = ++turn, want = size() - (page ? 0 : 1), got = [], i = starts[page], w; next = -1;
    for (; i < items.length; i++) {
      w = await open(items[i]); if (me !== turn) return;
      if (!w) continue;
      if (got.length === want) { next = i; break; }
      got.push(w);
    }
    var g = $('sh-grid'); g.querySelectorAll('.work').forEach(function (e) { e.remove(); });
    frame(); tools(); show = got;
    for (i = 0; i < got.length; i++) {
      var b = document.createElement('button'); b.className = 'paper work'; b.dataset.work = i; b.setAttribute('aria-label', '넣어 둔 작품'); b.innerHTML = '<canvas></canvas>'; g.appendChild(b);
      R.mini(b.firstChild, look(got[i]));
      if (i % 4 === 3) { await new Promise(function (ok) { requestAnimationFrame(ok); }); if (me !== turn) return; }
    }
  }
  function look(w) { var p = S.parse(w); return PI.sun.look(p, p.sun); }
  function zoom(w) {
    big = w; $('sh-big').hidden = !w;
    if (w) { R.mini($('sh-big').querySelector('canvas'), look(w)); PI.ui.appear($('sh-big')); }
  }
  /** 화면 크기가 바뀌면 처음 장부터 다시 놓는다 */
  F.resize = function () { if (!on) return; starts = [0]; page = 0; fill(); if (big) R.mini($('sh-big').querySelector('canvas'), look(big)); };

  F.press = async function (el) {
    var id = el.id;
    if (id === 'sh-close') { F.close(); return; }
    if (id === 'sh-back') { zoom(null); return; }
    if (busy) return;
    if (el.dataset.work) { zoom(show[+el.dataset.work]); return; }
    if (id === 'sh-next' && next >= 0) { starts[++page] = next; await fill(); return; }
    if (id === 'sh-prev' && page) { page--; await fill(); return; }
    busy = true; el.classList.add('wait');              // 저장을 기다리는 동안 누른 것이 옅어져 있다(깜빡이지 않는다)
    try {
      if (id === 'keepcard') { if (P.canPut() && (await P.put()).ok && on) { page = 0; starts = [0]; await reload(); } }
      else if (id === 'sh-take' && big) { if (await P.take(big)) F.close(); }
      else if (id === 'sh-fresh') { if (await P.fresh()) F.close(); }
      else if (id === 'sh-toss' && tidy && big) {              // 지우지 않고 archive로 옮긴다
        var gone = big.id, r = await Store.archiveWork(gone); if (r.ok) { P.forget(gone); thrown = r.id || gone; zoom(null); starts = [0]; page = 0; await reload(); }
      } else if (id === 'sh-undo' && thrown) { if ((await Store.restoreWork(thrown)).ok) thrown = null; await reload(); }
    } finally { busy = false; el.classList.remove('wait'); }
  };
})();
