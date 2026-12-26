/* 오려 붙인 모양의 새 조각: 둥근 지붕, 나무, 가로등, 깃발 (15번 문서 3-3). 고르기와 가림은 pieces.json의 면으로 하고 여기는 그림만이다.
   열매, 등불, 나부낌처럼 바뀌는 것은 살아 있는 층(alive.js)이 그 위에 그린다. */
(function () {
  'use strict';
  var PI = window.PI, C = PI.css, T = PI.paper, I = PI.iso, K = PI.pic.kit, A = PI.art.things = {};
  function disc(x, y, rx, ry) { var p = new Path2D(); p.ellipse(x, y, rx, ry === undefined ? rx : ry, 0, 0, 7); return p; }
  function col(b, t) { return C('c-' + (b.color || PI.scene.defs[b.id].defaultColor) + '-' + t); }
  function spot(v, W, o) { return function (x, y, z) { var a = v.p(x, y, z); return [o[0] + a[0] * W, o[1] + a[1] * W]; }; }
  function foot(c, p, w) { c.fillStyle = C('shadow'); c.fill(disc(p[0] + w * .1, p[1] + w * .03, w, w * .4)); }

  A.dome = function (c, v, W, o, b) {
    var at = spot(v, W, o), e = W * .05, m = at(.5, .5, 0), top = v === I.views.top, iso = v === I.views.iso;
    if (top) { K.cut(c, disc(m[0], m[1], W * .48), col(b, 'top'), e); [0, 1, 2, 3].forEach(function (i) { var a = i * Math.PI / 4; K.line(c, [[m[0] - Math.cos(a) * W * .46, m[1] - Math.sin(a) * W * .46], [m[0] + Math.cos(a) * W * .46, m[1] + Math.sin(a) * W * .46]], C('edge'), W * .02); }); return; }
    var rx = W * (iso ? .46 : .5), ry = iso ? W * .235 : 0, h = v.up() * W * .5 + ry * .55, p = new Path2D();
    p.moveTo(m[0] - rx, m[1]); p.bezierCurveTo(m[0] - rx, m[1] - h * .85, m[0] - rx * .5, m[1] - h * 1.15, m[0], m[1] - h * 1.15); p.bezierCurveTo(m[0] + rx * .5, m[1] - h * 1.15, m[0] + rx, m[1] - h * .85, m[0] + rx, m[1]);
    if (iso) p.ellipse(m[0], m[1], rx, ry, 0, 0, Math.PI); p.closePath(); K.cut(c, p, col(b, 'light'), e);
    c.save(); c.clip(p); T.fill(c, K.poly([[m[0] + rx * .22, m[1] - h * 1.3], [m[0] + rx * 1.2, m[1] - h * 1.3], [m[0] + rx * 1.2, m[1] + ry * 1.2], [m[0] + rx * .3, m[1] + ry * 1.2]], 0), col(b, 'dark'));
    c.strokeStyle = C('edge'); c.lineWidth = W * .024;
    [-.55, .3].forEach(function (q) { c.beginPath(); c.moveTo(m[0], m[1] - h * 1.15); c.quadraticCurveTo(m[0] + rx * q * 1.5, m[1] - h * .75, m[0] + rx * q * 1.15, m[1] + ry); c.stroke(); }); c.restore();
    K.cut(c, disc(m[0], m[1] - h * 1.15, W * .05), col(b, 'top'), e * .8);
  };
  A.tree = function (c, v, W, o, b) {
    var at = spot(v, W, o), m = at(.5, .5, 0), e = W * .045, u = v === I.views.iso ? W : W * 1.3, r = u * .2;
    if (v === I.views.top) { K.cut(c, disc(m[0], m[1], W * .4), col(b, 'light'), e); T.fill(c, disc(m[0] - W * .08, m[1] - W * .08, W * .24), col(b, 'top')); return; }
    foot(c, m, u * .22); K.cut(c, K.poly([[m[0] - u * .06, m[1]], [m[0] - u * .035, m[1] - u * .3], [m[0] + u * .035, m[1] - u * .3], [m[0] + u * .06, m[1]]], 2), C('c-kraft-dark'), e);
    var y = m[1] - v.up() * W * .95 + r, l = [disc(m[0] - r * .85, y + r * .75, r * .95), disc(m[0] + r * .85, y + r * .75, r * .95), disc(m[0], y + r * .1, r * 1.1)];
    l.forEach(function (p, i) { K.cut(c, p, col(b, i === 1 ? 'dark' : 'light'), e); }); T.fill(c, disc(m[0] - r * .7, y + r * .75, r * .8), col(b, 'light')); T.fill(c, disc(m[0] - r * .25, y - r * .1, r * .62), col(b, 'top'));
  };
  A.lamp = function (c, v, W, o, b) {
    var at = spot(v, W, o), m = at(.5, .5, 0), e = W * .035, u = v === I.views.iso ? W : W * 1.3, h = v.up() * W * .9;
    if (v === I.views.top) { K.cut(c, disc(m[0], m[1], W * .16), col(b, 'light'), e); return; }
    foot(c, m, u * .12); K.cut(c, K.box(m[0] - u * .02, m[1] - h * .66, u * .04, h * .66, 1), C('ink-soft'), e); K.cut(c, K.box(m[0] - u * .07, m[1] - u * .035, u * .14, u * .05, 2), C('ink-soft'), e);
    var y = m[1] - h; K.cut(c, K.poly([[m[0] - u * .07, y + h * .36], [m[0] - u * .1, y + h * .1], [m[0] + u * .1, y + h * .1], [m[0] + u * .07, y + h * .36]], 2), C('card'), e); K.cut(c, K.poly([[m[0] - u * .13, y + h * .12], [m[0], y - h * .04], [m[0] + u * .13, y + h * .12]], 2), col(b, 'light'), e);
  };
  /** 천은 해가 있는 쪽으로 나부낀다. 지붕에 꽂히면 깃대가 지붕까지 내려간다 */
  A.flag = function (c, v, W, o, b, opt) {
    var at = spot(v, W, o), side = opt.side || 'l', roof = /true/.test(side), d = side.charAt(0) === 'r' ? 1 : -1, a = at(.5, .5, roof ? -.42 : 0), t = at(.5, .5, .85), e = W * .035, u = v === I.views.iso ? W : W * 1.25;
    if (v === I.views.top) { K.cut(c, K.poly([[a[0], a[1] - W * .05], [a[0] + W * .34, a[1] + W * .08], [a[0], a[1] + W * .2]], 2), col(b, 'light'), e); return; }
    if (!roof) foot(c, a, u * .1); K.cut(c, K.box(a[0] - u * .018, t[1], u * .036, a[1] - t[1], 1), C('c-kraft-light'), e);
    var p = new Path2D(); p.moveTo(t[0], t[1] + u * .01); p.quadraticCurveTo(t[0] + d * u * .16, t[1] - u * .02, t[0] + d * u * .36, t[1] + u * .13); p.quadraticCurveTo(t[0] + d * u * .16, t[1] + u * .16, t[0], t[1] + u * .25); p.closePath(); K.cut(c, p, col(b, 'light'), e);
    K.cut(c, disc(t[0], t[1], u * .03), C('sun'), e * .7);
  };
})();
