/* 그림 조각: 색종이 면, 종이 인형, 하늘, 단추 그림. 디자이너 시안(mock/template.html)의 함수를 옮겨 온 것이다. */
(function () {
  'use strict';
  var PI = window.PI, I = PI.iso, C = PI.css, K = PI.num, T = PI.paper, A = PI.art = {};

  /** 조각 하나를 그린다. o = 그 조각 칸의 원점(화면). part = 'inside' | 'outside'.
      opt.ink: 이 조각에 그린 선. opt.faceAlpha: 면만 비치게 하고 테두리는 그대로 둔다(빈 그림 조각에만 쓴다. 뒤 면을 지우고 덧그린다) */
  A.piece = function (c, v, W, o, b, part, opt) {
    opt = opt || {};
    var def = PI.scene.defs[b.id], seed = opt.seed === undefined ? I.seed(b) : opt.seed, wb = K('wobble') * W, r = K('corner') * W;
    c.lineJoin = 'round';
    I.faces(def, b.r || 0, opt.angle).forEach(function (f) {
      if (f.group !== part || !v.see(f.normal)) return;
      function flat(q) { var a = v.p(q[0], q[1], q[2]); return [o[0] + a[0] * W, o[1] + a[1] * W]; }
      function pr(q) { var a = flat(q), w = I.wob(seed, q); return [a[0] + w[0] * wb, a[1] + w[1] * wb]; }
      var path = I.path([f.poly.map(pr)], r); path.addPath(I.path(f.holes.map(function (h) { return h.map(pr); }), r * .4));
      if (opt.faceAlpha) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fill(path, 'evenodd'); c.globalCompositeOperation = 'source-over'; }
      c.strokeStyle = C('edge-under'); c.lineWidth = K('edge-under-w') * W; c.stroke(path);
      c.globalAlpha = opt.faceAlpha || 1;
      T.fill(c, path, opt.wet && f.id === 'floor' ? C('wet-ground') : C('c-' + (f.color === 'main' ? b.color || def.defaultColor : f.color) + '-' + I.tone(f.normal)), 'evenodd');
      if (part === 'inside' && f.id !== 'floor') { c.fillStyle = C('inside-shade'); c.fill(path, 'evenodd'); }
      c.globalAlpha = 1;
      var ink = opt.ink && opt.ink.filter(function (s) { return s.face === f.id; });
      if (ink && ink.length) {
        var tone = I.tone(f.normal), same = f.color === 'main' ? b.color || def.defaultColor : f.color;
        c.save(); c.clip(path, 'evenodd'); PI.draw.lay(c, f.uv.map(flat));
        ink.forEach(function (s) { PI.draw.line(c, s, s.color !== same ? 'light' : tone === 'dark' ? 'top' : 'dark'); }); c.restore();
      }
      c.strokeStyle = C('edge'); c.lineWidth = K('edge-w') * W; c.stroke(path);
    });
  };

  /** 위에서 본 벽. 상자·문·창문에는 위를 향한 면이 없어(바닥만 있거나 아예 없음) 규격대로면 빈칸처럼 보인다.
      벽 두께를 띠로 그리고, 문·창이 난 쪽은 그 자리를 비워 둔다 */
  A.wallsTop = function (c, W, o, b) {
    var def = PI.scene.defs[b.id], t = .13, r = K('corner') * W, open = def.faces.some(function (f) { return f.holes.length; });
    function sq(e) { return [[e, e], [1 - e, e], [1 - e, 1 - e], [e, 1 - e]].map(function (p) { return [o[0] + p[0] * W, o[1] + p[1] * W]; }); }
    var ring = I.path([sq(0), sq(t)], r);
    T.fill(c, ring, C('c-' + (b.color || def.defaultColor) + '-light'), 'evenodd');
    c.strokeStyle = C('edge'); c.lineWidth = K('edge-w') * W; c.stroke(ring);
    if (!open) return;
    c.save(); c.translate(o[0] + W / 2, o[1] + W / 2); c.rotate((b.r || 0) * Math.PI / 2);
    c.fillStyle = C(b.id === 'door' ? 'c-kraft-top' : 'card'); c.fillRect(-W * .23, W * (.5 - t), W * .46, W * t);
    c.strokeRect(-W * .23, W * (.5 - t), W * .46, W * t); c.restore();
  };

  /** 종이 인형. 발이 (x,y). w = 젖은 정도 0~1. card면 색을 진하게 하지 않는다(카드 두 장의 색 세기를 같게).
      pose.arm: 한 팔을 들고 그 각도만큼 기울인다. pose.rest: 앉아서 눈을 감는다 */
  A.doll = function (c, x, y, W, w, card, pose) {
    pose = pose || {};
    var s = W * I.Z * PI.config.dollTall / 100, dark = card ? 0 : w;
    function drop(p, k) {
      c.beginPath(); c.moveTo(p[0], p[1] - 9 * k); c.bezierCurveTo(p[0] + 3 * k, p[1] - 3 * k, p[0] + 6 * k, p[1], p[0] + 6 * k, p[1] + 4 * k);
      c.arc(p[0], p[1] + 4 * k, 6 * k, 0, Math.PI); c.bezierCurveTo(p[0] - 6 * k, p[1], p[0] - 3 * k, p[1] - 3 * k, p[0], p[1] - 9 * k);
      c.strokeStyle = C('edge'); c.lineWidth = 2; c.stroke(); c.fillStyle = C('puddle'); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 1.3 * k; c.beginPath(); c.arc(p[0], p[1] + 4 * k, 3.4 * k, 1.8, 3); c.stroke();
    }
    c.save(); c.translate(x, y); c.scale(s * PI.config.dollWide, s); c.lineJoin = 'round';
    if (w < 1) { c.globalAlpha = 1 - w; c.fillStyle = C('shadow'); c.beginPath(); c.ellipse(5, 0, 29, 8, 0, 0, 7); c.fill(); }
    if (w > 0) {                                   // 물웅덩이: 겹친 동그라미 셋
      c.globalAlpha = w; c.fillStyle = C('puddle'); c.beginPath();
      c.ellipse(0, 1, 40, 9, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(4, 6, 25, 8, 0, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    if (pose.rest) c.translate(0, 13);
    var body = new Path2D(), hair = new Path2D(), face = new Path2D(), bang = new Path2D();
    var hem = pose.rest ? -16 : -4, wide = pose.rest ? 27 : 23;
    body.moveTo(-9, -50); body.lineTo(9, -50); body.lineTo(wide, hem);
    body.quadraticCurveTo(0, hem + 3, -wide, hem); body.closePath();
    if (pose.arm !== undefined) {                  // 든 팔: 소매와 손. 머리 뒤에서 나와 머리 옆까지 온다
      var sleeve = new Path2D(), hand = new Path2D();
      sleeve.moveTo(-2, -6); sleeve.lineTo(35, -4.5); sleeve.lineTo(35, 4.5); sleeve.lineTo(-2, 7); sleeve.closePath(); hand.arc(39, 0, 6.5, 0, 7);
      c.save(); c.translate(6, -42); c.rotate((-38 - pose.arm) * Math.PI / 180);
      [['edge-under', 8.4], ['edge', 6.4]].forEach(function (q) { c.strokeStyle = C(q[0]); c.lineWidth = q[1]; c.stroke(sleeve); c.stroke(hand); });
      T.fill(c, hand, PI.mix(C('doll-face'), C('doll-face-wet'), dark)); T.fill(c, sleeve, PI.mix(C('doll-body'), C('doll-body-wet'), dark)); c.restore();
    }
    /* 단발머리: 정수리는 둥글고 끝이 살짝 벌어진다 */
    hair.moveTo(0, -99); hair.bezierCurveTo(18, -99, 25, -85, 27, -73); hair.quadraticCurveTo(28, -62, 32, -52); hair.quadraticCurveTo(22, -46, 10, -47);
    hair.lineTo(-10, -47); hair.quadraticCurveTo(-22, -46, -32, -52); hair.quadraticCurveTo(-28, -62, -27, -73); hair.bezierCurveTo(-25, -85, -18, -99, 0, -99); hair.closePath();
    face.ellipse(0, -65, 19, 19.5, 0, 0, 7);
    bang.moveTo(1, -87); bang.quadraticCurveTo(8, -72, 21, -70); bang.lineTo(21, -84); bang.lineTo(0, -97); bang.lineTo(-21, -84); bang.lineTo(-21, -69); bang.quadraticCurveTo(-5, -72, 1, -87); bang.closePath();
    c.save(); c.translate(2.5, 3.5); c.fillStyle = C('shadow'); c.fill(body); c.fill(hair); c.restore();
    [body, hair].forEach(function (p) { c.strokeStyle = C('edge-under'); c.lineWidth = 8.4; c.stroke(p); });
    [body, hair].forEach(function (p) { c.strokeStyle = C('edge'); c.lineWidth = 6.4; c.stroke(p); });
    T.fill(c, body, PI.mix(C('doll-body'), C('doll-body-wet'), dark));
    T.fill(c, hair, C('doll-hair'));
    T.fill(c, face, PI.mix(C('doll-face'), C('doll-face-wet'), dark));
    T.fill(c, bang, C('doll-hair'));
    c.fillStyle = C('doll-eye');
    [-8, 8].forEach(function (e) {
      c.beginPath(); if (!pose.rest) { c.arc(e, -63, 2.6, 0, 7); c.fill(); return; }
      c.strokeStyle = C('doll-eye'); c.lineWidth = 2; c.lineCap = 'round'; c.moveTo(e - 4, -62); c.lineTo(e + 4, -62); c.stroke();
    });
    if (w > 0) { c.globalAlpha = w; [[-24, -72, 1], [5, -91, 1.05], [26, -60, 1], [-5, -36, .9], [9, -21, 1]].forEach(function (p) { drop(p, p[2] * .8); }); }
    c.restore();
  };
  /** 위에서 본 인형: 동그란 머리 */
  A.dollTop = function (c, x, y, W) {
    var p = new Path2D(); p.arc(x, y, W * .21, 0, 7);
    T.shadow(c, p, 2, 3, 4, c.getTransform().a); T.fill(c, p, C('doll-hair'));
    c.strokeStyle = C('edge'); c.lineWidth = W * .036; c.stroke(p);
  };

  /** CSS 크기에 맞춰 캔버스를 준비한다 → [그리개, 폭, 높이] */
  A.fit = function (cv) {
    var w = cv.clientWidth, h = cv.clientHeight, d = Math.min(PI.config.maxDpr, window.devicePixelRatio || 1);
    cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    var c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    return [c, w, h, d];
  };
  /** 바깥 면을 합친 모양의 번진 그림자(서랍 그림, 손에 든 조각) */
  A.pieceShadow = function (c, v, W, o, b, dpr) {
    var p = new Path2D(), f = [];
    I.faces(PI.scene.defs[b.id], b.r || 0).forEach(function (q) { if (q.group === 'outside' && v.see(q.normal)) f.push(q.poly.map(function (a) { a = v.p(a[0], a[1], a[2]); return [o[0] + a[0] * W, o[1] + a[1] * W]; })); });
    if (!f.length) return;
    f.forEach(function (a) { p.addPath(I.path([a], 2)); });
    T.shadow(c, p, W * .04, W * .07, W * .09, dpr);
  };
  A.thumb = function (cv, id, color) {
    var f = A.fit(cv), c = f[0], w = f[1], h = f[2], b = { id: id, r: 0, color: color };
    if (!w) return;
    var o = [w / 2, id === 'plate' ? h / 2 - 14 : id === 'roof' ? h / 2 - 4 : h / 2 + 1];
    A.pieceShadow(c, I.views.iso, 66, o, b, f[3]);
    A.piece(c, I.views.iso, 66, o, b, 'inside', { seed: 0 });
    A.piece(c, I.views.iso, 66, o, b, 'outside', { seed: 0 });
  };
  A.dollCard = function (cv, wet) { var f = A.fit(cv); if (f[1]) A.doll(f[0], f[1] / 2, f[2] * .86, f[2] * .74 / I.Z / PI.config.dollTall, wet ? 1 : 0, true); };

  /* ---------- 하늘 ---------- */
  var edge = 'stroke="var(--edge)" stroke-width="4" stroke-linejoin="round"';
  A.sun = function () {
    var g = '';
    for (var i = 0; i < 8; i++) g += '<path transform="rotate(' + (i * 45 + 4) + ' 55 55)" d="M45 22 55 5 65 22z"/>';
    return '<g fill="var(--sun-ray)" ' + edge + '>' + g + '</g><circle cx="55" cy="55" r="28" fill="var(--sun)" ' + edge + '/>';
  };
  A.cloud = function () { return '<path fill="var(--c-blue-top)" ' + edge + ' stroke-width="6" d="M26 80C2 80 2 50 25 48 27 22 66 14 76 40c28-5 34 40 7 40-9 6-18 5-24 0-8 5-20 6-33 0z"/>'; };

  /* ---------- 단추 그림 ---------- */
  function svg(body, n, sw) { return '<svg viewBox="0 0 ' + n + ' ' + n + '" fill="none" stroke="var(--ink)" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + body + '</svg>'; }
  function i68(b) { return svg(b, 68, 3.5); }
  function cube(t, l, r) { return i68('<path fill="' + t + '" d="M34 7 60 20 34 33 8 20z"/><path fill="' + l + '" d="M8 20 34 33V62L8 48z"/><path fill="' + r + '" d="M60 20 34 33V62L60 48z"/>'); }
  var pa = 'var(--card)', on = 'var(--c-blue-light)', cut = 'stroke="var(--edge)" stroke-width="4"';
  A.icons = {
    'v-iso': cube('var(--c-blue-top)', on, 'var(--c-blue-dark)'), 'v-top': cube(on, pa, pa), 'v-front': cube(pa, on, pa), 'v-side': cube(pa, pa, on),
    draw: i68('<path fill="var(--c-yellow-light)" d="M44 8 58 22 26 54 12 40z"/><path fill="var(--c-paper-top)" d="M12 40 26 54 7 60z"/><path d="M34 62c8-7 11 3 18-3s7-1 9 0"/>'),
    erase: i68('<path fill="var(--c-pink-light)" d="M8 42 38 12 58 32 34 56H22z"/><path fill="var(--card)" d="M8 42 22 28 42 48 34 56H22z"/><path d="M12 62h46"/>'),
    help: i68('<path ' + cut + ' fill="var(--c-pink-top)" d="M17 30C15 3 55 2 54 29c0 14-13 15-14 25-1 12-18 12-18 0z"/><path stroke-width="4" d="M25 27c1-15 21-15 21 1M31 41c8-1 9-13 1-14"/>'),
    keep: i68('<path stroke="none" fill="var(--c-purple-dark)" d="M8 38h52v10H8z"/><path ' + cut + ' fill="var(--c-yellow-light)" d="M20 28h28v24H20z"/><path ' + cut + ' fill="var(--c-red-light)" d="M34 6 56 26 50 32 34 18 18 32 12 26z"/><path stroke="none" fill="var(--c-green-dark)" d="M29 30h10v9H29z"/><path ' + cut + ' fill="var(--c-purple-light)" d="M6 42h19c2 9 16 9 18 0h19l-3 21H9z"/>'),
    take: i68('<path ' + cut + ' fill="var(--c-yellow-light)" d="M21 20h26v22H21z"/><path ' + cut + ' fill="var(--c-red-light)" d="M34 2 54 20 48 26 34 14 20 26 14 20z"/><path ' + cut + ' fill="var(--c-purple-light)" d="M6 48h56l-3 16H9z"/><path stroke-width="5" d="M58 40V22M51 29l7-8 7 8"/>'),
    fresh: i68('<path ' + cut + ' fill="var(--c-paper-top)" d="M12 5h32l13 13v45H12z"/><path stroke="var(--c-kraft-top)" stroke-width="3" fill="var(--c-paper-dark)" d="M44 6v12h12z"/><path stroke="var(--c-kraft-top)" stroke-width="2.5" d="M22 40l13-8 13 8-13 8z"/>'),
    close: i68('<path stroke-width="7" d="M18 18 50 50M50 18 18 50"/>'), next: i68('<path stroke-width="8" d="M26 14 46 34 26 54"/>'), prev: i68('<path stroke-width="8" d="M42 14 22 34 42 54"/>'),
    undo: svg('<path stroke="var(--edge)" stroke-width="13" d="M26 32h28c26 0 26 34 0 34H36"/><path stroke="var(--edge)" stroke-width="6" fill="var(--edge)" d="M32 14 10 32 32 50z"/>', 84, 10),
    cloud: svg('<path stroke="var(--edge)" stroke-width="4" fill="var(--c-blue-top)" d="M22 48C5 48 5 28 21 27 23 9 49 7 54 23c19-3 23 25 4 25-6 4-13 4-18 0-5 4-12 4-18 0z"/><path stroke="var(--rain)" stroke-width="7" stroke-linecap="butt" d="M26 57v17M42 57v17M58 57v17"/>', 84, 3.5),
    parent: svg('<path d="M8 12h24M8 20h24M8 28h14"/>', 40, 3.5),
    soundOn: svg('<path fill="var(--card)" d="M6 15h7l9-8v26l-9-8H6z"/><path d="M27 14c4 4 4 8 0 12M32 9c7 7 7 15 0 22"/>', 40, 3),
    soundOff: svg('<path fill="var(--card)" d="M6 15h7l9-8v26l-9-8H6z"/><path d="M27 15l9 10M36 15l-9 10"/>', 40, 3),
    handle: svg('<path d="M7 22a13 13 0 0 1 26 0"/><path fill="var(--ink)" stroke-width="2" d="M1 21h12l-6 9zM27 21h12l-6 9z"/>', 40, 3.5),
    hand: '<svg viewBox="-12 -6 56 72" aria-hidden="true"><path id="handpath" stroke-linejoin="round" d="M0 0c-5 0-8 4-7 9l5 25-7-5c-5-3-11 2-8 7l14 21c3 5 8 7 14 7h9c8 0 14-6 14-14V32c0-8-9-9-11-4-1-7-10-7-11-1-1-6-8-6-10-2L7 6C6 2 3 0 0 0z"/></svg>'
  };
})();
