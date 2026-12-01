/* ==========================================================================
   SUNSET SLAPDOWN
   A hand-painted anime beach fighter. Vanilla canvas, no dependencies.
   ========================================================================== */
(() => {
  'use strict';

  // ── tiny helpers ─────────────────────────────────────────────────────────
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeIn = t => t * t * t;
  const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];
  const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
  const $ = sel => document.querySelector(sel);
  const sign = v => v < 0 ? -1 : 1;

  // ── cast ─────────────────────────────────────────────────────────────────
  const CAST = {
    hana: {
      name: 'HANA',
      title: 'BLAZING CORAL',
      skin: '#ecae91', skinLt: '#ffd2b5', skinSh: '#c47b73', skinDeep: '#94555d',
      hair: '#f06a63', hairLt: '#ffb07f', hairSh: '#a92f58', hairDeep: '#681d49',
      eye: '#2fd4c2', eyeDeep: '#08757d', eyeLt: '#c3fff3',
      suit: '#ff4f73', suitLt: '#ff8a8c', suitSh: '#a81f50',
      trim: '#ffd36a', trimSh: '#c98b32',
      aura: '#ff6b7d', auraAlt: '#ffd36a',
      lip: '#e24f6b', iris: 'coral'
    },
    mika: {
      name: 'MIKA',
      title: 'MIDNIGHT TIDE',
      skin: '#d49374', skinLt: '#f0c09e', skinSh: '#a46353', skinDeep: '#6e3d4a',
      hair: '#21152f', hairLt: '#6b4a8f', hairSh: '#100a20', hairDeep: '#070512',
      eye: '#6beadb', eyeDeep: '#146b78', eyeLt: '#d5fff9',
      suit: '#121a2a', suitLt: '#2b3a54', suitSh: '#070b14',
      trim: '#4be3d0', trimSh: '#1d8e8e',
      aura: '#4fe5d8', auraAlt: '#b45cff',
      lip: '#a84769', iris: 'midnight'
    }
  };

  // ── canvas / layout ─────────────────────────────────────────────────────
  const canvas = $('#game');
  let ctx = canvas.getContext('2d', { alpha: false });
  const app = $('#app');
  let W = 0, H = 0, DPR = 1;
  let groundY = 0, charH = 320, portraitScale = 1;
  let touchMode = false;
  let horizonY = 0;

  const ui = {
    hud: $('#hud'), title: $('#titleScreen'), startBtn: $('#startBtn'),
    healthP: $('#healthP'), healthE: $('#healthE'), ghostP: $('#ghostP'), ghostE: $('#ghostE'),
    meterP: $('#meterP'), meterE: $('#meterE'), specialP: $('#specialP'), specialE: $('#specialE'),
    timer: $('#timer'), roundLabel: $('#roundLabel'),
    pipP1: $('#pipP1'), pipP2: $('#pipP2'), pipE1: $('#pipE1'), pipE2: $('#pipE2'),
    comboP: $('#comboP'), comboE: $('#comboE'), callout: $('#callout'),
    roundBanner: $('#roundBanner'), pause: $('#pauseScreen'), end: $('#endScreen'),
    endTitle: $('#endTitle'), endKicker: $('#endKicker'), endCopy: $('#endCopy'),
    statRounds: $('#statRounds'), statCombo: $('#statCombo'), statHits: $('#statHits'),
    flash: $('#flash'), loading: $('#loading'), touch: $('#touch'), statusHint: $('#statusHint')
  };

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const portrait = W / H < .86;
    touchMode = W < 760 || matchMedia('(pointer: coarse)').matches;
    app.classList.toggle('touch-mode', touchMode);
    charH = portrait
      ? Math.min(H * .30, W * .64)
      : Math.min(H * .42, W * .30);
    groundY = H * (portrait ? .715 : .785);
    horizonY = groundY - Math.max(80, H * .105);
    portraitScale = portrait ? .94 : 1;
    layoutFighters(true);
    rebuildBackground();
    drawPortraits();
  }

  function layoutFighters(initial = false) {
    if (!player || !enemy) return;
    const left = W * (touchMode ? .075 : .065);
    const right = W * (touchMode ? .925 : .935);
    if (initial) {
      player.x = W * .325;
      enemy.x = W * .675;
    }
    player.x = clamp(player.x, left, right);
    enemy.x = clamp(enemy.x, left, right);
  }

  // ── audio ────────────────────────────────────────────────────────────────
  const Sound = {
    ctx: null, master: null, muted: false, noise: null,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = .55;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 1.2;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = buf;
        this.ocean();
      } catch { /* audio is a bonus, never a blocker */ }
    },
    on() { return this.ctx && !this.muted; },
    toggle() {
      this.init();
      this.muted = !this.muted;
      if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : .55, this.ctx.currentTime, .02);
      return this.muted;
    },
    env(gain, t0, attack, hold, release, peak = 1) {
      if (!this.ctx) return;
      gain.gain.setValueAtTime(.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
      gain.gain.setValueAtTime(peak, t0 + attack + hold);
      gain.gain.exponentialRampToValueAtTime(.0001, t0 + attack + hold + release);
    },
    noiseBurst(dur, freq, q, vol, type = 'bandpass') {
      if (!this.on()) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const f = this.ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = this.ctx.createGain();
      this.env(g, t, .004, Math.max(.001, dur * .22), dur, vol);
      src.connect(f).connect(g).connect(this.master);
      src.start(t); src.stop(t + dur + .05);
    },
    tone(freq, dur, vol, type = 'sine', slide = 0, delay = 0) {
      if (!this.on()) return;
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      this.env(g, t, .005, dur * .25, dur, vol);
      o.connect(g).connect(this.master);
      o.start(t); o.stop(t + dur + .08);
    },
    slap(power = 1) {
      this.noiseBurst(.10 + power * .05, 1700 - power * 240, .8, .45 + power * .12);
      this.noiseBurst(.18, 340, .9, .3 + power * .08, 'lowpass');
      this.tone(155 - power * 20, .16, .22 + power * .05, 'triangle', -70);
    },
    whoosh(power = 1) {
      this.noiseBurst(.11 + power * .05, 700 + power * 160, 1.4, .11 + power * .03);
    },
    jump() { this.tone(280, .17, .09, 'sine', 210); this.noiseBurst(.09, 900, 1.5, .04); },
    guard() {
      this.noiseBurst(.08, 2500, 2.2, .14);
      this.tone(980, .12, .08, 'square', -380);
    },
    ko() {
      this.tone(84, .9, .28, 'sawtooth', -34);
      this.noiseBurst(.5, 220, .8, .3, 'lowpass');
      this.tone(620, .45, .13, 'triangle', -300, .06);
    },
    bell() {
      this.tone(880, .65, .13, 'sine', 6);
      this.tone(1320, .55, .09, 'sine', 4, .02);
      this.tone(1760, .42, .05, 'sine', 2, .04);
    },
    hear() {
      [660, 880, 1100, 1320].forEach((n, i) => this.tone(n, .28, .07, 'triangle', 12, i * .055));
    },
    ui() { this.tone(600, .08, .07, 'triangle', 150); },
    ocean() {
      if (!this.ctx || !this.master) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = .35;
      const g = this.ctx.createGain(); g.gain.value = .026;
      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      lfo.frequency.value = .13; lfoG.gain.value = .013;
      lfo.connect(lfoG).connect(g.gain);
      src.connect(lp).connect(g).connect(this.master);
      src.start(); lfo.start();
    }
  };

  // ── game state ───────────────────────────────────────────────────────────
  const ATTACKS = {
    light:  { startup: .085, active: .085, recovery: .15, dmg: 7,  reach: .78, push: 130, hitstop: .042, meter: 10, label: 'SMACK!' },
    heavy:  { startup: .19,  active: .11,  recovery: .26, dmg: 13, reach: .92, push: 270, hitstop: .075, meter: 16, label: 'WHAM!' },
    special:{ startup: .34,  active: .16,  recovery: .34, dmg: 26, reach: 1.02, push: 380, hitstop: .13,  meter: 0,  label: 'HEARTBREAK!' }
  };

  const PERF = window.__SLAPDOWN_PERF__ = { pauseRender: /norender/.test(location.search), staticScene: false, skipFigures: false, skipAmbient: false, skipEffects: false, skipBloom: false, skipGlints: false, skipClouds: false, time: false, timings: null, skipBg: false, skipEdge: false };

  const game = {
    mode: 'title', phase: 'idle', time: 0, realTime: 0, dt: 0,
    round: 1, winsP: 0, winsE: 0, timer: 60, intro: 0,
    hitstop: 0, slow: 0, shake: 0, shakeT: 0,
    roundEnd: 0, matchEnd: 0, roundBannerT: 0,
    pausedFrom: 'fight', bestComboP: 0, hitsP: 0, specialCam: 0,
    flashT: 0, calloutT: 0, demo: true, seenStart: false
  };

  let player, enemy, titleP, titleE;
  let particles = [], texts = [], rings = [], afterImages = [];
  let ambient = [];
  let bgCanvas = null;
  let bgSeed = Math.random() * 999;
  let last = performance.now();

  function makeFighter(id, isPlayer) {
    return {
      id, char: CAST[id], isPlayer,
      x: 0, y: 0, vx: 0, vy: 0, facing: isPlayer ? 1 : -1,
      hp: 100, hpGhost: 100, meter: 0,
      state: 'idle', stateT: 0, animT: rand(0, 10), walkPhase: rand(0, TAU),
      grounded: true, blocking: false, blockPulse: 0,
      attack: null, hitT: 0, koT: 0, winT: 0, flash: 0,
      combo: 0, comboT: 0, bestCombo: 0, hits: 0,
      aiTimer: .4, aiMove: 0, aiBlock: 0, guardCd: 0,
      dustT: 0, trail: [], titlePhase: rand(0, TAU)
    };
  }

  function resetFighter(f, x, facing) {
    f.x = x; f.y = 0; f.vx = 0; f.vy = 0; f.facing = facing;
    f.hp = 100; f.hpGhost = 100; f.meter = 0;
    f.state = 'idle'; f.stateT = 0; f.animT = 0;
    f.grounded = true; f.blocking = false;
    f.attack = null; f.hitT = 0; f.koT = 0; f.winT = 0; f.flash = 0;
    f.combo = 0; f.comboT = 0; f.bestCombo = 0; f.hits = 0;
    f.aiTimer = .5; f.aiMove = 0; f.aiBlock = 0;
    f.trail = [];
  }

  player = makeFighter('hana', true);
  enemy = makeFighter('mika', false);
  titleP = makeFighter('hana', true);
  titleE = makeFighter('mika', false);

  function startMatch() {
    Sound.init();
    Sound.ui();
    game.seenStart = true;
    game.mode = 'fight';
    game.phase = 'intro';
    game.round = 1;
    game.winsP = 0; game.winsE = 0;
    game.bestComboP = 0; game.hitsP = 0;
    game.matchEnd = 0;
    app.dataset.mode = 'fight';
    ui.title.classList.remove('active');
    ui.end.classList.remove('show');
    ui.pause.classList.remove('show');
    ui.hud.setAttribute('aria-hidden', 'false');
    ui.statusHint.textContent = 'J SLAP · K HEAVY · L SPECIAL';
    resetFighter(player, W * .325, 1);
    resetFighter(enemy, W * .675, -1);
    player.hpGhost = 100; enemy.hpGhost = 100;
    updateHud();
    beginRound(true);
    Sound.bell();
  }

  function beginRound(first = false) {
    const portrait = W / H < .86;
    resetFighter(player, W * .325, 1);
    resetFighter(enemy, W * .675, -1);
    game.phase = 'intro';
    game.intro = .98;
    game.timer = 60;
    game.roundEnd = 0;
    game.calloutT = 0;
    game.specialCam = 0;
    game.shake = 0;
    ui.roundBanner.querySelector('b').textContent = game.round;
    ui.roundBanner.querySelector('small').textContent = 'ROUND';
    ui.roundBanner.querySelector('em').textContent = 'FIGHT!';
    ui.roundBanner.classList.remove('show');
    void ui.roundBanner.offsetWidth;
    ui.roundBanner.classList.add('show');
    ui.roundLabel.textContent = `ROUND ${game.round}`;
    updatePips();
    updateHud();
    ui.comboP.classList.remove('show');
    ui.comboE.classList.remove('show');
    if (first) {
      setTimeout(() => {
        if (game.mode === 'fight') ui.statusHint.textContent = 'J SLAP · K HEAVY · L SPECIAL';
      }, 1200);
    }
    Sound.bell();
  }

  function showTitle() {
    game.mode = 'title';
    game.phase = 'idle';
    game.demo = true;
    app.dataset.mode = 'title';
    ui.title.classList.add('active');
    ui.hud.setAttribute('aria-hidden', 'true');
    ui.pause.classList.remove('show');
    ui.end.classList.remove('show');
    ui.roundBanner.classList.remove('show');
    ui.comboP.classList.remove('show');
    ui.comboE.classList.remove('show');
    ui.callout.classList.remove('show');
    titleP = makeFighter('hana', true);
    titleE = makeFighter('mika', false);
    titleP.x = W * .235; titleE.x = W * .765;
    titleP.facing = 1; titleE.facing = -1;
  }

  function togglePause(force) {
    if (game.mode === 'fight') {
      if (game.phase === 'ko' || game.phase === 'over') return;
      game.pausedFrom = 'fight';
      game.mode = 'paused';
      app.dataset.mode = 'paused';
      ui.pause.classList.add('show');
      Sound.ui();
    } else if (game.mode === 'paused' && force !== true) {
      game.mode = 'fight';
      app.dataset.mode = 'fight';
      ui.pause.classList.remove('show');
      Sound.ui();
    }
  }

  function finishMatch(playerWon) {
    game.mode = 'over';
    game.phase = 'over';
    app.dataset.mode = 'over';
    ui.end.classList.add('show');
    ui.endKicker.textContent = playerWon ? 'SHORELINE CHAMPION' : 'THE TIDE TURNED';
    ui.endTitle.textContent = playerWon ? 'VICTORY' : 'DEFEAT';
    ui.endCopy.textContent = playerWon
      ? 'The sunset belongs to you. Somewhere, a seagull applauds.'
      : 'Mika owns this beach tonight. Dust off the sand and run it back.';
    ui.statRounds.textContent = playerWon ? game.winsP : game.winsE;
    ui.statCombo.textContent = game.bestComboP;
    ui.statHits.textContent = game.hitsP;
  }

  // ── effects ──────────────────────────────────────────────────────────────
  function spawnParticle(o) {
    particles.push(Object.assign({
      x: 0, y: 0, vx: 0, vy: 0, life: .6, max: .6, size: 4, color: '#fff2cf',
      type: 'spark', grav: 700, rot: rand(0, TAU), vr: rand(-8, 8), drag: 1
    }, o));
  }

  function burst(x, y, color, power = 1, kind = 'light') {
    const n = Math.round(10 + power * 8);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(140, 520) * power;
      spawnParticle({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: rand(.22, .55), max: .55, size: rand(2, 6.5), color,
        type: Math.random() < .2 ? 'heart' : 'spark', grav: 520, drag: .9
      });
    }
    for (let i = 0; i < 4; i++) {
      spawnParticle({
        x, y, vx: rand(-50, 50), vy: rand(-180, -20),
        life: rand(.35, .7), max: .7, size: rand(5, 12), color: '#ffeac2',
        type: 'star', grav: 260, drag: .94
      });
    }
    if (kind === 'special') {
      rings.push({ x, y, r: 16, max: 250, life: .6, t: .6, color: '#ffd46b', width: 7 });
      for (let i = 0; i < 25; i++) {
        spawnParticle({
          x, y, vx: rand(-380, 380), vy: rand(-500, 80),
          life: rand(.5, 1.1), max: 1.1, size: rand(6, 15), color: pick(['#ff5b79', '#ffd36a', '#fff1cf', '#65f5df']),
          type: 'heart', grav: 280, drag: .96
        });
      }
    }
  }

  function addText(text, x, y, color = '#fff4d7', size = 46, style = 'impact') {
    texts.push({ text, x, y, color, size, life: .9, max: .9, vy: -48, rot: rand(-.06, .06), style });
  }

  function dust(x, y, n = 5, dir = 0) {
    for (let i = 0; i < n; i++) {
      spawnParticle({
        x: x + rand(-14, 14), y: y + rand(-4, 3),
        vx: rand(-55, 55) + dir * 30, vy: rand(-90, -20),
        life: rand(.36, .8), max: .8, size: rand(8, 20),
        color: pick(['#e6b08e', '#c67f76', '#f2c9a4']),
        type: 'dust', grav: 300, drag: 1
      });
    }
  }

  function flashScreen(alpha = .4) {
    ui.flash.style.opacity = alpha;
    ui.flash.classList.remove('fire');
    void ui.flash.offsetWidth;
    ui.flash.classList.add('fire');
  }

  function showCallout(text, tone = 'gold') {
    const b = ui.callout.querySelector('b');
    b.textContent = text;
    b.style.color = tone === 'aqua' ? '#d2fff8' : tone === 'red' ? '#ffd7dd' : '#fff7dc';
    ui.callout.classList.remove('show');
    void ui.callout.offsetWidth;
    ui.callout.classList.add('show');
    game.calloutT = .8;
  }

  // ── input ────────────────────────────────────────────────────────────────
  const held = { left: false, right: false, block: false };
  const keyMap = {
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyS: 'block', ArrowDown: 'block'
  };

  function canAct(f) {
    return f && f.state !== 'attack' && f.state !== 'hit' && f.state !== 'ko' && game.phase === 'fight' && game.intro <= 0;
  }

  function tryJump(f) {
    if (!canAct(f) || !f.grounded || f.blocking) return;
    f.vy = Math.max(charH * 2.28, 580);
    f.grounded = false;
    dust(f.x, groundY, 5);
    if (f === player) Sound.jump();
  }

  function tryAttack(f, type) {
    if (!canAct(f)) return false;
    if (type === 'special' && f.meter < 100) {
      if (f === player) {
        game.shake = Math.max(game.shake, 4);
        addText('NEED HEAT', f.x, groundY - charH * .62, '#ffd7a2', 19, 'small');
        Sound.tone(160, .12, .08, 'square', -30);
      }
      return false;
    }
    const spec = ATTACKS[type];
    f.state = 'attack';
    f.stateT = 0;
    f.attack = {
      type, t: 0,
      total: spec.startup + spec.active + spec.recovery,
      startup: spec.startup, active: spec.active, recovery: spec.recovery,
      dmg: spec.dmg, reach: charH * spec.reach, push: spec.push,
      hitstop: spec.hitstop, hasHit: false, spec
    };
    f.blocking = false;
    f.vx = f.facing * (type === 'heavy' ? charH * .35 : type === 'special' ? charH * .55 : charH * .22);
    if (type === 'special') {
      f.meter = 0;
      game.slow = .16;
      game.flashT = .12;
      flashScreen(.32);
      Sound.hear();
      addText('HEARTBREAK', f.x, groundY - charH * .78, '#ffe6a0', 32, 'impact');
    } else {
      Sound.whoosh(type === 'heavy' ? 1.4 : .8);
    }
    return true;
  }

  function performPlayer(action) {
    if (game.mode !== 'fight') return;
    if (action === 'jump') tryJump(player);
    else tryAttack(player, action);
    if (action === 'special' && player.meter >= 100) ui.statusHint.textContent = 'HEARTBREAK SLAP UNLEASHED';
  }

  window.addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      if (game.mode === 'title') { startMatch(); return; }
      if (game.mode === 'over') { startMatch(); return; }
      if (game.mode === 'fight') { performPlayer('light'); return; }
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (game.mode === 'fight' || game.mode === 'paused') togglePause();
      return;
    }
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (game.mode !== 'fight') return;
    const map = keyMap[e.code];
    if (map) { held[map] = true; return; }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') performPlayer('jump');
    else if (e.code === 'KeyJ') performPlayer('light');
    else if (e.code === 'KeyK') performPlayer('heavy');
    else if (e.code === 'KeyL') performPlayer('special');
  });

  window.addEventListener('keyup', e => {
    const map = keyMap[e.code];
    if (map) held[map] = false;
  });
  window.addEventListener('blur', () => { held.left = held.right = held.block = false; });

  ui.startBtn.addEventListener('click', startMatch);
  $('#pauseBtn').addEventListener('click', () => togglePause());
  $('#muteBtn').addEventListener('click', toggleMute);
  $('#resumeBtn').addEventListener('click', () => togglePause());
  $('#quitBtn').addEventListener('click', () => { Sound.ui(); showTitle(); });
  $('#againBtn').addEventListener('click', startMatch);
  $('#menuBtn').addEventListener('click', () => { Sound.ui(); showTitle(); });

  function toggleMute() {
    const muted = Sound.toggle();
    $('#muteBtn').classList.toggle('muted', muted);
    $('#muteBtn').style.opacity = muted ? .45 : 1;
    if (!muted) Sound.ui();
  }

  // touch
  document.querySelectorAll('[data-hold]').forEach(btn => {
    const key = btn.dataset.hold;
    const down = e => { e.preventDefault(); held[key] = true; btn.classList.add('down'); Sound.init(); };
    const up = e => { e.preventDefault(); held[key] = false; btn.classList.remove('down'); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  });
  document.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      Sound.init();
      if (game.mode === 'title') { startMatch(); return; }
      if (game.mode === 'over') { startMatch(); return; }
      performPlayer(btn.dataset.action);
      btn.classList.add('down');
      setTimeout(() => btn.classList.remove('down'), 110);
    });
  });

  // ── AI ───────────────────────────────────────────────────────────────────
  function updateAI(dt) {
    const f = enemy, o = player;
    if (game.phase !== 'fight' || game.intro > 0) { f.aiMove = 0; return; }
    if (!canAct(f)) { f.aiMove = 0; return; }
    f.aiTimer -= dt;
    f.guardCd -= dt;
    const dx = o.x - f.x;
    const dist = Math.abs(dx);
    const dir = sign(dx);
    const lightRange = charH * .80;
    const heavyRange = charH * .95;

    if (f.aiTimer <= 0) {
      f.aiTimer = rand(.15, .34);
      f.aiMove = 0;
      f.aiBlock = 0;

      const playerAttacking = o.state === 'attack' && o.attack;
      const danger = playerAttacking && dist < charH * 1.15;
      const lowHp = f.hp < 32;

      if (danger && Math.random() < (lowHp ? .62 : .42)) {
        f.aiBlock = rand(.28, .6);
        f.aiMove = 0;
      } else if (f.meter >= 100 && dist < charH * 1.25 && Math.random() < .75) {
        tryAttack(f, 'special');
      } else if (dist < lightRange) {
        const r = Math.random();
        if (r < .44) tryAttack(f, 'light');
        else if (r < .68) tryAttack(f, 'heavy');
        else if (r < .82) { f.aiMove = -dir; }
        else { f.aiBlock = rand(.2, .45); }
      } else if (dist < heavyRange) {
        if (Math.random() < .55) tryAttack(f, 'heavy');
        else f.aiMove = dir;
      } else {
        f.aiMove = dir;
        if (dist > charH * 2.0 && Math.random() < .08) tryJump(f);
        if (dist > charH * 1.3 && Math.random() < .2 && f.grounded) {
          f.vx = dir * charH * 2.4;
          dust(f.x, groundY, 5, -dir);
        }
      }
    }

    if (f.aiBlock > 0) {
      f.aiBlock -= dt;
      f.blocking = true;
      f.aiMove = 0;
    } else {
      f.blocking = false;
    }
    if (f.aiMove && !f.blocking) {
      f.x += f.aiMove * charH * .58 * dt;
    }
    if (dist > 4) f.facing = dir;
  }

  // ── update ───────────────────────────────────────────────────────────────
  function update(dt) {
    game.realTime += dt;
    game.time += dt;
    if (game.flashT > 0) game.flashT -= dt;

    updateAmbient(dt);
    updateParticles(dt);

    if (game.mode === 'title') {
      updateTitle(dt);
      return;
    }
    if (game.mode === 'paused') return;
    if (game.mode === 'over') {
      updateFighterVisual(player, dt * .4);
      updateFighterVisual(enemy, dt * .4);
      return;
    }

    if (game.shake > 0) {
      game.shake = Math.max(0, game.shake - dt * 32);
    }
    if (game.slow > 0) game.slow -= dt;

    if (game.phase === 'intro') {
      game.intro -= dt;
      if (game.intro <= 0) game.phase = 'fight';
      updateFighterVisual(player, dt);
      updateFighterVisual(enemy, dt);
      return;
    }

    if (game.hitstop > 0) {
      game.hitstop -= dt;
      updateFighterVisual(player, dt * .15);
      updateFighterVisual(enemy, dt * .15);
      return;
    }

    const scaled = game.slow > 0 ? dt * .22 : dt;

    if (game.phase === 'fight') {
      game.timer = Math.max(0, game.timer - dt);
      updatePlayer(scaled);
      updateAI(scaled);
      updatePhysics(scaled);
      updateCombat(scaled);
      updateComboTimers(dt);
      if (game.timer <= 0) timeOut();
    } else {
      updateKO(scaled);
    }

    updateFighterVisual(player, scaled);
    updateFighterVisual(enemy, scaled);
    updateFloatUI(dt);
  }

  function updateTitle(dt) {
    for (const f of [titleP, titleE]) {
      f.animT += dt;
      f.stateT += dt;
      const breathe = Math.sin(f.animT * 1.9 + f.titlePhase);
      f.y = Math.max(0, breathe * .2);
      f.vx = 0;
    }
    if (Math.random() < dt * 1.6) {
      spawnParticle({
        x: rand(0, W), y: rand(-40, H * .5), vx: rand(-8, 8), vy: rand(7, 20),
        life: rand(4, 8), max: 8, size: rand(2, 5), color: pick(['#ffb3a0', '#ffcf7c', '#fff0c6']),
        type: 'petal', grav: 0, drag: 1, rot: rand(0, TAU), vr: rand(-.8, .8)
      });
    }
  }

  function updatePlayer(dt) {
    const f = player;
    f.blocking = held.block && f.grounded && canAct(f);
    if (!canAct(f)) { f.blocking = false; return; }

    let dir = 0;
    if (held.left) dir -= 1;
    if (held.right) dir += 1;
    if (f.blocking) dir = 0;
    if (dir) {
      f.vx = dir * charH * .62;
      f.walkPhase += dt * 11;
      if (f.grounded && Math.random() < dt * 5) dust(f.x, groundY, 1, -dir);
    } else {
      f.vx = 0;
    }
    if (Math.abs(player.x - enemy.x) > 6) f.facing = sign(enemy.x - player.x);
    f.x += f.vx * dt;
    f.state = dir ? 'walk' : 'idle';
  }

  function updatePhysics(dt) {
    for (const f of [player, enemy]) {
      if (f === enemy) {
        if (Math.abs(player.x - enemy.x) > 6 && canAct(f)) f.facing = sign(player.x - enemy.x);
        if (!canAct(f)) f.blocking = false;
      }
      if (!canAct(f) && f.state === 'attack') {
        f.x += f.vx * dt;
        f.vx *= Math.exp(-4.2 * dt);
      }
      if (!f.grounded) {
        f.vy -= 2150 * dt;
        f.y += f.vy * dt;
        if (f.y <= 0) {
          f.y = 0;
          if (f.vy < -220) dust(f.x, groundY, 7, 0);
          f.vy = 0;
          f.grounded = true;
        }
      }
      if (f.state === 'attack' && f.attack) {
        f.attack.t += dt;
        if (f.attack.t >= f.attack.total) {
          f.state = 'idle'; f.attack = null;
        }
      }
      if (f.state === 'hit') {
        f.hitT -= dt;
        f.x += f.vx * dt;
        f.vx *= Math.exp(-5 * dt);
        if (f.hitT <= 0) {
          f.state = 'idle'; f.hitT = 0;
        }
      }
      if (f.state === 'ko') {
        f.koT += dt;
        f.x += f.vx * dt;
        f.vx *= Math.exp(-4 * dt);
      }
      if (f.state === 'win') { f.winT += dt; }
      f.flash = Math.max(0, f.flash - dt * 5);
      f.comboT = Math.max(0, f.comboT - dt);
      if (f.comboT <= 0 && f.combo > 0) f.combo = 0;
      f.meter = clamp(f.meter, 0, 100);
      f.blockPulse = Math.max(0, f.blockPulse - dt * 4);

      const minX = W * (touchMode ? .055 : .045);
      const maxX = W * (touchMode ? .945 : .955);
      f.x = clamp(f.x, minX, maxX);
    }

    // keep the fighters shoulder-to-shoulder, not inside one another
    if (player.state !== 'ko' && enemy.state !== 'ko') {
      const dx = enemy.x - player.x;
      const minSep = charH * .30;
      if (Math.abs(dx) < minSep) {
        const mid = (player.x + enemy.x) / 2;
        const s = sign(dx || player.facing);
        player.x = mid - s * minSep / 2;
        enemy.x = mid + s * minSep / 2;
        const minX = W * (touchMode ? .055 : .045);
        const maxX = W * (touchMode ? .945 : .955);
        if (player.x < minX) { player.x = minX; enemy.x = minX + minSep; }
        if (enemy.x > maxX) { enemy.x = maxX; player.x = maxX - minSep; }
      }
    }
  }

  function updateFighterVisual(f, dt) {
    f.animT += dt;
    f.stateT += dt;
    if (f.state === 'attack' || Math.abs(f.vx) > charH * 1.3) {
      f.dustT -= dt;
      if (f.grounded && f.dustT <= 0) {
        f.dustT = .06;
        spawnParticle({
          x: f.x - f.facing * charH * .1, y: groundY - rand(0, 4),
          vx: -f.facing * rand(20, 60), vy: rand(-55, -8),
          life: rand(.25, .55), max: .55, size: rand(6, 14),
          color: 'rgba(238,190,155,.6)', type: 'dust', grav: 150
        });
      }
    }
  }

  function updateCombat(dt) {
    checkAttack(player, enemy);
    checkAttack(enemy, player);
  }

  function checkAttack(attacker, defender) {
    const a = attacker.attack;
    if (!a || a.hasHit) return;
    const t = a.t;
    if (t < a.startup || t > a.startup + a.active) return;
    if (defender.state === 'ko') return;

    const dx = defender.x - attacker.x;
    const facingOk = sign(dx) === attacker.facing;
    const dist = Math.abs(dx);
    if (!facingOk || dist > a.reach + charH * .10) return;
    if (Math.abs(defender.y - attacker.y) > charH * .34) return;

    a.hasHit = true;
    landHit(attacker, defender, a);
  }

  function landHit(attacker, defender, a) {
    const dir = sign(defender.x - attacker.x) || attacker.facing;
    const bx = (attacker.x + defender.x) / 2 + dir * charH * .02;
    const by = groundY - defender.y - charH * rand(.55, .64);
    const blocked = defender.blocking && defender.grounded;
    const special = a.type === 'special';
    const heavy = a.type === 'heavy';
    const pal = attacker.char;

    attacker.meter = clamp(attacker.meter + (blocked ? 5 : a.spec.meter), 0, 100);
    defender.meter = clamp(defender.meter + (blocked ? 4 : 7), 0, 100);

    if (blocked) {
      defender.hp = clamp(defender.hp - Math.ceil(a.dmg * .18), 0, 100);
      defender.vx = dir * charH * .9;
      defender.blockPulse = 1;
      defender.flash = .35;
      game.hitstop = .035;
      game.shake = Math.max(game.shake, 4);
      Sound.guard();
      burst(bx, by, '#8ff7ea', .5, 'guard');
      addText('GUARD', bx, by - 20, '#b6fff6', 22, 'small');
      rings.push({ x: bx, y: by, r: 8, max: 62, life: .3, t: .3, color: '#8ff7ea', width: 3 });
      if (defender.hp <= 0) knockout(defender, attacker, dir);
      return;
    }

    defender.hp = clamp(defender.hp - a.dmg, 0, 100);
    defender.flash = .8;
    defender.state = 'hit';
    defender.hitT = heavy ? .38 : special ? .5 : .23;
    defender.vx = dir * a.push;
    defender.vy = special ? charH * .55 : heavy ? charH * .22 : 0;
    if (defender.vy > 0) defender.grounded = false;
    defender.y = Math.max(defender.y, 0);
    defender.attack = null;
    attacker.combo = attacker.comboT > 0 ? attacker.combo + 1 : 1;
    attacker.comboT = 1.0;
    attacker.bestCombo = Math.max(attacker.bestCombo, attacker.combo);
    if (attacker === player) {
      game.bestComboP = Math.max(game.bestComboP, player.bestCombo);
      player.hits++;
      game.hitsP = player.hits;
    }
    game.hitstop = a.hitstop;
    game.shake = Math.max(game.shake, special ? 22 : heavy ? 11 : 6);
    game.shakeT = .2;
    if (special) { game.slow = .22; game.flashT = .1; flashScreen(.45); }

    const color = special ? '#ffd76a' : heavy ? '#ffd09a' : '#fff2c8';
    burst(bx, by, color, special ? 2.2 : heavy ? 1.6 : 1, special ? 'special' : 'light');
    if (heavy || special) {
      rings.push({ x: bx, y: by, r: 10, max: special ? 190 : 100, life: .38, t: .38, color: special ? '#ffd36a' : '#fff0bd', width: special ? 6 : 3 });
    }
    addText(a.spec.label, bx, by - charH * .18, color, special ? 34 : heavy ? 28 : 21, special ? 'impact' : 'small');
    Sound.slap(special ? 1.8 : heavy ? 1.35 : .85);

    if (attacker.combo >= 3) {
      const comboEl = attacker === player ? ui.comboP : ui.comboE;
      comboEl.querySelector('b').textContent = attacker.combo;
      comboEl.classList.add('show');
      if (attacker.combo === 4) showCallout('SWEET!', attacker === player ? 'gold' : 'aqua');
      if (attacker.combo === 6) showCallout('SUN-KISSED!', 'gold');
    }
    if (special) showCallout('HEARTBREAK!', 'red');

    if (defender.hp <= 0) knockout(defender, attacker, dir);
  }

  function knockout(loser, winner, dir) {
    if (game.phase !== 'fight') return;
    loser.state = 'ko';
    loser.koT = 0;
    loser.vx = dir * charH * 1.5;
    loser.vy = charH * .5;
    loser.grounded = false;
    loser.attack = null;
    game.phase = 'ko';
    game.roundEnd = 2.7;
    game.slow = .45;
    game.shake = 26;
    flashScreen(.55);
    Sound.ko();
    showCallout('K.O.', 'red');
    dust(loser.x, groundY, 16, dir);
    burst(loser.x, groundY - charH * .55, '#ffb7a6', 2.4, 'special');
    winner.state = 'win';
    winner.winT = 0;
    winner.vx = 0;
    if (winner === player) game.winsP++; else game.winsE++;
    updatePips();
    setTimeout(() => { if (game.phase === 'ko') Sound.bell(); }, 420);
  }

  function timeOut() {
    if (game.phase !== 'fight') return;
    let winner = null;
    if (player.hp > enemy.hp) winner = player;
    else if (enemy.hp > player.hp) winner = enemy;
    game.phase = 'ko';
    game.roundEnd = 2.35;
    game.slow = .3;
    showCallout('TIME!', 'aqua');
    Sound.bell();
    if (winner) {
      winner.state = 'win';
      winner.winT = 0;
      const loser = winner === player ? enemy : player;
      loser.state = 'ko';
      loser.koT = 0;
      if (winner === player) game.winsP++; else game.winsE++;
      updatePips();
    }
  }

  function updateKO(dt) {
    game.roundEnd -= dt;
    for (const f of [player, enemy]) {
      if (!f.grounded) {
        f.vy -= 2150 * dt;
        f.y += f.vy * dt;
        if (f.y <= 0) {
          f.y = 0;
          if (f.vy < -180) { dust(f.x, groundY, 8); game.shake = Math.max(game.shake, 7); }
          f.vy = 0; f.grounded = true;
        }
      }
      if (f.state === 'ko') {
        f.koT += dt;
        f.x += f.vx * dt;
        f.vx *= Math.exp(-3 * dt);
        f.x = clamp(f.x, W * .04, W * .96);
      }
    }
    if (game.roundEnd <= 0) {
      game.roundEnd = 999;
      if (game.winsP >= 2 || game.winsE >= 2) {
        finishMatch(game.winsP > game.winsE);
      } else {
        game.round++;
        beginRound();
      }
    }
  }

  function updateComboTimers(dt) {
    if (game.calloutT > 0) game.calloutT -= dt;
    if (player.combo <= 0) ui.comboP.classList.remove('show');
    if (enemy.combo <= 0) ui.comboE.classList.remove('show');
  }

  function updateFloatUI(dt) {
    if (game.flashT <= 0) ui.flash.style.opacity = 0;
  }

  // ── HUD ──────────────────────────────────────────────────────────────────
  function updateHud() {
    if (!player || !enemy) return;
    const p = clamp(player.hp, 0, 100), e = clamp(enemy.hp, 0, 100);
    ui.healthP.style.width = p + '%';
    ui.healthE.style.width = e + '%';
    ui.ghostP.style.width = p + '%';
    ui.ghostE.style.width = e + '%';
    ui.healthP.parentElement.classList.toggle('danger', p <= 25);
    ui.healthE.parentElement.classList.toggle('danger', e <= 25);
    ui.meterP.style.width = player.meter + '%';
    ui.meterE.style.width = enemy.meter + '%';
    ui.specialP.classList.toggle('on', player.meter >= 100);
    ui.specialE.classList.toggle('on', enemy.meter >= 100);
    const secs = Math.ceil(game.timer);
    ui.timer.textContent = String(secs).padStart(2, '0');
    ui.timer.classList.toggle('low', secs <= 10);
  }

  function updatePips() {
    ui.pipP1.classList.toggle('won', game.winsP >= 1);
    ui.pipP2.classList.toggle('won', game.winsP >= 2);
    ui.pipE1.classList.toggle('won', game.winsE >= 1);
    ui.pipE2.classList.toggle('won', game.winsE >= 2);
  }

  // ── particles / ambient ─────────────────────────────────────────────────
  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.grav || 0) * dt;
      p.vx *= Math.pow(p.drag || 1, dt * 60);
      p.rot += p.vr * dt;
      if (p.type === 'petal') p.x += Math.sin(game.time * 1.4 + p.rot) * 12 * dt;
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t -= dt;
      if (r.t <= 0) { rings.splice(i, 1); continue; }
      r.r = lerp(r.r, r.max, dt * 8);
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= Math.exp(-2 * dt);
      if (t.life <= 0) texts.splice(i, 1);
    }
  }

  function updateAmbient(dt) {
    for (let i = ambient.length - 1; i >= 0; i--) {
      const p = ambient[i];
      p.life -= dt * p.speed;
      p.x += Math.sin(game.time * .3 + p.seed) * dt * 7;
      p.y += p.vy * dt;
      if (p.life <= 0) {
        p.x = rand(0, W); p.y = rand(H * .42, H * .78); p.life = p.max;
      }
    }
  }

  function seedAmbient() {
    ambient = [];
    const count = Math.round(clamp(W * H / 32000, 20, 60));
    for (let i = 0; i < count; i++) {
      ambient.push({
        x: rand(0, W), y: rand(H * .35, H * .85), seed: rand(0, TAU),
        life: rand(0, 8), max: rand(5, 11), speed: rand(.15, .55),
        vy: rand(-7, -2), size: rand(1, 3.4),
        color: pick(['#ffd28d', '#ffb4a0', '#fff0c8', '#ff8d77']),
        type: Math.random() < .3 ? 'petal' : 'dot'
      });
    }
  }

  // ── background painting ──────────────────────────────────────────────────
  let waterGlints = [], skyStars = [], cloudWisps = [];

  function rebuildBackground() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = Math.round(W * DPR);
    bgCanvas.height = Math.round(H * DPR);
    const c = bgCanvas.getContext('2d');
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    paintBackground(c);
    seedAmbient();

    waterGlints = [];
    for (let i = 0; i < 90; i++) {
      waterGlints.push({
        x: W * .5 + (Math.random() - .5) * W * .82,
        y: horizonY + Math.pow(Math.random(), 1.35) * (groundY - horizonY) * .96,
        w: rand(4, 26), a: rand(.08, .6), sp: rand(.4, 1.4), ph: rand(0, TAU)
      });
    }
    skyStars = [];
    for (let i = 0; i < 55; i++) {
      skyStars.push({ x: rand(0, W), y: rand(0, H * .34), r: rand(.4, 1.5), a: rand(.1, .55), ph: rand(0, TAU) });
    }
    cloudWisps = [];
    for (let i = 0; i < 7; i++) {
      cloudWisps.push({ x: rand(-W * .1, W * 1.1), y: rand(H * .08, H * .5), w: rand(W * .12, W * .36), h: rand(5, 22), sp: rand(1.5, 5), a: rand(.03, .09) });
    }
  }

  function paintBackground(c) {
    const sunX = W * .525;
    const sunY = horizonY - H * .038;
    const sunR = Math.max(48, Math.min(W, H) * .085);

    // sky base
    let sky = c.createLinearGradient(0, 0, 0, horizonY + 20);
    sky.addColorStop(0, '#12082d');
    sky.addColorStop(.16, '#241044');
    sky.addColorStop(.36, '#55215b');
    sky.addColorStop(.53, '#9c3b64');
    sky.addColorStop(.68, '#d95b65');
    sky.addColorStop(.82, '#f98962');
    sky.addColorStop(.94, '#ffc274');
    sky.addColorStop(1, '#ffe0a0');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, horizonY + 3);

    // high atmosphere
    const atm = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.max(W, H) * .9);
    atm.addColorStop(0, 'rgba(255,225,164,.42)');
    atm.addColorStop(.25, 'rgba(255,151,113,.18)');
    atm.addColorStop(.55, 'rgba(150,48,103,.08)');
    atm.addColorStop(1, 'rgba(40,11,62,0)');
    c.fillStyle = atm;
    c.fillRect(0, 0, W, horizonY + 4);

    // stars
    c.save();
    for (let i = 0; i < 52; i++) {
      const x = ((i * 173.7 + 23) % W);
      const y = ((i * 61.3 + 14) % (H * .32));
      const a = .12 + ((i * 37) % 40) / 150;
      c.globalAlpha = a;
      c.fillStyle = '#ffe9c9';
      c.beginPath(); c.arc(x, y, (i % 3) * .35 + .5, 0, TAU); c.fill();
    }
    c.restore();

    // cloud bands — painted, asymmetric
    drawCloudBand(c, W * .12, H * .145, W * .42, H * .035, 'rgba(97,48,105,.38)', 'rgba(255,145,132,.15)', 1);
    drawCloudBand(c, W * .73, H * .235, W * .35, H * .028, 'rgba(117,45,92,.32)', 'rgba(255,167,128,.2)', -1);
    drawCloudBand(c, W * .31, H * .31, W * .5, H * .024, 'rgba(151,57,94,.3)', 'rgba(255,172,128,.24)', 1);
    drawCloudBand(c, W * .84, H * .395, W * .38, H * .04, 'rgba(178,67,90,.34)', 'rgba(255,183,124,.3)', -1);
    drawCloudBand(c, W * .16, H * .45, W * .35, H * .032, 'rgba(200,79,93,.28)', 'rgba(255,198,133,.34)', 1);
    drawCloudBand(c, W * .58, H * .535, W * .6, H * .022, 'rgba(227,102,93,.22)', 'rgba(255,211,146,.4)', -1);

    // sun halo
    c.save();
    c.globalCompositeOperation = 'screen';
    let halo = c.createRadialGradient(sunX, sunY, sunR * .2, sunX, sunY, sunR * 4.6);
    halo.addColorStop(0, 'rgba(255,245,200,.8)');
    halo.addColorStop(.1, 'rgba(255,211,130,.42)');
    halo.addColorStop(.3, 'rgba(255,152,105,.18)');
    halo.addColorStop(.65, 'rgba(255,102,109,.06)');
    halo.addColorStop(1, 'rgba(255,90,120,0)');
    c.fillStyle = halo;
    c.beginPath(); c.arc(sunX, sunY, sunR * 4.6, 0, TAU); c.fill();

    // rays
    c.translate(sunX, sunY);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + .12;
      c.save();
      c.rotate(a);
      const ray = c.createLinearGradient(0, 0, 0, -H * .6);
      ray.addColorStop(0, 'rgba(255,217,151,.11)');
      ray.addColorStop(.6, 'rgba(255,179,121,.025)');
      ray.addColorStop(1, 'rgba(255,150,120,0)');
      c.fillStyle = ray;
      c.beginPath();
      c.moveTo(-4, 0); c.lineTo(4, 0);
      c.lineTo(H * .13, -H * .62); c.lineTo(-H * .1, -H * .62);
      c.closePath(); c.fill();
      c.restore();
    }
    c.restore();

    // sun disc
    c.save();
    c.globalCompositeOperation = 'screen';
    const disc = c.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    disc.addColorStop(0, '#fffbe2');
    disc.addColorStop(.45, '#ffe7a2');
    disc.addColorStop(.78, '#ffb665');
    disc.addColorStop(1, '#ff836d');
    c.fillStyle = disc;
    c.shadowColor = 'rgba(255,201,119,.9)';
    c.shadowBlur = 28;
    c.beginPath(); c.arc(sunX, sunY, sunR, 0, TAU); c.fill();
    c.restore();

    // a few bright cloud streaks crossing the sun
    c.save();
    c.globalCompositeOperation = 'screen';
    c.fillStyle = 'rgba(255,232,178,.32)';
    roundedCloud(c, sunX - sunR * .4, sunY - sunR * .25, sunR * 2.4, sunR * .18);
    c.fillStyle = 'rgba(255,184,126,.3)';
    roundedCloud(c, sunX - sunR * 1.15, sunY + sunR * .25, sunR * 2.7, sunR * .1);
    c.restore();

    // distant headlands
    c.save();
    c.fillStyle = 'rgba(55,27,75,.7)';
    c.beginPath();
    c.moveTo(0, horizonY);
    c.bezierCurveTo(W * .04, horizonY - H * .045, W * .11, horizonY - H * .028, W * .17, horizonY + 2);
    c.lineTo(0, horizonY + 4); c.closePath(); c.fill();
    c.fillStyle = 'rgba(44,20,63,.8)';
    c.beginPath();
    c.moveTo(W * .74, horizonY + 2);
    c.bezierCurveTo(W * .8, horizonY - H * .065, W * .9, horizonY - H * .018, W, horizonY - H * .045);
    c.lineTo(W, horizonY + 4); c.closePath(); c.fill();
    c.restore();

    // second island headland right, with tiny palms
    c.save();
    c.fillStyle = 'rgba(34,16,52,.86)';
    c.beginPath();
    c.moveTo(W * .865, horizonY + 4);
    c.bezierCurveTo(W * .875, horizonY - H * .024, W * .9, horizonY - H * .02, W * .915, horizonY + 1);
    c.closePath(); c.fill();
    for (let i = 0; i < 5; i++) {
      c.strokeStyle = 'rgba(31,13,47,.9)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(W * .87 + i * 8, horizonY - 1);
      c.lineTo(W * .868 + i * 9, horizonY - H * .018 - i * 2);
      c.stroke();
    }
    c.restore();

    // ocean
    let sea = c.createLinearGradient(0, horizonY, 0, groundY + 8);
    sea.addColorStop(0, '#ffcf87');
    sea.addColorStop(.08, '#e78f79');
    sea.addColorStop(.3, '#875073');
    sea.addColorStop(.7, '#4b2b64');
    sea.addColorStop(1, '#33214e');
    c.fillStyle = sea;
    c.fillRect(0, horizonY, W, groundY - horizonY + 30);

    // ocean light column
    c.save();
    c.globalCompositeOperation = 'screen';
    const col = c.createLinearGradient(0, horizonY, 0, groundY);
    col.addColorStop(0, 'rgba(255,236,170,.6)');
    col.addColorStop(.45, 'rgba(255,178,116,.2)');
    col.addColorStop(1, 'rgba(255,131,117,.06)');
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(sunX - W * .014, horizonY);
    c.lineTo(sunX + W * .014, horizonY);
    c.lineTo(sunX + W * .075, groundY);
    c.lineTo(sunX - W * .085, groundY);
    c.closePath(); c.fill();
    c.restore();

    // wave strokes
    c.save();
    for (let i = 0; i < 38; i++) {
      const yy = horizonY + Math.pow(i / 38, 1.35) * (groundY - horizonY) * .98;
      const spread = W * (.015 + i / 38 * .2);
      const x = sunX + Math.sin(i * 2.33) * spread;
      const len = W * (.02 + Math.random() * .065) * (1 + i / 28);
      c.strokeStyle = `rgba(255,216,169,${.025 + (i / 38) * .1})`;
      c.lineWidth = .7 + i / 38 * 2.2;
      c.beginPath();
      c.moveTo(x - len / 2, yy);
      c.quadraticCurveTo(x, yy - 1.5 - i * .03, x + len / 2, yy);
      c.stroke();
    }
    c.restore();

    // beach / wet sand
    let sand = c.createLinearGradient(0, groundY - H * .035, 0, H);
    sand.addColorStop(0, '#9f5968');
    sand.addColorStop(.1, '#c57975');
    sand.addColorStop(.3, '#d6937e');
    sand.addColorStop(.6, '#a56072');
    sand.addColorStop(1, '#5b3057');
    c.fillStyle = sand;
    c.beginPath();
    c.moveTo(0, groundY - H * .02);
    c.bezierCurveTo(W * .18, groundY - H * .04, W * .38, groundY - H * .008, W * .52, groundY - H * .022);
    c.bezierCurveTo(W * .7, groundY - H * .04, W * .86, groundY - H * .005, W, groundY - H * .03);
    c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();

    // wet reflection mirror
    c.save();
    c.globalCompositeOperation = 'screen';
    const mirror = c.createLinearGradient(0, groundY - H * .02, 0, H * .96);
    mirror.addColorStop(0, 'rgba(255,203,139,.38)');
    mirror.addColorStop(.32, 'rgba(255,152,123,.16)');
    mirror.addColorStop(1, 'rgba(100,43,94,0)');
    c.fillStyle = mirror;
    c.beginPath();
    c.moveTo(sunX - W * .055, groundY - H * .018);
    c.lineTo(sunX + W * .07, groundY - H * .018);
    c.lineTo(sunX + W * .26, H);
    c.lineTo(sunX - W * .2, H);
    c.closePath(); c.fill();
    c.restore();

    // shoreline foam
    c.save();
    for (let k = 0; k < 4; k++) {
      const yy = groundY - H * .02 + k * 5;
      c.strokeStyle = `rgba(255,229,193,${.3 - k * .064})`;
      c.lineWidth = 1.4 - k * .2;
      c.beginPath();
      for (let x = -20; x <= W + 20; x += 11) {
        const y = yy + Math.sin(x * .018 + k * 1.6) * (3 + k) + Math.sin(x * .006) * 4;
        if (x === -20) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.restore();

    // wet streaks / little shells
    c.save();
    for (let i = 0; i < 26; i++) {
      const y = groundY + H * .045 + Math.random() * H * .27;
      const x = Math.random() * W;
      const w = 30 + Math.random() * W * .13;
      c.strokeStyle = `rgba(255,204,167,${.026 + Math.random() * .06})`;
      c.lineWidth = .8 + Math.random() * 2;
      c.beginPath();
      c.moveTo(x - w / 2, y);
      c.quadraticCurveTo(x, y - 4, x + w / 2, y + 1);
      c.stroke();
    }
    c.restore();

    // soft arena light
    const spot = c.createRadialGradient(W * .5, groundY + H * .04, 10, W * .5, groundY + H * .04, W * .33);
    spot.addColorStop(0, 'rgba(255,198,144,.18)');
    spot.addColorStop(.55, 'rgba(255,142,125,.06)');
    spot.addColorStop(1, 'rgba(100,45,98,0)');
    c.fillStyle = spot;
    c.fillRect(0, groundY - H * .06, W, H * .4);

    // palm silhouettes at both edges
    drawPalm(c, W * .015, H * 1.02, H * .55, .9, 1);
    drawPalm(c, W * .985, H * 1.04, H * .62, -.9, -1);
    if (W > 900) {
      drawPalm(c, W * .065, H * 1.003, H * .43, .7, 1, .75);
      drawPalm(c, W * .935, H * 1.0, H * .38, -.7, -1, .7);
    }

    // hanging foreground fronds
    drawHangingFrond(c, -W * .01, -H * .01, W * .23, H * .34, 1);
    drawHangingFrond(c, W * 1.01, -H * .015, W * .2, H * .27, -1);

    // birds
    c.save();
    c.strokeStyle = 'rgba(43,17,56,.62)';
    c.lineWidth = 1.2;
    c.lineCap = 'round';
    const birds = [[.17, .21, .026], [.21, .18, .018], [.24, .216, .013], [.78, .16, .017]];
    for (const [bx, by, bs] of birds) {
      c.beginPath();
      c.moveTo(W * bx - W * bs, H * by);
      c.quadraticCurveTo(W * bx - W * bs * .35, H * by - H * .008, W * bx, H * by);
      c.quadraticCurveTo(W * bx + W * bs * .35, H * by - H * .008, W * bx + W * bs, H * by);
      c.stroke();
    }
    c.restore();

    // foreground darkness
    let fg = c.createLinearGradient(0, H * .74, 0, H);
    fg.addColorStop(0, 'rgba(41,12,43,0)');
    fg.addColorStop(.7, 'rgba(35,9,39,.22)');
    fg.addColorStop(1, 'rgba(27,6,31,.53)');
    c.fillStyle = fg;
    c.fillRect(0, H * .72, W, H * .28);

    // vignette + side shading (baked in; used to be a live CSS composite)
    const edge = c.createRadialGradient(W / 2, H * .48, H * .2, W / 2, H * .48, Math.max(W, H) * .78);
    edge.addColorStop(.6, 'rgba(20,4,26,0)');
    edge.addColorStop(1, 'rgba(17,3,24,.42)');
    c.fillStyle = edge;
    c.fillRect(0, 0, W, H);
    const sides = c.createLinearGradient(0, 0, W, 0);
    sides.addColorStop(0, 'rgba(18,7,25,.32)');
    sides.addColorStop(.22, 'rgba(18,7,25,0)');
    sides.addColorStop(.78, 'rgba(18,7,25,0)');
    sides.addColorStop(1, 'rgba(18,7,25,.38)');
    c.fillStyle = sides;
    c.fillRect(0, 0, W, H);
  }

  function roundedCloud(c, x, y, w, h) {
    c.beginPath();
    c.ellipse(x, y, w / 2, h, 0, 0, TAU);
    c.ellipse(x + w * .22, y - h * .15, w * .25, h * .72, 0, 0, TAU);
    c.ellipse(x - w * .3, y + h * .1, w * .2, h * .6, 0, 0, TAU);
    c.fill();
  }

  function drawCloudBand(c, x, y, w, h, colA, colB, dir) {
    c.save();
    c.translate(x, y);
    c.scale(1, 1);
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, 'rgba(50,19,70,0)');
    g.addColorStop(.22, colA);
    g.addColorStop(.58, colA);
    g.addColorStop(.84, colB);
    g.addColorStop(1, 'rgba(255,140,120,0)');
    c.fillStyle = g;
    c.globalAlpha = .9;
    c.beginPath();
    c.moveTo(-w / 2, 0);
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const xx = -w / 2 + w * t;
      const yy = Math.sin(t * 4.2 + dir * .6) * h * .42 + Math.sin(t * 9.5) * h * .2;
      c.lineTo(xx, yy);
    }
    for (let i = 10; i >= 0; i--) {
      const t = i / 10;
      const xx = -w / 2 + w * t;
      const yy = h * .55 + Math.sin(t * 3.3 + 1.2) * h * .28;
      c.lineTo(xx, yy);
    }
    c.closePath();
    c.fill();
    // luminous underside
    c.globalCompositeOperation = 'screen';
    c.strokeStyle = colB;
    c.globalAlpha = .5;
    c.lineWidth = Math.max(1, h * .26);
    c.beginPath();
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const xx = -w / 2 + w * t;
      const yy = h * .45 + Math.sin(t * 3.3 + 1.2) * h * .26;
      if (i === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
    }
    c.stroke();
    c.restore();
  }

  function drawPalm(c, x, baseY, height, lean, dir, alpha = 1) {
    const topX = x + dir * height * .22 * lean;
    const topY = baseY - height;
    c.save();
    c.globalAlpha = alpha;
    c.lineCap = 'round';
    // trunk
    const trunk = c.createLinearGradient(x - 20, 0, x + 30, 0);
    trunk.addColorStop(0, 'rgba(26,10,38,.95)');
    trunk.addColorStop(.55, 'rgba(42,15,48,.97)');
    trunk.addColorStop(1, 'rgba(77,28,58,.8)');
    c.strokeStyle = trunk;
    c.lineWidth = Math.max(9, height * .033);
    c.beginPath();
    c.moveTo(x, baseY);
    c.quadraticCurveTo(x + dir * height * .02, baseY - height * .55, topX, topY);
    c.stroke();
    // trunk ridges
    c.strokeStyle = 'rgba(10,3,19,.25)';
    c.lineWidth = 1.1;
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const tx = lerp(x, topX, t) + Math.sin(t * 2.3) * dir * height * .01;
      const ty = baseY - height * t;
      c.beginPath();
      c.moveTo(tx - height * .023, ty + 3);
      c.quadraticCurveTo(tx, ty + 7, tx + height * .023, ty + 2);
      c.stroke();
    }
    // fronds
    const frondAngles = [-2.7, -2.15, -1.55, -1.02, -.45, .2, .85, 2.45];
    for (const a of frondAngles) {
      drawFrond(c, topX, topY, a + dir * .1, height * .31, height * .075, dir);
    }
    // coconuts
    c.fillStyle = 'rgba(31,11,37,.95)';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(topX + dir * (i - 1) * height * .014, topY + height * .022 + i * 3, height * .012, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  function drawFrond(c, x, y, a, len, width, dir) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = 'rgba(24,9,35,.93)';
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(len * .36, -width * 1.2, len, width * .1);
    c.quadraticCurveTo(len * .55, width * .78, 0, 0);
    c.fill();
    // leaf cuts
    c.strokeStyle = 'rgba(255,145,118,.12)';
    c.lineWidth = .8;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(len * .45, -width * .2, len, width * .1);
    c.stroke();
    c.restore();
  }

  function drawHangingFrond(c, x, y, len, drop, dir) {
    c.save();
    c.translate(x, y);
    c.rotate(dir * .12);
    for (let k = 0; k < 5; k++) {
      c.save();
      c.rotate(dir * (k * .19 - .3));
      c.fillStyle = `rgba(25,8,34,${.84 - k * .06})`;
      c.beginPath();
      c.moveTo(0, -10);
      c.bezierCurveTo(len * .35, drop * (.1 + k * .04), len * .4, drop * .55, len * (.7 + k * .04), drop * .82);
      c.bezierCurveTo(len * .35, drop * .5, len * .1, drop * .2, 0, -10);
      c.fill();
      c.strokeStyle = 'rgba(255,163,123,.07)';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  // ── render: scene ────────────────────────────────────────────────────────
  let mark = () => {};
  function render() {
    const t = game.time;
    let timings = null, markStart = 0;
    if (PERF.time) { timings = {}; markStart = performance.now(); }
    mark = (name) => { if (!timings) return; const n = performance.now(); timings[name] = (timings[name] || 0) + (n - markStart); markStart = n; };
    ctx.save();
    if (!PERF.skipClear) ctx.clearRect(0, 0, W, H);
    mark('clear');

    let shx = 0, shy = 0;
    if (game.shake > .1) {
      shx = rand(-game.shake, game.shake);
      shy = rand(-game.shake, game.shake) * .6;
    }
    ctx.translate(shx, shy);

    drawScene(t);
    mark('scene');
    if (!PERF.skipFigures) {
      if (game.mode === 'title') {
        drawTitleFigures(t);
      } else {
        drawFightScene(t);
      }
    }
    mark('figures');
    if (!PERF.skipEffects) drawEffects(t);
    mark('effects');
    if (!PERF.skipAmbient) drawAmbient(t);
    mark('ambient');
    ctx.restore();

    // vignette is baked into the background layer for performance
    if (PERF.skipEdge) { if (timings) { mark('done'); PERF.timings = timings; } return; }
    mark('edge');

    if (game.mode === 'fight' || game.mode === 'paused') {
      if (player.hp <= 25 && player.hp > 0) {
        const low = .12 + Math.sin(t * 5) * .05;
        const g = ctx.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, Math.max(W, H) * .72);
        g.addColorStop(0, 'rgba(255,40,80,0)');
        g.addColorStop(1, `rgba(255,38,80,${low})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
    }
    if (timings) { mark('done'); PERF.timings = timings; }
  }

  function drawScene(t) {
    if (!PERF.skipBg) {
      if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);
      else { ctx.fillStyle = '#231039'; ctx.fillRect(0, 0, W, H); }
    }
    mark('bg');
    if (PERF.staticScene) return;

    // drifting cloud wisps
    ctx.save();
    if (!PERF.skipClouds) for (const c of cloudWisps) {
      const x = ((c.x + t * c.sp) % (W * 1.3)) - W * .15;
      const g = ctx.createLinearGradient(x - c.w, 0, x + c.w, 0);
      g.addColorStop(0, 'rgba(255,191,143,0)');
      g.addColorStop(.5, `rgba(255,212,165,${c.a})`);
      g.addColorStop(1, 'rgba(255,191,143,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, c.y + Math.sin(t * .25 + c.sp) * 3, c.w, c.h, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    mark('clouds');

    // water glints
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (!PERF.skipGlints) for (const g of waterGlints) {
      const a = g.a * (.45 + .55 * Math.abs(Math.sin(t * g.sp + g.ph)));
      ctx.fillStyle = `rgba(255,224,171,${a})`;
      ctx.fillRect(g.x - g.w / 2, g.y, g.w, Math.max(.7, (groundY - g.y) * .006));
    }
    ctx.restore();
    mark('glints');

    // sun bloom pulse
    const sx = W * .525, sy = horizonY - H * .038;
    if (!PERF.skipBloom) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const pulse = .055 + Math.sin(t * .6) * .014;
      const bloom = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * .26);
      bloom.addColorStop(0, `rgba(255,247,214,${pulse + .08})`);
      bloom.addColorStop(.3, `rgba(255,196,126,${pulse})`);
      bloom.addColorStop(1, 'rgba(255,140,120,0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    mark('bloom');
    // sun reflection shimmer on water
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 26; i++) {
      const yy = horizonY + 4 + Math.pow(i / 26, 1.5) * (groundY - horizonY) * .94;
      const spread = W * (.008 + i / 26 * .045);
      const xx = sx + Math.sin(t * .75 + i * 1.64) * spread;
      const w = W * (.008 + (i % 4) * .004);
      ctx.fillStyle = `rgba(255,226,170,${.045 + (i / 26) * .16})`;
      ctx.fillRect(xx - w / 2, yy + Math.sin(t * 1.3 + i) * 1.5, w, 1.1);
    }
    ctx.restore();
    mark('reflection');

    // heat shimmer near shore
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 7; i++) {
      const y = groundY - H * .035 + i * 2.2;
      ctx.strokeStyle = `rgba(255,215,175,${.025 - i * .0025})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < W; x += 26) {
        const yy = y + Math.sin(x * .015 + t * .8 + i) * (1.8 + i * .25);
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
    mark('shimmer');
  }

  function drawFightScene(t) {
    // shadows & reflections first
    drawContactShadow(enemy);
    drawContactShadow(player);

    // special charge glow behind fighters
    for (const f of [enemy, player]) {
      if (f.meter >= 100 || (f.attack && f.attack.type === 'special')) {
        const px = f.x, py = groundY - charH * .5;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const r = charH * (.38 + Math.sin(t * 4) * .03);
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        const a = f.attack && f.attack.type === 'special' ? .3 : .1;
        g.addColorStop(0, `rgba(255,215,126,${a})`);
        g.addColorStop(.5, `rgba(255,111,138,${a * .4})`);
        g.addColorStop(1, 'rgba(255,95,130,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    const order = [player, enemy].sort((a, b) => {
      if (Math.abs(a.y - b.y) > 4) return b.y - a.y;
      return a.isPlayer ? 1 : -1;
    });
    for (const f of order) drawFighter(f, t);

    // guard shield
    for (const f of [player, enemy]) {
      if (f.blocking || f.blockPulse > 0) drawGuard(f, t);
    }

    // speed trails
    for (const f of [player, enemy]) {
      if (f.attack && f.attack.t < f.attack.startup + f.attack.active + .05) {
        drawSlapTrail(f);
      }
    }
  }

  function drawTitleFigures(t) {
    for (const f of [titleP, titleE]) drawContactShadow(f, .85);
    // title fighters are a touch larger and posed like a fashion shoot
    drawFighter(titleP, t, { title: true });
    drawFighter(titleE, t, { title: true });
    // love-letter sparkles
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 11; i++) {
      const a = t * .35 + i * .67;
      const x = W * .5 + Math.cos(a) * W * .21;
      const y = groundY - charH * .6 + Math.sin(a * 1.2) * charH * .34;
      ctx.fillStyle = `rgba(255,224,167,${.22 + Math.sin(t * 2 + i) * .12})`;
      ctx.beginPath(); ctx.arc(x, y, 1.8 + (i % 3), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawContactShadow(f, alpha = 1) {
    const lift = clamp(f.y / (charH * 1.4), 0, .7);
    const sw = charH * (.17 - lift * .04);
    const sh = Math.max(4, charH * .028);
    ctx.save();
    ctx.translate(f.x, groundY + 3);
    ctx.scale(1, 1);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, sw);
    g.addColorStop(0, `rgba(35,8,35,${.46 * alpha * (1 - lift * .5)})`);
    g.addColorStop(.6, `rgba(42,10,42,${.24 * alpha * (1 - lift * .5)})`);
    g.addColorStop(1, 'rgba(43,10,43,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, sw, sh, 0, 0, TAU); ctx.fill();

    // warm reflection on wet sand
    ctx.globalCompositeOperation = 'screen';
    const r = ctx.createLinearGradient(0, 0, 0, charH * .26);
    r.addColorStop(0, `rgba(255,177,135,${.12 * alpha})`);
    r.addColorStop(1, 'rgba(255,120,126,0)');
    ctx.fillStyle = r;
    ctx.beginPath();
    ctx.ellipse(0, charH * .13, charH * .1, charH * .18, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawGuard(f, t) {
    const s = charH / 350;
    const alpha = f.blocking ? .55 : f.blockPulse * .7;
    ctx.save();
    ctx.translate(f.x, groundY - f.y - charH * .42);
    ctx.scale(f.facing * s, s);
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createLinearGradient(0, -100, 30, 100);
    g.addColorStop(0, 'rgba(140,255,240,0)');
    g.addColorStop(.45, `rgba(140,255,240,${alpha * .32})`);
    g.addColorStop(1, 'rgba(88,206,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(20, 0, 56 + Math.sin(t * 4) * 2, 125, 0, -Math.PI * .52, Math.PI * .52);
    ctx.lineTo(12, 100);
    ctx.ellipse(12, 0, 35, 100, 0, Math.PI * .52, -Math.PI * .52, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(177,255,247,${alpha * .7})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(18, 0, 52, 117, 0, -Math.PI * .46, Math.PI * .46);
    ctx.stroke();
    // hex facets
    for (let i = 0; i < 4; i++) {
      const yy = -72 + i * 48;
      ctx.strokeStyle = `rgba(190,255,245,${alpha * .2})`;
      ctx.beginPath();
      ctx.moveTo(26, yy - 14); ctx.lineTo(45, yy); ctx.lineTo(26, yy + 14); ctx.lineTo(9, yy); ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSlapTrail(f) {
    const a = f.attack;
    const u = clamp((a.t - a.startup + .03) / (a.active + .07), 0, 1);
    if (u <= 0 || u >= 1) return;
    const s = charH / 350;
    const isSpecial = a.type === 'special';
    const isHeavy = a.type === 'heavy';
    const color = isSpecial ? '255,214,111' : isHeavy ? '255,185,140' : '255,239,202';
    ctx.save();
    ctx.translate(f.x, groundY - f.y);
    ctx.scale(f.facing * s, s);
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = `rgba(${color},${(1 - u) * .48})`;
    ctx.lineWidth = isSpecial ? 14 : isHeavy ? 10 : 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const cy = -238;
    const startA = -1.2 + u * .3;
    const endA = 1.5;
    ctx.arc(50, cy, isSpecial ? 148 : isHeavy ? 124 : 104, startA, endA);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${(1 - u) * .3})`;
    ctx.lineWidth = isSpecial ? 4 : 2;
    ctx.beginPath();
    ctx.arc(50, cy, (isSpecial ? 148 : isHeavy ? 124 : 104) - 10, startA + .2, endA - .05);
    ctx.stroke();
    ctx.restore();
  }

  function drawEffects(t) {
    // rings
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const r of rings) {
      const a = clamp(r.t / r.life, 0, 1);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = a * .8;
      ctx.lineWidth = r.width * a;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = a * .24;
      ctx.lineWidth = r.width * 2.4 * a;
      ctx.stroke();
    }
    ctx.restore();

    // particles
    for (const p of particles) {
      const life = clamp(p.life / p.max, 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, life * 2.4);
      if (p.type === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * .32);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-p.size * 1.7, 0); ctx.lineTo(p.size * 1.7, 0); ctx.stroke();
      } else if (p.type === 'heart') {
        ctx.fillStyle = p.color;
        drawHeart(ctx, 0, 0, p.size * .9);
      } else if (p.type === 'star') {
        ctx.fillStyle = p.color;
        drawStar(ctx, 0, 0, p.size, p.size * .38, 4);
      } else if (p.type === 'dust') {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size);
        g.addColorStop(0, p.color);
        g.addColorStop(1, 'rgba(210,155,130,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, p.size, 0, TAU); ctx.fill();
      } else if (p.type === 'petal') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * .45, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // floating text
    for (const tx of texts) {
      const a = clamp(tx.life / tx.max, 0, 1);
      const pop = 1 + Math.max(0, .18 - (1 - a) * .3);
      ctx.save();
      ctx.translate(tx.x, tx.y);
      ctx.rotate(tx.rot);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, a * 2.2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${tx.style === 'small' ? 700 : 400} ${tx.size}px ${tx.style === 'small' ? '"Manrope", sans-serif' : '"Bebas Neue", Impact, sans-serif'}`;
      if (tx.style === 'small') {
        ctx.fillStyle = tx.color;
        ctx.shadowColor = 'rgba(49,5,31,.8)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
        ctx.fillText(tx.text, 0, 0);
      } else {
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(74,13,47,.85)';
        ctx.strokeText(tx.text, 0, 0);
        ctx.fillStyle = tx.color;
        ctx.shadowColor = 'rgba(255,108,119,.5)'; ctx.shadowBlur = 16;
        ctx.fillText(tx.text, 0, 0);
      }
      ctx.restore();
    }

    // screen flash tint from specials
    if (game.flashT > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255,231,173,${game.flashT * 1.2})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function drawAmbient(t) {
    ctx.save();
    for (const p of ambient) {
      const a = Math.sin(clamp(p.life / p.max, 0, 1) * Math.PI) * .7;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.type === 'petal') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t * .5 + p.seed);
        ctx.beginPath(); ctx.ellipse(0, 0, p.size * 2, p.size * .8, 0, 0, TAU); ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      }
    }
    // foreground bokeh
    for (let i = 0; i < 9; i++) {
      const x = ((i * 197.3 + 47) % W);
      const y = H * .72 + Math.sin(t * .35 + i * 1.2) * 7 + (i % 3) * 23;
      const r = 2 + (i % 4) * 1.4;
      ctx.globalAlpha = .13 + Math.sin(t * .8 + i) * .06;
      ctx.fillStyle = '#ffd9a0';
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawHeart(c, x, y, s) {
    c.beginPath();
    c.moveTo(x, y + s * .55);
    c.bezierCurveTo(x - s * 1.3, y - s * .2, x - s * .55, y - s * 1.15, x, y - s * .45);
    c.bezierCurveTo(x + s * .55, y - s * 1.15, x + s * 1.3, y - s * .2, x, y + s * .55);
    c.fill();
  }

  function drawStar(c, x, y, outer, inner, points) {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 ? inner : outer;
      const a = (i / (points * 2)) * TAU - Math.PI / 2;
      const xx = x + Math.cos(a) * r, yy = y + Math.sin(a) * r;
      if (i === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
    }
    c.closePath();
    c.fill();
  }

  // ── fighter rendering ────────────────────────────────────────────────────
  function drawFighter(f, t, opts = {}) {
    const scale = charH / 350 * (opts.title ? 1.07 : 1);
    const gy = groundY - f.y;
    const pose = buildPose(f, t, opts);
    ctx.save();
    ctx.translate(f.x, gy);
    ctx.scale(f.facing * scale, scale);
    if (f.state === 'ko') {
      const fall = easeOut(clamp(f.koT / .58, 0, 1));
      ctx.translate(-4 * fall, -1);
      ctx.rotate(-1.46 * fall + Math.sin(f.koT * 9) * .012 * (1 - fall));
    }
    drawCharacter(f, pose, t, opts);
    ctx.restore();
  }

  function buildPose(f, t, opts = {}) {
    const ch = f.char;
    const phase = f.animT * 2.35 + f.titlePhase;
    const breath = Math.sin(phase);
    const p = {
      hipX: 0, hipY: -146, lean: -.012 + breath * .008,
      headTilt: Math.sin(phase * .8) * .025, headTurn: 0,
      hairFlow: Math.sin(phase * .68) * 4 + clamp(f.vx / charH * 9, -9, 9),
      skirtFlow: Math.sin(phase * .9 + .7) * 2.2 + clamp(f.vx / charH * 4, -5, 5),
      legBack: { a: -.04, b: -.015 }, legFront: { a: .15, b: -.17 },
      armBack: { a: .22, b: -.19 }, armFront: { a: .17, b: -.13 },
      expression: 'smile', mouth: 'smile', frontHand: 'relax', backHand: 'relax',
      crouch: 0, hipSwing: 0, shoulderTilt: 0, title: !!opts.title,
      blush: .55, sparkle: false
    };

    if (opts.title) {
      p.hipX = Math.sin(phase * .7) * 1.4;
      p.hipY = -146 + breath * 1.1;
      p.armFront = { a: -.35 + Math.sin(phase) * .04, b: .35 };
      p.armBack = { a: .3, b: .4 };
      p.legFront = { a: .19, b: -.2 };
      p.legBack = { a: -.045, b: -.015 };
      p.armFront = { a: .16 + Math.sin(phase) * .018, b: -.12 };
      p.armBack = { a: .22, b: -.2 };
      p.lean = -.03 + Math.sin(phase) * .006;
      p.expression = (f.animT % 7.4) < .22 ? 'wink' : 'smile';
      return p;
    }

    if (f.state === 'ko') {
      p.hipX = 2; p.hipY = -142;
      p.lean = -.1; p.headTilt = -.25;
      p.expression = 'ko'; p.mouth = 'hurt';
      p.legBack = { a: -.32, b: -.7 };
      p.legFront = { a: .28, b: -.4 };
      p.armBack = { a: -1.25, b: -1.8 };
      p.armFront = { a: .9, b: .3 };
      p.hairFlow = 8;
      return p;
    }

    if (f.state === 'win') {
      const b = f.winT;
      const bounce = Math.abs(Math.sin(b * 4.4));
      p.hipY = -146 - bounce * 7;
      p.hipX = Math.sin(b * 2.2) * 3;
      p.lean = -.04 + Math.sin(b * 2.6) * .025;
      p.armFront = { a: 2.62 + Math.sin(b * 4) * .1, b: 2.8 };
      p.armBack = { a: -2.55, b: -2.72 };
      p.legFront = { a: .24, b: .5 };
      p.legBack = { a: -.16, b: -.08 };
      p.headTilt = -.08 + Math.sin(b * 2.4) * .05;
      p.expression = 'happy'; p.mouth = 'grin';
      p.hairFlow = Math.sin(b * 3) * 6;
      p.sparkle = true;
      return p;
    }

    if (f.state === 'hit') {
      const h = clamp(f.hitT / .42, 0, 1);
      p.hipY = -146 + h * 4;
      p.lean = -.34 * h;
      p.headTilt = -.3 * h;
      p.hipX = -6 * h;
      p.armBack = { a: -1.1 - h * .5, b: -1.5 };
      p.armFront = { a: .55 * h, b: .15 };
      p.legFront = { a: .25, b: .02 };
      p.legBack = { a: -.32, b: -.18 };
      p.expression = 'hurt'; p.mouth = 'hurt';
      p.hairFlow = 12 * h;
      p.skirtFlow = 6 * h;
      return p;
    }

    if (f.state === 'attack' && f.attack) {
      const a = f.attack;
      const u = clamp(a.t / a.total, 0, 1);
      const type = a.type;
      p.expression = 'fierce'; p.mouth = type === 'light' ? 'shout' : 'grin';
      p.sparkle = type === 'special';

      if (type === 'light') {
        p.armFront = attackArm(u, -.95, 1.58, 1.72);
        p.armBack = { a: -.5 + u * .2, b: -.8 };
        p.lean = u < .28 ? -.1 : .14;
        p.hipX = u > .28 && u < .62 ? 4 : 0;
        p.legFront = { a: .2, b: .03 };
        p.legBack = { a: -.27, b: -.22 };
        p.headTilt = -.03;
        p.hairFlow = 8;
      } else if (type === 'heavy') {
        p.armFront = attackArm(u, -1.6, 1.32, 1.72);
        p.armBack = { a: .7 + u * .4, b: .1 };
        p.lean = u < .4 ? -.2 : .24;
        p.hipX = u > .35 && u < .72 ? 6 : -2;
        p.hipY = -146 + (u < .4 ? 5 : 0);
        p.legFront = { a: .42, b: -.02 };
        p.legBack = { a: -.38, b: -.25 };
        p.headTilt = u < .4 ? .05 : -.09;
        p.hairFlow = 14;
        p.skirtFlow = 7;
      } else {
        // special: gather, then a two-handed heartbreak thrust
        const gather = clamp(u / .34, 0, 1);
        const strike = clamp((u - .34) / .22, 0, 1);
        const release = clamp((u - .58) / .42, 0, 1);
        p.armFront = {
          a: lerp(-.55, 1.55, easeOut(strike)) - release * .3,
          b: lerp(-1.5, 1.72, easeOut(strike)) - release * .25
        };
        p.armBack = {
          a: lerp(.35, 1.35, easeOut(strike)) - release * .2,
          b: lerp(-1.35, 1.62, easeOut(strike)) - release * .2
        };
        p.lean = gather * -.12 + strike * .3 - release * .14;
        p.hipY = -146 + gather * 8 - strike * 2;
        p.hipX = strike * 7;
        p.legFront = { a: .5, b: -.05 };
        p.legBack = { a: -.4, b: -.28 };
        p.headTilt = -.04;
        p.hairFlow = 18 * strike;
        p.skirtFlow = 11 * strike;
        p.mouth = 'shout';
      }
      return p;
    }

    if (f.blocking) {
      p.hipY = -139;
      p.lean = -.08;
      p.armFront = { a: 1.15, b: -1.62 };
      p.armBack = { a: .92, b: -1.38 };
      p.legFront = { a: .18, b: -.12 };
      p.legBack = { a: -.23, b: -.22 };
      p.expression = 'guard'; p.mouth = 'flat';
      p.headTilt = .02;
      return p;
    }

    const moving = f.grounded && Math.abs(f.vx) > charH * .12;
    if (!f.grounded) {
      const rising = f.vy > 0;
      p.hipY = -148;
      p.legFront = { a: .7 * (rising ? 1 : .8), b: -.4 };
      p.legBack = { a: -.28, b: -.92 };
      p.armFront = { a: 2.1, b: 2.3 };
      p.armBack = { a: -1.9, b: -2.1 };
      p.lean = rising ? .05 : -.02;
      p.expression = 'fierce'; p.mouth = 'smile';
      p.hairFlow = 15;
      p.skirtFlow = 8;
      return p;
    }

    if (moving) {
      const c = Math.sin(f.walkPhase);
      const cc = Math.cos(f.walkPhase);
      p.hipY = -137 - Math.abs(c) * 2;
      p.hipX = c * 1.2;
      p.legFront = { a: c * .5, b: c * .5 - .06 - Math.max(0, c) * .35 };
      p.legBack = { a: -c * .46, b: -c * .46 + .08 + Math.max(0, -c) * .3 };
      p.armFront = { a: -c * .38 - .04, b: .25 - c * .12 };
      p.armBack = { a: c * .34 + .12, b: .35 + c * .1 };
      p.lean = .055 + Math.abs(c) * .012;
      p.hipSwing = c * 2;
      p.headTilt = -.02 + c * .015;
      p.hairFlow = Math.sin(f.walkPhase * .9) * 7 + (f.vx > 0 ? 4 : -4);
      p.skirtFlow = Math.sin(f.walkPhase + .5) * 5;
      p.expression = 'smile';
      p.mouth = 'smile';
      return p;
    }

    p.hipY = -146 + breath * .8;
    p.hipX = Math.sin(phase * .65) * .9;
    p.legFront = { a: .17 + breath * .006, b: -.17 + breath * .005 };
    p.legBack = { a: -.045 - breath * .005, b: -.015 };
    p.armFront = { a: .17 + breath * .018, b: -.14 + Math.sin(phase + .8) * .03 };
    p.armBack = { a: .23 - breath * .012, b: -.2 };
    p.lean = -.012 + breath * .009;
    p.headTilt = Math.sin(phase * .8) * .025;
    p.hairFlow = Math.sin(phase * .62) * 3.5;
    p.skirtFlow = Math.sin(phase * .74 + .8) * 2.5;
    p.expression = (f.animT % 6.2) < .26 ? 'wink' : 'smile';
    p.mouth = 'smile';
    return p;
  }

  function attackArm(u, back, strike, follow) {
    if (u < .26) {
      const k = easeOut(u / .26);
      return { a: lerp(-.1, back, k), b: lerp(.3, -1.45, k) };
    }
    if (u < .48) {
      const k = easeOut((u - .26) / .22);
      return { a: lerp(back, strike, k), b: lerp(-1.45, follow, k) };
    }
    const k = easeInOut((u - .48) / .52);
    return { a: lerp(strike, .55, k), b: lerp(follow, .8, k) };
  }

  function drawCharacter(f, p, t, opts) {
    const ch = f.char;
    // legs first (rear, then front has cloth over it later)
    drawLeg(f, p, ch, 'back');
    drawLeg(f, p, ch, 'front');

    ctx.save();
    ctx.translate(p.hipX, p.hipY);
    ctx.rotate(p.lean);

    drawBackHair(f, p, t);
    drawArm(f, p, ch, 'back');
    drawTorso(f, p);
    drawSkirt(f, p);
    drawNeck(f, p);
    drawHead(f, p, t, opts);
    drawArm(f, p, ch, 'front');

    if (f.state === 'attack' && f.attack) drawAttackFx(f, p, t);
    ctx.restore();
  }

  function drawLeg(f, p, ch, which) {
    const isFront = which === 'front';
    const baseX = p.hipX + (isFront ? 10 : -9);
    const baseY = p.hipY;
    const leg = isFront ? p.legFront : p.legBack;
    const hip = { x: baseX, y: baseY };
    const knee = { x: hip.x + Math.sin(leg.a) * 74, y: hip.y + Math.cos(leg.a) * 74 };
    const ankle = { x: knee.x + Math.sin(leg.b) * 70, y: knee.y + Math.cos(leg.b) * 70 };

    const shade = isFront ? 1 : .87;
    const skinGrad = ctx.createLinearGradient(hip.x - 20, hip.y, hip.x + 22, ankle.y);
    skinGrad.addColorStop(0, ch.skinLt);
    skinGrad.addColorStop(.48, ch.skin);
    skinGrad.addColorStop(1, ch.skinSh);

    // thigh — softly curved, wider at the hip
    taperedLimb(hip, knee, 32, 21, 34, skinGrad, 'rgba(72,31,54,.76)', shade);
    // calf — tapered to a delicate ankle
    taperedLimb(knee, ankle, 21, 11.5, 23, skinGrad, 'rgba(72,31,54,.76)', shade);
    // knee cap blend
    ctx.save();
    ctx.globalAlpha = .92 * shade;
    ctx.fillStyle = skinGrad;
    ctx.beginPath(); ctx.ellipse(knee.x, knee.y, 10, 8.7, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // knee highlight
    ctx.save();
    ctx.globalAlpha = .14 * shade;
    ctx.strokeStyle = ch.skinLt;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(knee.x, knee.y, 7, -Math.PI * .68, -.24);
    ctx.stroke();
    ctx.restore();

    // foot
    drawFoot(ankle, isFront, ch, shade);

    // anklet
    ctx.save();
    ctx.translate(ankle.x, ankle.y - 7);
    ctx.rotate(leg.b);
    ctx.strokeStyle = ch === CAST.hana ? ch.trim : ch.trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 2.6, 0, 0, TAU); ctx.stroke();
    if (ch === CAST.mika) {
      ctx.fillStyle = ch.trim;
      ctx.beginPath(); ctx.arc(8, 0, 1.4, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // thigh band (Mika)
    if (which === 'front' && ch === CAST.mika) {
      const mx = lerp(hip.x, knee.x, .34), my = lerp(hip.y, knee.y, .34);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(leg.a);
      ctx.strokeStyle = ch.suitSh;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 0, 16, 3.2, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = ch.trim;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, -1.4, 15, 3, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (which === 'front' && ch === CAST.hana) {
      // a tiny shell chain
      const mx = lerp(hip.x, knee.x, .42), my = lerp(hip.y, knee.y, .42);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(leg.a);
      ctx.fillStyle = 'rgba(255,221,141,.9)';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.arc(i * 5, 0, 1.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFoot(ankle, isFront, ch, shade) {
    ctx.save();
    ctx.translate(ankle.x, ankle.y);
    const fg = ctx.createLinearGradient(-10, -10, 18, 8);
    fg.addColorStop(0, ch.skinLt);
    fg.addColorStop(.55, ch.skin);
    fg.addColorStop(1, ch.skinSh);
    ctx.fillStyle = fg;
    ctx.strokeStyle = ch.skinDeep;
    ctx.globalAlpha = shade;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-9, -7);
    ctx.bezierCurveTo(-3, -2, 6, -1, 18, 3);
    ctx.bezierCurveTo(22, 5, 19, 9, 11, 9);
    ctx.bezierCurveTo(1, 9, -7, 5, -9, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // toes
    ctx.strokeStyle = 'rgba(108,52,61,.35)';
    ctx.lineWidth = .8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(13 + i * 2.1, 4.4);
      ctx.quadraticCurveTo(16 + i * 1.5, 6.5, 18 + i * 1.05, 7.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,205,199,.75)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(14 + i * 2.3, 5.9, .75, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function strokeLimb(a, b, w1, w2, fill, outline, alpha = 1) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // outline
    ctx.strokeStyle = 'rgba(72,31,54,.78)';
    ctx.lineWidth = w1 + 3;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    // soft shadow edge
    ctx.strokeStyle = 'rgba(116,56,72,.2)';
    ctx.lineWidth = w1 + 1;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * 1.7, a.y + ny * 1.7);
    ctx.lineTo(b.x + nx * 1.7, b.y + ny * 1.7);
    ctx.stroke();
    // fill
    ctx.strokeStyle = fill;
    ctx.lineWidth = w1;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    // taper overlay
    ctx.strokeStyle = fill;
    ctx.lineWidth = w2;
    const mx = lerp(a.x, b.x, .62), my = lerp(a.y, b.y, .62);
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(b.x, b.y); ctx.stroke();
    // highlight
    ctx.strokeStyle = 'rgba(255,229,209,.3)';
    ctx.lineWidth = Math.max(2, w2 * .28);
    ctx.beginPath();
    ctx.moveTo(a.x - nx * w1 * .23 + dx * .13, a.y - ny * w1 * .23 + dy * .13);
    ctx.lineTo(b.x - nx * w2 * .3 - dx * .02, b.y - ny * w2 * .3 - dy * .02);
    ctx.stroke();
    ctx.restore();
  }

  function taperedLimb(a, b, w0, w1, bulge, fill, outline, alpha = 1) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * w0 / 2, a.y + ny * w0 / 2);
    ctx.quadraticCurveTo(mx + nx * bulge * .58, my + ny * bulge * .58, b.x + nx * w1 / 2, b.y + ny * w1 / 2);
    ctx.lineTo(b.x - nx * w1 / 2, b.y - ny * w1 / 2);
    ctx.quadraticCurveTo(mx - nx * bulge * .38, my - ny * bulge * .38, a.x - nx * w0 / 2, a.y - ny * w0 / 2);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.stroke();
    // soft shade along the back edge
    ctx.strokeStyle = 'rgba(103,48,62,.2)';
    ctx.lineWidth = Math.max(2, w1 * .16);
    ctx.beginPath();
    ctx.moveTo(a.x + nx * w0 * .31, a.y + ny * w0 * .31);
    ctx.quadraticCurveTo(mx + nx * bulge * .34, my + ny * bulge * .34, b.x + nx * w1 * .3, b.y + ny * w1 * .3);
    ctx.stroke();
    // rim light
    ctx.strokeStyle = 'rgba(255,230,207,.22)';
    ctx.lineWidth = Math.max(1.5, w1 * .13);
    ctx.beginPath();
    ctx.moveTo(a.x - nx * w0 * .31, a.y - ny * w0 * .31);
    ctx.quadraticCurveTo(mx - nx * bulge * .24, my - ny * bulge * .24, b.x - nx * w1 * .27, b.y - ny * w1 * .27);
    ctx.stroke();
    ctx.restore();
  }

  function drawArm(f, p, ch, which) {
    const isFront = which === 'front';
    const arm = isFront ? p.armFront : p.armBack;
    const shoulder = { x: (isFront ? 34 : -31), y: -96 };
    const elbow = { x: shoulder.x + Math.sin(arm.a) * 61, y: shoulder.y + Math.cos(arm.a) * 61 };
    const hand = { x: elbow.x + Math.sin(arm.b) * 56, y: elbow.y + Math.cos(arm.b) * 56 };
    const shade = isFront ? 1 : .8;
    const grad = ctx.createLinearGradient(shoulder.x, shoulder.y, hand.x, hand.y);
    grad.addColorStop(0, ch.skinLt);
    grad.addColorStop(.48, ch.skin);
    grad.addColorStop(1, ch.skinSh);

    taperedLimb(shoulder, elbow, 19.5, 13.5, 21, grad, 'rgba(72,31,54,.76)', shade);
    taperedLimb(elbow, hand, 13.5, 8.8, 14, grad, 'rgba(72,31,54,.76)', shade);
    // elbow
    ctx.save();
    ctx.globalAlpha = .92 * shade;
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(elbow.x, elbow.y, 6.9, 6.5, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // shoulder cap / sleeve line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,224,203,.28)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(shoulder.x, shoulder.y, 11, -2.3, -.4); ctx.stroke();
    ctx.restore();

    // bangles
    if (ch === CAST.hana) {
      const bx = lerp(elbow.x, hand.x, .7), by = lerp(elbow.y, hand.y, .7);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(arm.b);
      ctx.strokeStyle = ch.trim;
      ctx.lineWidth = 1.8;
      for (let i = -1; i <= 1; i += 2) {
        ctx.beginPath(); ctx.ellipse(0, i * 2.2, 5.3, 1.35, 0, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,238,185,.8)';
      ctx.beginPath(); ctx.arc(4.5, 0, 1.2, 0, TAU); ctx.fill();
      ctx.restore();
    } else {
      const bx = lerp(elbow.x, hand.x, .7), by = lerp(elbow.y, hand.y, .7);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(arm.b);
      ctx.strokeStyle = ch.trim;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(0, 0, 5, 1.8, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    const handStyle = isFront ? p.frontHand : p.backHand;
    drawHand(hand, arm.b, ch, handStyle, isFront ? f : null);
  }

  function drawHand(pos, angle, ch, style, f) {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(Math.atan2(Math.cos(angle), Math.sin(angle)));
    const open = style === 'open';
    const g = ctx.createLinearGradient(-6, -8, 12, 10);
    g.addColorStop(0, ch.skinLt);
    g.addColorStop(.6, ch.skin);
    g.addColorStop(1, ch.skinSh);
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(91,44,60,.6)';
    ctx.lineWidth = 1;
    // palm
    ctx.beginPath();
    ctx.ellipse(2, 0, 8.8, open ? 9.5 : 8.4, -.15, 0, TAU);
    ctx.fill(); ctx.stroke();
    if (open) {
      // splayed fingers, slap silhouette
      for (let i = 0; i < 4; i++) {
        const yy = -6.5 + i * 4.2;
        const len = 11 + (i === 1 || i === 2 ? 3 : 0);
        ctx.beginPath();
        ctx.ellipse(9 + len * .3, yy, len * .5, 2.3, (i - 1.5) * .09, 0, TAU);
        ctx.fill(); ctx.stroke();
      }
      // thumb
      ctx.beginPath();
      ctx.ellipse(-2, -8, 5.5, 2.7, -.7, 0, TAU);
      ctx.fill(); ctx.stroke();
      // nails
      ctx.fillStyle = ch.lip;
      for (let i = 0; i < 4; i++) {
        const yy = -6.5 + i * 4.2;
        const len = 11 + (i === 1 || i === 2 ? 3 : 0);
        ctx.beginPath(); ctx.ellipse(9 + len * .78, yy, 1.5, 1.1, 0, 0, TAU); ctx.fill();
      }
      // slap speed lines
      if (f && f.attack) {
        ctx.strokeStyle = 'rgba(255,246,219,.6)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(17, -9 + i * 5);
          ctx.lineTo(33 + (i % 2) * 8, -11 + i * 5.6);
          ctx.stroke();
        }
      }
    } else {
      // relaxed fingers
      ctx.strokeStyle = 'rgba(117,62,70,.52)';
      ctx.lineWidth = .9;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(5, -4 + i * 2.8);
        ctx.quadraticCurveTo(10, -3 + i * 2.8, 12, -1 + i * 2.8);
        ctx.stroke();
      }
      ctx.fillStyle = ch.lip;
      ctx.beginPath(); ctx.ellipse(11, -3, 1.1, 1.3, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawTorso(f, p) {
    const ch = f.char;
    const g = ctx.createLinearGradient(-38, -110, 42, 10);
    g.addColorStop(0, ch.skinLt);
    g.addColorStop(.42, ch.skin);
    g.addColorStop(.8, ch.skin);
    g.addColorStop(1, ch.skinSh);
    ctx.save();
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(84,37,56,.72)';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-25, 5);
    ctx.bezierCurveTo(-30, -18, -26, -40, -20, -56);
    ctx.bezierCurveTo(-31, -64, -39, -75, -37, -87);
    ctx.bezierCurveTo(-35, -99, -22, -105, -7, -103);
    ctx.bezierCurveTo(10, -104, 26, -101, 32, -92);
    ctx.bezierCurveTo(39, -80, 29, -68, 24, -60);
    ctx.bezierCurveTo(28, -38, 28, -14, 26, 7);
    ctx.bezierCurveTo(12, 13, -8, 13, -25, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // waist / rib shading
    ctx.save();
    ctx.globalAlpha = .24;
    ctx.fillStyle = ch.skinSh;
    ctx.beginPath();
    ctx.ellipse(24, -34, 5.5, 29, -.05, 0, TAU);
    ctx.fill();
    ctx.restore();

    // collarbones
    ctx.strokeStyle = 'rgba(143,75,79,.33)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-20, -96); ctx.quadraticCurveTo(-8, -91, 1, -94);
    ctx.moveTo(12, -94); ctx.quadraticCurveTo(23, -92, 28, -97);
    ctx.stroke();

    // abs / navel
    ctx.strokeStyle = 'rgba(166,94,89,.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-3, -63); ctx.quadraticCurveTo(-7, -48, -3, -34); ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -25, 1.4, 0, TAU); ctx.fillStyle = 'rgba(119,57,67,.55)'; ctx.fill();

    // bust under-shadow
    ctx.save();
    ctx.globalAlpha = .23;
    const bust = ctx.createLinearGradient(0, -88, 0, -66);
    bust.addColorStop(0, ch.skinSh);
    bust.addColorStop(1, 'rgba(165,94,91,0)');
    ctx.fillStyle = bust;
    ctx.beginPath();
    ctx.ellipse(0, -79, 35, 10, 0, 0, Math.PI);
    ctx.fill();
    ctx.restore();

    if (ch === CAST.hana) drawBikiniHana(f, p);
    else drawBikiniMika(f, p);

    // body rim light
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = 'rgba(255,213,172,.23)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-24, -4);
    ctx.bezierCurveTo(-30, -24, -26, -43, -21, -57);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function drawBikiniHana(f, p) {
    const ch = f.char;
    const g = ctx.createLinearGradient(-30, -94, 30, -66);
    g.addColorStop(0, ch.suitLt);
    g.addColorStop(.5, ch.suit);
    g.addColorStop(1, ch.suitSh);
    ctx.save();
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(102,21,53,.7)';
    ctx.lineWidth = 1;
    // cups
    ctx.beginPath();
    ctx.moveTo(-34, -88);
    ctx.quadraticCurveTo(-22, -98, -6, -93);
    ctx.quadraticCurveTo(-5, -81, -14, -72);
    ctx.quadraticCurveTo(-26, -68, -33, -76);
    ctx.closePath(); ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(2, -94);
    ctx.quadraticCurveTo(20, -98, 31, -88);
    ctx.quadraticCurveTo(31, -77, 21, -70);
    ctx.quadraticCurveTo(8, -70, 3, -80);
    ctx.closePath(); ctx.fill();
    ctx.stroke();
    // cup shine
    ctx.strokeStyle = 'rgba(255,231,216,.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-21, -85, 9, 2.5, 3.95); ctx.stroke();
    ctx.beginPath(); ctx.arc(17, -87, 8, 2.5, 3.95); ctx.stroke();
    // underband
    ctx.strokeStyle = ch.suitSh;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-34, -77); ctx.quadraticCurveTo(-8, -70, 32, -78);
    ctx.stroke();
    // halter strings
    ctx.strokeStyle = ch.suitSh;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-28, -92); ctx.quadraticCurveTo(-16, -106, -7, -118);
    ctx.moveTo(25, -93); ctx.quadraticCurveTo(17, -109, 7, -119);
    ctx.stroke();
    // center gold ring
    ctx.fillStyle = ch.trim;
    ctx.strokeStyle = ch.trimSh;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(1, -83, 3.6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,245,203,.8)';
    ctx.beginPath(); ctx.arc(.1, -84.2, 1.1, 0, TAU); ctx.fill();
    // bottom side ties
    ctx.fillStyle = ch.suit;
    ctx.strokeStyle = ch.suitSh;
    ctx.beginPath();
    ctx.moveTo(-28, 1); ctx.quadraticCurveTo(-18, 6, -3, 4);
    ctx.quadraticCurveTo(10, 7, 25, 2); ctx.lineTo(24, 11);
    ctx.quadraticCurveTo(0, 17, -27, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawBikiniMika(f, p) {
    const ch = f.char;
    const g = ctx.createLinearGradient(-36, -96, 36, -68);
    g.addColorStop(0, ch.suitLt);
    g.addColorStop(.46, ch.suit);
    g.addColorStop(1, ch.suitSh);
    ctx.save();
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(4,7,15,.85)';
    ctx.lineWidth = 1.1;
    // asymmetric bandeau
    ctx.beginPath();
    ctx.moveTo(-36, -86);
    ctx.quadraticCurveTo(-8, -100, 33, -88);
    ctx.quadraticCurveTo(36, -78, 30, -70);
    ctx.quadraticCurveTo(0, -64, -34, -73);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // fold
    ctx.strokeStyle = 'rgba(75,227,208,.6)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-29, -84); ctx.quadraticCurveTo(-2, -76, 27, -81);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-26, -87); ctx.quadraticCurveTo(0, -96, 24, -88);
    ctx.stroke();
    // metal clasp
    ctx.fillStyle = ch.trim;
    ctx.beginPath(); ctx.arc(-2, -77, 3, 0, TAU); ctx.fill();
    // one shoulder strap
    ctx.strokeStyle = ch.suitSh;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(28, -88); ctx.quadraticCurveTo(24, -107, 10, -120);
    ctx.stroke();
    ctx.strokeStyle = ch.trim;
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(27.2, -89); ctx.quadraticCurveTo(23, -107, 10.5, -120);
    ctx.stroke();
    // sheer sash edge
    ctx.strokeStyle = 'rgba(75,227,208,.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-35, -85); ctx.quadraticCurveTo(-44, -58, -31, -26);
    ctx.stroke();
    // bottoms
    ctx.fillStyle = ch.suit;
    ctx.strokeStyle = ch.suitSh;
    ctx.beginPath();
    ctx.moveTo(-29, 1); ctx.quadraticCurveTo(-15, 8, -2, 5);
    ctx.quadraticCurveTo(12, 9, 27, 1); ctx.lineTo(25, 13);
    ctx.quadraticCurveTo(0, 19, -28, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    // gold waist chain
    ctx.strokeStyle = ch.trim;
    ctx.lineWidth = .9;
    ctx.beginPath();
    ctx.moveTo(-31, 2); ctx.quadraticCurveTo(0, 12, 29, 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawSkirt(f, p) {
    const ch = f.char;
    ctx.save();
    ctx.translate(0, 3);
    if (ch === CAST.hana) {
      const g = ctx.createLinearGradient(-34, 0, 44, 62);
      g.addColorStop(0, 'rgba(255,127,137,.97)');
      g.addColorStop(.45, 'rgba(255,79,115,.94)');
      g.addColorStop(1, 'rgba(166,30,86,.95)');
      ctx.fillStyle = g;
      ctx.strokeStyle = 'rgba(105,17,57,.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-34, -2);
      ctx.quadraticCurveTo(-43, 20, -40, 48);
      ctx.quadraticCurveTo(-35, 60, -24, 56);
      ctx.quadraticCurveTo(-14, 72, -2, 58);
      ctx.quadraticCurveTo(9, 66, 20, 55);
      // asymmetrical slit
      ctx.lineTo(35, 28);
      ctx.quadraticCurveTo(30, 12, 31, -3);
      ctx.quadraticCurveTo(0, 7, -34, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // sheer inner panel
      ctx.fillStyle = 'rgba(255,189,159,.33)';
      ctx.beginPath();
      ctx.moveTo(14, 4); ctx.lineTo(33, 10); ctx.lineTo(31, 28);
      ctx.quadraticCurveTo(24, 45, 13, 54); ctx.closePath(); ctx.fill();
      // waist band
      ctx.fillStyle = ch.trim;
      ctx.strokeStyle = ch.trimSh;
      ctx.lineWidth = .8;
      ctx.beginPath();
      ctx.moveTo(-34, -4); ctx.quadraticCurveTo(0, 5, 32, -5);
      ctx.lineTo(31, 2); ctx.quadraticCurveTo(0, 12, -35, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
      // gold shell at hip
      ctx.fillStyle = ch.trim;
      ctx.beginPath(); ctx.ellipse(35, 3, 5.5, 4.2, -.4, 0, TAU); ctx.fill();
      // fabric folds
      ctx.strokeStyle = 'rgba(255,215,186,.28)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) {
        const x = -26 + i * 15;
        ctx.beginPath();
        ctx.moveTo(x, 5);
        ctx.quadraticCurveTo(x - 5, 26, x - 8, 47);
        ctx.stroke();
      }
      // tiny star pattern
      ctx.fillStyle = 'rgba(255,224,155,.55)';
      for (let i = 0; i < 5; i++) {
        drawStar(ctx, -24 + i * 12, 20 + (i % 3) * 8, 2.1, .8, 4);
      }
    } else {
      const g = ctx.createLinearGradient(-40, 0, 46, 66);
      g.addColorStop(0, '#27324a');
      g.addColorStop(.42, '#101827');
      g.addColorStop(1, '#070a13');
      ctx.fillStyle = g;
      ctx.strokeStyle = 'rgba(2,4,9,.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-33, -3);
      ctx.lineTo(-43, 56);
      // zigzag hem
      for (let i = 0; i < 5; i++) {
        const x0 = -43 + i * 17.6;
        ctx.lineTo(x0 + 8.8, 66);
        ctx.lineTo(x0 + 17.6, 56);
      }
      ctx.lineTo(32, -3);
      ctx.quadraticCurveTo(0, 7, -33, -3);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // pleats
      for (let i = 0; i < 7; i++) {
        const x = -38 + i * 11.5;
        ctx.strokeStyle = i % 2 ? 'rgba(75,227,208,.14)' : 'rgba(0,0,0,.34)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x * .72, 2);
        ctx.lineTo(x, 58);
        ctx.stroke();
      }
      // teal underlayer
      ctx.strokeStyle = ch.trim;
      ctx.globalAlpha = .55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-40, 58); ctx.lineTo(38, 58);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // waist belt
      ctx.fillStyle = '#1f2a3e';
      ctx.strokeStyle = 'rgba(0,0,0,.7)';
      ctx.beginPath();
      ctx.moveTo(-34, -4); ctx.quadraticCurveTo(0, 5, 33, -5);
      ctx.lineTo(32, 4); ctx.quadraticCurveTo(0, 13, -35, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ch.trim;
      ctx.beginPath();
      ctx.moveTo(-5, -1); ctx.lineTo(5, -1); ctx.lineTo(4, 6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
      // chain
      ctx.strokeStyle = ch.trim;
      ctx.globalAlpha = .7;
      ctx.lineWidth = .8;
      ctx.beginPath();
      ctx.moveTo(28, 0); ctx.quadraticCurveTo(37, 14, 34, 25);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawNeck(f, p) {
    const ch = f.char;
    ctx.save();
    ctx.fillStyle = ch.skin;
    ctx.strokeStyle = 'rgba(101,48,62,.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-10, -118);
    ctx.quadraticCurveTo(-11, -103, -13, -96);
    ctx.quadraticCurveTo(-2, -89, 10, -97);
    ctx.quadraticCurveTo(8, -108, 8, -118);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // neck shadow
    ctx.fillStyle = 'rgba(126,63,71,.26)';
    ctx.beginPath();
    ctx.ellipse(1, -108, 9, 6, 0, 0, Math.PI);
    ctx.fill();
    if (ch === CAST.mika) {
      ctx.strokeStyle = '#0a0d19';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-11, -122); ctx.quadraticCurveTo(0, -116, 10, -122);
      ctx.stroke();
      ctx.strokeStyle = ch.trim;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, -118, 2, 0, TAU); ctx.stroke();
      // dangling charm
      ctx.fillStyle = ch.trim;
      ctx.beginPath(); ctx.moveTo(0, -116); ctx.lineTo(2.5, -111); ctx.lineTo(0, -106); ctx.lineTo(-2.5, -111); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,211,116,.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-12, -119); ctx.quadraticCurveTo(0, -108, 11, -120);
      ctx.stroke();
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = 'rgba(255,229,174,.9)';
        ctx.beginPath(); ctx.arc(i * 4.5, -113 + Math.abs(i) * .8, 1.2, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawHead(f, p, t, opts) {
    const ch = f.char;
    ctx.save();
    ctx.translate(4, -149);
    ctx.rotate(p.headTilt);

    // face
    const fg = ctx.createLinearGradient(-30, -30, 36, 30);
    fg.addColorStop(0, ch.skinLt);
    fg.addColorStop(.46, ch.skin);
    fg.addColorStop(1, ch.skinSh);
    ctx.fillStyle = fg;
    ctx.strokeStyle = 'rgba(88,38,55,.72)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-27, -29);
    ctx.bezierCurveTo(-33, -12, -30, 9, -18, 20);
    ctx.bezierCurveTo(-7, 30, 12, 30, 23, 19);
    ctx.bezierCurveTo(31, 10, 33, -7, 28, -21);
    ctx.bezierCurveTo(22, -35, 3, -40, -12, -37);
    ctx.bezierCurveTo(-21, -35, -26, -32, -27, -29);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // ear
    ctx.fillStyle = ch.skin;
    ctx.strokeStyle = 'rgba(103,48,62,.55)';
    ctx.lineWidth = .9;
    ctx.beginPath();
    ctx.ellipse(-28, 3, 6.5, 10, -.15, 0, TAU);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(152,79,83,.45)';
    ctx.beginPath(); ctx.arc(-28, 3, 3.6, -.9, 1.6); ctx.stroke();

    // cheek warmth
    ctx.save();
    ctx.globalAlpha = p.blush;
    const blush = ctx.createRadialGradient(14, 15, 0, 14, 15, 13);
    blush.addColorStop(0, 'rgba(255,113,125,.4)');
    blush.addColorStop(1, 'rgba(255,113,125,0)');
    ctx.fillStyle = blush;
    ctx.beginPath(); ctx.ellipse(14, 15, 14, 7, -.1, 0, TAU); ctx.fill();
    ctx.globalAlpha = p.blush * .55;
    ctx.beginPath(); ctx.ellipse(-8, 14, 8, 4, 0, 0, TAU); ctx.fill();
    ctx.restore();

    drawEyes(f, p, ch, t);
    drawNoseMouth(f, p, ch);
    drawBangs(f, p, ch, t);
    drawAccessories(f, p, ch, t);
    ctx.restore();
  }

  function drawEyes(f, p, ch, t) {
    const expression = p.expression;
    const blink = (f.animT + .7) % 5.2 < .11;
    const closed = expression === 'happy' || expression === 'hurt' || expression === 'ko' || blink || expression === 'wink';
    const lash = 'rgba(54,19,39,.92)';
    const brow = expression === 'fierce' ? 'rgba(65,21,39,.9)' : 'rgba(79,31,49,.8)';

    if (expression === 'ko') {
      // dazed spiral eyes
      for (const [cx, cy, rr] of [[-8, -1, 9], [17, -1, 10.5]]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = '#4a2036';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let a = 0; a < 5.8; a += .12) {
          const rad = .7 + a * 1.35;
          const xx = Math.cos(a) * rad, yy = Math.sin(a) * rad;
          if (a === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
        ctx.restore();
      }
      drawBrow(-12, -17, -1, brow, .8);
      drawBrow(14, -18, 1, brow, 1);
      return;
    }

    if (expression === 'happy' || expression === 'hurt' || blink) {
      const hurt = expression === 'hurt';
      for (const [cx, cy, w, s] of [[-8, -1, 11, .86], [17, -1, 13.5, 1]]) {
        ctx.strokeStyle = lash;
        ctx.lineWidth = 2.2 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (hurt) {
          // squeezed > < eyes
          ctx.moveTo(cx - w * .6, cy - 4);
          ctx.lineTo(cx + w * .45, cy);
          ctx.lineTo(cx - w * .6, cy + 4);
        } else {
          // happy arcs
          ctx.moveTo(cx - w * .65, cy + 1);
          ctx.quadraticCurveTo(cx, cy - w * .72, cx + w * .72, cy);
        }
        ctx.stroke();
        // lash wing
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.moveTo(cx + w * .55, cy - .5);
        ctx.lineTo(cx + w * .9, cy - 4);
        ctx.stroke();
      }
      return;
    }

    // open anime eyes
    ctx.save();
    ctx.globalAlpha = .18;
    ctx.fillStyle = ch.hairSh;
    ctx.beginPath(); ctx.ellipse(-9, -8, 12, 5, -.1, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(15.5, -8.5, 13, 5.5, -.08, 0, TAU); ctx.fill();
    ctx.restore();
    drawEye(-9, -1, 9.4, 9.0, .9, ch, expression, false);
    drawEye(15.5, -1, 10.7, 10.5, 1, ch, expression, true);

    // brows
    if (expression === 'fierce') {
      drawBrow(-10, -20, -1, brow, .85, true);
      drawBrow(15, -21, 1, brow, 1, true);
    } else if (expression === 'wink') {
      drawBrow(-10, -20, -1, brow, .8);
      drawBrow(15, -21, 1, brow, 1);
      // wink on the near eye by drawing a happy arc over it
      ctx.strokeStyle = lash;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(8, 0); ctx.quadraticCurveTo(17, -11, 27, 0);
      ctx.stroke();
    } else {
      drawBrow(-10, -20, -1, brow, .8);
      drawBrow(15, -21, 1, brow, 1);
    }
  }

  function drawEye(cx, cy, w, h, s, ch, expression, near) {
    ctx.save();
    ctx.translate(cx, cy);
    const lash = 'rgba(52,17,37,.95)';
    // eye white
    ctx.fillStyle = '#fff8ee';
    ctx.strokeStyle = 'rgba(83,35,53,.3)';
    ctx.lineWidth = .7;
    ctx.beginPath();
    ctx.moveTo(-w, 1);
    ctx.bezierCurveTo(-w * .9, -h * .9, w * .55, -h * .95, w * .9, -1);
    ctx.bezierCurveTo(w * .7, h * .72, -w * .45, h * .72, -w, 1);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // iris
    ctx.save();
    ctx.clip();
    const look = expression === 'fierce' ? 3.4 : 2.6;
    const ix = -1 + look, iy = .5;
    const iris = ctx.createRadialGradient(ix, iy - 2, 1, ix, iy, h * .7);
    iris.addColorStop(0, ch.eyeLt);
    iris.addColorStop(.32, ch.eye);
    iris.addColorStop(.78, ch.eyeDeep);
    iris.addColorStop(1, '#13213a');
    ctx.fillStyle = iris;
    ctx.beginPath(); ctx.ellipse(ix, iy, w * .55, h * .66, 0, 0, TAU); ctx.fill();
    // iris inner glow
    ctx.fillStyle = 'rgba(255,255,255,.2)';
    ctx.beginPath(); ctx.ellipse(ix, iy + h * .22, w * .34, h * .3, 0, 0, TAU); ctx.fill();
    // pupil
    ctx.fillStyle = 'rgba(13,12,28,.88)';
    ctx.beginPath(); ctx.ellipse(ix, iy + 1, w * .2, h * .34, 0, 0, TAU); ctx.fill();
    // highlights
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.beginPath(); ctx.arc(ix - w * .26, iy - h * .3, w * .18, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,230,.65)';
    ctx.beginPath(); ctx.arc(ix + w * .26, iy + h * .18, w * .08, 0, TAU); ctx.fill();
    // lower iris light
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.ellipse(ix, iy + h * .33, w * .34, h * .14, 0, 0, TAU); ctx.fill();
    ctx.restore();

    // top lash
    ctx.strokeStyle = lash;
    ctx.lineWidth = 2.4 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w - .5, 0);
    ctx.bezierCurveTo(-w * .8, -h * .9, w * .5, -h * .98, w * .92, -2);
    ctx.stroke();
    // wing
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(w * .76, -h * .52);
    ctx.quadraticCurveTo(w * 1.04, -h * .7, w * 1.22, -h * .42);
    ctx.stroke();
    // lower lash
    ctx.strokeStyle = 'rgba(86,37,54,.5)';
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(-w * .65, h * .42);
    ctx.quadraticCurveTo(0, h * .75, w * .62, h * .4);
    ctx.stroke();
    ctx.restore();
  }

  function drawBrow(cx, cy, dir, color, s, angry = false) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (angry) {
      ctx.moveTo(cx - 8 * s, cy - 2);
      ctx.quadraticCurveTo(cx, cy + 1, cx + 9 * s, cy + (dir > 0 ? 3 : 3));
    } else {
      ctx.moveTo(cx - 8 * s, cy + 1);
      ctx.quadraticCurveTo(cx, cy - 3, cx + 9 * s, cy + 1);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawNoseMouth(f, p, ch) {
    const expression = p.expression;
    // nose
    ctx.strokeStyle = 'rgba(137,69,76,.55)';
    ctx.lineWidth = .9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(23, 5);
    ctx.quadraticCurveTo(26, 9, 23, 10);
    ctx.stroke();

    const mx = 11, my = 18;
    if (expression === 'hurt' || expression === 'ko') {
      ctx.fillStyle = 'rgba(105,32,51,.88)';
      ctx.beginPath();
      ctx.ellipse(mx + 2, my, 5.5, 4.2, .12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,225,213,.5)';
      ctx.beginPath(); ctx.ellipse(mx + 2, my - 2, 4, 1, 0, 0, TAU); ctx.fill();
    } else if (p.mouth === 'shout' || p.mouth === 'grin') {
      ctx.fillStyle = 'rgba(111,29,51,.9)';
      ctx.beginPath();
      if (p.mouth === 'grin') {
        ctx.moveTo(mx - 4, my + 1);
        ctx.quadraticCurveTo(mx + 5, my + 8, mx + 12, my - 1);
        ctx.quadraticCurveTo(mx + 5, my + 2, mx - 4, my + 1);
      } else {
        ctx.ellipse(mx + 2, my + 1, 6, 5.5, .06, 0, TAU);
      }
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,237,.9)';
      ctx.beginPath();
      ctx.moveTo(mx - 3, my - 2);
      ctx.quadraticCurveTo(mx + 3, my + 1, mx + 9, my - 2);
      ctx.quadraticCurveTo(mx + 3, my - 4, mx - 3, my - 2);
      ctx.fill();
    } else {
      // glossy smile
      ctx.strokeStyle = 'rgba(118,39,58,.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx - 4, my);
      ctx.quadraticCurveTo(mx + 3, my + 5.5, mx + 10, my - .5);
      ctx.stroke();
      ctx.fillStyle = ch.lip;
      ctx.globalAlpha = .75;
      ctx.beginPath();
      ctx.ellipse(mx + 3, my + 3.2, 3, 1.2, .1, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,220,218,.55)';
      ctx.beginPath(); ctx.ellipse(mx + 4, my + 2.6, 1.5, .5, .1, 0, TAU); ctx.fill();
    }
  }

  function drawBangs(f, p, ch, t) {
    const sway = p.hairFlow * .12;
    const g = ctx.createLinearGradient(-30, -42, 34, 8);
    g.addColorStop(0, ch.hairLt);
    g.addColorStop(.35, ch.hair);
    g.addColorStop(.75, ch.hair);
    g.addColorStop(1, ch.hairSh);
    ctx.save();
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(66,23,53,.6)';
    ctx.lineWidth = 1;
    // soft under-fringe closes the forehead gaps
    ctx.beginPath();
    ctx.moveTo(-30, -22);
    ctx.bezierCurveTo(-28, -41, -6, -50, 13, -47);
    ctx.bezierCurveTo(31, -44, 40, -30, 34, -12);
    ctx.bezierCurveTo(27, -23, 18, -24, 12, -16);
    ctx.bezierCurveTo(5, -9, -2, -12, -7, -18);
    ctx.bezierCurveTo(-14, -26, -22, -25, -30, -18);
    ctx.closePath();
    ctx.fill();
    // sculpted, side-swept fringe
    ctx.beginPath();
    ctx.moveTo(-30, -20);
    ctx.bezierCurveTo(-34, -43, -10, -52, 12, -48);
    ctx.bezierCurveTo(29, -45, 39, -31, 34, -13);
    ctx.lineTo(27, -25);
    ctx.lineTo(24, -7);
    ctx.lineTo(16, -25);
    ctx.lineTo(9, -9);
    ctx.lineTo(0, -28);
    ctx.lineTo(-7, -12);
    ctx.lineTo(-16, -30);
    ctx.lineTo(-21, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // sweeping long bang across the temple
    ctx.beginPath();
    ctx.moveTo(34, -28);
    ctx.bezierCurveTo(27, -14, 17, -4, 5, -1);
    ctx.bezierCurveTo(15, -13, 22, -25, 25, -38);
    ctx.closePath();
    ctx.fill();

    // glossy hair highlight
    ctx.strokeStyle = 'rgba(255,231,205,.36)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-19, -40);
    ctx.quadraticCurveTo(0, -48, 19, -40);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, -35); ctx.quadraticCurveTo(4, -42, 14, -36);
    ctx.stroke();

    // side locks
    const lockG = ctx.createLinearGradient(-36, -26, -18, 30);
    lockG.addColorStop(0, ch.hairLt);
    lockG.addColorStop(.45, ch.hair);
    lockG.addColorStop(1, ch.hairSh);
    ctx.fillStyle = lockG;
    ctx.beginPath();
    ctx.moveTo(-29, -31);
    ctx.bezierCurveTo(-41, -17, -37 + sway, 7, -30 + sway, 28);
    ctx.bezierCurveTo(-24, 19, -21, 3, -21, -13);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(29, -30);
    ctx.bezierCurveTo(39, -18, 35 + sway, 6, 31 + sway, 22);
    ctx.bezierCurveTo(26, 13, 23, 1, 23, -12);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // wisps
    ctx.strokeStyle = 'rgba(255,227,202,.22)';
    ctx.lineWidth = .9;
    ctx.beginPath();
    ctx.moveTo(-24, -22); ctx.quadraticCurveTo(-31 + sway, 2, -25 + sway, 21);
    ctx.stroke();
    ctx.restore();
  }

  function drawAccessories(f, p, ch, t) {
    if (ch === CAST.hana) {
      // hibiscus
      ctx.save();
      ctx.translate(29, -32);
      ctx.rotate(-.2);
      ctx.fillStyle = '#ff4d75';
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate(i / 5 * TAU);
        ctx.beginPath();
        ctx.ellipse(0, -7, 4.6, 8.2, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffce63';
      ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff9b58';
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 3.2, Math.sin(a) * 3.2, .9, 0, TAU); ctx.fill();
      }
      ctx.restore();
      // dangling shell earring
      ctx.strokeStyle = ch.trim;
      ctx.lineWidth = .9;
      ctx.beginPath(); ctx.moveTo(-29, 10); ctx.quadraticCurveTo(-31, 18, -29, 22); ctx.stroke();
      ctx.fillStyle = 'rgba(255,224,159,.9)';
      ctx.beginPath(); ctx.ellipse(-29, 24, 2.8, 4, .1, 0, TAU); ctx.fill();
    } else {
      // crescent hair clip
      ctx.save();
      ctx.translate(-15, -32);
      ctx.rotate(-.35);
      ctx.strokeStyle = ch.trim;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 6, .6, 2.5); ctx.stroke();
      ctx.fillStyle = '#fff1c2';
      ctx.beginPath(); ctx.arc(5.5, -3.8, 1.2, 0, TAU); ctx.fill();
      ctx.restore();
      // long earring
      ctx.strokeStyle = ch.trim;
      ctx.lineWidth = .8;
      ctx.beginPath(); ctx.moveTo(-29, 9); ctx.lineTo(-30, 25); ctx.stroke();
      ctx.fillStyle = ch.trim;
      ctx.beginPath(); ctx.moveTo(-30, 25); ctx.lineTo(-27.5, 31); ctx.lineTo(-30, 36); ctx.lineTo(-32.5, 31); ctx.closePath(); ctx.fill();
      ctx.fillStyle = ch.auraAlt;
      ctx.beginPath(); ctx.arc(-30, 31, 1.5, 0, TAU); ctx.fill();
    }

    // sparkle eye highlight when winning / special
    if (p.sparkle) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const a = .5 + Math.sin(t * 6) * .3;
      ctx.fillStyle = `rgba(255,247,213,${a})`;
      drawStar(ctx, 27, -18, 5, 1.5, 4);
      drawStar(ctx, -14, -28, 3.5, 1, 4);
      ctx.restore();
    }
  }

  function drawBackHair(f, p, t) {
    const ch = f.char;
    const sway = p.hairFlow;
    const hairGrad = ctx.createLinearGradient(-62, -210, 56, 80);
    hairGrad.addColorStop(0, ch.hairLt);
    hairGrad.addColorStop(.25, ch.hair);
    hairGrad.addColorStop(.68, ch.hair);
    hairGrad.addColorStop(1, ch.hairSh);
    ctx.save();

    if (ch === CAST.hana) {
      // long back layer
      ctx.fillStyle = hairGrad;
      ctx.strokeStyle = 'rgba(85,25,64,.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-24, -200);
      ctx.bezierCurveTo(-53, -190, -58, -144, -48, -103);
      ctx.bezierCurveTo(-58, -65, -49 + sway * .4, -26, -34 + sway * .4, 11);
      ctx.bezierCurveTo(-20, 30, 3, 23, 13, 4);
      ctx.bezierCurveTo(30, -24, 38, -70, 28, -110);
      ctx.bezierCurveTo(42, -150, 30, -186, 6, -202);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // high ponytail
      ctx.fillStyle = hairGrad;
      ctx.beginPath();
      ctx.moveTo(-12, -200);
      ctx.bezierCurveTo(-44, -219, -80, -198, -84, -164 + sway * .2);
      ctx.bezierCurveTo(-90, -128, -104, -88, -87, -48 + sway * .5);
      ctx.bezierCurveTo(-73, -16 + sway * .4, -48, -18, -47, -46 + sway * .3);
      ctx.bezierCurveTo(-46, -78, -66, -102, -65, -138);
      ctx.bezierCurveTo(-64, -167, -43, -179, -11, -185);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // shaded inner waves
      ctx.fillStyle = 'rgba(116,27,70,.22)';
      ctx.beginPath();
      ctx.moveTo(-29, -195);
      ctx.bezierCurveTo(-63, -175, -80, -123, -70, -70);
      ctx.bezierCurveTo(-63, -39, -50, -33, -45, -55);
      ctx.bezierCurveTo(-51, -93, -56, -126, -42, -159);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,190,151,.2)';
      ctx.beginPath();
      ctx.moveTo(-17, -196);
      ctx.bezierCurveTo(-38, -170, -52, -122, -50, -80);
      ctx.bezierCurveTo(-48, -57, -40, -44, -39, -62);
      ctx.bezierCurveTo(-44, -104, -37, -148, -12, -178);
      ctx.closePath();
      ctx.fill();

      // ponytail inner strands
      ctx.strokeStyle = 'rgba(255,213,175,.24)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-25 - i * 7, -193 + i * 3);
        ctx.bezierCurveTo(-60 - i * 5, -160, -77 - i * 3, -107, -72 - i * 2, -62 + i * 4);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(116,25,68,.32)';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-20 - i * 9, -195);
        ctx.bezierCurveTo(-45 - i * 6, -162, -56 - i * 5, -110, -57 - i * 4, -71);
        ctx.stroke();
      }

      // ribbon tie
      ctx.fillStyle = ch.trim;
      ctx.strokeStyle = ch.trimSh;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-13, -197); ctx.lineTo(-27, -207); ctx.lineTo(-29, -190); ctx.lineTo(-14, -186); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, -196); ctx.lineTo(4, -208); ctx.lineTo(8, -192); ctx.lineTo(-6, -185); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ch.suit;
      ctx.beginPath(); ctx.arc(-11, -194, 3, 0, TAU); ctx.fill();
    } else {
      // long midnight hair
      ctx.fillStyle = hairGrad;
      ctx.strokeStyle = 'rgba(4,3,12,.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-22, -202);
      ctx.bezierCurveTo(-52, -193, -60, -152, -55, -108);
      ctx.bezierCurveTo(-72, -66, -67, -6, -53, 38);
      ctx.bezierCurveTo(-48, 55, -29, 61, -18, 49);
      ctx.bezierCurveTo(-10, 38, -20, 17, -9, -3);
      ctx.bezierCurveTo(5, -30, 36, -54, 39, -101);
      ctx.bezierCurveTo(41, -146, 25, -185, 5, -201);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // purple inner glow
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const inner = ctx.createLinearGradient(-40, -160, 30, 30);
      inner.addColorStop(0, 'rgba(116,76,163,0)');
      inner.addColorStop(.45, 'rgba(104,63,152,.18)');
      inner.addColorStop(1, 'rgba(80,220,211,.07)');
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.moveTo(-40, -171);
      ctx.bezierCurveTo(-53, -125, -57, -45, -45, 28);
      ctx.bezierCurveTo(-28, 46, -12, 20, -9, -8);
      ctx.bezierCurveTo(4, -44, 34, -77, 31, -130);
      ctx.closePath(); ctx.fill();
      ctx.restore();

      // fine strands
      ctx.strokeStyle = 'rgba(139,94,188,.28)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-24 - i * 5, -190 + i * 2);
        ctx.bezierCurveTo(-51 - i * 3, -135, -51 - i * 2, -51, -42 - i * 2, 28 + i * 3);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(75,227,208,.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(23, -160);
      ctx.bezierCurveTo(35, -106, 24, -47, 4, -8);
      ctx.stroke();

      // star clasp
      ctx.fillStyle = ch.trim;
      drawStar(ctx, -30, -167, 4.5, 1.5, 4);
    }

    // warm rim on hair
    ctx.strokeStyle = 'rgba(255,210,160,.12)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-15, -202);
    ctx.bezierCurveTo(-48, -193, -54, -151, -47, -108);
    ctx.stroke();
    ctx.restore();
  }

  function drawAttackFx(f, p, t) {
    if (f.attack && f.attack.type === 'special') {
      const u = f.attack.t / f.attack.total;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const a = Math.sin(Math.min(1, u * 1.8) * Math.PI) * .55;
      for (let i = 0; i < 7; i++) {
        const ang = t * 1.6 + i / 7 * TAU;
        const r = 45 + Math.sin(t * 3 + i) * 12;
        ctx.fillStyle = `rgba(255,213,131,${a})`;
        drawHeart(ctx, Math.cos(ang) * r + 30, -65 + Math.sin(ang) * r, 4.5);
      }
      ctx.restore();
    }
  }

  // ── portraits ────────────────────────────────────────────────────────────
  function drawPortraits() {
    const pCan = $('#portraitP');
    const eCan = $('#portraitE');
    if (pCan) drawPortrait(pCan, 'hana', true);
    if (eCan) drawPortrait(eCan, 'mika', false);
  }

  function drawPortrait(cnv, id, isPlayer) {
    const ch = CAST[id];
    const c = cnv.getContext('2d');
    const size = 160;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, size, size);
    const bg = c.createLinearGradient(0, 0, size, size);
    if (isPlayer) {
      bg.addColorStop(0, '#6e2247');
      bg.addColorStop(.52, '#e45b65');
      bg.addColorStop(1, '#ffb65e');
    } else {
      bg.addColorStop(0, '#0c1730');
      bg.addColorStop(.52, '#1c6474');
      bg.addColorStop(1, '#45d9c8');
    }
    c.fillStyle = bg;
    c.fillRect(0, 0, size, size);
    // sun / halo
    const halo = c.createRadialGradient(112, 44, 0, 112, 44, 70);
    halo.addColorStop(0, 'rgba(255,248,198,.8)');
    halo.addColorStop(.3, 'rgba(255,200,122,.3)');
    halo.addColorStop(1, 'rgba(255,157,115,0)');
    c.fillStyle = halo;
    c.fillRect(0, 0, size, size);

    c.save();
    c.translate(size / 2, size / 2 + 8);
    c.scale(1.32, 1.32);
    // shoulder / neck
    c.fillStyle = ch.skin;
    c.strokeStyle = 'rgba(90,43,58,.6)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-30, 45);
    c.quadraticCurveTo(-26, 26, -10, 23);
    c.lineTo(12, 23);
    c.quadraticCurveTo(30, 27, 35, 48);
    c.lineTo(36, 58); c.lineTo(-32, 58); c.closePath();
    c.fill(); c.stroke();
    // hair halo
    const hg = c.createLinearGradient(-45, -45, 40, 50);
    hg.addColorStop(0, ch.hairLt);
    hg.addColorStop(.35, ch.hair);
    hg.addColorStop(1, ch.hairSh);
    c.fillStyle = hg;
    c.beginPath();
    c.ellipse(0, -4, 42, 48, 0, 0, TAU);
    c.fill();
    if (id === 'hana') {
      c.beginPath();
      c.ellipse(-38, 20, 18, 38, -.3, 0, TAU);
      c.fill();
    } else {
      c.beginPath();
      c.ellipse(34, 20, 16, 44, .3, 0, TAU);
      c.fill();
    }
    // face helper
    c.translate(-4, 149);
    c.rotate(-.04);
    const fakeF = { char: ch, animT: 1.4, state: 'idle', x: 0, y: 0, vx: 0 };
    const fakeP = {
      headTilt: -.02, hairFlow: 0, blush: .7, expression: 'smile', mouth: 'smile', sparkle: false
    };
    const realCtx = ctx;
    try {
      ctx = c;
      drawHead(fakeF, fakeP, 1.4, {});
    } finally {
      ctx = realCtx;
    }
    c.restore();

    // glossy edge / vignette
    c.save();
    const v = c.createRadialGradient(80, 64, 25, 80, 80, 100);
    v.addColorStop(.55, 'rgba(25,4,30,0)');
    v.addColorStop(1, 'rgba(18,2,24,.45)');
    c.fillStyle = v; c.fillRect(0, 0, size, size);
    c.restore();
  }

  // ── startup / loop ───────────────────────────────────────────────────────
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const wasTitle = game.mode === 'title';
      const px = player ? player.x / (W || 1) : 0;
      const ex = enemy ? enemy.x / (W || 1) : 0;
      resize();
      if (!wasTitle) {
        if (player) player.x = px * W;
        if (enemy) enemy.x = ex * W;
        layoutFighters();
      } else {
        titleP.x = W * .235; titleE.x = W * .765;
      }
    }, 120);
  });
  window.addEventListener('orientationchange', () => setTimeout(resize, 180));

  const FIXED_STEP = 1 / 60;
  let accumulator = 0;
  let lastTitlePaint = 0;
  function tick(now) {
    // The title art is expensive to paint; a 12fps flourish keeps the page
    // responsive while still feeling alive.
    if (game.mode === 'title' && now - lastTitlePaint < 78) {
      last = now;
      requestAnimationFrame(tick);
      return;
    }
    lastTitlePaint = now;
    const elapsed = clamp((now - last) / 1000, 0, .34);
    last = now;
    accumulator += elapsed;
    let steps = 0;
    while (accumulator >= FIXED_STEP && steps < 20) {
      update(FIXED_STEP);
      accumulator -= FIXED_STEP;
      steps++;
    }
    if (steps === 20) accumulator = 0;
    if (game.mode === 'fight' || game.mode === 'paused' || game.mode === 'over') updateHud();
    if (!PERF.pauseRender) render();
    requestAnimationFrame(tick);
  }

  function boot() {
    resize();
    showTitle();
    drawPortraits();
    app.dataset.mode = 'title';
    document.fonts?.ready.then(() => { drawPortraits(); });
    setTimeout(() => {
      ui.loading.classList.add('done');
      setTimeout(() => ui.loading.remove(), 700);
    }, 240);
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
