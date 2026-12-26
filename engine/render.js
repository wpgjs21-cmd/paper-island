/* 놀이판 그리기. 가만히 있으면 그리지 않고, 인형이 움직이면 그 둘레만 다시 그린다.
   조각 그림은 (모양·색·방향·삐뚤기·안/밖)마다 한 번만 그려 두고 찍어 쓴다. */
(function () {
  'use strict';
  var PI = window.PI, I = PI.iso, S = PI.scene, A = PI.art, T = PI.paper, C = PI.css, K = PI.num;
  var R = PI.render = { L: null, view: 'iso', wet: { ground: 0, doll: 0, snail: 0, cells: {}, floors: {} } };
  var cv, ctx, dpr = 1, list = [], full = true, rect = null, sprites = new Map(), polys = new Map();
  var anims = new Map();     // uid → {lift, alpha, angle}
  var veil = new Map();      // uid → 지금 비침 정도(1 = 그대로)
  var leaving = [];          // 지워지는 중인 조각
  var over = new Set();      // veil 가운데 인형 바로 위를 덮은 조각(면만 비친다)
  var lows = new Map();      // uid → 비칠 때의 옅기
  var inkOf = new Map(), inkWas = inkOf, marks = new WeakMap(), markN = 1;   // 조각마다 그린 선
  var base = {}, plain = false;   // 미리 그려 둔 놀이판(마른 것, 젖은 것) / 작은 그림을 그리는 중
  var veilJob = false;
  /* 인형이 그려지는 자리. on=false면 판 위에 없다. x,y는 칸 좌표(실수), z는 발 높이(실수), level은 층 */
  var D = R.doll = { who: 'doll', on: false, x: 0, y: 0, z: 0, level: 0 }, E = R.snail = { who: 'snail', on: false, x: 0, y: 0, z: 0, level: 0 }, FIGS = [D, E];
  function live() { return FIGS.filter(function (f) { return f.on; }); }
  /* 해: {on, g: 그림자가 자란 정도, decor: 꾸밈 그림자의 진하기}. 작은 그림은 저마다의 해를 쓴다 */
  var NONE = { on: false, g: 0, decor: 1 }, own = null;
  function sky() { return own || PI.sun || NONE; }
  function lit() { return sky().on && sky().g > 0 && (R.view === 'iso' || R.view === 'top'); }

  /* ---------- 다시 그릴 곳 ---------- */
  R.all = function () { full = true; PI.kick(); };
  function add(r) { rect = rect ? [Math.min(rect[0], r[0]), Math.min(rect[1], r[1]), Math.max(rect[2], r[2]), Math.max(rect[3], r[3])] : r.slice(); PI.kick(); }
  function pieceBox(b) {
    var L = R.L, W = L.W, p = L.at(b.x, b.y, b.z), m = W * .06 + 2;
    var q = { iso: [-.72, -.72, .72, .76], top: [-.22, -.22, 1.22, 1.22], front: [-.22, -1.2, 1.22, 0], side: [-1.22, -1.2, .22, 0] }[L.view];
    return [p[0] + q[0] * W - m, p[1] + q[1] * W - m, p[0] + q[2] * W + m, p[1] + q[3] * W + m];
  }
  function dollBox(F) {
    F = F || D;
    var L = R.L, k = L.W * (L.view === 'iso' ? 1 : 1 / I.Z), p = L.at(F.x, F.y, F.z);
    if (F === E) { var u = L.W * .3; return [p[0] - u, p[1] - u * 1.3, p[0] + u, p[1] + u * .5]; }
    var w = I.Z * PI.config.dollTall * k, x = w * .56 * PI.config.dollWide;   // 든 팔까지
    return [p[0] - x, p[1] - w * 1.06, p[0] + x, p[1] + w * .2];
  }
  /** 다시 그릴 데: 몸과, 해가 나와 있으면 눕힌 그림자까지 */
  function touch(F) {
    add(dollBox(F)); if (!lit()) return;
    var b = PI.shade.boxOf([PI.shade.lying(F.who, F.x, F.y, F.z, 0, sky().g)], function (x, y) { return R.L.at(x, y); }); add([b[0] - 3, b[1] - R.L.W * I.Z * 3, b[2] + 3, b[3] + 3]);
  }

  /* ---------- 준비 ---------- */
  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    PI.on('frame', function () { if (full || rect) { var t = performance.now(); paint(full ? null : rect); full = false; rect = null; PI.stat.paintMs = performance.now() - t; } });
  };
  /** 놀이판 구석을 차지하는 단추와 예상 카드의 [폭, 높이]. 카드는 숨어 있을 때도 자리를 비워 둔다 */
  function corners() {
    var s = document.getElementById('sound'), pad = K('pad'), card = [K('predict-w') + pad, K('predict-h') + pad];
    var sun = document.getElementById('sky-sun'), q = getComputedStyle(sun);
    var boat = document.getElementById('boat'), low = [Math.max(card[0], boat.offsetLeft + boat.offsetWidth), Math.max(card[1], boat.offsetHeight + pad)];
    return { tl: [s.offsetLeft + s.offsetWidth, Math.max(s.offsetTop + s.offsetHeight, parseFloat(q.top) + parseFloat(q.height))], bl: low, br: card };
  }
  R.resize = function () {
    var f = A.fit(cv); dpr = f[3];
    R.L = I.layout(f[1], f[2], R.view, corners()); sprites.clear(); base = {}; R.rebuild();
  };
  R.setView = function (v) {
    if (v === R.view) return;
    R.setPeek([]); R.view = v; R.L = I.layout(R.L.w, R.L.h, v, corners()); sprites.clear(); base = {}; R.rebuild();
  };
  /** 조각이 바뀐 뒤 부른다 */
  R.rebuild = function () {
    var v = R.L.v;
    polys.clear(); PI.shade.clear(); inkWas = inkOf; inkOf = new Map();
    S.strokes.forEach(function (q) { if (typeof q.on === 'number') { if (!inkOf.has(q.on)) inkOf.set(q.on, []); inkOf.get(q.on).push(q); } });
    var at = {}; S.pieces.forEach(function (b) { at[b.x + ',' + b.y + ',' + b.z] = b; });
    function wall(x, y, z) { var b = at[x + ',' + y + ',' + z], d = b && S.def(b); return d && d.stand && d.stand.inside && !d.glass ? b.uid : 0; }
    list = (PI.shade.extra && !own ? S.pieces.concat(PI.shade.extra) : S.pieces).map(function (b) {
      var up = at[b.x + ',' + b.y + ',' + (b.z + 1)], e = { k: v.key(b.x, b.y, b.z), b: b, above: !!up && !S.def(up).glass, by: null, box: pieceBox(b) };
      /* 위와 두 앞쪽이 모두 막힌 속 조각은 화면에 안 보인다. 막은 셋이 비치지 않는 동안 건너뛴다 */
      if (R.view === 'iso' && up && !S.def(up).glass) { var p = wall(b.x + 1, b.y, b.z), q = wall(b.x, b.y + 1, b.z); if (p && q) e.by = [up.uid, p, q]; }
      return e;
    }).sort(function (a, b) { return a.k - b.k; });
    var live = new Set(S.pieces.map(function (b) { return b.uid; }));
    veil.forEach(function (_, u) { if (!live.has(u)) { veil.delete(u); over.delete(u); } });
    anims.forEach(function (_, u) { if (!live.has(u)) anims.delete(u); });
    syncVeil();
    R.all(); if (PI.live && !plain) PI.live.dirty();
  };
  /** 살아 있는 층에 그린 것을 앞 조각과 앞에 선 인형 모양으로 오려 낸다. (x,y,z) = 그것의 발 자리(칸 좌표) */
  R.mask = function (c, x, y, z) {
    var cx = Math.floor(x), cy = Math.floor(y), p = new Path2D(), any = false; c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    list.forEach(function (e) {
      var b = e.b; if (b.uid < 0 || b.x < cx || b.y < cy || (b.x === cx && b.y === cy && b.z < z + .05) || Math.abs((b.x - b.y) - (cx - cy)) > 1 || S.def(b).glass || (wantVeil.has(b.uid) && !over.has(b.uid))) return;
      if (S.def(b).thing && !S.def(b).isRoof) return;
      facesOn(b).forEach(function (f) { if (f.out) { any = true; I.ring(p, f.poly, 2); } });
    });
    if (any) { c.fill(p); c.lineWidth = R.L.W * .02; c.stroke(p); }
    live().forEach(function (F) { if (F.x + F.y < x + y + .3 || Math.abs(F.x - F.y - x + y) > 1.2) return; var q = R.L.at(F.x, F.y, F.z); if (F === D) A.doll(c, q[0], q[1], R.L.W, 0, false, { bare: true }); else A.snail(c, q[0], q[1], R.L.W, 0, true); });
    c.restore();
  };

  /* ---------- 조각 그림 찍기 ---------- */
  function mark(list) { return list.map(function (q) { if (!marks.has(q)) marks.set(q, markN++); return marks.get(q); }).join('.'); }
  function inkFor(u) { return inkOf.get(u) || (S.byUid(u) ? null : inkWas.get(u)); }
  var BOX = { iso: [.56, .66, 1.12, 1.28], top: [.06, .06, 1.12, 1.12], front: [.06, 1.06, 1.12, 1.12], side: [1.06, 1.06, 1.12, 1.12] };
  /** 이 조각의 위를 보는 면에 진 그림자. 그림 하나에 구워 둔다 */
  function lightOn(b, part) { var q = lit() && part === (b.id === 'box' ? 'inside' : 'outside') ? PI.shade.of(b) : null; return q; }
  function roofed(b) { var u = b.id === 'flag' && b.z ? S.at(b.x, b.y, b.z - 1) : null; return !!u && !!S.def(u).isRoof; }      // 지붕에 꽂힌 깃발은 깃대가 길다
  function sprite(b, part, wet, thin, sh, glow) {
    var side = b.id === 'flag' ? (S.sun || 'lh').charAt(0) + roofed(b) : '';
    var key = b.id + b.color + b.r + I.seed(b) + part + (wet ? 'w' : '') + (thin ? 't' : '') + side + (glow ? '!' + glow : ''), ink = inkFor(b.uid), s;
    if (sh) key += '*' + sh.sig;
    if (ink) key += '/' + mark(ink);
    s = sprites.get(key);
    if (s) { sprites.delete(key); sprites.set(key, s); return s; }
    var W = R.L.W, q = BOX[R.view]; s = document.createElement('canvas');
    s.width = Math.ceil(q[2] * W * dpr); s.height = Math.ceil(q[3] * W * dpr);
    var c = s.getContext('2d'); c.scale(dpr, dpr);
    A.piece(c, R.L.v, W, [q[0] * W, q[1] * W], b, part, { wet: wet, faceAlpha: thin ? PI.config.coverAlpha : 0, ink: ink, light: sh && sh.faces, glow: glow, side: side });
    if (R.view === 'top' && part === 'outside' && S.def(b).stand && S.def(b).stand.inside) A.wallsTop(c, W, [q[0] * W, q[1] * W], b);
    sprites.set(key, s);
    if (sprites.size > PI.config.spriteMax) { var old = sprites.keys().next().value; sprites.get(old).width = 0; sprites.delete(old); }
    return s;
  }
  function stamp(c, b, part, lift, alpha, wet, thin) {
    if (alpha <= .004) return;
    var W = R.L.W, q = BOX[R.view], p = R.L.at(b.x, b.y, b.z + (lift || 0)), sh = lightOn(b, part), g = sky().g, an = anims.get(b.uid), sq = an && an.sq || 0, gl = part === 'inside' && !plain && PI.alive && b.uid > 0 ? PI.alive.glow(b) : null;
    /* 그림자가 자라는 동안에는 원래 그림 위에 그늘진 그림을 서서히 얹는다 */
    if (sh && g < 1) { put(sprite(b, part, wet, thin, null), alpha); if (alpha === 1) put(sprite(b, part, wet, thin, sh), g); } else put(sprite(b, part, wet, thin, sh), alpha);
    if (gl) put(sprite(b, part, false, false, null, gl.color), alpha * gl.g);          // 불 켜진 집의 안쪽
    function put(s, a) {
      c.globalAlpha = a;
      var h = s.height / dpr; c.drawImage(s, Math.round((p[0] - q[0] * W) * dpr) / dpr, Math.round((p[1] - q[1] * W) * dpr) / dpr + h * sq, s.width / dpr, h * (1 - sq));
      c.globalAlpha = 1;
    }
  }
  /** 손가락에 들린 조각: 바닥 가운데가 p에 오게 */
  R.pieceAt = function (c, b, p) {
    var L = R.L, a = L.v.p(.5, .5, 0), o = [p[0] - a[0] * L.W, p[1] - a[1] * L.W];
    var q = { seed: 0, ink: inkFor(b.uid) };
    A.pieceShadow(c, L.v, L.W, o, b, c.getTransform().a); A.piece(c, L.v, L.W, o, b, 'inside', q); A.piece(c, L.v, L.W, o, b, 'outside', q);
  };

  /* ---------- 인형을 가리는 조각 ---------- */
  function facesOn(b) {        // 화면에 보이는 면들의 자리(골라 누르기, 가림 판정, 빗방울에 같이 쓴다)
    var p = polys.get(b.uid);
    if (p) return p;
    var L = R.L; p = [];
    function at(v) { return L.at(b.x + v[0], b.y + v[1], b.z + v[2]); }
    I.faces(S.def(b), b.r).forEach(function (f) { if (L.v.see(f.normal)) p.push({ id: f.id, m: f.uv.map(at), out: f.group === 'outside', poly: f.poly.map(at), holes: f.holes.map(function (h) { return h.map(at); }) }); });
    polys.set(b.uid, p);
    return p;
  }
  function onFace(f, x, y) { return I.inPoly(x, y, f.poly) && !f.holes.some(function (h) { return I.inPoly(x, y, h); }); }
  /** (cx,cy,z) 칸의 화면 점이 앞쪽 조각에 가려졌나. 옅게 비치는 조각은 가린 것으로 보지 않는다(테두리가 또렷한 덮개는 가린다) */
  R.hiddenAt = function (cx, cy, x, y) {
    return list.some(function (e) {
      var b = e.b;
      if (b.x < cx || b.y < cy || Math.abs((b.x - b.y) - (cx - cy)) > 1 || (wantVeil.has(b.uid) && !over.has(b.uid)) || S.def(b).glass) return false;
      return facesOn(b).some(function (f) { return f.out && onFace(f, x, y); });
    });
  };
  /** (cx,cy)가 아닌 칸에 선 인형이나 달팽이 그림이 차지하는 네모 안인가(다른 칸의 빗방울이 그 위에 겹쳐 보이지 않게 하려고) */
  R.onFig = function (cx, cy, x, y) { return live().some(function (F) { if (Math.floor(F.x) === cx && Math.floor(F.y) === cy) return false; var q = dollBox(F); return x > q[0] && x < q[2] && y > q[1] && y < q[3]; }); };
  var PTS = [[0, .71], [-.17, .71], [.17, .71], [0, .95], [0, .3]], LOW = [[0, .2], [-.16, .12], [.16, .22]], peek = [], wrap = new Set();   // wrap: 비칠 조각 가운데 인형이나 달팽이를 덮은 것
  /** 옅게 할 조각 → uid: 옅기 */
  function wants() {
    var out = new Map(), low = K('trace-alpha'); wrap = new Set();
    peek.forEach(function (u) { if (S.byUid(u)) out.set(u, low); });
    if (R.view === 'top') return out;
    if (R.view !== 'iso') {
      if (!D.on) return out;
      var cx = Math.floor(D.x), cy = Math.floor(D.y);
      /* 앞·옆 보기: 인형과 같은 줄만 진하다. 뒤 줄은 모두 옅게, 인형 앞을 막는 것은 비치게.
         그래서 인형 위에 진하게 보이는 것은 정말로 인형을 덮은 조각뿐이다 */
      list.forEach(function (e) {
        var b = e.b, f = R.view === 'front', deep = f ? b.y - cy : b.x - cx, col = f ? b.x === cx : b.y === cy;
        if (deep < 0) out.set(b.uid, PI.config.backAlpha);
        else if (col && b.z >= D.level && !(deep === 0 && b.z > D.level && S.def(b).coversRain) && !(deep === 0 && b.z === D.level && !(S.def(b).stand && S.def(b).stand.inside))) out.set(b.uid, low);
      });
      return out;
    }
    /* 달팽이를 먼저 보고 인형을 나중에 본다. 한 조각이 둘에 걸리면 인형 쪽을 따른다 */
    if (E.on) seek(out, E, LOW, R.L.W, R.L.W, low);
    if (D.on) seek(out, D, PTS, R.L.W * I.Z * PI.config.dollTall * PI.config.dollWide, R.L.W * I.Z * PI.config.dollTall, low);
    return out;
  }
  function seek(out, F, pts, kx, ky, low) {
    var f = R.L.at(F.x, F.y, F.z), cx = Math.floor(F.x), cy = Math.floor(F.y);
    pts = pts.map(function (p) { return [f[0] + p[0] * kx, f[1] - p[1] * ky]; });
    list.forEach(function (e) {
      var b = e.b;
      if (b.uid < 0 || b.x < cx || b.y < cy || b.z < F.level || Math.abs((b.x - b.y) - (cx - cy)) > 1) return;
      var host = b.x === cx && b.y === cy && b.z === F.level, st = S.def(b).stand;
      if (host && !(st && st.inside)) return;
      if (facesOn(b).some(function (g) { return (!host || g.out) && pts.some(function (q) { return onFace(g, q[0], q[1]); }); })) { var c = covers(b, F); out.set(b.uid, c ? PI.config.coverAlpha : low); wrap[c ? 'add' : 'delete'](b.uid); }
    });
  }
  /** 끄는 동안 뒤칸을 가리는 앞 조각을 옅게 한다. 빈 목록이면 되돌린다. hold면 그만큼 지난 뒤 스스로 되돌린다 */
  var peekEnd = 0;
  R.setPeek = function (us, hold) {
    clearTimeout(peekEnd); if (hold && us.length) peekEnd = setTimeout(R.setPeek, hold, []);
    if (us.join() !== peek.join()) { peek = us; syncVeil(); }
  };
  /** 인형이 선 칸에서 인형 위를 덮은 조각인가. 앞 칸 지붕은 비를 덮어도 이 인형을 덮은 것이 아니다 */
  function covers(b, F) { return b.x === Math.floor(F.x) && b.y === Math.floor(F.y) && b.z > F.level && !!S.def(b).coversRain; }
  var wantVeil = new Map();
  function lowOf(u) { return lows.has(u) ? lows.get(u) : K('trace-alpha'); }
  function syncVeil() {
    if (!R.L) return;
    wantVeil = wants();
    wantVeil.forEach(function (low, u) {
      if (!veil.has(u)) veil.set(u, plain ? low : 1);
      lows.set(u, low); if (R.view === 'iso' && wrap.has(u) && peek.indexOf(u) < 0) over.add(u); else over.delete(u);
    });
    if (plain || veilJob || !veil.size) return;
    veilJob = true;
    PI.run(function (t, dt) {
      var ms = PI.ms('t-trace'), busy = false;
      veil.forEach(function (a, u) {
        var low = lowOf(u), step = ms > 0 ? (1 - low) * dt / ms : 1, to = wantVeil.has(u) ? low : 1, n = a < to ? Math.min(to, a + step) : Math.max(to, a - step), b = S.byUid(u);
        if (n !== a && b) add(pieceBox(b));
        if (n === 1 && to === 1) { veil.delete(u); over.delete(u); lows.delete(u); } else veil.set(u, n);
        if (n !== to) busy = true;
      });
      veilJob = busy;
      return busy;
    });
  }

  /* ---------- 그림이 붙는 면 ---------- */
  function floorFace() { var L = R.L; return { key: 'floor', on: 'floor', m: [L.at(0, 0), L.at(1, 0), L.at(0, 1)] }; }
  R.viewFace = function () { var o = R.L.o, W = R.L.W; return { key: 'view', m: [o, [o[0] + W, o[1]], [o[0], o[1] + W]] }; };
  /** 화면 점에서 맨 앞에 보이는 면 → {key, on, face, m}. 창·문 구멍은 그 너머를 본다 */
  R.surface = function (x, y) {
    for (var i = list.length - 1; i >= 0; i--) {
      var b = list[i].b, fs = facesOn(b); if (b.uid < 0 || S.def(b).thing) continue;
      for (var g = 0; g < 2; g++) for (var j = fs.length - 1; j >= 0; j--)
        if (fs[j].out === !g && onFace(fs[j], x, y)) return { key: b.uid + fs[j].id, on: b.uid, face: fs[j].id, m: fs[j].m };
    }
    if (R.view === 'front' || R.view === 'side') return R.viewFace();
    var q = R.L.inv(x, y, 0);
    return q[0] > -.2 && q[1] > -.2 && q[0] < 6.2 && q[1] < 6.2 ? floorFace() : R.viewFace();
  };
  /** 선이 붙은 면. 지금 보기에서 안 보이면 null */
  R.faceOf = function (s) {
    if (!s.on) return (s.view || 'iso') === R.view ? R.viewFace() : null;
    if (s.on === 'floor') return R.view === 'iso' || R.view === 'top' ? floorFace() : null;
    var b = S.byUid(s.on), f = b && facesOn(b).find(function (q) { return q.id === s.face; });
    return f ? { key: b.uid + f.id, on: b.uid, face: f.id, m: f.m } : null;
  };

  /* ---------- 인형 움직이기 ---------- */
  R.setFig = function (who, p) {
    if (!R.L) return;
    var F = R[who];
    if (F.on) touch(F);
    if (p) { F.on = true; F.x = p.x; F.y = p.y; F.z = p.z; F.level = p.level; } else F.on = false;
    if (F.on) touch(F);
    syncVeil(); if (PI.live) PI.live.dirty();
  };
  R.setDoll = function (p) { R.setFig('doll', p); };

  /** 인형의 몸짓({arm: 각도}). 없으면 그냥 서 있다 */
  R.pose = null;
  R.tuck = 0;
  R.setTuck = function (k) { R.tuck = k; if (E.on && R.L) add(dollBox(E)); };
  R.setPose = function (p) { R.pose = p; if (D.on && R.L) add(dollBox()); };

  /** 화면에 보이는 문·창문 구멍들(밤에 불을 켠다) */
  R.lights = function () {
    var out = [];
    list.forEach(function (e) {
      facesOn(e.b).forEach(function (f) {
        if (f.out) f.holes.forEach(function (h) { var x = 0, y = 0; h.forEach(function (p) { x += p[0] / h.length; y += p[1] / h.length; }); if (R.pickPiece(x, y) === e.b) { h.b = e.b; out.push(h); } });
      });
    });
    return out;
  };

  /* ---------- 조각 움직임 ---------- */
  function anim(u) { var a = anims.get(u); if (!a) anims.set(u, a = { lift: 0, angle: 0 }); return a; }
  R.setAnim = function (u, part) { var b = S.byUid(u); if (!b) return; Object.assign(anim(u), part); add(pieceBox(b)); };
  R.clearAnim = function (u) { var b = S.byUid(u); anims.delete(u); if (b && R.L) add(pieceBox(b)); };
  /** 놓일 때: 떠 있다가 내려앉는다. 튀지 않는다 */
  R.drop = function (u, from) {
    var h = from === undefined ? K('lift') : from;
    R.setAnim(u, { lift: h });
    PI.tween(PI.ms('t-place'), function (k) { R.setAnim(u, { lift: h * (1 - k) }); }, function () { R.clearAnim(u); });
  };
  R.leave = function (b) {
    var g = { b: b, k: 0 }; leaving.push(g);
    PI.tween(PI.ms('t-remove'), function (k) { g.k = k; add(pieceBox(b)); }, function () { leaving.splice(leaving.indexOf(g), 1); R.all(); });
  };

  /* ---------- 그리기 ---------- */
  function poly(c, a, fill, stroke, lw) {
    c.beginPath(); I.ring(c, a, 3);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }
  var noCull = false; R.showAll = function (on) { noCull = on; };      // 확인용: 건너뛰기를 끄고 견주어 본다
  function buried(e) { return !noCull && !!e.by && !e.by.some(function (u) { return veil.has(u) || anims.has(u); }); }
  var RIM = .22;
  /** 놀이판 종이 한 장: 그림자, 두께, 결, 칸 금, 바닥에 그린 선 */
  function board(c, d, wet, part) {      // part: 없으면 한 번에 다, 'paper'면 종이만, 'lines'면 칸 금과 선만(그 사이에 그림자가 들어간다)
    var L = R.L, W = L.W, i, p, side = W * (L.view === 'iso' ? .11 : .045);
    var out = I.path([[L.at(-RIM, -RIM), L.at(6 + RIM, -RIM), L.at(6 + RIM, 6 + RIM), L.at(-RIM, 6 + RIM)]], W * .34);
    var line = I.path([[L.at(-.07, -.07), L.at(6.07, -.07), L.at(6.07, 6.07), L.at(-.07, 6.07)]], W * .22);
    if (part !== 'lines') {
    T.shadow(c, out, W * .05, side + W * .08, W * .16, d);
    c.fillStyle = C('board-side'); c.lineJoin = 'round';
    for (i = side; i > 0; i -= .5) { c.save(); c.translate(0, i); c.fill(out); c.restore(); }
    T.fill(c, out, C('board')); c.strokeStyle = C('edge'); c.lineWidth = W * .035; c.stroke(out);
    c.save(); c.clip(line);
    if (wet) for (var k in R.wet.cells) { p = k.split(','); poly(c, L.cell(+p[0], +p[1], 0, .03), C('wet-ground')); }
    if (wet) { c.fillStyle = T.grain(c); c.fill(line); }
    c.restore(); if (part) return;
    }
    c.save(); c.clip(line);
    c.strokeStyle = C('grid-line'); c.lineWidth = Math.max(1.5, W * .026); c.beginPath();
    for (i = 1; i < 6; i++) { p = L.at(i, -.1); c.moveTo(p[0], p[1]); p = L.at(i, 6.1); c.lineTo(p[0], p[1]); p = L.at(-.1, i); c.moveTo(p[0], p[1]); p = L.at(6.1, i); c.lineTo(p[0], p[1]); }
    c.stroke(); c.restore();
    c.strokeStyle = C('grid-line'); c.lineWidth = Math.max(1.5, W * .026); c.stroke(line);
    var ink = S.strokes.filter(function (q) { return q.on === 'floor'; });
    if (ink.length) { c.save(); c.clip(out); PI.draw.lay(c, floorFace().m); ink.forEach(function (q) { PI.draw.line(c, q); }); c.restore(); }
    if (L.view === 'iso' && !part) decor(c);
  }
  function decor(c) { list.forEach(function (e) { if (!e.b.z && !(S.def(e.b).thing && !S.def(e.b).isRoof)) shade(c, e.b); }); }
  /** 미리 그려 둔 놀이판(조각 그림자까지)을 찍는다. 바닥 선, 땅에 선 조각, 젖은 칸이 바뀐 때만 다시 그린다 */
  function sheet(c, r, wet, part) {
    var L = R.L, name = (wet ? 'wet' : 'dry') + (part || ''); if (plain) return board(c, dpr, wet, part);
    var key = part === 'paper' ? '' : mark(S.strokes.filter(function (q) { return q.on === 'floor'; })); key += '|' + (L.view === 'iso' && !part ? S.pieces.filter(function (b) { return !b.z; }).map(function (b) { return b.x * 6 + b.y; }).sort().join() : '') + (wet ? '|' + Object.keys(R.wet.cells).join() : ''); var s = base[name];
    if (!s || s.key !== key) {
      if (!s) { s = base[name] = { cv: document.createElement('canvas') }; }
      s.key = key; s.cv.width = cv.width; s.cv.height = cv.height;
      var q = s.cv.getContext('2d'); q.scale(dpr, dpr); board(q, dpr, wet, part);
    }
    var x = r ? Math.max(0, r[0]) : 0, y = r ? Math.max(0, r[1]) : 0, w = Math.min(s.cv.width / dpr, r ? r[2] : 1e9) - x, h = Math.min(s.cv.height / dpr, r ? r[3] : 1e9) - y;
    if (w > 0 && h > 0) c.drawImage(s.cv, x * dpr, y * dpr, w * dpr, h * dpr, x, y, w, h);
  }
  /** 땅에 선 조각의 번진 그림자. 해가 왼쪽 위에 있어 오른쪽 아래로 진다 */
  function shade(c, b) {
    var W = R.L.W, m = W * .3, s = sprites.get('shade'), p = R.L.at(b.x, b.y);
    if (!s) {
      s = document.createElement('canvas'); s.width = Math.ceil((W * 1.3 + 2 * m) * dpr); s.height = Math.ceil((W * .8 + 2 * m) * dpr);
      var q = s.getContext('2d'), v = R.L.v, o = [W * .56 + m, m]; q.scale(dpr, dpr);
      T.shadow(q, I.path([[[.03, .03], [1.2, .03], [1.2, 1.07], [.03, 1.07]].map(function (a) { a = v.p(a[0], a[1], 0); return [o[0] + a[0] * W, o[1] + a[1] * W]; })], W * .06), 0, W * .02, W * K('soft') , dpr);
      sprites.set('shade', s);
    }
    c.drawImage(s, p[0] - W * .56 - m, p[1] - m, s.width / dpr, s.height / dpr);
  }
  function ground(c, r) {
    var L = R.L, W = L.W, i, z, p;
    if (L.view === 'iso' || L.view === 'top') {
      if (R.wet.ground <= 0) ['wet', 'wetpaper'].forEach(function (k) { if (base[k]) { base[k].cv.width = 0; delete base[k]; } });
      if (sky().on) {          // 종이 → (젖은 종이) → 색 빛과 그림자 → 칸 금과 선. 그림자는 자료에서 그때그때 바로 그린다
        sheet(c, r, false, 'paper'); if (R.wet.ground > 0) { c.globalAlpha = R.wet.ground; sheet(c, r, true, 'paper'); c.globalAlpha = 1; }
        if (sky().decor > 0 && L.view === 'iso') { c.globalAlpha = sky().decor; decor(c); c.globalAlpha = 1; }
        if (sky().g > 0) shadows(c);
        sheet(c, r, false, 'lines'); return;
      }
      sheet(c, r, false);
      if (R.wet.ground > 0) { c.globalAlpha = R.wet.ground; sheet(c, r, true); c.globalAlpha = 1; }
      return;
    }
    c.strokeStyle = C('grid-line'); c.lineWidth = 2;
    var x0 = L.o[0] - (L.view === 'side' ? 6.2 : .2) * W;
    for (i = 0; i < 7; i++) { p = L.at(i, i, 0); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0], L.o[1] - 3 * W); c.stroke(); }
    for (z = 1; z < 4; z++) { c.beginPath(); p = L.at(0, 0, z); c.moveTo(p[0], p[1]); p = L.at(6, 6, z); c.lineTo(p[0], p[1]); c.stroke(); }
    var bar = I.path([[[x0, L.o[1]], [x0 + 6.4 * W, L.o[1]], [x0 + 6.4 * W, L.o[1] + W * .16], [x0, L.o[1] + W * .16]]], W * .05);
    T.fill(c, bar, C('board')); c.strokeStyle = C('edge'); c.lineWidth = W * .035; c.stroke(bar);
  }
  function shadows(c) {
    var L = R.L, H = PI.shade, g = sky().g, p = H.plane(0, g);
    function at(x, y) { return L.at(x, y); }
    c.save(); c.clip(I.path([[L.at(-.07, -.07), L.at(6.07, -.07), L.at(6.07, 6.07), L.at(-.07, 6.07)]], L.W * .22));
    H.paint(c, p, at); H.paintBodies(c, live().map(function (F) { return H.lying(F.who, F.x, F.y, F.z, 0, g); }).concat(S.pieces.filter(function (b) { return S.def(b).thin; }).map(function (b) { return H.thin(b, g); })), p, at); c.restore();
  }
  /** 바닥판 위로 누운 인형·달팽이 그림자. 다른 면(상자 바닥)은 언제나 그늘이라 따로 없다 */
  function bodiesOn(c, b) {
    if (b.id !== 'plate' || !lit()) return;
    var L = R.L, H = PI.shade, k = b.z + .12, l = live().filter(function (F) { return F.z >= k - .01 && Math.abs(F.x - b.x - .5) + Math.abs(F.y - b.y - .5) < 4; }).map(function (F) { return H.lying(F.who, F.x, F.y, F.z, k, sky().g); });
    if (!l.length) return;
    var q = H.of(b), top = q && q.faces.top;
    c.save(); c.clip(I.path([L.cell(b.x, b.y, k, .02)], 3));
    H.paintBodies(c, l, { black: top ? top.black.map(function (o) { return o.poly.map(function (v) { return [v[0] + b.x, v[1] + b.y]; }); }) : [] }, function (x, y) { return L.at(x, y, k); }); c.restore();
  }
  var spare = null;
  function spinThin(c, o, b, q, v) {      // 도는 조각을 딴 데 그려 통째로 옅게 찍는다
    var W = R.L.W, n = Math.ceil(2.4 * W * dpr); spare = spare || document.createElement('canvas'); spare.width = spare.height = n;
    var t = spare.getContext('2d'); t.scale(dpr, dpr); A.piece(t, R.L.v, W, [1.2 * W, 1.4 * W], b, 'outside', q);
    c.globalAlpha = v; c.drawImage(spare, o[0] - 1.2 * W, o[1] - 1.4 * W, n / dpr, n / dpr); c.globalAlpha = 1;
  }
  var hold = false;
  /** 그늘이면 어둡게, 색 빛 안이면 그 색으로 옅게. 손을 흔드는 동안은 원래 밝기다 */
  function toneOf(F) {
    if (!lit() || R.view !== 'iso' || (F === D && R.pose && !R.pose.in)) return null;
    var u = PI.shade.under({ x: Math.floor(F.x), y: Math.floor(F.y), z: F.level });
    return u.black.length ? [C('shade-doll'), sky().g] : u.colors.length ? [PI.shade.mix(u.colors), .42 * sky().g] : null;
  }
  function drawFig(c, F) {
    if (hold && F === D) return;
    var L = R.L, p = L.at(F.x, F.y, F.z), bare = sky().on, tone = toneOf(F), box;
    function put(q) {
      if (F === D) A.doll(q, p[0], p[1], L.W * (L.view === 'iso' ? 1 : 1 / I.Z), R.wet.doll, false, bare ? Object.assign({ bare: true }, R.pose) : R.pose);
      else A.snail(q, p[0], p[1], L.W, R.wet.snail, bare, R.tuck);
    }
    if (!tone) { put(c); return; }
    box = dollBox(F);
    PI.shade.layer(c, box, function (q) { put(q); q.globalCompositeOperation = 'source-atop'; q.globalAlpha = tone[1]; q.fillStyle = tone[0]; q.fillRect(box[0] - 4, box[1] - 4, box[2] - box[0] + 8, box[3] - box[1] + 8); }, 1);
  }
  /** way: {'in' | 'on': 거기 낀 것들} */
  function drawPiece(c, e, host, way) {
    function drawDoll(c, k) { if (k === 'on') bodiesOn(c, e.b); (way[k] || []).forEach(function (F) { drawFig(c, F); }); }
    var b = e.b, a = anims.get(b.uid), v = veil.has(b.uid) ? veil.get(b.uid) : 1, low = lowOf(b.uid), lift = a ? a.lift : 0;
    if (a && a.angle) {        // 돌아가는 중에는 그때그때 그린다. 비치던 조각은 비치는 채로 돈다
      var o = R.L.at(b.x, b.y, b.z + lift), cover = over.has(b.uid), q = { angle: a.angle, ink: inkFor(b.uid) };
      if (v < 1 && cover) q.faceAlpha = PI.config.coverAlpha;
      if (v === 1 || cover || host) A.piece(c, R.L.v, R.L.W, o, b, 'inside', q);
      drawDoll(c, 'in');
      if (v < 1 && !cover) spinThin(c, o, b, q, v); else A.piece(c, R.L.v, R.L.W, o, b, 'outside', q);
      drawDoll(c, 'on');
      return;
    }
    if (over.has(b.uid)) {     // 인형을 덮은 조각: 테두리는 또렷하게, 면만 비치게. "덮였다"가 보여야 한다
      var solid = Math.max(0, (v - low) / (1 - low));
      ['inside', 'outside'].forEach(function (part) {
        if (part === 'outside') drawDoll(c, 'in');
        if (part === 'inside' && !(S.def(b).stand && S.def(b).stand.inside)) return;
        stamp(c, b, part, lift, 1, false, true); stamp(c, b, part, lift, solid);
        if (part === 'inside' && R.wet.ground > 0 && R.wet.floors[b.uid]) stamp(c, b, part, lift, R.wet.ground, true, true);
      });
      drawDoll(c, 'on');
      return;
    }
    var d = S.def(b), innerSeen = d.stand && d.stand.inside && !(e.above && b.id === 'box' && !host);
    if (innerSeen) {
      var ia = host ? 1 : Math.max(0, (v - low) / (1 - low));   // 비치는 앞 조각은 안쪽 면을 빼고 바깥 면만 옅게
      stamp(c, b, 'inside', lift, ia);
      if (d.hasFloor && R.wet.ground > 0 && R.wet.floors[b.uid]) stamp(c, b, 'inside', lift, ia * R.wet.ground, true);
    }
    drawDoll(c, 'in');
    stamp(c, b, 'outside', lift, v);
    drawDoll(c, 'on');
  }
  function hit(a, r) { return a[0] < r[2] && a[2] > r[0] && a[1] < r[3] && a[3] > r[1]; }
  function paint(r) {
    var L = R.L, c = ctx; if (!L) return;
    c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (r) {
      r = [Math.floor(r[0] * dpr) / dpr, Math.floor(r[1] * dpr) / dpr, Math.ceil(r[2] * dpr) / dpr, Math.ceil(r[3] * dpr) / dpr];
      c.beginPath(); c.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]); c.clip(); c.clearRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    } else c.clearRect(0, 0, L.w, L.h);
    ground(c, r);
    /* 손을 흔드는 동안은 덮은 조각을 그대로 두고 인형을 맨 위에 그린다. 얼굴과 팔이 가려지지 않게. 젖는 규칙과는 무관하다 */
    hold = !!R.pose && !R.pose.in && D.on && L.view !== 'top';

    /* 인형이 끼는 칸: 발이 두 칸에 걸치면 앞쪽 칸(x+y가 큰 칸), 아니면 선 칸 */
    var figs = L.view === 'top' ? [] : live().map(function (F) {
      var q = { F: F, spot: null, host: 0, drawn: false }, at;
      var cx = Math.floor(F.x), cy = Math.floor(F.y), fx = Math.min(5, Math.floor(F.x + .17)), fy = Math.min(5, Math.floor(F.y + .17));
      var h = S.at(cx, cy, F.level), f = S.at(fx, fy, F.level);
      q.host = h ? h.uid : 0;
      if (f && f !== h && S.def(f).stand) { q.spot = f; at = [fx, fy]; } else { q.spot = h; at = h ? [cx, cy] : [fx, fy]; }
      if (f && !S.def(f).stand && !h) at = [cx, cy];
      q.k = L.v.key(at[0], at[1], F.level) + (q.spot ? 0 : -.01); q.deep = L.v.key(F.x, F.y, F.level);
      return q;
    }).sort(function (a, b) { return a.deep - b.deep; });
    function free(q) { if (!q.drawn) { drawFig(c, q.F); q.drawn = true; } }
    for (var i = 0; i < list.length; i++) {
      var e = list[i], way = {}, mine = false, host = false;
      figs.forEach(function (q) {
        if (!q.spot && e.k > q.k) free(q);
        if (q.spot === e.b) { var w = S.def(e.b).stand && S.def(e.b).stand.inside ? 'in' : 'on'; mine = true; (way[w] = way[w] || []).push(q.F); q.drawn = true; }
        if (q.host === e.b.uid) host = true;
      });
      if ((r && !hit(e.box, r)) || (!mine && !host && buried(e))) continue;
      drawPiece(c, e, host || mine, way);
    }
    figs.forEach(free);
    if (hold) { hold = false; drawFig(c, D); }
    leaving.forEach(function (g) {
      stamp(c, g.b, 'inside', g.k * .3, 1 - g.k); stamp(c, g.b, 'outside', g.k * .3, 1 - g.k);
    });
    if (L.view === 'top') live().sort(function (a, b) { return a.level - b.level; }).forEach(function (F) { if (S.covered(Math.floor(F.x), Math.floor(F.y), F.level)) return; var t = L.at(F.x, F.y); A[F.who + 'Top'](c, t[0], t[1], L.W); });
    c.restore();
  }

  /* ---------- 골라 누르기 ---------- */
  /** 화면 점에서 맨 앞에 보이는 조각. 창이나 문 구멍도 그 조각으로 본다 */
  R.pickPiece = function (x, y) {
    for (var i = list.length - 1; i >= 0; i--) if (list[i].b.uid > 0 && facesOn(list[i].b).some(function (f) { return I.inPoly(x, y, f.poly); })) return list[i].b;
    return null;
  };
  function groundCell(x, y) {
    var g = R.L.inv(x, y, 0), m = PI.config.boardSlop;
    if (g[0] < -m || g[1] < -m || g[0] > 6 + m || g[1] > 6 + m) return null;
    return [Math.max(0, Math.min(5, Math.floor(g[0]))), Math.max(0, Math.min(5, Math.floor(g[1])))];
  }
  /** 끄는 점이 앞 조각에 완전히 가려진 빈 뒤칸을 가리키나 → {cell, by:가리는 조각들} / null.
      ① 앞 기둥에 더 놓을 수 없거나 ② 윗면의 뒤쪽 구석이거나 ③ 2층 이상 조각 벽의 아래쪽을 가리킬 때만 뒤칸이다 */
  function behind(b, x, y, open) {
    var g = b && groundCell(x, y); if (!g || (g[0] === b.x && g[1] === b.y) || S.height(g[0], g[1])) return null;
    var by = {}, spots = [[.5, .5], [.2, .2], [.8, .2], [.2, .8], [.8, .8]];
    if (!spots.every(function (q) { var p = R.L.at(g[0] + q[0], g[1] + q[1]), f = R.pickPiece(p[0], p[1]); if (f) by[f.uid] = 1; return !!f; })) return null;
    if (open) {
      var t = R.L.inv(x, y, b.z + 1), u = t[0] - b.x, v = t[1] - b.y, w = R.L.inv(x, y, b.z), last = b.z + 1 === S.height(b.x, b.y);
      if (!(last && u > -.05 && v > -.05 && u + v < .6) && !(open !== 'doll' && b.z > 0 && w[0] - b.x + w[1] - b.y > 1.15)) return null;
    }
    by[b.uid] = 1;
    list.forEach(function (e) { if (e.b.x >= g[0] && e.b.y >= g[1] && facesOn(e.b).some(function (f) { return f.out && [0, .5, .95].some(function (h) { return spots.some(function (q) { var p = R.L.at(g[0] + q[0], g[1] + q[1], h); return I.inPoly(p[0], p[1], f.poly); }); }); })) by[e.b.uid] = 1; });
    /* 가리는 조각이 선 기둥은 통째로 옅게. 아래층만 진하면 놓은 것이 그 위에 쌓인 것처럼 보인다 */
    Object.keys(by).forEach(function (u) { var q = S.byUid(+u); S.pieces.forEach(function (k) { if (k.x === q.x && k.y === q.y) by[k.uid] = 1; }); });
    return { cell: g, by: Object.keys(by).map(Number) };
  }
  /** 조각을 놓을 칸 → {x,y,z} / {blocked} / null(판 밖). 가리킨 조각이 있으면 그 기둥의 맨 위가 된다. drag면 가려진 뒤칸도 고른다 */
  R.pickTarget = function (x, y, id, drag) {
    var b = R.view === 'iso' ? R.pickPiece(x, y) : null, c = b ? [b.x, b.y] : groundCell(x, y);
    if (!c) return null;
    var z = S.placeLevel(id, c[0], c[1]), h = b && (drag || z < 0) ? behind(b, x, y, z >= 0) : null;
    if (h) return { x: h.cell[0], y: h.cell[1], z: 0, by: h.by };
    return z < 0 ? { blocked: true } : { x: c[0], y: c[1], z: z };
  };
  /** 인형을 세울 칸. 가리킨 층에 서고, 지붕을 가리키면 그 아래층에 선다. fx,fy는 칸 안의 자리 */
  R.pickDoll = function (x, y, drag) {
    var iso = R.view === 'iso', b = iso ? R.pickPiece(x, y) : null, c = b ? [b.x, b.y] : groundCell(x, y);
    if (!c) return null;
    var z = b ? b.z : Math.max(0, S.height(c[0], c[1]) - 1), top = S.at(c[0], c[1], z);
    if (top && S.def(top).isRoof && z > 0) z--;
    var aim = z, hole = S.at(c[0], c[1], z); z = S.standLevel(c[0], c[1], z);
    var h = b && (drag || z < 0) ? behind(b, x, y, z >= 0 ? 'doll' : false) : null;
    if (h) { c = h.cell; z = 0; }
    if (z < 0) return { blocked: true, roof: !!(hole && aim === 0 && S.def(hole).isRoof) };
    var p = { x: c[0], y: c[1], z: z }, g = R.L.inv(x, y, S.standHeight(p));
    function in1(v, o) { return Math.max(o + .22, Math.min(o + .78, v)); }
    p.fx = in1(g[0], c[0]); p.fy = in1(g[1], c[1]); if (h) p.by = h.by; else if (z < aim && hole && S.def(hole).stand && S.def(hole).stand.inside && !S.def(hole).hasFloor) p.fell = true;   // 바닥 없는 상자라 아래층으로 내려감
    return p;
  };
  R.floorOf = function (p) { return R.L.cell(p.x, p.y, R.view === 'iso' ? p.z : 0, .02); };
  /** 작품 하나를 작은 그림으로. 그리는 동안만 이 파일의 상태를 바꿔 끼우고 그대로 되돌린다.
      st.light이면 그 작품의 해(st.sun)로 그림자까지 그린다. o = {w, h, dpr, paint}: 화면에 없는 캔버스에 그리거나, 다 그린 위에 덧그릴 때 */
  var mini = { sprites: new Map(), key: '' };
  R.mini = function (canvas, st, o) {
    var f; if (o) { canvas.width = Math.round(o.w * o.dpr); canvas.height = Math.round(o.h * o.dpr); f = [canvas.getContext('2d'), o.w, o.h, o.dpr]; } else f = A.fit(canvas); if (!f[1] || !R.L) return;
    var old = [cv, ctx, dpr, list, full, rect, sprites, polys, anims, veil, leaving, over, lows, inkOf, inkWas, peek, wantVeil, R.L, R.view, R.wet, S.snapshot(), Object.assign({}, D), R.pose, Object.assign({}, E), S.sun, own, wrap, PI.shade.extra];
    try {
      cv = canvas; ctx = f[0]; dpr = f[3]; plain = true; own = st.light ? { on: true, g: 1, decor: 0 } : NONE; PI.shade.extra = null; R.pose = null; polys = new Map(); anims = new Map(); veil = new Map(); lows = new Map(); over = new Set(); leaving = []; peek = []; inkOf = inkWas = new Map();
      R.view = 'iso'; R.L = I.layout(f[1], f[2], 'iso', null, 4); R.wet = { ground: 0, doll: 0, snail: 0, cells: {}, floors: {} };
      if (mini.key !== R.L.W + 'x' + dpr) { mini.sprites.clear(); mini.key = R.L.W + 'x' + dpr; }
      sprites = mini.sprites;
      S.restore({ pieces: st.pieces, doll: st.doll, snail: st.snail, strokes: st.strokes }); S.sun = st.sun || null;
      FIGS.forEach(function (F) { var d = S[F.who]; F.on = !!d; if (d) { F.x = d.x + .5; F.y = d.y + .5; F.z = S.standHeight(d); F.level = d.z; } });
      R.rebuild(); paint(null); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); PI.draw.over(ctx); if (o && o.paint) o.paint(ctx);
    } finally {
      plain = false; S.restore(old[20]); Object.assign(D, old[21]); R.pose = old[22]; Object.assign(E, old[23]); S.sun = old[24]; own = old[25]; wrap = old[26]; PI.shade.extra = old[27]; PI.shade.clear();
      cv = old[0]; ctx = old[1]; dpr = old[2]; list = old[3]; full = old[4]; rect = old[5]; sprites = old[6]; polys = old[7]; anims = old[8]; veil = old[9]; leaving = old[10]; over = old[11];
      lows = old[12]; inkOf = old[13]; inkWas = old[14]; peek = old[15]; wantVeil = old[16]; R.L = old[17]; R.view = old[18]; R.wet = old[19];
    }
  };
  R.debug = function () { return { sprites: sprites.size, veil: Array.from(veil), want: Array.from(wantVeil), rect: rect, order: list.map(function (e) { return e.b.uid; }) }; };
})();
