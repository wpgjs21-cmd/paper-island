/* 종이 결과 부드러운 그림자. 무늬 한 장을 시작할 때 한 번 만들어 두고 찍어 쓴다(난수는 고정 씨앗이라 늘 같다). */
(function () {
  'use strict';
  var PI = window.PI, C = PI.css, K = PI.num, T = PI.paper = {}, N = 256, tile = null, pats = new WeakMap();

  function make() {
    var n = N * N, a = new Float32Array(n), b = new Float32Array(n), s = 20261226, i, x, y, k;
    function rnd() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - .5; }
    for (i = 0; i < n; i++) a[i] = rnd();
    /* 옆으로 조금 더 길게 뭉개서 섬유처럼 보이게 한다. 끝과 끝이 이어진다 */
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var v = 0; for (k = -3; k <= 3; k++) v += a[y * N + (x + k + N) % N]; for (k = -1; k <= 1; k++) v += a[((y + k + N) % N) * N + x];
      b[y * N + x] = v / 3.2 + a[y * N + x] * .35;
    }
    for (i = 0; i < 260; i++) {                    // 드문드문 긴 섬유 가닥
      var px = (rnd() + .5) * N, py = (rnd() + .5) * N, dir = rnd() * 1.4, len = 8 + (rnd() + .5) * 18, w = rnd() > 0 ? .5 : -.5;
      for (k = 0; k < len; k++) { x = Math.floor(px + Math.cos(dir) * k + N) % N; y = Math.floor(py + Math.sin(dir) * k + N) % N; b[y * N + x] += w; dir += rnd() * .12; }
    }
    tile = document.createElement('canvas'); tile.width = tile.height = N;
    var c = tile.getContext('2d'), im = c.createImageData(N, N), d = im.data, g = K('grain');
    for (i = 0; i < n; i++) {
      var q = Math.max(-1, Math.min(1, b[i])), up = q > 0;
      d[i * 4] = up ? 255 : 110; d[i * 4 + 1] = up ? 250 : 66; d[i * 4 + 2] = up ? 235 : 20; d[i * 4 + 3] = Math.abs(q) * (up ? 40 : 24) * g;
    }
    c.putImageData(im, 0, 0);
  }
  /** 화면 바탕과 받침에 깔 CSS 무늬 */
  T.init = function () { make(); document.documentElement.style.setProperty('--paper', 'url(' + tile.toDataURL() + ')'); };
  /** 그리개 c에 맞는 결 무늬 */
  T.grain = function (c) {
    var p = pats.get(c);
    if (!p) { p = c.createPattern(tile, 'repeat'); if (p.setTransform && window.DOMMatrix) p.setTransform(new DOMMatrix().scale(.55)); pats.set(c, p); }
    return p;
  };
  /** 길(path)을 색으로 칠하고 결을 얹는다 */
  T.fill = function (c, path, color, rule) {
    c.fillStyle = color; c.fill(path, rule || 'nonzero');
    c.fillStyle = T.grain(c); c.fill(path, rule || 'nonzero');
  };
  /** 길 모양의 번진 그림자만 그린다. 본체는 화면 밖에 그려 보이지 않는다. blur는 CSS px */
  T.shadow = function (c, path, dx, dy, blur, dpr) {
    var far = 9000;
    c.save(); c.shadowColor = C('shadow'); c.shadowBlur = blur * dpr; c.shadowOffsetX = (dx + far) * dpr; c.shadowOffsetY = dy * dpr;
    c.translate(-far, 0); c.fillStyle = '#000'; c.fill(path); c.restore();
  };
})();
