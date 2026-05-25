/* ============================================
   FocusFlow — Pomodoro Timer & Ambient Sounds
   ============================================ */

(function () {
  'use strict';

  // --- Constants ---
  const MODES = {
    work:  { label: 'Focus Time',     duration: 25 * 60 },
    short: { label: 'Short Break',    duration: 5  * 60 },
    long:  { label: 'Long Break',     duration: 15 * 60 }
  };
  const CIRCUMFERENCE = 2 * Math.PI * 120; // r=120

  // --- State ---
  let currentMode = 'work';
  let timeLeft = MODES.work.duration;
  let totalTime = MODES.work.duration;
  let isRunning = false;
  let timerInterval = null;
  let sessionsCompleted = 0;
  let darkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;

  // --- DOM refs ---
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);

  const app = $('#app');
  const timerTime = $('#timerTime');
  const timerLabel = $('#timerLabel');
  const progressRing = $('#progressRing');
  const startBtn = $('#startBtn');
  const resetBtn = $('#resetBtn');
  const skipBtn = $('#skipBtn');
  const themeToggle = $('#themeToggle');
  const sessionCount = $('#sessionCount');
  const soundGrid = $('#soundGrid');
  const timerContainer = $('.timer-container');

  // --- Init ---
  function init() {
    if (darkMode) app.classList.add('dark');
    progressRing.style.strokeDasharray = CIRCUMFERENCE;
    updateDisplay();
    bindEvents();
    initSounds();
  }

  // --- Timer ---
  function startTimer() {
    if (isRunning) return;
    isRunning = true;
    updatePlayPause();
    timerContainer.classList.add('pulsing');
    timerInterval = setInterval(() => {
      timeLeft--;
      if (timeLeft <= 0) {
        timeLeft = 0;
        stopTimer();
        onSessionEnd();
      }
      updateDisplay();
    }, 1000);
  }

  function stopTimer() {
    isRunning = false;
    clearInterval(timerInterval);
    timerInterval = null;
    updatePlayPause();
    timerContainer.classList.remove('pulsing');
  }

  function resetTimer() {
    stopTimer();
    timeLeft = MODES[currentMode].duration;
    totalTime = timeLeft;
    updateDisplay();
  }

  function skipSession() {
    stopTimer();
    onSessionEnd();
  }

  function onSessionEnd() {
    // Play a notification sound
    playNotificationChime();
    if (currentMode === 'work') {
      sessionsCompleted++;
      updateSessionDots();
      sessionCount.textContent = sessionsCompleted;
      // Every 4 work sessions -> long break, else short break
      const nextMode = (sessionsCompleted % 4 === 0) ? 'long' : 'short';
      switchMode(nextMode);
    } else {
      switchMode('work');
    }
  }

  function switchMode(mode) {
    stopTimer();
    currentMode = mode;
    timeLeft = MODES[mode].duration;
    totalTime = timeLeft;
    // Update active button
    $$('.mode-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.mode === mode));
    updateDisplay();
  }

  function updateDisplay() {
    const min = Math.floor(timeLeft / 60);
    const sec = timeLeft % 60;
    timerTime.textContent = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    timerLabel.textContent = MODES[currentMode].label;
    // Update ring
    const progress = totalTime > 0 ? timeLeft / totalTime : 1;
    const offset = CIRCUMFERENCE * (1 - progress);
    progressRing.style.strokeDashoffset = offset;
    // Update page title
    document.title = `${timerTime.textContent} — FocusFlow`;
  }

  function updatePlayPause() {
    const iconPlay = startBtn.querySelector('.icon-play');
    const iconPause = startBtn.querySelector('.icon-pause');
    iconPlay.style.display = isRunning ? 'none' : 'block';
    iconPause.style.display = isRunning ? 'block' : 'none';
  }

  function updateSessionDots() {
    for (let i = 0; i < 4; i++) {
      const dot = $(`#dot${i}`);
      if (dot) dot.classList.toggle('filled', i < (sessionsCompleted % 4 || (sessionsCompleted > 0 && sessionsCompleted % 4 === 0 ? 4 : sessionsCompleted % 4)));
    }
    // Fix: fill all 4 when sessionsCompleted is a multiple of 4
    if (sessionsCompleted % 4 === 0 && sessionsCompleted > 0) {
      for (let i = 0; i < 4; i++) $(`#dot${i}`).classList.add('filled');
    }
  }

  function playNotificationChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587, ctx.currentTime);
      osc.frequency.setValueAtTime(784, ctx.currentTime + 0.15);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.6);
    } catch (e) { /* silent fail */ }
  }

  // --- Theme ---
  function toggleTheme() {
    darkMode = !darkMode;
    app.classList.toggle('dark', darkMode);
  }

  // --- Events ---
  function bindEvents() {
    startBtn.addEventListener('click', () => isRunning ? stopTimer() : startTimer());
    resetBtn.addEventListener('click', resetTimer);
    skipBtn.addEventListener('click', skipSession);
    themeToggle.addEventListener('click', toggleTheme);
    $$('.mode-btn').forEach(btn => {
      btn.addEventListener('click', () => switchMode(btn.dataset.mode));
    });
  }

  // ==============================
  // AMBIENT SOUND MIXER (Web Audio API)
  // ==============================
  let audioCtx = null;
  const sounds = {};

  function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return audioCtx;
  }

  function initSounds() {
    // Each sound card's slider controls its volume
    $$('.sound-card').forEach(card => {
      const soundName = card.dataset.sound;
      const slider = card.querySelector('.sound-slider');
      slider.addEventListener('input', (e) => {
        e.stopPropagation();
        const vol = parseInt(slider.value) / 100;
        setSoundVolume(soundName, vol);
        card.classList.toggle('active', vol > 0);
      });
      // Click card to toggle on/off at 50%
      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('sound-slider')) return;
        const vol = parseInt(slider.value);
        if (vol > 0) {
          slider.value = 0;
          setSoundVolume(soundName, 0);
          card.classList.remove('active');
        } else {
          slider.value = 50;
          setSoundVolume(soundName, 0.5);
          card.classList.add('active');
        }
      });
    });
  }

  function setSoundVolume(name, vol) {
    if (vol > 0 && !sounds[name]) {
      sounds[name] = createSound(name);
    }
    if (sounds[name]) {
      if (sounds[name].gain) {
        sounds[name].gain.gain.setTargetAtTime(vol, getAudioCtx().currentTime, 0.1);
      }
      if (vol === 0) {
        // Stop and clean up after fade
        setTimeout(() => {
          if (sounds[name] && sounds[name].stop) sounds[name].stop();
          delete sounds[name];
        }, 200);
      }
    }
  }

  // --- Sound Generators ---

  function createNoiseBuffer(ctx, seconds) {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function createBrownNoiseBuffer(ctx, seconds) {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = data[i];
      data[i] *= 3.5; // compensate
    }
    return buffer;
  }

  function createSound(name) {
    const ctx = getAudioCtx();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.connect(ctx.destination);

    const nodes = [];

    switch (name) {
      case 'rain': {
        // Pink-ish noise filtered for rain
        const buf = createNoiseBuffer(ctx, 4);
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 800;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 8000;
        src.connect(hp).connect(lp).connect(gain);
        src.start();
        nodes.push(src);
        break;
      }
      case 'cafe': {
        // Low rumble (brown noise) + occasional mid-range bumps
        const buf = createBrownNoiseBuffer(ctx, 4);
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
        src.connect(lp).connect(gain);
        src.start();
        nodes.push(src);
        // Add some mid-range murmur
        const buf2 = createNoiseBuffer(ctx, 4);
        const src2 = ctx.createBufferSource();
        src2.buffer = buf2; src2.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 400; bp.Q.value = 2;
        const g2 = ctx.createGain(); g2.gain.value = 0.15;
        src2.connect(bp).connect(g2).connect(gain);
        src2.start();
        nodes.push(src2);
        break;
      }
      case 'fire': {
        // Crackling: filtered noise with LFO modulation
        const buf = createNoiseBuffer(ctx, 4);
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 3;
        // LFO for crackling effect
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 3;
        const lfoGain = ctx.createGain(); lfoGain.gain.value = 500;
        lfo.connect(lfoGain).connect(bp.frequency);
        lfo.start();
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4000;
        src.connect(bp).connect(lp).connect(gain);
        src.start();
        nodes.push(src, lfo);
        break;
      }
      case 'birds': {
        // Multiple sine oscillators with frequency modulation for bird chirps
        const birdFreqs = [2200, 2800, 3400, 1800];
        birdFreqs.forEach((freq, i) => {
          const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
          const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = 4 + i * 1.5;
          const modGain = ctx.createGain(); modGain.gain.value = 400;
          mod.connect(modGain).connect(osc.frequency);
          const envGain = ctx.createGain(); envGain.gain.value = 0.08;
          osc.connect(envGain).connect(gain);
          osc.start(); mod.start();
          nodes.push(osc, mod);
        });
        break;
      }
      case 'wind': {
        // Slowly filtered brown noise
        const buf = createBrownNoiseBuffer(ctx, 4);
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.5;
        // LFO to modulate filter for gusting
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.2;
        const lfoGain = ctx.createGain(); lfoGain.gain.value = 300;
        lfo.connect(lfoGain).connect(bp.frequency);
        lfo.start();
        src.connect(bp).connect(gain);
        src.start();
        nodes.push(src, lfo);
        break;
      }
    }

    return {
      gain,
      nodes,
      stop() {
        nodes.forEach(n => { try { n.stop(); } catch(e) {} });
      }
    };
  }

  // --- Boot ---
  document.addEventListener('DOMContentLoaded', init);
})();
