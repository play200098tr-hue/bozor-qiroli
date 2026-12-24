// 2–3-bosqich: boshqaruvlar — virtual joystick, kamera (suring/pinch/g‘ildirak),
// klaviatura (WASD/strelkalar, Space — sakrash, E — amal), Shift Lock (sichqoncha bilan burish).

import { CAM, clamp } from './shared.js';

const KEY_VECTORS = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

function isTypingTarget(el) {
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable));
}

function isModalOpen() {
  return document.body.classList.contains('modal-open');
}

function normalizeYaw(yaw) {
  let y = yaw;
  while (y > Math.PI) y -= Math.PI * 2;
  while (y < -Math.PI) y += Math.PI * 2;
  return y;
}

export function attachControls(world) {
  const { canvas, mount } = world;

  // ---------- O‘lcham ----------
  const resize = () => world._resize();
  world.resizeObserver = new ResizeObserver(resize);
  world.resizeObserver.observe(mount);
  world._listen(window, 'resize', resize);
  world._listen(window, 'orientationchange', resize);
  resize();

  // ---------- Virtual joystick ----------
  const joyEl = world.joystickEl;
  const joy = world.joy;

  function resetJoystickVisual() {
    if (world.knobEl) world.knobEl.style.transform = 'translate(0px, 0px)';
    joyEl?.classList.remove('is-active');
  }

  function joyMove(e) {
    if (joy.pointerId === null || e.pointerId !== joy.pointerId) return;
    e.preventDefault();
    let dx = e.clientX - joy.cx;
    let dy = e.clientY - joy.cy;
    const dist = Math.hypot(dx, dy);
    const r = joy.radius || 32;
    if (dist > r) {
      dx *= r / dist;
      dy *= r / dist;
    }
    joy.x = dx / r;
    joy.y = -dy / r;
    if (world.knobEl) world.knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  }

  function joyDown(e) {
    if (joy.pointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    world._blurTyping();
    const ring = joyEl?.querySelector('.joystick-ring');
    if (!joyEl || !ring) return;
    joy.pointerId = e.pointerId;
    const rect = ring.getBoundingClientRect();
    joy.cx = rect.left + rect.width / 2;
    joy.cy = rect.top + rect.height / 2;
    joy.radius = Math.max(24, Math.min(rect.width, rect.height) * 0.32);
    try {
      joyEl.setPointerCapture(e.pointerId);
    } catch {
      // e’tiborsiz
    }
    joyEl.classList.add('is-active');
    joyMove(e);
  }

  function joyUp(e) {
    if (joy.pointerId === null || e.pointerId !== joy.pointerId) return;
    try {
      if (joyEl?.hasPointerCapture(e.pointerId)) joyEl.releasePointerCapture(e.pointerId);
    } catch {
      // e’tiborsiz
    }
    joy.pointerId = null;
    joy.x = 0;
    joy.y = 0;
    resetJoystickVisual();
  }

  if (joyEl) {
    world._listen(joyEl, 'pointerdown', joyDown);
    world._listen(joyEl, 'pointermove', joyMove);
    world._listen(joyEl, 'pointerup', joyUp);
    world._listen(joyEl, 'pointercancel', joyUp);
    world._listen(joyEl, 'lostpointercapture', (e) => {
      if (e.pointerId === joy.pointerId) joyUp(e);
    });
    // Pointer capture ishlamay qolsa ham barmoq ko‘tarilganda joystick bo‘shasin.
    world._listen(window, 'pointerup', joyUp, true);
    world._listen(window, 'pointercancel', joyUp, true);
  }

  // ---------- Kamera: surish / pinch / g‘ildirak ----------
  const pointers = world.pointers;

  function zoomLimits() {
    if (world.shiftLock) {
      return {
        min: CAM.shiftMinDistance ?? 3.6,
        max: CAM.shiftMaxDistance ?? 7.2,
      };
    }
    return { min: CAM.minDistance, max: CAM.maxDistance };
  }

  function clampCamDist(dist) {
    const lim = zoomLimits();
    world.camDist = clamp(dist, lim.min, lim.max);
  }

  function pinchDistance() {
    const pts = [...pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function camDown(e) {
    if (world.shiftLock) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    world._blurTyping();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // e’tiborsiz
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      world.dragPointerId = e.pointerId;
      world.dragLastX = e.clientX;
      world.dragLastY = e.clientY;
      world.pinchStart = null;
    } else if (pointers.size === 2) {
      world.dragPointerId = null;
      world.pinchStart = pinchDistance();
      world.pinchDist0 = world.camDist;
    }
  }

  function camMove(e) {
    if (world.shiftLock) return;
    const p = pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;

    if (pointers.size >= 2 && world.pinchStart) {
      const d = pinchDistance();
      if (d > 8) {
        clampCamDist(world.pinchDist0 * (world.pinchStart / d));
      }
      return;
    }

    if (world.dragPointerId !== e.pointerId) return;
    const dx = e.clientX - world.dragLastX;
    const dy = e.clientY - world.dragLastY;
    world.dragLastX = e.clientX;
    world.dragLastY = e.clientY;

    // “Dunyoni ushlab surish” mantiqi: o‘ngga sursangiz kamera chapga aylanadi
    world.camYaw = normalizeYaw(world.camYaw + dx * CAM.rotateSpeed);
    world.camPitch = clamp(world.camPitch - dy * CAM.rotateSpeed, CAM.minPitch, CAM.maxPitch);
  }

  function camUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try {
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    } catch {
      // e’tiborsiz
    }
    if (world.dragPointerId === e.pointerId) world.dragPointerId = null;
    if (pointers.size < 2) world.pinchStart = null;
    if (pointers.size === 1 && world.dragPointerId === null) {
      const entry = pointers.entries().next().value;
      if (entry) {
        world.dragPointerId = entry[0];
        world.dragLastX = entry[1].x;
        world.dragLastY = entry[1].y;
      }
    }
  }

  world._listen(canvas, 'pointerdown', camDown);
  world._listen(canvas, 'pointermove', camMove);
  world._listen(canvas, 'pointerup', camUp);
  world._listen(canvas, 'pointercancel', camUp);
  world._listen(window, 'pointerup', camUp, true);
  world._listen(window, 'pointercancel', camUp, true);
  world._listen(canvas, 'lostpointercapture', (e) => {
    if (pointers.has(e.pointerId)) camUp(e);
  });
  world._listen(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault();
      if (world.shiftLock) {
        clampCamDist(world.camDist + e.deltaY * CAM.zoomSpeed * 0.7);
      } else {
        clampCamDist(world.camDist + e.deltaY * CAM.zoomSpeed);
      }
    },
    { passive: false }
  );
  world._listen(canvas, 'contextmenu', (e) => e.preventDefault());

  // ---------- Shift Lock ----------
  function syncShiftUi() {
    const active = Boolean(world.shiftLock);
    document.body.classList.toggle('shift-lock-on', active);
    if (world.crosshairEl) world.crosshairEl.hidden = !active;
    const btn = world.shiftLockBtn;
    if (btn) {
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      const label = btn.querySelector('.shift-label');
      if (label) label.textContent = active ? 'Shift Lock: yoniq' : 'Shift Lock';
      btn.title = active ? 'Shift Lock yoniq — o‘chirish uchun Shift yoki Esc' : 'Shift Lock (Shift)';
    }
  }

  function requestPointerLock() {
    if (!canvas.requestPointerLock) return;
    try {
      const res = canvas.requestPointerLock();
      if (res && typeof res.then === 'function') res.then(() => {}, () => {});
    } catch {
      // Brauzer ruxsat bermasa ham Shift Lock rejimi sichqoncha harakati bilan ishlaydi.
    }
  }

  function setShiftLock(on) {
    const next = Boolean(on);
    if (world.shiftLock === next) {
      syncShiftUi();
      return;
    }
    world.shiftLock = next;
    if (next) {
      world.savedCam = {
        dist: clamp(world.camDist, CAM.minDistance, CAM.maxDistance),
        pitch: clamp(world.camPitch, CAM.minPitch, CAM.maxPitch),
      };
      world.camDist = clamp(CAM.shiftDistance ?? 4.9, CAM.shiftMinDistance ?? 3.6, CAM.shiftMaxDistance ?? 7.2);
      world.camPitch = clamp(CAM.shiftPitch ?? 0.34, CAM.shiftMinPitch ?? 0.12, CAM.shiftMaxPitch ?? 0.7);
      world.pointers.clear();
      world.dragPointerId = null;
      world.pinchStart = null;
      requestPointerLock();
    } else {
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch {
          // e’tiborsiz
        }
      }
      world.pointerLocked = false;
      if (world.savedCam) {
        world.camDist = clamp(world.savedCam.dist, CAM.minDistance, CAM.maxDistance);
        world.camPitch = clamp(world.savedCam.pitch, CAM.minPitch, CAM.maxPitch);
        world.savedCam = null;
      }
    }
    syncShiftUi();
  }

  world.setShiftLock = setShiftLock;
  world.toggleShiftLock = () => setShiftLock(!world.shiftLock);
  world.exitShiftLock = () => {
    if (world.shiftLock) setShiftLock(false);
  };

  world._listen(document, 'pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    world.pointerLocked = locked;
    if (!locked && world.shiftLock) {
      // Brauzer Esc yoki boshqa sabab bilan pointer lock’ni tugatdi.
      setShiftLock(false);
    }
  });
  world._listen(document, 'pointerlockerror', () => {
    world.pointerLocked = false;
  });

  if (world.shiftLockBtn) {
    world._listen(world.shiftLockBtn, 'click', (e) => {
      e.preventDefault();
      world.toggleShiftLock();
    });
  }
  syncShiftUi();

  world._listen(document, 'mousemove', (e) => {
    if (!world.shiftLock) return;
    const mx = Number(e.movementX) || 0;
    const my = Number(e.movementY) || 0;
    if (!mx && !my) return;
    const sens = CAM.mouseSensitivity ?? 0.0024;
    world.camYaw = normalizeYaw(world.camYaw - mx * sens);
    const minP = CAM.shiftMinPitch ?? 0.12;
    const maxP = CAM.shiftMaxPitch ?? 0.7;
    world.camPitch = clamp(world.camPitch + my * sens, minP, maxP);
  });

  // ---------- Klaviatura ----------
  function keyDown(e) {
    if (isTypingTarget(document.activeElement)) return;
    if (isModalOpen()) return;
    if (document.body.classList.contains('game-finished')) return;

    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) {
        e.preventDefault();
        world.toggleShiftLock();
      }
      return;
    }
    if (e.code === 'Escape' && world.shiftLock) {
      e.preventDefault();
      setShiftLock(false);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.code === 'Space') {
      if (e.repeat) return;
      e.preventDefault();
      if (typeof world.triggerJump === 'function') world.triggerJump();
      if (typeof world.onJump === 'function') world.onJump();
      return;
    }
    if (e.code === 'KeyE') {
      if (e.repeat) return;
      e.preventDefault();
      if (typeof world.onAction === 'function') world.onAction();
      return;
    }
    if (!KEY_VECTORS[e.code]) return;
    world.keys.add(e.code);
    e.preventDefault();
  }

  function keyUp(e) {
    if (KEY_VECTORS[e.code] && world.keys.delete(e.code)) e.preventDefault();
  }

  function clearInputs() {
    world.keys.clear();
    if (joy.pointerId !== null || joy.x !== 0 || joy.y !== 0) {
      joy.pointerId = null;
      joy.x = 0;
      joy.y = 0;
      resetJoystickVisual();
    }
    for (const id of [...pointers.keys()]) {
      try {
        if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      } catch {
        // e’tiborsiz
      }
    }
    pointers.clear();
    world.dragPointerId = null;
    world.pinchStart = null;
    if (world.shiftLock) setShiftLock(false);
  }

  world._listen(window, 'keydown', keyDown);
  world._listen(window, 'keyup', keyUp);
  world._listen(window, 'blur', clearInputs);
  world._listen(window, 'pagehide', clearInputs);
  world._listen(document, 'visibilitychange', () => {
    if (document.hidden) clearInputs();
    else world.lastTime = performance.now();
  });

  return { clearInputs };
}
