/* 부모용 진단 줄. 접혀 있고 왼쪽 위 구석을 눌러 연다. 아이의 예상이나 맞은 횟수는 여기에도 없다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, S = PI.scene, R = PI.render, V = PI.voice, Store = window.PaperStore;
  var G = PI.diag = { result: '' };
  var box = null, open = false, timer = 0, seen = {}, last = null, NAME = { touch: '손가락', pen: '펜', mouse: '마우스' };

  /** 판을 바꾸는 단추를 눌러도 되나. 켜는 중(섬을 불러오기 전)과 프롤로그 중에는 안 된다 */
  function free() { return PI.booted && !PI.intro.on; }

  G.init = function (el) {
    box = el;
    el.innerHTML = '<div id="diag-text"></div><div id="diag-buttons">' +
      [['full', '꽉 채우기'], ['walk', '인형 걷기 재기'], ['voice', '음성 시험'], ['two', '두 손가락 돌리기'], ['backup', '백업 파일 받기'], ['tidy', '보관함 정리'], ['replay', '프롤로그 다시 보기'], ['next', '다음 회로'], ['again', '처음부터 시작']]
        .map(function (b) { return '<button class="native" id="d-' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div>';
    var on = { full: full, walk: walk, voice: function () { V.say('voice_test'); }, two: two, backup: backup, tidy: function () { if (!free()) return; PI.night.end(); PI.shelf.open(true); }, replay: replay, next: function () { if (!calm()) return; if (PI.story.nextVisit()) G.toggle(); }, again: restart };
    Object.keys(on).forEach(function (k) { document.getElementById('d-' + k).addEventListener('click', on[k]); });
    Store.onStatus(show); PI.on('saved', show); PI.on('voicestate', show);
  };
  G.toggle = function () { open = !open; box.hidden = !open; clearInterval(timer); if (open) { timer = setInterval(show, 400); show(); } };
  G.pointer = function (e) {
    var k = NAME[e.pointerType] || e.pointerType || '모름'; seen[k] = 1;
    last = { kind: k, press: e.pressure, w: Math.round(e.width || 0), first: e.isPrimary };
  };
  G.lines = function () {
    var st = Store.status(), s = PI.stat, dpr = window.devicePixelRatio || 1, k = PI.keep, f = k.found, v = k.lastSave;
    var W = { account: '계정', device: '이 태블릿', none: '저장 안 됨' }, L = { indexeddb: '기기 저장소(IndexedDB)', localstorage: '기기 저장소(localStorage)', memory: '메모리(닫으면 사라짐)' };
    var t = V.log[V.log.length - 1];
    return [
      PI.story.line(),
      '화면 ' + innerWidth + '×' + innerHeight + ' · 배율 ' + Math.round(dpr * 100) / 100 + ' · ' + (innerWidth > innerHeight ? '가로' : '세로') + ' · 칸 폭 ' + (R.L ? Math.round(R.L.W) : '–'),
      '터치 ' + (last ? last.kind + ' · 압력 ' + (last.press || 0).toFixed(2) + ' · 닿은 폭 ' + last.w : '–') + ' · 지금까지 ' + (Object.keys(seen).join(', ') || '없음') + (PI.input.lastTurn ? ' · 마지막 돌리기 ' + PI.input.lastTurn.by : ''),
      '움직일 때 초당 ' + (s.fps || '–') + '장 · 가장 긴 틈 ' + (s.worst || '–') + 'ms · 한 번 그리기 ' + s.paintMs.toFixed(1) + 'ms' + (G.result ? ' · ' + G.result : ''),
      '저장 ' + (S.test ? '시험 중이라 저장하지 않음' : st.text) + (st.reasonText ? ' (' + st.reasonText + ')' : '') + ' · db: ' + st.db + ' · ' + (L[st.local] || st.local) + ' · 못 올린 것 ' + st.pending + (v ? ' · 마지막 저장한 곳 ' + (W[v.where] || v.where) + (v.code && v.where !== 'account' ? '(' + v.code + ')' : '') : '') + (f ? ' · 시작할 때 ' + (f.found ? '불러옴' : f.confirmed ? '저장된 것 없음' : '확인 못 함') : ''),
      '음성 ' + (V.sound ? V.state : '꺼짐') + ' · 한국어 음성 ' + (V.voice || (V.count ? '없음' : '목록 비어 있음')) + (t ? ' · 마지막 말 ' + t.key : '')
    ].concat(G.note ? [G.note] : []);
  };
  function show() {
    if (!open) return;
    document.getElementById('diag-text').textContent = G.lines().join('\n');
    document.getElementById('d-full').textContent = S.test ? '원래 섬으로' : '꽉 채우기';
    ['full', 'walk', 'tidy', 'next', 'replay'].forEach(function (k) { document.getElementById('d-' + k).disabled = !free(); });
    document.getElementById('d-again').disabled = !PI.booted;      // 처음부터 시작은 프롤로그 중에도 된다
    document.getElementById('d-two').setAttribute('aria-pressed', cfg.twoFinger);
  }

  /** 6x6x3을 채운다. 만들던 섬은 치워 두고 저장도 멈춘다. 다시 누르면 그대로 돌아온다 */
  function full() {
    if (!free()) return;
    PI.input.cancel(); PI.night.end(); PI.ui.clearHold(); PI.rain.reset(); PI.shelf.close();
    if (!S.bringBack() && S.setAside()) S.fill();
    PI.main.refresh(); show();
  }
  G.full = full; G.show = show;
  /** 인형을 4초 동안 칸 사이로 걸리고 초당 장수를 잰다. 끝나면 제자리로 */
  function walk() {
    if (!free()) return;
    PI.ui.setView('iso'); PI.ui.clearHold();
    var path = [[1, 1], [4, 1], [4, 4], [1, 4], [1, 1], [4, 4]], t0 = 0, gaps = [], prev = 0, MS = 4000;
    PI.run(function (t) {
      t0 = t0 || t; if (prev) gaps.push(t - prev); prev = t;
      var k = (t - t0) / MS * (path.length - 1), i = Math.floor(k);
      if (i >= path.length - 1) {
        var sum = gaps.reduce(function (a, b) { return a + b; }, 0);
        G.walkResult = { fps: Math.round(gaps.length * 1000 / sum), worst: Math.round(Math.max.apply(null, gaps)), slow: gaps.filter(function (g) { return g > 34; }).length };
        G.result = '걷기 시험 초당 ' + G.walkResult.fps + '장, 가장 긴 틈 ' + G.walkResult.worst + 'ms, 끊긴 장 ' + G.walkResult.slow;
        PI.main.syncDoll(); show(); return false;
      }
      var a = path[i], b = path[i + 1], f = k - i;
      R.setDoll({ x: a[0] + (b[0] - a[0]) * f + .5, y: a[1] + (b[1] - a[1]) * f + .5, z: 0, level: 0 });
      return true;
    });
  }
  G.walk = walk;
  function calm() { if (!free()) return false; if (S.test) full(); return true; }
  function replay() { if (!calm()) return; PI.night.end(); PI.shelf.close(); G.toggle(); PI.intro.start(true); }
  /** 처음부터 시작은 두 번 눌러야 한다 */
  var sure = 0;
  async function restart() {
    if (!PI.booted) return;
    var b = document.getElementById('d-again');
    if (!sure) { sure = setTimeout(function () { sure = 0; b.textContent = '처음부터 시작'; }, 6000); b.textContent = '한 번 더 누르면 처음부터 (친구들과 새 종이도 처음으로 돌아갑니다)'; return; }
    clearTimeout(sure); sure = 0; b.textContent = '처음부터 시작';
    PI.intro.stop(); if (S.test) full();
    G.note = '지금 섬을 액자에 넣는 중'; show();
    if (await PI.story.restart()) { G.note = ''; if (open) G.toggle(); } else { G.note = '저장하지 못해 그대로 두었습니다. 잠시 뒤 다시 눌러 주세요.'; show(); }
  }
  function two() { cfg.twoFinger = !cfg.twoFinger; V.say(cfg.twoFinger ? 'piece_rotate_two' : 'piece_rotate_corner'); PI.ui.sync(); show(); }
  async function backup() {
    G.note = '백업 만드는 중'; show();
    var r = await Store.saveBackupFile();
    G.note = r.ok ? '백업 파일: ' + r.filename : r.code === 'declined' ? '백업을 취소했습니다.' : '백업 파일을 저장하지 못했습니다(' + r.code + '). 크롬에서 열어 다시 해 보세요.';
    show();
  }
})();
