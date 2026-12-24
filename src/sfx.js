// Bozor Qiroli — yumshoq bosish tovushlari (WebAudio, tashqi fayllarsiz).

let audioCtx = null;
let lastTapAt = 0;

function getCtx() {
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function tone({ freq = 440, endFreq = freq, dur = 0.08, type = 'sine', gain = 0.035, delay = 0 }) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    // Ovoz qo‘llab-quvvatlanmasa ham o‘yin davom etadi.
  }
}

export function playSfx(name = 'tap') {
  if (name === 'tap') {
    const now = Date.now();
    if (now - lastTapAt < 35) return;
    lastTapAt = now;
    tone({ freq: 620, endFreq: 840, dur: 0.055, type: 'triangle', gain: 0.028 });
  } else if (name === 'tapBig') {
    tone({ freq: 460, endFreq: 720, dur: 0.085, type: 'triangle', gain: 0.038 });
    tone({ freq: 920, endFreq: 1240, dur: 0.05, type: 'sine', gain: 0.02, delay: 0.02 });
  } else if (name === 'pop') {
    tone({ freq: 520, endFreq: 760, dur: 0.08, type: 'sine', gain: 0.03 });
  } else if (name === 'success') {
    tone({ freq: 523, endFreq: 659, dur: 0.09, type: 'triangle', gain: 0.035 });
    tone({ freq: 784, endFreq: 1046, dur: 0.13, type: 'triangle', gain: 0.032, delay: 0.08 });
  } else if (name === 'error') {
    tone({ freq: 260, endFreq: 190, dur: 0.13, type: 'sawtooth', gain: 0.022 });
    tone({ freq: 220, endFreq: 165, dur: 0.14, type: 'triangle', gain: 0.028, delay: 0.06 });
  } else if (name === 'action') {
    tone({ freq: 340, endFreq: 760, dur: 0.14, type: 'triangle', gain: 0.04 });
    tone({ freq: 760, endFreq: 1180, dur: 0.1, type: 'sine', gain: 0.026, delay: 0.08 });
  } else if (name === 'join') {
    tone({ freq: 659, dur: 0.07, type: 'triangle', gain: 0.03 });
    tone({ freq: 880, dur: 0.09, type: 'triangle', gain: 0.03, delay: 0.07 });
  }
}

const TAP_SELECTOR =
  'button, .btn, [role="button"], .room-card, .preset-btn, .seg, .profile-chip, .code-chip, .game-action-btn, label.btn';

export function installTapSounds() {
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest(TAP_SELECTOR) : null;
      if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
      if (target.matches('input, textarea')) return;
      const big = target.matches(
        '.btn-primary, .btn-gold, .btn-danger, #start-btn, #ready-btn, .game-action-btn, .btn-lg, .btn-xl'
      );
      playSfx(big ? 'tapBig' : 'tap');
    },
    { passive: true, capture: true }
  );
}
