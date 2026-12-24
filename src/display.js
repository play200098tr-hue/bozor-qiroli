// Bozor Qiroli — telefon o‘yin ekraniga kirganda to‘liq ekran + yon (landscape) rejimga urinish.
// Qo‘llab-quvvatlanmasa, CSS orqali «Telefonni yon tomonga buring» overlay ko‘rsatiladi.

let weEnteredFullscreen = false;
let retryListenerAttached = false;
let displayListenersAttached = false;
let gameActive = false;

export function isPhoneDevice() {
  try {
    const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const narrow = Math.min(window.innerWidth, window.innerHeight) <= 540;
    const touch = (navigator.maxTouchPoints || 0) > 0;
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    return (coarse || mobileUa) && (narrow || touch || mobileUa);
  } catch {
    return false;
  }
}

function requestFullscreenSafe() {
  if (document.fullscreenElement || document.webkitFullscreenElement) return Promise.resolve(true);
  const el = document.documentElement;
  const fn = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fn) return Promise.resolve(false);
  try {
    const result = fn.call(el, { navigationUI: 'hide' });
    if (result && typeof result.then === 'function') {
      return result.then(
        () => {
          weEnteredFullscreen = true;
          return true;
        },
        () => false
      );
    }
    weEnteredFullscreen = true;
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

function lockLandscapeSafe() {
  try {
    const orientation = window.screen && window.screen.orientation;
    if (orientation && typeof orientation.lock === 'function') {
      const result = orientation.lock('landscape');
      if (result && typeof result.then === 'function') {
        return result.then(
          () => true,
          () => false
        );
      }
      return Promise.resolve(true);
    }
    if (typeof window.screen !== 'undefined' && typeof window.screen.lockOrientation === 'function') {
      return Promise.resolve(Boolean(window.screen.lockOrientation('landscape')));
    }
  } catch {
    // Qo‘llab-quvvatlanmadi.
  }
  return Promise.resolve(false);
}

async function attemptFullscreenLandscape() {
  if (!isPhoneDevice()) return { fullscreen: false, locked: false };
  const fs = await requestFullscreenSafe();
  const locked = await lockLandscapeSafe();
  return { fullscreen: fs, locked };
}

function syncDisplayClasses() {
  document.body.classList.toggle('game-active', gameActive);
  document.body.classList.toggle('is-phone', isPhoneDevice());
}

export function enterGameDisplay() {
  gameActive = true;
  syncDisplayClasses();
  if (!isPhoneDevice()) return;

  attemptFullscreenLandscape().then(() => syncDisplayClasses());

  // Brauzer birinchi bosishni talab qilsa, o‘yin ichidagi birinchi tegishda yana urinamiz.
  if (!retryListenerAttached) {
    retryListenerAttached = true;
    document.addEventListener(
      'pointerdown',
      () => {
        if (!gameActive || !isPhoneDevice()) return;
        const fsNeeded = !document.fullscreenElement && !document.webkitFullscreenElement;
        if (fsNeeded) attemptFullscreenLandscape().then(() => syncDisplayClasses());
        else syncDisplayClasses();
      },
      { passive: true, capture: true }
    );
  }
  if (!displayListenersAttached) {
    displayListenersAttached = true;
    window.addEventListener('resize', syncDisplayClasses, { passive: true });
    window.addEventListener('orientationchange', syncDisplayClasses, { passive: true });
  }
}

export function leaveGameDisplay() {
  gameActive = false;
  syncDisplayClasses();
  try {
    if (screen.orientation && typeof screen.orientation.unlock === 'function') screen.orientation.unlock();
  } catch {
    // e’tiborsiz
  }
  if (weEnteredFullscreen) {
    weEnteredFullscreen = false;
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit && (document.fullscreenElement || document.webkitFullscreenElement)) {
        const res = exit.call(document);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // e’tiborsiz
    }
  }
}
