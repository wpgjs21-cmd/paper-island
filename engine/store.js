/* 종이섬 저장 모듈 — 전역 PaperStore 하나. 설계: docs/30_저장설계.md
 *
 * 원칙
 *  1. 저장 요청은 먼저 기기에 적고, 1초 묶어서 계정 저장소(db)에 쓴다.
 *  2. 계정에서 "캐시가 아닌" 값이 확인되기 전에는 계정 문서를 덮어쓰지 않는다.
 *  3. 다른 기기의 것과 어긋나면 어느 쪽도 버리지 않는다. 밀린 쪽은 넣어 둔 작품(kept)이 되어 선반에 보인다.
 *  4. 공개 함수는 예외를 밖으로 던지지 않는다. 결과는 반환값과 status()로 알린다.
 *  5. 아이의 예상(무엇을 골랐나, 맞았나)은 저장하지 않는다.
 *  6. 놀고 있는 작품(held)의 기준 판은 화면에 실제로 올라온 판과 늘 같다. 부르는 쪽이 새 판을 화면에 올렸을 때만 바뀐다.
 *  7. 설정은 통째로 덮지 않고 칸별로 합친다.
 */
(function (root) {
  'use strict';

  var SCHEMA = 1;
  var HARD_LIMIT = 240 * 1024;   // 플랫폼 한도 256KiB보다 여유를 둔 상한
  var SOFT_LIMIT = 200 * 1024;   // 이보다 크면 획을 단순화
  var ID_RE = /^[A-Za-z0-9_\-.~:@+]{1,120}$/;
  var SUNS = ['lh', 'll', 'rh', 'rl'];                      // 해의 자리. 첫째가 기본값
  var DEFAULT_SETTINGS = { lang: 'ko', sound: true, dayMinutes: null };
  // 실수로 넘어와도 저장 전에 떼어 낸다(교육자 요청).
  var NEVER_SAVE = ['prediction', 'predictions', 'predicted', 'guess', 'guesses', 'answer', 'answers', 'correct', 'score'];

  // 자료 모양이 바뀌면 여기에 "n판 → n+1판" 함수를 더하고 SCHEMA를 올린다.
  // 예: 1: function (body, path) { body.title = body.title || ''; return body; }
  var MIGRATIONS = {};

  var TEXT = {
    account: '계정에 저장됨',
    device: '이 태블릿에만 저장됨',
    saving: '저장 중',
    unsaved: '저장 안 됨'
  };
  var REASON_TEXT = {
    connecting: '계정 저장소에 연결하는 중입니다.',
    no_platform: '계정 저장소 없이 열렸습니다. 다른 기기에서는 볼 수 없습니다.',
    db_unavailable: '계정 저장소를 쓸 수 없습니다. Claude에 로그인돼 있는지 확인해 주세요.',
    readonly: '이 계정에는 저장 권한이 없습니다. 게임을 만든 계정으로 로그인해 주세요.',
    lost: '계정 저장소와 연결이 끊겼습니다. 게임을 다시 열어 주세요.',
    retrying: '계정에 아직 올리지 못했습니다. 자동으로 다시 시도합니다.',
    refused: '계정 저장소가 이 작품을 받지 않았습니다.',
    quota: '계정 저장 공간이 찼습니다. 백업 파일을 만든 뒤 정리가 필요합니다.',
    too_big: '그림이 너무 커서 계정에 올리지 못했습니다.',
    newer_schema: '더 새로운 게임에서 만든 작품입니다. 게임을 다시 열어 주세요.',
    memory_only: '이 기기에 저장할 수 없습니다. 닫으면 사라집니다.',
    checking: '기기에 있던 섬으로 시작했습니다. 계정에 더 새 섬이 있는지 아직 모릅니다.',
    newer: '다른 기기에서 고친 더 새 섬이 계정에 있습니다. 여기서 고치면 두 섬이 모두 남고, 그 섬은 보관함 선반에 놓입니다.'
  };
  var VIEW_TEXT = { checking: '계정 확인 중', newer: '계정에 더 새 섬 있음' };

  // ---------- 작은 도구 ----------
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function nowIso() { return new Date().toISOString(); }
  function rand(n) {
    var a = 'abcdefghijklmnopqrstuvwxyz0123456789', s = '', b = new Uint8Array(n);
    try { root.crypto.getRandomValues(b); }
    catch (e) { for (var j = 0; j < n; j++) b[j] = Math.random() * 256; }
    for (var i = 0; i < n; i++) s += a[b[i] % 36];
    return s;
  }
  function byteLength(v) { return new TextEncoder().encode(JSON.stringify(v)).length; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function within(promise, ms, fallback) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { resolve(fallback); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); },
                   function (e) { clearTimeout(t); reject(e); });
    });
  }
  function validId(id) { return typeof id === 'string' && ID_RE.test(id) && id !== '.' && id !== '..'; }
  function idOf(path) { return path.slice(path.indexOf('/') + 1); }
  function groupOf(path) { return path.slice(0, path.indexOf('/')); }
  // 계정에서 돌아온 문서는 키 순서가 다를 수 있어 정렬해서 비교한다.
  function sortKeys(v) {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (!v || typeof v !== 'object') return v;
    var o = {};
    Object.keys(v).sort().forEach(function (k) { o[k] = sortKeys(v[k]); });
    return o;
  }
  function contentKey(body) {
    var b = Object.assign({}, body);
    ['rev', 'updatedAt', 'createdAt', 'archivedAt', 'schema'].forEach(function (k) { delete b[k]; });
    if (b.snail === null) delete b.snail;          // 칸이 없는 옛 작품과 기본값은 같은 것이다
    if (b.sun === SUNS[0]) delete b.sun;
    return JSON.stringify(sortKeys(b));
  }
  function same(a, b) { return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b)); }
  function isEmpty(b) { return !(b.pieces || []).length && !b.doll && !(b.strokes || []).length; }
  var looks = new WeakMap();
  /** 눈에 보이는 모습만 비교하는 열쇠. 해의 자리(sun)는 넣지 않는다: 만든 것이 아니라 언제든 끌어 옮기는 것이라,
      넣으면 해만 옮겨도 똑같은 섬이 선반에 하나씩 늘어난다 */
  function lookOf(b) {
    if (!looks.has(b)) looks.set(b, JSON.stringify(sortKeys([b.pieces || [], b.doll || null, b.strokes || [], b.snail || null])));
    return looks.get(b);
  }
  /** b를 버려도 a에 다 남아 있나. 모습이 같거나, b에 달팽이가 없을 뿐이면 그렇다(옛 작품에는 달팽이가 저절로 놓인다) */
  function covers(a, b) {
    return lookOf(a) === lookOf(b) || (!b.snail && !!a.snail && lookOf(Object.assign({}, a, { snail: null })) === lookOf(b));
  }
  /** 작품을 내줄 때 없는 칸을 기본값으로 채운다. 저장된 것은 고치지 않는다 */
  function fillWork(b, path) {
    if (!b || ['works', 'archive'].indexOf(groupOf(path)) < 0) return b;
    var s = b.snail;
    b.snail = s && [s.x, s.y].every(Number.isInteger) ? { x: s.x, y: s.y, z: s.z | 0 } : null;
    if (SUNS.indexOf(b.sun) < 0) b.sun = SUNS[0];
    return b;
  }

  // ---------- 설정 합치기 ----------
  function hasSkip(p) { return !!p && Number.isInteger(p.skip) && p.skip >= 0 && p.skip < Math.max(1, p.visit || 0); }
  /** 이야기 회에서 뺄 수(14번 문서 1-1). 없으면 규칙대로 정한다: 1·2회만 있던 판에서 날만 지났어도 3회를 건너뛰지 않는다 */
  function storySkip(p) {
    if (hasSkip(p)) return p.skip;
    var v = p && p.visit || 0;
    return v < 3 ? 0 : p.done ? v - 2 : v - 3;
  }
  function gotOf(p) { var g = p && p.got; return g && typeof g === 'object' && !Array.isArray(g) ? g : {}; }
  /** 받은 선물(이름 → 받은 날). 양쪽 것을 모두 남기고, 둘 다 있으면 이른 날을 쓴다 */
  function mergeGot(a, b) {
    var x = gotOf(a), y = gotOf(b), out = Object.assign({}, x);
    Object.keys(y).forEach(function (k) { if (!x[k] || (y[k] && String(y[k]) < String(x[k]))) out[k] = y[k]; });
    return out;
  }
  /** 설정을 내줄 때: 기본값을 깔고, 이야기가 있는데 got이 없으면 {}로 채운다 */
  function fillSettings(b) {
    var out = Object.assign(clone(DEFAULT_SETTINGS), b);
    if (out.play) out.play.got = gotOf(out.play);
    return out;
  }
  function mergePlay(a, b) {
    if (!a || !b) return a || b || (a === null || b === null ? null : undefined);
    if (hasSkip(a) || hasSkip(b)) {
      // visit도 이야기 회(visit - skip)도 뒤로 가지 않게 한다. day와 done은 이야기가 더 나아간 쪽 것이다
      var sa = (a.visit || 0) - storySkip(a), sb = (b.visit || 0) - storySkip(b), v = Math.max(a.visit || 0, b.visit || 0);
      var m = mergePlay(Object.assign({}, a, { visit: sa, skip: undefined }), Object.assign({}, b, { visit: sb, skip: undefined }));
      m.skip = v - m.visit; m.visit = v;
      return m;
    }
    var hi = (b.visit || 0) > (a.visit || 0) ? b : a, lo = hi === a ? b : a, out = Object.assign({}, lo, hi);
    out.intro = !!(a.intro || b.intro);
    if (a.got || b.got) out.got = mergeGot(a, b);
    if (a.since && b.since) out.since = a.since < b.since ? a.since : b.since;
    if ((a.visit || 0) === (b.visit || 0)) {
      out.done = !!(a.done || b.done);
      out.day = String(a.day || '') > String(b.day || '') ? a.day : b.day;
    }
    return out;
  }
  /** theirs에 ours를 더한다. base = ours가 출발한 값. 그대로 둔 칸은 theirs를 따르고 바꾼 칸만 ours가 이긴다.
      play와 heard는 뒤로 가지 않는다. 단 "처음부터 시작"(resetAt)이 더 나중인 쪽이 있으면 그쪽 것을 통째로 쓴다 */
  function mergeSettings(theirs, ours, base) {
    var out = Object.assign({}, theirs), ra = theirs.resetAt || '', rb = ours.resetAt || '';
    Object.keys(ours).forEach(function (k) {
      if (['play', 'heard', 'resetAt', 'rev', 'schema', 'createdAt', 'updatedAt'].indexOf(k) >= 0) return;
      if (!(k in theirs) || !same([ours[k]], [base[k]])) out[k] = ours[k];
    });
    var play, heard;
    if (ra !== rb) {
      var win = ra > rb ? theirs : ours;
      play = win.play; heard = win.heard; out.resetAt = win.resetAt;
    } else {
      play = mergePlay(theirs.play, ours.play);
      if (theirs.heard || ours.heard) {
        heard = Object.assign({}, theirs.heard);
        Object.keys(ours.heard || {}).forEach(function (k) { heard[k] = Math.max(heard[k] || 0, ours.heard[k] || 0); });
      }
    }
    delete out.play; delete out.heard;
    if (play !== undefined) out.play = play;
    if (heard !== undefined) out.heard = heard;
    return out;
  }

  // ---------- 획 단순화 (Ramer–Douglas–Peucker, 납작한 [x,y,x,y…] 배열) ----------
  function flatPoints(pts) {
    if (!Array.isArray(pts)) return [];
    if (!Array.isArray(pts[0])) return pts;
    var out = [];
    pts.forEach(function (p) { out.push(p[0], p[1]); });
    return out;
  }
  function simplifyPoints(pts, eps) {
    var n = pts.length >> 1;
    var keep = new Uint8Array(n), stack = [[0, n - 1]], e2 = eps * eps, i;
    if (n > 0) { keep[0] = 1; keep[n - 1] = 1; }
    while (n > 2 && stack.length) {
      var seg = stack.pop(), a = seg[0], b = seg[1], best = -1, bd = e2;
      var ax = pts[2 * a], ay = pts[2 * a + 1];
      var dx = pts[2 * b] - ax, dy = pts[2 * b + 1] - ay, len2 = dx * dx + dy * dy;
      for (i = a + 1; i < b; i++) {
        var px = pts[2 * i] - ax, py = pts[2 * i + 1] - ay;
        var t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
        var ex = px - t * dx, ey = py - t * dy, d = ex * ex + ey * ey;
        if (d > bd) { bd = d; best = i; }
      }
      if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
    }
    var out = [];
    for (i = 0; i < n; i++) if (keep[i]) {
      out.push(Math.round(pts[2 * i] * 10) / 10, Math.round(pts[2 * i + 1] * 10) / 10);
    }
    return out;
  }
  /** 크면 획의 점을 조금씩 줄인다. 획을 통째로 버리지는 않는다. */
  function fitSize(body) {
    var before = byteLength(body);
    if (before <= SOFT_LIMIT || !Array.isArray(body.strokes)) {
      return { body: body, bytes: before, simplified: false, fits: before <= HARD_LIMIT };
    }
    var out = body, bytes = before;
    for (var eps = 0.5; eps <= 8 && bytes > SOFT_LIMIT; eps *= 2) {
      out = Object.assign({}, body, {
        strokes: body.strokes.map(function (s) {
          return Object.assign({}, s, { pts: simplifyPoints(s.pts || [], eps) });
        })
      });
      bytes = byteLength(out);
    }
    if (bytes > HARD_LIMIT) return { body: body, bytes: before, simplified: false, fits: false };
    return { body: out, bytes: bytes, simplified: true, fits: true };
  }

  // ---------- 기기 안 저장 (IndexedDB → localStorage → 메모리) ----------
  function openIdb(name) {
    return within(new Promise(function (resolve, reject) {
      var rq = root.indexedDB.open(name, 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('recs', { keyPath: 'path' }); };
      rq.onerror = function () { reject(rq.error); };
      rq.onsuccess = function () { resolve(rq.result); };
    }), 3000, null).then(function (db) {
      if (!db) throw new Error('indexedDB 응답 없음');
      function run(mode, fn) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction('recs', mode), rq = fn(tx.objectStore('recs'));
          tx.oncomplete = function () { resolve(rq.result); };
          tx.onerror = tx.onabort = function () { reject(tx.error || new Error('indexedDB 중단')); };
        });
      }
      return {
        name: 'indexeddb',
        all: function () { return run('readonly', function (s) { return s.getAll(); }); },
        put: function (r) { return run('readwrite', function (s) { return s.put(r); }); },
        del: function (p) { return run('readwrite', function (s) { return s.delete(p); }); }
      };
    });
  }
  function openLs(name) {
    return Promise.resolve().then(function () {
      var ls = root.localStorage, pre = name + '|';
      ls.setItem(pre + '?', '1'); ls.removeItem(pre + '?');
      return {
        name: 'localstorage',
        all: async function () {
          var out = [];
          for (var i = 0; i < ls.length; i++) {
            var k = ls.key(i);
            if (k.indexOf(pre) === 0) { try { out.push(JSON.parse(ls.getItem(k))); } catch (e) { /* 깨진 칸은 건너뜀 */ } }
          }
          return out;
        },
        put: async function (r) { ls.setItem(pre + r.path, JSON.stringify(r)); },
        del: async function (p) { ls.removeItem(pre + p); }
      };
    });
  }
  function openMemory() {
    return { name: 'memory', all: async function () { return []; }, put: async function () {}, del: async function () {} };
  }

  // =====================================================================
  function create(opts) {
    opts = opts || {};
    var ns = opts.name || 'paper-island';
    var T = Object.assign({
      batch: 1000, maxBatch: 5000, initWait: 4000, initLocal: 1500, resumeLocal: 2000, resumeNew: 4500, fresh: 3000, confirm: 10000, quickConfirm: 4000,
      now: 8000, slow: 15000, dead: 180000, retry: [2000, 5000, 15000, 30000, 60000]
    }, opts.timing);

    var recs = new Map();       // path → 기록 {path, body, dirty, del, after, base, sent, imported, blocked}
    var local = openMemory();
    var db = null;
    var dbState = 'connecting'; // connecting | ready | readonly | none | lost
    var dbReason = 'connecting';
    var watches = new Map();    // path → 계정 문서를 지켜보는 것
    var ownRevs = new Set();    // 이번에 이 화면이 쓴 판 번호
    var jobs = new Map();       // path → 쓰기 일정
    var listeners = new Set();
    var unpersisted = new Set();
    // 놀고 있는 판. resume이 돌려준 것이나 마지막으로 저장한 것. 계정 것으로 몰래 바꿔 끼우지 않는다
    var held = null;            // 그 작품의 path
    var started = false;        // resume이 답했나
    var sure = false;           // 계정 전체와 견줘 보았나
    var edited = false;         // 시작한 뒤 작품을 고쳐 저장했나
    var ahead = null;           // 계정에 있는, 화면에 올라오지 않은 held의 다른 판
    var offer = null;           // 화면에 올리라고 권할 것 {path, data}
    var newerFns = new Set(), settingsFns = new Set();
    var seenSettings = null;    // 부르는 쪽이 마지막으로 본(또는 넘긴) 설정
    var localWriting = 0;
    var last = { savedAt: null, accountAt: null, error: null, simplified: null };
    var gotDb = null, asking = {};   // asking: 아직 답이 안 온 물음(묶음이나 문서 path → 약속)
    var initPromise = null, connectPromise = null, emitQueued = false, lastEmitted = '';

    function platform() { return 'claude' in opts ? opts.claude : root.claude; }

    // ---------- 상태 ----------
    function status() {
      var dirty = 0, blocked = null, lossy = false, busy = localWriting > 0;
      recs.forEach(function (r) {
        if (!r.dirty) return;
        dirty++;
        if (r.blocked) blocked = blocked || r.blocked;
        if (unpersisted.has(r.path) || local.name === 'memory') lossy = true;
      });
      jobs.forEach(function (j) {
        if (j.tries) return;                       // 다시 시도 중이면 "저장 중"이라고 하지 않는다
        if (j.timer || (j.running && Date.now() - j.startedAt < T.slow)) busy = true;
      });
      var state, reason = null;
      if (dbState === 'ready') {
        if (busy) state = 'saving';
        else if (!dirty) state = 'account';
        else { state = lossy ? 'unsaved' : 'device'; reason = blocked || 'retrying'; }
      } else {
        reason = dbReason;
        if (local.name === 'memory' || lossy) {
          state = 'unsaved';
          if (dbState !== 'connecting') reason = 'memory_only';
        } else state = localWriting > 0 ? 'saving' : 'device';
      }
      // view: 화면의 섬이 계정의 가장 새것인가 — ok | checking(아직 모름) | newer(계정에 더 새것이 있음)
      var view = ahead || offer ? 'newer' : started && !sure && dbState !== 'none' && dbState !== 'lost' ? 'checking' : 'ok';
      var text = TEXT[state];
      if (view !== 'ok' && !reason) { reason = view; if (state === 'account') text = VIEW_TEXT[view]; }
      return {
        state: state, text: text, view: view,
        reason: reason, reasonText: reason ? REASON_TEXT[reason] : '',
        db: dbState, local: local.name, pending: dirty,
        lastSavedAt: last.savedAt, lastAccountAt: last.accountAt,
        lastError: last.error, lastSimplified: last.simplified
      };
    }
    function emit() {
      if (emitQueued) return;
      emitQueued = true;
      Promise.resolve().then(function () {
        emitQueued = false;
        var s = status(), key = JSON.stringify(s);
        if (key === lastEmitted) return;
        lastEmitted = key;
        listeners.forEach(function (fn) { try { fn(s); } catch (e) { console.error(e); } });
      });
    }
    function onStatus(fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.add(fn);
      try { fn(status()); } catch (e) { console.error(e); }
      return function () { listeners.delete(fn); };
    }
    function note(code, path, e) {
      last.error = { code: code, path: path || null, detail: e ? String((e && (e.code || e.message)) || e) : '', at: nowIso() };
      emit();
    }
    // 공개 함수를 감싸 예외가 밖으로 나가지 않게 한다.
    function safe(fallback, fn) {
      return async function () {
        try { await init(); return await fn.apply(null, arguments); }
        catch (e) { note('internal', null, e); return fallback(); }
      };
    }
    function fail(code) { return { ok: false, where: 'none', code: code }; }
    function failed() { return fail('internal'); }

    // ---------- 기기에 적기 ----------
    async function persist(rec) {
      localWriting++; emit();
      try {
        if (recs.get(rec.path) === rec) await local.put(clone(rec)); else await local.del(rec.path);
        unpersisted.delete(rec.path);
        if (local.name !== 'memory') last.savedAt = nowIso();
        return local.name !== 'memory';
      } catch (e) {
        unpersisted.add(rec.path);
        note('local_failed', rec.path, e);
        return false;
      } finally { localWriting--; emit(); }
    }
    function drop(rec) { recs.delete(rec.path); return persist(rec); }

    // ---------- 계정 저장소 연결 ----------
    async function connect() {
      var c = platform();
      if (!c && !('claude' in opts) && root.location && /^http/.test(root.location.protocol)) {
        for (var i = 0; i < 20 && !c; i++) { await wait(100); c = platform(); }
      }
      if (!c || typeof c.use !== 'function') { setDb('none', 'no_platform'); gotDb.open(); return; }
      var got = null;
      try { got = await c.use('db'); } catch (e) { note('db_unavailable', null, e); }
      if (!got) { setDb('none', 'db_unavailable'); gotDb.open(); return; }
      db = got;
      // 작품 목록은 연결 확인과 함께 묻기 시작한다. 느린 연결에서 기다리는 시간이 절반이 된다
      asking.works = db.collection('works').get();
      asking.works.catch(function () {});
      gotDb.open();
      var canWrite = null;
      try {
        var user = await within(c.use('user'), 5000, null);
        if (user) canWrite = await within(user.can('data.write'), 5000, null);
      } catch (e) { canWrite = null; }
      // 실제로 답하는지 확인한 뒤에만 "연결됨"으로 본다. 답이 늦으면 계속 기다린다.
      var w = watch('settings/main');
      while (!w.known) {
        await w.promise;
        if (dbState === 'lost') return;
        if (w.dead) { await wait(T.retry[1]); w = watch('settings/main'); }
      }
      if (canWrite === false) setDb('readonly', 'readonly');
      else { setDb('ready', null); flushAll(); }
    }
    function setDb(state, reason) {
      if (dbState === 'lost') return;
      dbState = state; dbReason = reason;
      if (state !== 'ready') jobs.forEach(function (j) { clearTimeout(j.timer); j.timer = null; });
      emit();
    }
    var LOST = ['revoked', 'not_granted', 'capability_disabled', 'capability_removed'];
    function isLost(e) { return !!e && LOST.indexOf(e.code) >= 0; }
    function setLost(e) { note('lost', null, e); setDb('lost', 'lost'); }

    /** 문서 하나를 지켜본다. known = 캐시가 아닌 값이 한 번이라도 확인됨. */
    function watch(path) {
      var w = watches.get(path);
      if (w) { watches.delete(path); watches.set(path, w); return w; }
      w = { known: false, dead: false, exists: false, data: null, cached: null };
      w.promise = new Promise(function (r) { w.resolve = r; });
      watches.set(path, w);
      // 플랫폼 구독 한도는 화면당 64개. 오래된 것부터 정리한다.
      if (watches.size > 24) {
        for (var entry of watches) {
          if (entry[1] !== w && entry[1].known && entry[0] !== held && entry[0] !== 'settings/main') { stopWatch(entry[0]); break; }
        }
      }
      function die(e) {
        w.dead = true;
        if (watches.get(path) === w) watches.delete(path);
        w.resolve(w);
        if (isLost(e)) setLost(e); else note('watch_failed', path, e);
      }
      try {
        w.unsub = db.doc(path).onSnapshot(function (snap) {
          var m = snap.metadata || {};
          if (m.fromCache) { if (snap.exists) w.cached = snap.data(); return; }
          if (m.hasPendingWrites) return;
          learn(w, snap);
          w.resolve(w);
          noticed(path, w);
        }, die);
      } catch (e) { die(e); }
      return w;
    }
    function learn(w, snap) {
      w.known = true; w.at = Date.now(); w.exists = snap.exists; w.data = snap.exists ? snap.data() : null;
    }
    /** 놀고 있는 작품이나 설정이 다른 기기에서 바뀌었다 */
    function noticed(path, w) {
      var rec = recs.get(path);
      if (!w.exists || !rec || rec.del || !isForeign(rec, w.data)) return;
      if (path === held) aheadIs(w.data);
      else if (path === 'settings/main' && seenSettings && !rec.dirty) { adopt(path, w.data); tellSettings(); }
    }
    /** 한 번 묻는다. 시간 안에 안 오면 null이고, 다음에 물을 때 그 답을 이어서 기다린다(응답이 아주 느려도 언젠가 받는다) */
    async function askOnce(key, get, ms) {
      var q = asking[key] = asking[key] || get(), snap = null;
      try { snap = await within(q, ms, null); return snap; }
      catch (e) { snap = e; throw e; }
      finally { if (snap && asking[key] === q) delete asking[key]; }
    }
    /** 구독은 끊기면 30초쯤 늦을 수 있다. 한동안 안 쓴 문서는 쓰기 직전에 한 번 더 묻는다 */
    async function recheck(path, w) {
      if (Date.now() - w.at < T.fresh) return true;
      var snap = await askOnce(path, function () { return db.doc(path).get(); }, T.confirm);
      if (!snap) return false;
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) { learn(w, snap); noticed(path, w); }
      return true;
    }
    function stopWatch(path) {
      var w = watches.get(path);
      if (!w) return;
      watches.delete(path);
      try { if (w.unsub) w.unsub(); } catch (e) { /* 이미 끝난 구독 */ }
    }
    /** 확인된 계정 값. 시간 안에 확인되지 않으면 null. */
    async function confirmed(path, ms) {
      if (!db || dbState === 'lost') return null;
      var w = watch(path);
      if (!w.known) await within(w.promise, ms, null);
      return w.known && !w.dead ? w : null;
    }
    /** 계정의 판이 이 기기가 모르는 판인가(다른 기기가 고쳤나). */
    function isForeign(rec, data) {
      var rev = data && data.rev;
      if (!rev) return true;
      return rev !== rec.body.rev && rev !== rec.base && rev !== rec.sent && !ownRevs.has(rev);
    }

    // ---------- 묶어서 계정에 쓰기 ----------
    function job(path) {
      var j = jobs.get(path);
      if (!j) { j = { timer: null, first: 0, running: false, again: false, startedAt: 0, tries: 0, done: null }; jobs.set(path, j); }
      return j;
    }
    function schedule(path, delay) {
      if (dbState !== 'ready') return;
      var j = job(path), now = Date.now();
      if (delay === undefined) {
        if (j.timer && j.tries) return;            // 실패 뒤 쉬는 중이면 그 순서를 지킨다
        if (!j.timer) j.first = now;
        delay = Math.max(0, Math.min(T.batch, j.first + T.maxBatch - now));
      }
      clearTimeout(j.timer);
      j.timer = setTimeout(function () { j.timer = null; flushPath(path); }, delay);
      emit();
    }
    function retryLater(path, code, e, slow) {
      var j = job(path), base = T.retry[Math.min(j.tries, T.retry.length - 1)];
      if (slow) base = Math.max(base, T.retry[T.retry.length - 2]);
      j.tries++;
      note(code, path, e);
      schedule(path, base * (0.8 + Math.random() * 0.4));
    }
    async function flushPath(path) {
      var j = job(path), rec = recs.get(path);
      if (dbState !== 'ready' || !rec || !rec.dirty || rec.blocked) { emit(); return; }
      if (j.running) { j.again = true; return j.done; }  // 한 문서에 쓰기는 한 번에 하나만
      clearTimeout(j.timer); j.timer = null;
      j.running = true; j.again = false; j.startedAt = Date.now(); emit();
      var slowTimer = setTimeout(emit, T.slow + 50);
      j.done = (async function () {
        try {
          await (rec.del ? pushDelete(rec) : pushBody(rec));
        } catch (e) {
          if (isLost(e)) setLost(e);
          else if (e && e.code === 'invalid_argument') {
            // 모양이 바른 쓰기가 거절되면 대개 권한 없음. 되풀이해도 소용없다.
            rec.blocked = 'refused'; note('refused', path, e);
          } else if (e && e.code === 'quota_exceeded') { rec.blocked = 'quota'; note('quota', path, e); }
          else retryLater(path, 'retrying', e, e && e.code === 'resource_exhausted');
        } finally {
          clearTimeout(slowTimer);
          j.running = false;
          var r = recs.get(path);
          if (r && r.dirty && !r.blocked && !j.timer && (j.again || !r.del)) schedule(path);
          emit();
        }
      })();
      return j.done;
    }
    /** 계정 쓰기. 답이 끝내 없으면 3분 뒤 포기하고 다시 시도하게 한다. */
    async function cloudWrite(promise) {
      var r = await within(promise.then(function () { return true; }), T.dead, false);
      if (!r) throw { code: 'unavailable', message: '응답 없음' };
    }
    function accountOk(path) {
      job(path).tries = 0;
      last.accountAt = nowIso();
      last.error = null;
    }
    async function pushBody(rec) {
      var path = rec.path, w = await confirmed(path, T.confirm);
      if (!w || !(await recheck(path, w))) { if (dbState === 'ready') retryLater(path, 'unconfirmed'); return; }
      if (rec.del) return;                         // 묻는 사이 치웠다
      if (w.exists && (w.data.schema || 0) > SCHEMA) { rec.blocked = 'newer_schema'; note('newer_schema', path); return; }
      while (w.exists && isForeign(rec, w.data)) {   // 다른 판을 남기는 사이 또 바뀌었으면 그것도 남긴다
        var theirs = w.data;
        if (contentKey(theirs) === contentKey(rec.body)) { adopt(path, theirs); accountOk(path); return; }
        if (!(await settleConflict(rec, theirs))) { accountOk(path); return; }
        if (theirs.rev) ownRevs.add(theirs.rev);
        // 기기마다 시계가 달라도 다음에 켤 때 지금 놀던 판이 먼저 나오게 한다
        if (String(theirs.updatedAt || '') >= rec.body.updatedAt) {
          rec.body = Object.assign({}, rec.body, { updatedAt: new Date((Date.parse(theirs.updatedAt) || Date.now()) + 1).toISOString() });
        }
        if (!theirs.rev) break;
      }
      var body = rec.body, rev = body.rev;         // 기다리는 동안 새 저장이 와도 이 판만 쓴다
      rec.sent = rev; ownRevs.add(rev);
      await persist(rec);
      if (!w.exists || w.data.rev !== rev) await cloudWrite(db.doc(path).set(clone(body)));
      w.known = true; w.at = Date.now(); w.exists = true; w.data = body;
      rec.base = rev; rec.imported = false; keepBase(rec, body);
      if (path === held) ahead = null;
      if (rec.body.rev === rev && !rec.del) rec.dirty = false;
      accountOk(path);
      await persist(rec);
      // 옮기기의 뒷부분(원래 자리 지우기)은 새 자리에 쓴 것이 확인된 뒤에 한다.
      recs.forEach(function (r) { if (r.del && r.after === path) schedule(r.path, 0); });
    }
    /** true면 이 기기 것으로 이어서 쓴다. false면 계정 것을 따랐다. */
    async function settleConflict(rec, theirs) {
      var path = rec.path, group = groupOf(path);
      if (group === 'works' || group === 'archive') {
        if (rec.imported) {                        // 백업에서 온 것은 계정 것을 밀어내지 않는다
          var copy = Object.assign({}, rec.body, { id: idOf(path).slice(0, 100) + '~i' + rand(5), rev: rand(12) });
          adopt(path, theirs);
          put(group + '/' + copy.id, copy, { imported: true });
          return false;
        }
        // 계정 판이 이 기기 판에 다 들어 있으면 남길 것이 없다. 단 저쪽만 액자에 넣은 것이면 액자 것을 남긴다
        if (!covers(rec.body, theirs) || (theirs.kept && !rec.body.kept)) await preserve(path, theirs);
        return true;
      }
      if (path === 'world/main') {
        var mine = rec.body.slots || {}, other = theirs.slots || {};
        rec.body = Object.assign({}, rec.body, {
          slots: rec.imported ? Object.assign({}, mine, other) : Object.assign({}, other, mine),
          rev: rand(12)
        });
        return true;
      }
      // 설정: 백업에서 온 것은 바꾼 칸이 없는 셈으로 친다
      var merged = mergeSettings(theirs, rec.body, rec.imported ? rec.body : rec.baseBody || DEFAULT_SETTINGS);
      if (contentKey(merged) === contentKey(theirs)) { adopt(path, theirs); tellSettings(); return false; }
      rec.body = Object.assign(merged, { schema: SCHEMA, createdAt: theirs.createdAt || rec.body.createdAt, updatedAt: nowIso(), rev: rand(12) });
      tellSettings();
      return true;
    }
    /** 계정에 있던 다른 판을 넣어 둔 작품(kept)으로 남겨 선반에 보이게 한다. 치워 둔 것(archive)끼리면 archive에.
        실패하면 예외 → 덮어쓰지 않고 다시 시도. */
    async function preserve(path, data) {
      var id = (idOf(path).slice(0, 100) + '~' + String(data.rev || rand(6)).slice(0, 8)).replace(/[^A-Za-z0-9_\-.~:@+]/g, '_');
      var copy = Object.assign(clone(data), { id: id, conflictOf: idOf(path) });
      if (groupOf(path) === 'works') { copy.kept = true; copy.root = data.root || idOf(path); }
      await cloudWrite(db.doc(groupOf(path) + '/' + id).set(copy));
      adopt(groupOf(path) + '/' + id, copy);
    }
    async function pushDelete(rec) {
      var path = rec.path, target = rec.after && recs.get(rec.after);
      if (target && target.dirty) { schedule(rec.after, 0); return; }
      var w = await confirmed(path, T.confirm);
      if (!w || !(await recheck(path, w))) { if (dbState === 'ready') retryLater(path, 'unconfirmed'); return; }
      if (w.exists) {
        if (isForeign(rec, w.data)) await preserve(path, w.data);
        if (!rec.del) return;                      // 그 사이 되살렸다
        await cloudWrite(db.doc(path).delete());
        w.exists = false; w.data = null;
      }
      accountOk(path);
      if (rec.del && recs.get(path) === rec) await drop(rec);
    }
    function flushAll() {
      var all = [];
      recs.forEach(function (r) { if (r.dirty) all.push(flushPath(r.path)); });
      return Promise.all(all);
    }
    /** rev 판(없으면 지금 판)이 계정에 들어갈 때까지 바로 쓴다. 안 되면 이유를 돌려준다. */
    async function pushNow(path, rev, ms) {
      var until = Date.now() + ms;
      for (;;) {
        var rec = recs.get(path);
        if (!rec || !rec.dirty || (rev && rec.base === rev)) return null;
        if (rec.blocked) return rec.blocked;
        if (dbState !== 'ready') return dbReason;
        var left = until - Date.now();
        if (left <= 0) return 'timeout';
        var busy = job(path).running;              // 앞선 판을 쓰는 중이면 끝난 뒤 한 번 더
        await within(flushPath(path), left, null);
        rec = recs.get(path);
        if (!busy && rec && rec.dirty && rec.base !== rev && job(path).tries) return 'retrying';
      }
    }

    // ---------- 기록 다루기 ----------
    /** 계정 값을 그대로 받아 기기 사본으로 둔다(깨끗한 상태). */
    function adopt(path, data) {
      var rec = recs.get(path) || { path: path };
      rec.body = clone(data); rec.base = data.rev || null; rec.sent = null;
      rec.dirty = false; rec.del = false; rec.after = null; rec.imported = false; rec.blocked = null;
      keepBase(rec, rec.body);
      recs.set(path, rec);
      persist(rec);
      return rec;
    }
    /** 설정은 "어디서부터 바꿨나"를 알아야 칸별로 합칠 수 있어 마지막으로 맞춘 것을 함께 둔다 */
    function keepBase(rec, body) { if (rec.path === 'settings/main') rec.baseBody = clone(body); }

    // ---------- 놀고 있는 판 ----------
    function hold(path) {
      if (held === path) return;
      held = path; ahead = null;
    }
    function aheadIs(data) {
      ahead = data;
      if (!edited && !recs.get(held).dirty) { offer = { path: held, data: data }; askNewer(); }
      emit();
    }
    /** 권할 것이 있으면 부르는 쪽에 묻는다. true를 돌려받았을 때만(= 화면에 올렸을 때만) 기준 판을 바꾼다 */
    function askNewer() {
      if (!offer || edited) return false;
      var o = offer, took = false;
      newerFns.forEach(function (fn) {
        if (took) return;
        try { took = fn({ found: true, work: fillWork(migrate(o.data, o.path), o.path), source: 'account', confirmed: true }) === true; }
        catch (e) { note('internal', o.path, e); }
      });
      if (!took) return false;
      adopt(o.path, o.data);
      held = o.path; ahead = offer = null;
      watch(held);
      emit();
      return true;
    }
    /** 계정 답 없이 시작했을 때, 답이 올 때까지 뒤에서 묻고 견준다 */
    async function follow() {
      for (;;) {
        await gotDb.promise;
        if (dbState === 'none' || dbState === 'lost') return;
        if ((await listInfo('works')).complete) break;
        await wait(T.retry[1]);
      }
      sure = true;
      var mine = held && recs.get(held), top = newestHere(held);
      var than = ahead || (mine && mine.body);
      if (!edited && top && !isEmpty(top.body) && (!than || String(top.body.updatedAt) > String(than.updatedAt))) {
        offer = { path: top.path, data: top.body };
        askNewer();
      }
      if (held) watch(held);
      emit();
    }
    /** 액자에 넣지 않았지만 지금 화면에도 없는 작품. 아이가 찾을 길이 없으므로 넣어 둔 것으로 보여 준다(계정에는 적지 않는다).
        똑같은 모습이 이미 선반에 있으면 뺀다 */
    function isStray(rec) {
      function loose(r) { return groupOf(r.path) === 'works' && !r.del && r.path !== held && !r.body.kept && !isEmpty(r.body); }
      if (!loose(rec)) return false;
      var twin = false;
      recs.forEach(function (r) {
        if (twin || r === rec || r.del || groupOf(r.path) !== 'works' || !covers(r.body, rec.body)) return;
        if (r.body.kept || (loose(r) && (!covers(rec.body, r.body) || String(r.body.updatedAt) + r.path > String(rec.body.updatedAt) + rec.path))) twin = true;
      });
      return !twin;
    }

    // ---------- 설정 ----------
    function tellSettings() {
      var rec = recs.get('settings/main');
      if (!rec || !seenSettings || contentKey(rec.body) === contentKey(seenSettings)) return;
      settingsFns.forEach(function (fn) {
        try { if (fn(fillSettings(migrate(rec.body, rec.path))) === true) seenSettings = clone(rec.body); }
        catch (e) { note('internal', rec.path, e); }
      });
    }
    /** 프롤로그를 봤는지 기기가 모르면 계정 답이 올 때까지 끝나지 않는다. 모르는 채 "안 봤음"이라고 답하지 않기 위해서다 */
    async function loadSettings() {
      var path = 'settings/main', rec = recs.get(path);
      if (dbState === 'connecting' && (!rec || !rec.body.play)) await connectPromise;
      while (dbState === 'ready' || dbState === 'readonly') {
        rec = recs.get(path);
        var w = await confirmed(path, rec && rec.body.play ? T.quickConfirm : T.confirm);
        rec = recs.get(path);
        if (w) {
          if (w.exists && !rec) rec = adopt(path, w.data);
          else if (w.exists && isForeign(rec, w.data)) {
            if (!rec.dirty) adopt(path, w.data);
            else rec.body = Object.assign(mergeSettings(w.data, rec.body, rec.baseBody || DEFAULT_SETTINGS), { schema: SCHEMA, updatedAt: nowIso(), rev: rand(12) });
          }
          break;
        }
        if (rec && rec.body.play) break;
        await wait(T.retry[0]);
      }
      rec = recs.get(path);
      seenSettings = rec ? clone(rec.body) : {};
      return fillSettings(rec ? migrate(rec.body, path) : null);
    }
    function saveSettings(input) {
      var rec = recs.get('settings/main'), now = nowIso(), body = clone(input), seen = seenSettings || {}, at = seen.resetAt || '';
      if (body.play === null && seen.play !== null) {     // "처음부터 시작": 이 뒤로는 되돌린 값이 이긴다
        var old = rec && rec.body.resetAt || '';
        at = now > old ? now : new Date(Date.parse(old) + 1).toISOString();
      }
      delete body.resetAt;
      if (at) body.resetAt = at;
      seenSettings = clone(body);
      return save('settings/main', rec ? mergeSettings(rec.body, body, Object.assign({}, DEFAULT_SETTINGS, seen)) : body);
    }
    function put(path, body, extra) {
      var rec = recs.get(path) || { path: path, base: null, sent: null };
      rec.body = body; rec.dirty = true; rec.del = false; rec.after = null; rec.blocked = null; rec.imported = false;
      Object.assign(rec, extra);
      recs.set(path, rec);
      var p = persist(rec);
      if (!rec.blocked) schedule(path);
      return p;
    }
    function migrate(body, path) {
      var b = clone(body), v = b.schema || 1;
      while (v < SCHEMA && MIGRATIONS[v]) { b = MIGRATIONS[v](b, path) || b; v++; b.schema = v; }
      return b;
    }
    /** 저장 공통. 바뀐 것이 없으면 쓰지 않는다. now면 계정에 쓴 결과까지 기다린다. */
    async function save(path, input, now) {
      var prev = recs.get(path), body = clone(input), rev = null, info = {};
      if (prev && !prev.del && (prev.body.schema || 0) > SCHEMA) { note('newer_schema', path); return fail('newer_schema'); }
      NEVER_SAVE.forEach(function (k) { delete body[k]; });
      if (Array.isArray(body.strokes)) body.strokes.forEach(function (s) { s.pts = flatPoints(s.pts); });
      // 넘기지 않은(undefined) 달팽이와 해는 있던 것을 지킨다. 없애려면 snail: null을 넘긴다
      if (groupOf(path) === 'works' && prev && !prev.del) ['snail', 'sun'].forEach(function (k) {
        if (!(k in body) && prev.body[k]) body[k] = clone(prev.body[k]);
      });
      var fit = fitSize(body), kept;
      body = fit.body;
      if (fit.simplified) last.simplified = { path: path, bytes: fit.bytes, at: nowIso() };
      if (prev && !prev.del && !prev.blocked && contentKey(prev.body) === contentKey(body)) {
        info.unchanged = true;
        rev = prev.body.rev;
        kept = !unpersisted.has(path) && local.name !== 'memory';
      } else {
        body.schema = SCHEMA;
        body.createdAt = body.createdAt || (prev && prev.body.createdAt) || nowIso();
        body.updatedAt = nowIso();
        body.rev = rev = rand(12);
        if (!fit.fits) note('too_big', path);
        if (groupOf(path) === 'works') { edited = true; offer = null; hold(path); }
        kept = await put(path, body, fit.fits ? null : { blocked: 'too_big' });
      }
      var why = now ? await pushNow(path, rev, typeof now === 'number' ? now : T.now) : (fit.fits ? 'queued' : 'too_big');
      var rec = recs.get(path);
      var inAccount = !!rec && (!rec.dirty || rec.base === rev);
      var where = inAccount ? 'account' : kept ? 'device' : 'none';
      return Object.assign(info, {
        ok: where !== 'none', where: where, code: inAccount ? null : why,
        id: idOf(path), bytes: fit.bytes, simplified: fit.simplified
      });
    }
    /** 불러오기 공통 → {body, source, confirmed}. 아직 못 올린 기기 것이 있으면 그것이 최신이다. */
    async function loadInfo(path) {
      function out(rec, source, sure) {
        var body = rec ? fillWork(migrate(rec.body, path), path) : null;
        if (rec && isStray(rec)) body.kept = true;
        return { body: body, source: rec ? source : null, confirmed: !!sure };
      }
      var rec = recs.get(path);
      if (rec && rec.del) return out(null, null, false);
      if (rec && rec.dirty) return out(rec, 'device', false);
      if (dbState === 'connecting' && !rec) await within(connectPromise, T.confirm, null);
      if (dbState !== 'ready' && dbState !== 'readonly') {
        rec = recs.get(path);
        if (!rec && dbState === 'connecting') note('unconfirmed', path);
        return out(rec, 'device', false);
      }
      var w = await confirmed(path, rec ? T.quickConfirm : T.confirm);
      rec = recs.get(path);
      if (rec && rec.del) return out(null, null, false);
      if (rec && rec.dirty) return out(rec, 'device', false);
      if (w && w.exists) {
        if (rec && path === held && isForeign(rec, w.data)) return out(rec, 'device', false);
        if (!rec || isForeign(rec, w.data)) rec = adopt(path, w.data);
        return out(rec, 'account', true);
      }
      if (w) return out(rec, 'device', true);      // 계정에는 없음이 확인됨
      note('unconfirmed', path);
      var seen = watches.get(path);
      if (!rec && seen && seen.cached) return out(adopt(path, seen.cached), 'cache', false);
      return out(rec, 'device', false);
    }
    async function load(path) { return (await loadInfo(path)).body; }

    /** 한 묶음(works·archive)의 계정 문서를 기기 사본에 맞춘다. complete = 계정 전체를 확인했나. */
    async function pull(group) {
      if (!db) await within(gotDb.promise, T.quickConfirm, null);
      if (!db || dbState === 'none' || dbState === 'lost') return { complete: false, ids: null };
      var snap = null;
      try { snap = await askOnce(group, function () { return db.collection(group).get(); }, T.confirm); }
      catch (e) { if (isLost(e)) setLost(e); else note('unconfirmed', group, e); }
      if (!snap) return { complete: false, ids: null };
      var whole = !snap.metadata.fromCache, ids = new Set();
      snap.docs.forEach(function (d) {
        if (!d.exists) return;
        ids.add(d.id);
        var path = group + '/' + d.id, rec = recs.get(path), data = d.data();
        if (!rec) adopt(path, data);
        else if (whole && !rec.dirty && isForeign(rec, data)) { if (path === held) aheadIs(data); else adopt(path, data); }
      });
      return { complete: whole, ids: ids };
    }
    async function listInfo(group) {
      var pulled = await pull(group), out = [];
      if (group === 'works' && pulled.complete) {
        // 다른 기기에서 보관함으로 옮긴 작품이면 이 기기의 옛 사본을 치운다.
        for (var rec of Array.from(recs.values())) {
          if (groupOf(rec.path) !== 'works' || rec.dirty || rec.path === held || pulled.ids.has(idOf(rec.path))) continue;
          var a = await confirmed('archive/' + idOf(rec.path), T.quickConfirm);
          if (a && a.exists && !rec.dirty && rec.path !== held) { adopt('archive/' + idOf(rec.path), a.data); await drop(rec); }
        }
      }
      recs.forEach(function (r) {
        if (groupOf(r.path) !== group || r.del) return;
        var b = r.body, id = idOf(r.path);
        out.push({
          id: id, kind: b.kind || null, createdAt: b.createdAt || null, updatedAt: b.updatedAt || null,
          kept: !!b.kept || isStray(r),
          archivedAt: b.archivedAt || null, conflictOf: b.conflictOf || null,
          pieces: (b.pieces || []).length, strokes: (b.strokes || []).length,
          where: r.dirty || !r.base || (pulled.complete && !pulled.ids.has(id)) ? 'device' : 'account'
        });
      });
      out.sort(function (x, y) { return String(y.updatedAt).localeCompare(String(x.updatedAt)); });
      return { items: out, complete: pulled.complete, ids: pulled.ids };
    }
    async function list(group) { return (await listInfo(group)).items; }

    /** 옮기기: 새 자리에 먼저 쓰고, 그것이 계정에 확인된 뒤 옛 자리를 지운다. */
    async function move(from, to, change) {
      var body = await load(from);
      if (!body) return fail('not_found');
      if ((body.schema || 0) > SCHEMA) return fail('newer_schema');
      change(body);
      body.id = idOf(to); body.rev = rand(12);
      var fits = byteLength(body) <= HARD_LIMIT;
      var kept = await put(to, body, fits ? null : { blocked: 'too_big' });
      var old = recs.get(from);
      old.del = true; old.dirty = true; old.after = to; old.blocked = null;
      await persist(old);
      schedule(from);
      return { ok: kept || dbState === 'ready', where: kept ? 'device' : 'none', code: 'queued', id: idOf(to) };
    }

    // ---------- 공개 함수 ----------
    function init() {
      if (!initPromise) initPromise = (async function () {
        var order = opts.local || ['indexeddb', 'localstorage'];
        var openers = { indexeddb: openIdb, localstorage: openLs }, rows = [];
        for (var i = 0; i < order.length; i++) {
          try {
            var l = await openers[order[i]](ns);
            rows = await l.all();
            local = l;
            break;
          } catch (e) { note('local_failed', null, e); }
        }
        rows.forEach(function (r) {
          if (!r || !r.path || !r.body) return;
          if (r.blocked !== 'too_big') r.blocked = null;   // 권한·용량은 새로 열었을 때 다시 해 본다
          recs.set(r.path, r);
        });
        gotDb = {}; gotDb.promise = new Promise(function (r) { gotDb.open = r; });
        connectPromise = connect().catch(function (e) { note('db_unavailable', null, e); setDb('none', 'db_unavailable'); gotDb.open(); });
        // 플랫폼이 답하지 않으면 1분 넘게 걸릴 수 있어 4초만 기다리고 뒤에서 계속 잇는다.
        // 기기에 작품이 있으면 보여 줄 것이 있으니 1.5초만 기다린다.
        var most = newestHere() ? Math.min(T.initWait, T.initLocal) : T.initWait;
        await within(connectPromise, platform() || 'claude' in opts ? most : 0, null);
        if (root.addEventListener) {
          root.addEventListener('online', function () { flushAll(); });
          root.addEventListener('pagehide', function () { flushAll(); });
          if (root.document) root.document.addEventListener('visibilitychange', function () { flushAll(); });
        }
        emit();
        return status();
      })().catch(function (e) { note('internal', null, e); return status(); });
      return initPromise;
    }

    function saveWorkWith(now) {
      return safe(failed, async function (work, ms) {
        if (!work || typeof work !== 'object' || !validId(work.id)) return fail('bad_id');
        return save('works/' + work.id, work, now && (typeof ms === 'number' ? ms : true));
      });
    }
    function newestHere(except) {
      var top = null;
      recs.forEach(function (r) { if (groupOf(r.path) === 'works' && !r.del && r.path !== except && (!top || String(r.body.updatedAt) > String(top.body.updatedAt))) top = r; });
      return top;
    }
    function noWork() { return { found: false, work: null, source: null, confirmed: false }; }
    async function workInfo(id) {
      var i = await loadInfo('works/' + id);
      return { found: !!i.body, work: i.body, source: i.source, confirmed: i.confirmed };
    }

    var api = {
      SCHEMA: SCHEMA,
      init: init,
      status: status,
      onStatus: onStatus,
      newId: function () { return 'w' + Date.now().toString(36) + rand(5); },

      loadWork: safe(function () { return null; }, async function (id) { return validId(id) ? load('works/' + id) : null; }),
      /** loadWork + 어디서 왔는지 → {found, work, source:'account'|'device'|'cache'|null, confirmed} */
      loadWorkInfo: safe(noWork, async function (id) { return validId(id) ? workInfo(id) : noWork(); }),
      /** 시작할 때: 가장 최근 작품을 실제로 불러온다. found=false이고 confirmed=false면 "아직 모름". */
      resume: safe(noWork, async function () {
        var late = false, whole = false;
        held = ahead = offer = null; started = sure = edited = false;
        function answer(rec, l) {
          held = rec.path;                         // 돌려주는 판과 기준 판이 어긋나지 않게 같은 순간에 정한다
          var there = !!l && l.complete && !rec.dirty && l.ids.has(idOf(rec.path));
          return { found: true, work: fillWork(migrate(rec.body, rec.path), rec.path), source: there ? 'account' : 'device', confirmed: there };
        }
        async function ask() {
          var l = await listInfo('works'), top = newestHere();
          if (late) return null;
          whole = l.complete;
          if (top) return answer(top, l);
          var n = noWork(); n.confirmed = l.complete; return n;
        }
        // 기기에 작품이 있으면 2초, 없으면 4.5초까지만 기다린다. 그 뒤에 온 것은 onNewer로 알린다
        var r = await within(ask().catch(function (e) { note('internal', null, e); return null; }), newestHere() ? T.resumeLocal : T.resumeNew, null), top = newestHere();
        late = true; started = true; sure = whole;
        if (!r) r = top ? answer(top, null) : noWork();
        setTimeout(function () { if (!whole) follow(); else if (held) watch(held); }, 0);
        emit();
        return r;
      }),
      /** 계정에 더 새 섬이 있을 때(늦게 왔거나 다른 기기가 고쳤을 때) 부른다. 시작한 뒤 아직 아무것도 저장하지 않았을 때만.
          fn({found, work, source, confirmed})은 그 섬을 화면에 올렸으면 그 자리에서 true를 돌려준다. 아니면 아무것도 안 바뀐다 */
      onNewer: function (fn) {
        if (typeof fn !== 'function') return function () {};
        newerFns.add(fn); askNewer();
        return function () { newerFns.delete(fn); };
      },
      /** 앞서 false로 미룬 것을 다시 묻는다 → 바꿨으면 true */
      askNewer: askNewer,
      /** 손을 뗄 때마다. 기기에 적은 즉시 끝나고, 계정에는 묶어서 쓴다. */
      saveWork: saveWorkWith(false),
      /** 지금 계정에 쓰고 결과를 돌려준다(기본 8초까지 기다림) → {ok, where:'account'|'device'|'none', code} */
      saveWorkNow: saveWorkWith(true),
      listWorks: safe(function () { return []; }, function () { return list('works'); }),
      archiveWork: safe(failed, async function (id) {
        if (!validId(id)) return fail('bad_id');
        return move('works/' + id, 'archive/' + id, function (b) { b.archivedAt = nowIso(); });
      }),
      listArchive: safe(function () { return []; }, function () { return list('archive'); }),
      restoreWork: safe(failed, async function (id) {
        if (!validId(id)) return fail('bad_id');
        return move('archive/' + id, 'works/' + id, function (b) { delete b.archivedAt; delete b.conflictOf; });
      }),

      loadWorld: safe(function () { return { slots: {} }; }, async function () {
        return Object.assign({ slots: {} }, await load('world/main'));
      }),
      saveWorld: safe(failed, function (w) { return save('world/main', w || {}); }),
      loadSettings: safe(function () { return clone(DEFAULT_SETTINGS); }, loadSettings),
      saveSettings: safe(failed, async function (s) { return saveSettings(s || {}); }),
      /** 다른 기기의 설정이 합쳐져 넘긴 값과 달라졌을 때 부른다. fn(settings)은 그대로 받아 썼으면 true를 돌려준다 */
      storySkip: storySkip,
      onSettings: function (fn) {
        if (typeof fn !== 'function') return function () {};
        settingsFns.add(fn);
        return function () { settingsFns.delete(fn); };
      },

      /** 밀린 것을 모두 지금 쓰고 상태를 돌려준다(끝내기·잠들기 때). */
      flush: safe(status, async function (ms) {
        var paths = [];
        recs.forEach(function (r) { if (r.dirty) paths.push(r.path); });
        await Promise.all(paths.map(function (p) { return pushNow(p, null, typeof ms === 'number' ? ms : T.now); }));
        return status();
      }),

      /** 작품·보관함·섬·설정 전부를 JSON 문자열로. complete=false면 계정 전체를 확인하지 못한 백업. */
      exportAll: safe(function () { return ''; }, async function () {
        var a = await pull('works'), b = await pull('archive');
        await load('world/main'); await load('settings/main');
        var docs = {};
        recs.forEach(function (r) { if (!r.del) docs[r.path] = r.body; });
        return JSON.stringify({
          app: 'paper-island', schema: SCHEMA, exportedAt: nowIso(),
          complete: a.complete && b.complete, docs: docs
        });
      }),
      /** 백업을 더한다. 이미 있는 것은 지우거나 덮지 않는다. */
      importAll: safe(failed, async function (json) {
        var data;
        try { data = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return fail('bad_json'); }
        if (!data || data.app !== 'paper-island' || !data.docs || typeof data.docs !== 'object') return fail('bad_format');
        if ((data.schema || 0) > SCHEMA) return fail('newer_schema');
        var res = { ok: true, added: 0, copied: 0, skipped: 0 }, waits = [];
        Object.keys(data.docs).forEach(function (path) {
          var body = data.docs[path], group = groupOf(path), id = idOf(path);
          var isWork = group === 'works' || group === 'archive';
          if (!body || typeof body !== 'object' || Array.isArray(body) || !validId(id) ||
              (!isWork && path !== 'world/main' && path !== 'settings/main')) { res.skipped++; return; }
          body = migrate(body, path);
          body.rev = body.rev || rand(12);
          var mine = recs.get(path);
          if (mine && !mine.del) {
            if (mine.body.rev === body.rev || contentKey(mine.body) === contentKey(body) || path === 'settings/main') { res.skipped++; return; }
            if (path === 'world/main') {
              body = Object.assign({}, mine.body, { slots: Object.assign({}, body.slots, mine.body.slots), rev: rand(12) });
              waits.push(put(path, body)); res.added++; return;
            }
            id = id.slice(0, 100) + '~i' + rand(5);
            body.id = id; body.rev = rand(12); path = group + '/' + id; res.copied++;
          } else res.added++;
          var fits = byteLength(body) <= HARD_LIMIT;
          waits.push(put(path, body, { imported: true, blocked: fits ? null : 'too_big' }));
        });
        var kept = await Promise.all(waits);
        res.ok = kept.every(Boolean) || dbState === 'ready';
        return res;
      }),
      /** 백업 파일로 내려받기. 반드시 부모가 단추를 누른 순간에 부른다. */
      saveBackupFile: safe(failed, async function () {
        var text = await api.exportAll(), d = new Date();
        if (!text) return failed();
        var name = 'paper-island-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.json';
        var c = platform();
        if (c && c.use) {
          var dl = await within(c.use('downloads'), 5000, null);
          if (!dl) return fail('unavailable');
          try { await dl.save({ filename: name, data: text }); return { ok: true, filename: name }; }
          catch (e) { return fail((e && e.code) || 'unavailable'); }   // declined, host_unavailable 등
        }
        var a = root.document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.href = url; a.download = name; a.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        return { ok: true, filename: name };
      })
    };
    return api;
  }

  root.PaperStore = create();
  // 시험용: 따로 떨어진 저장소를 만든다. 게임 코드에서는 쓰지 않는다.
  root.PaperStore._create = create;
  root.PaperStore._byteLength = byteLength;
})(typeof window !== 'undefined' ? window : globalThis);
