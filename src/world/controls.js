// 2-bosqich: boshqaruvlar — virtual joystick, kamera (suring/pinch/g‘ildirak), klaviatura (WASD/strelkalar).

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

  function joyMove(e) {
    if (e.pointerId !== joy.pointerId) return;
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
    if (e.pointerId !== joy.pointerId) return;
    try {
      if (joyEl?.hasPointerCapture(e.pointerId)) joyEl.releasePointerCapture(e.pointerId);
    } catch {
      // e’tiborsiz
    }
    joy.pointerId = null;
    joy.x = 0;
    joy.y = 0;
    joyEl?.classList.remove('is-active');
    if (world.knobEl) world.knobEl.style.transform = 'translate(0px, 0px)';
  }

  if (joyEl) {
    world._listen(joyEl, 'pointerdown', joyDown);
    world._listen(joyEl, 'pointermove', joyMove);
    world._listen(joyEl, 'pointerup', joyUp);
    world._listen(joyEl, 'pointercancel', joyUp);
    world._listen(joyEl, 'lostpointercapture', (e) => {
      if (e.pointerId === joy.pointerId) joyUp(e);
    });
  }

  // ---------- Kamera: surish / pinch / g‘ildirak ----------
  const pointers = world.pointers;

  function pinchDistance() {
    const pts = [...pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function camDown(e) {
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
    const p = pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;

    if (pointers.size >= 2 && world.pinchStart) {
      const d = pinchDistance();
      if (d > 8) {
        world.camDist = clamp(world.pinchDist0 * (world.pinchStart / d), CAM.minDistance, CAM.maxDistance);
      }
      return;
    }

    if (world.dragPointerId !== e.pointerId) return;
    const dx = e.clientX - world.dragLastX;
    const dy = e.clientY - world.dragLastY;
    world.dragLastX = e.clientX;
    world.dragLastY = e.clientY;

    // “Dunyoni ushlab surish” mantiqi: o‘ngga sursangiz kamera chapga aylanadi
    world.camYaw += dx * CAM.rotateSpeed;
    if (world.camYaw > Math.PI) world.camYaw -= Math.PI * 2;
    else if (world.camYaw < -Math.PI) world.camYaw += Math.PI * 2;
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
  world._listen(canvas, 'lostpointercapture', (e) => {
    if (pointers.has(e.pointerId)) camUp(e);
  });
  world._listen(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault();
      world.camDist = clamp(world.camDist + e.deltaY * CAM.zoomSpeed, CAM.minDistance, CAM.maxDistance);
    },
    { passive: false }
  );
  world._listen(canvas, 'contextmenu', (e) => e.preventDefault());

  // ---------- Klaviatura ----------
  function keyDown(e) {
    if (!KEY_VECTORS[e.code]) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTypingTarget(document.activeElement)) return;
    if (document.body.classList.contains('modal-open')) return;
    world.keys.add(e.code);
    e.preventDefault();
  }

  function keyUp(e) {
    if (!KEY_VECTORS[e.code]) return;
    if (world.keys.delete(e.code)) e.preventDefault();
  }

  function clearInputs() {
    world.keys.clear();
    if (joy.pointerId !== null || joy.x !== 0 || joy.y !== 0) {
      joy.pointerId = null;
      joy.x = 0;
      joy.y = 0;
      joyEl?.classList.remove('is-active');
      if (world.knobEl) world.knobEl.style.transform = 'translate(0px, 0px)';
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
  }

  world._listen(window, 'keydown', keyDown);
  world._listen(window, 'keyup', keyUp);
  world._listen(window, 'blur', clearInputs);
  world._listen(document, 'visibilitychange', () => {
    if (document.hidden) clearInputs();
    else world.lastTime = performance.now();
  });

  return { clearInputs };
}
