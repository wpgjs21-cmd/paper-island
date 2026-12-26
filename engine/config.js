/* 종이섬 조정값 한곳. 시간은 ms, 길이는 화면 px. 색·그림 치수·움직임 시간은 css/tokens.css에 있다. */
(function () {
  'use strict';
  var PI = window.PI = {};

  PI.config = {
    /* 손가락 */
    dragLift: 60,        // 끄는 것을 손가락 위로 띄우는 거리(디자인규격 2절)
    dragStart: 10,       // 이만큼 움직이면 "누르기"가 아니라 "끌기"
    hysteresis: 6,       // 놓일 칸이 떨림으로 바뀌지 않게 하는 최소 움직임
    buttonSlop: 24,      // 단추에서 손가락이 이만큼 벗어나도 누른 것으로 본다
    boardSlop: .4,       // 판 밖으로 이만큼(칸)까지는 가장자리 칸으로 본다
    dollHit: 48,         // 인형 누름 반지름(지름 96)
    dollHitTight: 32,    // 인형 둘레에 조각이 있을 때의 반지름
    eraseHit: 24,        // 선 지우기 반지름
    undoMax: 80,
    twoFinger: false,    // 두 손가락 돌리기 시험(부모 줄에서 켠다). 꺼져 있으면 귀퉁이 손잡이

    /* 시작 */
    settingsWait: 2000,  // 섬을 찾은 뒤에도 설정이 안 오면 이만큼만 더 기다린다
    resumeWait: 5000,    // 저장된 섬을 이만큼 기다리고, 안 오면 빈 섬으로 시작

    /* 비(교육설계 가-2, 가-3) */
    chooseAfter: 3000,   // 예상 카드가 뜨고 안 고르면 rain_predict_choose
    keptHold: 600,       // 쪽지가 붙은 뒤 비가 오기까지(음성이 없을 때)
    wetAt: 800,          // 비가 시작되고 인형이 젖기까지
    whyAfter: 2000,      // 결과 문장 뒤 rain_result_why
    sunAfter: 1200,      // 결과 말이 끝난 뒤 해가 나기까지
    resultMin: 2500,     // 결과를 보여 주는 최소 시간
    whyEvery: 3,         // 1·4·7번째 비
    fullVoiceRains: 2,   // 예상 질문·시작 음성을 내는 비 횟수
    dropPeriod: 750,     // 빗방울 하나가 떨어지는 시간
    dropPeriodSlow: 2200,

    /* 쉴 때 권유(교육설계 가-6) */
    restDrag: 8000, restDoll: 6000, restCloud: 6000,
    restChange: 8000, restAgain: 8000, restLook: 20000,
    againMax: 2, missForTap: 2, piecesForDoll: 2,

    /* 이야기(12번 문서 6절) */
    shipShow: 4000,      // 첫 터치 전, 배 미는 시범까지
    shipWave: 4000,      // 배 위의 인형이 손 흔드는 사이
    shipAuto: 6000,      // 멈춘 배가 저절로 섬에 닿기까지
    shoreNear: 120,      // 배가 이만큼(px) 가까워지면 닿은 것
    unload: 2600,        // 종이가 서랍으로 들어가는 시간
    landWait: 6000,      // 인형 내리기: 시범까지, 그리고 스스로 내리기까지
    landMax: 30000,      // 다른 곳만 계속 만져도 이만큼 지나면 인형이 스스로 내린다
    openPieces: 3, openAfter: 90000, openRest: 1000, openHand: 6000,   // 1회에 구름이 오는 때
    dealAfter: 8000, dealRest: 3000, dealLong: 180000,                 // 카드가 펼쳐지는 때
    cardStay: 4000,      // 고른 뒤 말이 끝나고 접히기까지
    predictHand: 8000,   // 1회: 예상 카드를 안 고르면 말 대신 손가락
    waveMs: 1500, windowWait: 600,
    againAfter: 2500, againLong: 5 * 60000, againRest: 10000,          // "또 하기와 달"
    moonAfter: 15 * 60000,  // 화면을 켜 둔 지 이만큼 지나면 배 위에 달
    playedEnough: 8 * 60000,

    /* 3~6회(14번 문서) */
    openWait: 1000,      // 여는 장면: 손을 뗀 뒤 이만큼 지나 시작
    snailWalk: 2500, sunRise: 1600, sunHint: 6000,
    sunGrow: 800, sunAway: 500, sunHit: 60,
    coverHand: 8000,     // 그림자 예상을 안 고르면 손가락
    coverMax: 60000, coverRest: 3000, coverSolo: 3000,   // 덮인 채 이만큼 지나고 손을 뗐으면 구름이 저절로 비킨다 / 인형이 없을 때
    glassShow: 4000, glassFly: 700,
    snailHigh: .35, snailWide: .42,                      // 칸 기준
    stampSize: .42, stampGap: .5,
    nightNear: 5000, nightZoom: 1400, nightLook: 2600, nightLoad: 2000, nightKeep: 10000,

    /* 살아나는 섬(15번 문서) */
    lookAfter: 300,      // 바뀌고 손을 뗀 뒤 섬이 대답하기까지
    bigMax: 2500, bigWait: 2,            // 큰 반응은 한 번에 하나, 이만큼 안에. 기다리는 것은 둘까지
    walkStep: 350, xyloStep: 250,
    rainbowStay: 8000, puddles: 3, puddleStay: 60000, puddleRing: .3,
    flowersMax: 14, napAfter: 6000,
    giftAfter: 1000, didAfter: 2500,     // 손 흔들기 → 선물 / 했으면 오는 카드: 손을 뗀 뒤
    friendHit: 48, friendMin: 6000, friendMax: 12000, friendSize: .5,
    sfxVolume: .16,

    /* 음성 */
    voiceLang: 'ko-KR', voiceRate: .95, voicePitch: 1.1,
    voiceFiles: {},      // 녹음이 생기면 { intro_hello: 'voice/ko/intro_hello.mp3', … }. 없는 키는 기기 음성으로
    /* 한 번(또는 fullVoiceRains번) 들으면 다음에 켰을 때도 되풀이하지 않는 안내. 귀 단추로는 언제나 다시 듣는다 */
    heardOnce: ['piece_drag_show', 'piece_tap_show', 'view_show', 'draw_show', 'undo_show', 'rain_cloud_invite', 'rain_predict_ask', 'rain_predict_choose', 'rain_predict_kept', 'rain_start', 'rain_stop', 'rain_predict_snail', 'sun_move_show', 'shadow_predict_ask', 'stamp_show', 'wow_light', 'wow_walk', 'wow_music', 'wow_rainbow', 'wow_flower', 'friend_ask'],
    voiceGap: 350,       // 이어지는 두 문장 사이
    silentHold: 700,     // 소리가 없을 때 말 한마디 대신 쉬는 시간
    rainVolume: .05,

    /* 그림 */
    maxDpr: 2.5,
    coverAlpha: .5,      // 인형 바로 위를 덮은 조각(지붕·상자·바닥판)의 면 비침. 테두리는 또렷하게 둔다
    peekHold: 1600,      // 가려진 뒤칸에 놓은 뒤 앞 조각을 이만큼 더 옅게 둔다(어디 놓였는지 보이게)
    dollTall: .92,       // 인형 키 = 층 높이의 .92. 1을 넘으면 머리가 위층 조각과 겹쳐 덮인 것처럼 보인다
    dollWide: 1.12,      // 인형을 옆으로 이만큼 넓게
    backAlpha: .35,      // 앞·옆 보기에서 인형보다 뒤 줄에 선 조각의 옅기
    spriteMax: 240,
    inkUnit: 150,        // 그림 좌표: 한 칸 폭 = 150 (저장 설계: 0~1 좌표를 쓰지 않는다)
    inkWidth: 8,
    handHold: 2600       // 손가락이 한 곳을 가리키는 시간
  };

  /* ---------- 디자인 토큰 읽기 ---------- */
  var cache = {}, css = null;
  function read(n) {
    if (!(n in cache)) {
      css = css || getComputedStyle(document.documentElement);
      cache[n] = css.getPropertyValue('--' + n).trim();
    }
    return cache[n];
  }
  PI.css = read;                                            // 색 등 문자열
  PI.num = function (n) { return parseFloat(read(n)); };    // 비율·길이
  PI.ms = function (n) {                                    // 시간
    var v = read(n), k = parseFloat(v) || 0;
    return /ms$/.test(v) ? k : /s$/.test(v) ? k * 1000 : k;
  };
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  PI.reduced = function () { return !!(mq && mq.matches); };
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { cache = {}; });
  /* '#rrggbb' 두 색을 섞는다 */
  PI.mix = function (a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    var p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), o = 'rgb(';
    [16, 8, 0].forEach(function (s, i) {
      var u = p >> s & 255, v = q >> s & 255;
      o += Math.round(u + (v - u) * t) + (i < 2 ? ',' : ')');
    });
    return o;
  };

  /* ---------- 아주 작은 이벤트 ---------- */
  var ears = {};
  PI.on = function (name, fn) { (ears[name] = ears[name] || []).push(fn); };
  PI.emit = function (name, arg) { (ears[name] || []).forEach(function (f) { f(arg); }); };

  /* ---------- 움직임 한 줄기 ----------
     할 일이 있을 때만 requestAnimationFrame을 돌린다. 가만히 있으면 아무것도 그리지 않는다. */
  var jobs = new Set(), running = false, lastT = 0;
  var stat = PI.stat = { fps: 0, worst: 0, frames: 0, paintMs: 0 };
  var win = [];
  function frame(t) {
    var dt = lastT ? t - lastT : 16;
    if (lastT) {
      win.push(dt);
      var sum = 0;
      for (var i = win.length - 1; i >= 0; i--) { sum += win[i]; if (sum > 1000) { win.splice(0, i); break; } }
      if (win.length > 5) { stat.fps = Math.round(win.length * 1000 / sum); stat.worst = Math.round(Math.max.apply(null, win)); }
    }
    lastT = t; stat.frames++;
    jobs.forEach(function (fn) { if (fn(t, Math.min(dt, 60)) === false) jobs.delete(fn); });
    PI.emit('frame');
    if (jobs.size) requestAnimationFrame(frame);
    else { running = false; lastT = 0; win = []; }
  }
  PI.run = function (fn) {
    jobs.add(fn);
    if (!running) { running = true; requestAnimationFrame(frame); }
    return function () { jobs.delete(fn); };
  };
  PI.kick = function () { PI.run(function () { return false; }); };   // 한 장만 그리기
  /** 0→1로 가는 값을 준다. ms가 0이면 바로 1. 돌려주는 함수를 부르면 멈춘다. */
  PI.tween = function (ms, step, done) {
    if (!(ms > 0)) { step(1); PI.kick(); if (done) done(); return function () {}; }
    var t0 = 0;
    return PI.run(function (t) {
      t0 = t0 || t;
      var k = Math.min(1, (t - t0) / ms);
      step(1 - Math.pow(1 - k, 3), k);
      if (k < 1) return true;
      if (done) done();
      return false;
    });
  };
})();
