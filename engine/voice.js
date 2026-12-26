/* 음성. 키 → 문장(voice/ko.json) → 녹음 파일(config.voiceFiles) 또는 기기 음성.
   새 말이 나오면 앞 말은 끊는다. 소리를 못 내도 done은 반드시 불러서 놀이가 멈추지 않는다. */
(function () {
  'use strict';
  var PI = window.PI, cfg = PI.config, V = PI.voice = { sound: true, ready: false, state: '첫 터치 전', log: [] };
  var text = {}, now = null, ko = null, tts = window.speechSynthesis || null, audio = null, ac = null, rain = null;

  PI.on('ready', function (d) { text = d.ko; });

  function find() {
    if (!tts) return;
    var all = tts.getVoices() || [];
    ko = all.find(function (v) { return /^ko/i.test(v.lang); }) || null;
    V.count = all.length;
    V.voice = ko ? ko.name : '';
    if (!ko && all.length) V.noKo = true; else V.noKo = false;   // 다른 나라 음성으로 한국어를 읽히지 않는다
  }
  if (tts) { find(); if (tts.addEventListener) tts.addEventListener('voiceschanged', find); }

  /** 첫 손길이 끝난 순간 부른다(브라우저가 소리를 허락하는 때) */
  V.unlock = function () {
    if (V.ready) return;
    V.ready = true; V.state = tts ? '아직 말한 적 없음' : '이 기기에 음성 기능 없음';
    find();
    try { var AC = window.AudioContext || window.webkitAudioContext; ac = AC ? new AC() : null; if (ac && ac.resume) ac.resume().catch(function () {}); } catch (e) { ac = null; }
  };
  /* 들은 안내. 정말 소리가 나기 시작한 것만 센다. 설정(settings.heard)에 적혀 다음에 켰을 때도 남는다 */
  V.heard = {};
  V.knows = function (key, n) { return (V.heard[key] | 0) >= (n || 1); };
  function hear(key) {
    if (cfg.heardOnce.indexOf(key) < 0 || V.heard[key] >= cfg.fullVoiceRains) return;
    V.heard[key] = (V.heard[key] | 0) + 1; PI.emit('heard');
  }
  V.busy = function () { return !!now; };
  V.can = function () { return V.ready && V.sound; };
  /** 효과음(sound.js)이 쓰는 소리 그릇. 소리를 껐거나 첫 터치 전이면 null */
  V.audio = function () { return V.can() && !document.hidden ? ac : null; };

  function finish(job, cut) {
    if (now !== job) return;
    now = null;
    clearTimeout(job.guard);
    if (job.done) job.done(!!cut);
  }
  V.stop = function () {
    var job = now;
    if (!job) return;
    if (audio) { audio.onended = audio.onerror = null; audio.pause(); audio = null; }
    if (tts && job.spoken) tts.cancel();
    finish(job, true);
  };
  /** 한 문장. done(cut)은 끝났거나 끊겼을 때 한 번 불린다 */
  V.say = function (key, done) {
    for (var i = 0; now && i < 5; i++) V.stop();
    var line = text[key], job = now = { key: key, done: done, spoken: false };
    V.log.push({ key: key, t: Math.round(performance.now()) }); if (V.log.length > 200) V.log.shift();
    PI.emit('voice', key);
    if (!line || !V.can()) return silent(job);
    if (cfg.voiceFiles[key]) return play(job, line);
    speak(job, line);
  };
  /** 문장 여럿을 이어서. 끊기면 뒤 문장은 버린다 */
  V.chain = function (keys, done) {
    V.say(keys[0], function (cut) {
      if (cut || keys.length < 2) { if (done) done(cut); return; }
      var hold = now = { key: '', done: function (c) { if (c && done) done(true); }, spoken: false };
      hold.guard = setTimeout(function () { if (now !== hold) return; now = null; V.chain(keys.slice(1), done); }, cfg.voiceGap);
    });
  };
  function silent(job) { job.guard = setTimeout(function () { finish(job); }, cfg.silentHold); }
  function play(job, line) {
    audio = new Audio(cfg.voiceFiles[job.key]);
    audio.onplaying = function () { hear(job.key); };
    audio.onended = function () { finish(job); };
    audio.onerror = function () { V.state = '녹음 파일을 못 열어 기기 음성으로'; speak(job, line); };
    job.guard = setTimeout(function () { finish(job); }, 15000);
    var p = audio.play();
    if (p && p.catch) p.catch(function () { if (now === job && audio) { audio.onerror = null; speak(job, line); } });
  }
  function speak(job, line) {
    if (!tts || V.noKo) { V.state = tts ? '한국어 음성 없음' : '이 기기에 음성 기능 없음'; return silent(job); }
    clearTimeout(job.guard);
    var u = new SpeechSynthesisUtterance(line), started = false;
    u.lang = cfg.voiceLang; u.rate = cfg.voiceRate; u.pitch = cfg.voicePitch;
    if (ko) u.voice = ko;
    u.onstart = function () { started = true; V.state = '나옴'; V.spokenOnce = true; hear(job.key); PI.emit('voicestate'); };
    u.onend = function () { finish(job); };
    u.onerror = function (e) { if (e.error !== 'canceled' && e.error !== 'interrupted') { V.state = '실패(' + e.error + ')'; PI.emit('voicestate'); } finish(job); };
    job.u = u;                       // 일부 브라우저는 붙잡아 두지 않으면 onend가 안 온다
    job.spoken = true;
    try { if (tts.paused) tts.resume(); tts.speak(u); } catch (e) { V.state = '실패'; return silent(job); }
    /* 끝났다는 신호가 안 오는 기기에서도 놀이는 계속 간다 */
    var guess = 1500 + line.length * 230;
    job.guard = setTimeout(function () {
      if (started) { job.guard = setTimeout(function () { finish(job); }, guess); return; }
      V.state = '신호 없음(소리가 안 났을 수 있음)'; PI.emit('voicestate'); finish(job);
    }, 3000);
  }

  V.setSound = function (on) {
    V.sound = on;
    if (!on) { V.stop(); V.rainOff(); }
  };

  /* ---------- 작은 빗소리: 부드럽게 거른 잡음 ---------- */
  V.rainOn = function (ms) {
    if (!V.can() || !ac) return;
    V.rainOff();
    try {
      var n = ac.sampleRate, buf = ac.createBuffer(1, n * 2, n), d = buf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      var src = ac.createBufferSource(), low = ac.createBiquadFilter(), high = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime, len = ms / 1000;
      src.buffer = buf; src.loop = true; low.type = 'lowpass'; low.frequency.value = 3200; high.type = 'highpass'; high.frequency.value = 500;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(cfg.rainVolume, t + .4);
      g.gain.setValueAtTime(cfg.rainVolume, t + Math.max(.5, len - .5)); g.gain.linearRampToValueAtTime(0, t + len);
      src.connect(high); high.connect(low); low.connect(g); g.connect(ac.destination);
      src.start(); src.stop(t + len + .1); rain = src;
    } catch (e) { rain = null; }
  };
  V.rainOff = function () { if (rain) { try { rain.stop(); } catch (e) { /* 이미 끝남 */ } rain = null; } };
})();
