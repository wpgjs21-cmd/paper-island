/* 효과음 (15번 문서 4절). 파일 없이 WebAudio로 만든다. 다섯 음만 써서 아무렇게나 겹쳐도 듣기 싫지 않다.
   소리 끄기 단추를 따르고, 첫 터치 뒤에만 나고, 음성이 나오는 동안에는 반으로 줄어든다. 틀렸다는 소리는 없다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, V = PI.voice, FIVE = [523.25, 587.33, 659.25, 783.99, 880], on = [], noise = null;
  /** 다섯 음을 이어 센 번호 → 진동수. 0 도, 1 레, 2 미, 3 솔, 4 라, 5 높은 도, -1 낮은 라 */
  function hz(i) { var o = Math.floor(i / 5); return FIVE[i - o * 5] * Math.pow(2, o); }
  var COLOR = { red: 0, yellow: 1, green: 2, blue: 3, pink: 4, purple: 5, orange: -2, white: -1 };

  function gate(ac, at, len) {                 // 동시에 넷까지
    var a = ac.currentTime + at, b = a + len; on = on.filter(function (q) { return q[1] > ac.currentTime; });
    if (on.filter(function (q) { return q[0] < b && q[1] > a; }).length >= 4) return null;
    on.push([a, b]); return a;
  }
  function level() { return cfg.sfxVolume * (V.busy() ? .5 : 1); }
  /** 음 하나. f = 진동수나 [시각 비율, 진동수] 목록 */
  function tone(type, f, len, vol, at, low) {
    var ac = V.audio(); if (!ac) return; var t = gate(ac, at || 0, len); if (t === null) return;
    var o = ac.createOscillator(), g = ac.createGain(), end = g; o.type = type;
    if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], t); f.slice(1).forEach(function (v, i) { o.frequency.linearRampToValueAtTime(v, t + len * (i + 1) / (f.length - 1)); }); } else o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level() * vol, t + .008); g.gain.exponentialRampToValueAtTime(.0004, t + len);
    if (low) { end = ac.createBiquadFilter(); end.type = 'lowpass'; end.frequency.value = low; g.connect(end); }
    o.connect(g); end.connect(ac.destination); o.start(t); o.stop(t + len + .03);
  }
  function hiss(from, to, len, vol, at, q) {
    var ac = V.audio(); if (!ac) return; var t = gate(ac, at || 0, len); if (t === null) return;
    if (!noise) { noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = q || 1;
    b.frequency.setValueAtTime(from, t); b.frequency.linearRampToValueAtTime(to, t + len); g.gain.setValueAtTime(level() * vol, t); g.gain.exponentialRampToValueAtTime(.0004, t + len);
    s.connect(b); b.connect(g); g.connect(ac.destination); s.start(t, Math.random() * .5, len + .05);
  }
  var SONGS = [[4, 2, 3], [0, 2, 4], [3, 4, 5], [5, 3, 2], [2, 3, 2]];
  var KIND = {
    tong: function (z) { var f = [523.25, 659.25, 783.99, 1046.5][z || 0]; tone('sine', [f * 1.06, f * .94], .14, 1); },
    blink: function () { tone('sine', 659.25, .2, .8); tone('sine', 880, .3, .8, .08); },
    pop: function () { tone('sine', [300, 900], .11, .9); }, suck: function () { tone('sine', [900, 300], .13, .9); },
    tok: function (n) { for (var i = 0; i < (n || 1); i++) hiss(1200, 1100, .035, 2.4, i * .14, 3); },
    splash: function () { hiss(800, 300, .28, 2, 0, 1.2); }, drip: function () { tone('sine', [1500, 900], .07, .5); },
    trickle: function () { for (var i = 0; i < 3; i++) hiss(900 - i * 120, 400, .16, 1, i * .13, 2); },
    rustle: function () { hiss(2600, 1500, .3, .7); }, puff: function () { hiss(900, 500, .32, .8); },
    shake: function () { for (var i = 0; i < 4; i++) hiss(1600, 1000, .07, 1.1, i * .09); },
    train: function () { for (var i = 0; i < 4; i++) hiss(2200, 1500, .11, 1, i * .24); },
    xylo: function (i, at) { tone('triangle', hz(i), .42, 1, at); }, bell: function (i) { tone('sine', hz(i), .9, .8); tone('sine', hz(i) * 2.76, .4, .25); },
    line: function (color, i) { tone('triangle', hz((COLOR[color] || 0) + (i || 0)), .32, .75); },
    chord: function (color) { var n = COLOR[color] || 0; [0, 2, 4].forEach(function (k, i) { tone('triangle', hz(n + k), .45, .6, i * .11); }); },
    up: function () { [0, 1, 2, 3, 4, 5].forEach(function (n, i) { tone('triangle', hz(n), .4, .7, i * .12); }); },
    two: function (a) { tone('triangle', hz(a || 2), .25, .7); tone('triangle', hz((a || 2) + 2), .3, .7, .16); }, one: function () { tone('triangle', hz(1), .5, .6); tone('triangle', hz(3), .5, .6); tone('sine', hz(5), .6, .7, .4); },
    boom: function () { tone('sine', [220, 150], .35, 1); }, whee: function () { tone('sine', [500, 900, 700], .4, .6); }, sleep: function () { hiss(500, 300, .6, .5); },
    tweet: function () { tone('sine', [2000, 3000], .06, .6); tone('sine', [2000, 3000], .06, .6, .12); },
    song: function (n) { SONGS[(n || 0) % SONGS.length].forEach(function (k, i) { tone('sine', hz(k + 5), .16, .7, i * .17); }); },
    meow: function () { tone('sawtooth', [600, 900, 500], .45, .55, 0, 1400); }, woof: function () { tone('sawtooth', [300, 200], .13, .8, 0, 900); tone('sawtooth', [320, 200], .14, .8, .2, 900); },
    quack: function () { tone('sawtooth', [500, 350], .12, .6, 0, 1300); tone('sawtooth', [500, 350], .14, .6, .19, 1300); },
    ribbit: function () { for (var i = 0; i < 4; i++) tone('sawtooth', [230, 190], .06, .8, i * .07, 900); }, buzz: function () { tone('sawtooth', [180, 230, 180, 230, 190], .5, .35, 0, 700); }
  };
  PI.sfx = function (name, a, b) { if (!KIND[name]) return; try { KIND[name](a, b); (PI.sfx.log = PI.sfx.log || []).push(name); if (PI.sfx.log.length > 60) PI.sfx.log.shift(); } catch (e) { /* 소리가 안 나도 놀이는 간다 */ } };
})();
