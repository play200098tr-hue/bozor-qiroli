// Bozor Qiroli — 2-bosqich: 3D bozor ko‘chasi, belgilar va birgalikdagi harakat.
// Harakat serverda hisoblanadi; mijoz ozgina oldindan hisoblash (prediction) qiladi
// va server holatiga yumshoq moslashadi.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { avatarSrc } from './avatars.js';
import { fullName } from './dom.js';
import { icon } from './icons.js';
import { isWorldPointFree, resolveWorldMove, spawnForSlot } from '../world.js';
import { CAM, clamp, hashString } from './world/shared.js';
import { buildScenery } from './world/scenery.js';
import { buildMarketProps } from './world/marketProps.js';
import { pickCharacterLook, createCharacter } from './world/character.js';
import { attachControls } from './world/controls.js';

const WORLD_CFG = CONFIG.world;

function webglError() {
  const error = new Error(
    '3D ko‘chani ochib bo‘lmadi. Brauzeringiz WebGL’ni qo‘llab-quvvatlamayotganga o‘xshaydi. Boshqa brauzer yoki qurilmada urinib ko‘ring.'
  );
  error.code = 'WEBGL_UNAVAILABLE';
  return error;
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

function angleDelta(from, to) {
  let d = to - from;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return d;
}

export class BazaarWorld {
  constructor({ mount, labelsRoot, localPlayerId, onInput, onJump, onAction, isOnline }) {
    if (!mount || !labelsRoot) throw new Error('3D sahna uchun joy topilmadi.');
    this.mount = mount;
    this.labelsRoot = labelsRoot;
    this.localPlayerId = localPlayerId;
    this.onInput = typeof onInput === 'function' ? onInput : null;
    this.onJump = typeof onJump === 'function' ? onJump : null;
    this.onAction = typeof onAction === 'function' ? onAction : null;
    this.isOnline = typeof isOnline === 'function' ? isOnline : () => true;

    this.geoCache = new Map();
    this.matCache = new Map();
    this.texCache = new Map();
    this.extraTextures = [];
    this._listeners = [];

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: (window.devicePixelRatio || 1) < 1.6,
        alpha: false,
        stencil: false,
        powerPreference: 'high-performance',
      });
    } catch {
      throw webglError();
    }
    if (!renderer || !renderer.getContext()) throw webglError();
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.canvas = renderer.domElement;
    this.canvas.className = 'game-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    mount.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 170);
    // Iliq quyoshli yorug‘lik: osmon-sariq, yerdan iliq qaytish va oltin quyosh nuri.
    this.hemi = new THREE.HemisphereLight(0xfff0c8, 0xc98652, 1.28);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd58a, 1.95);
    this.sun.position.set(22, 32, 16);
    this.scene.add(this.sun);
    this.fill = new THREE.DirectionalLight(0x9fe7ff, 0.42);
    this.fill.position.set(-18, 14, -20);
    this.scene.add(this.fill);
    if ('toneMapping' in renderer) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
    }

    // ---------- Kesh yordamchilari (scenery modullari ham ishlatadi) ----------
    this.geo = (key, make) => {
      let g = this.geoCache.get(key);
      if (!g) {
        g = make();
        this.geoCache.set(key, g);
      }
      return g;
    };
    this.mat = (key, make) => {
      let m = this.matCache.get(key);
      if (!m) {
        m = make();
        this.matCache.set(key, m);
      }
      return m;
    };
    this.tex = (key, make) => {
      let t = this.texCache.get(key);
      if (!t) {
        t = make();
        this.texCache.set(key, t);
      }
      return t;
    };
    this.lam = (color, opts = {}) =>
      this.mat(`lam|${color}|${JSON.stringify(opts)}`, () => new THREE.MeshLambertMaterial({ color, ...opts }));
    this.lamTex = (key, texture, opts = {}) =>
      this.mat(`lamTex|${key}|${JSON.stringify(opts)}`, () => new THREE.MeshLambertMaterial({ map: texture, ...opts }));
    this.basic = (color, opts = {}) =>
      this.mat(`basic|${color}|${JSON.stringify(opts)}`, () => new THREE.MeshBasicMaterial({ color, ...opts }));
    this.standard = (color) =>
      this.mat(
        `std|${color}`,
        () => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.86, metalness: 0 })
      );

    this.group = (parent, x = 0, y = 0, z = 0, ry = 0) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      if (ry) g.rotation.y = ry;
      parent.add(g);
      return g;
    };

    this.mesh = (geometry, material, parent, x = 0, y = 0, z = 0, opts = {}) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      if (opts.rx) m.rotation.x = opts.rx;
      if (opts.ry) m.rotation.y = opts.ry;
      if (opts.rz) m.rotation.z = opts.rz;
      if (opts.sx !== undefined || opts.sy !== undefined || opts.sz !== undefined) {
        m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
      }
      parent.add(m);
      return m;
    };

    this.cyl = (parent, material, [rt, rb, h, seg], [x, y, z], opts) =>
      this.mesh(
        this.geo(`cyl:${rt}:${rb}:${h}:${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)),
        material,
        parent,
        x,
        y,
        z,
        opts
      );

    this.cone = (parent, material, [r, h, seg], [x, y, z], opts) =>
      this.mesh(
        this.geo(`cone:${r}:${h}:${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
        material,
        parent,
        x,
        y,
        z,
        opts
      );

    this.sphere = (parent, material, [r, ws, hs], [x, y, z], opts) =>
      this.mesh(
        this.geo(`sphere:${r}:${ws}:${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
        material,
        parent,
        x,
        y,
        z,
        opts
      );

    this.instanced = (geometry, material, items, parent = this.scene) => {
      if (!items.length) return null;
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        dummy.position.set(it.x || 0, it.y || 0, it.z || 0);
        dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
        dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (it.color !== undefined) {
          color.set(it.color);
          mesh.setColorAt(i, color);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    };

    // ---------- Sahna ----------
    this.scenery = buildScenery(this);
    this.marketProps = buildMarketProps(this);
    this.fashionHouse = this.scenery.fashionHouse || null;
    this._shopSig = '';

    // ---------- Holat ----------
    this.players = new Map();
    this.local = null;
    this.spawnSlot = 0;
    this.customers = new Map();

    this.camYaw = 0;
    this.camPitch = CAM.pitch;
    this.camDist = CAM.distance;
    this.camRayT = 1;
    this.shiftLock = false;
    this.pointerLocked = false;
    this.savedCam = null;
    this.guideTarget = null;
    this.followX = 0;
    this.followZ = CONFIG.world.spawnPoints[0]?.z ?? 9.4;
    this.lookVec = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this.width = 1;
    this.height = 1;

    this.predX = 0;
    this.predZ = this.followZ;
    this.predYawTarget = Math.PI;
    this.localReady = false;
    this.localMoving = false;

    this.sentDirX = 0;
    this.sentDirZ = 0;
    this.sendAcc = 0;
    this.inputSeq = 0;

    this.joy = { x: 0, y: 0, pointerId: null, cx: 0, cy: 0, radius: 32 };
    this.keys = new Set();
    this.pointers = new Map();
    this.dragPointerId = null;
    this.dragLastX = 0;
    this.dragLastY = 0;
    this.pinchStart = null;
    this.pinchDist0 = CAM.distance;

    this.running = false;
    this.raf = 0;
    this.lastTime = 0;
    this.elapsed = 0;
    this.actionTime = 0;
    this.actionDuration = 0.62;
    this.fps = 0;
    this.fpsFrames = 0;
    this.fpsAt = 0;

    this.joystickEl = document.getElementById('game-joystick');
    this.knobEl = document.getElementById('joystick-knob');
    this.loadingEl = document.getElementById('game-loading');
    this.crosshairEl = document.getElementById('game-crosshair');
    this.shiftLockBtn = document.getElementById('game-shiftlock-btn');

    this._blurTyping = () => {
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) el.blur();
    };

    this._frame = (now) => this._tick(now);

    this._buildGuideMarker();

    // Boshqaruvlar (joystick, kamera, klaviatura, Shift Lock, o‘lcham)
    attachControls(this);
    this._updateCamera(0);
  }

  _buildGuideMarker() {
    const g = new THREE.Group();
    const ringMat = this.mat(
      'guideRingMat',
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xffd23f,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
    );
    const ring = new THREE.Mesh(this.geo('guideRing', () => new THREE.RingGeometry(1.0, 1.38, 28)), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    g.add(ring);
    const inner = new THREE.Mesh(
      this.geo('guideRingInner', () => new THREE.RingGeometry(0.35, 0.58, 20)),
      ringMat
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.08;
    g.add(inner);
    const arrowMat = this.mat('guideArrowMat', () => new THREE.MeshBasicMaterial({ color: 0xffc531 }));
    const arrow = new THREE.Mesh(this.geo('guideArrow', () => new THREE.ConeGeometry(0.44, 0.98, 4)), arrowMat);
    arrow.rotation.x = Math.PI;
    arrow.position.y = 3.0;
    g.add(arrow);
    g.visible = false;
    this.scene.add(g);
    this.guideGroup = g;
    this.guideRing = ring;
    this.guideArrow = arrow;
  }

  // ---------- 6-bosqich: Moda uyi tokchalari ----------

  setShopInventory(owned, equipped) {
    if (!this.fashionHouse) return;
    const sig = `${(owned || []).slice().sort().join(',')}|${equipped?.hat || ''}|${equipped?.clothes || ''}|${equipped?.color || ''}`;
    if (sig === this._shopSig) return;
    this._shopSig = sig;
    this.fashionHouse.setInventory(owned || [], equipped || null);
  }

  placeShopItem(category, itemId) {
    this.fashionHouse?.place?.(category, itemId);
  }

  /** Moda uyidagi tokcha ekrandagi nuqtasi (DOM parvoz animatsiyasi uchun). */
  projectShopShelf(category) {
    if (!this.fashionHouse) return null;
    const v = new THREE.Vector3();
    this.fashionHouse.shelfWorldPosition(category, v);
    const world = v.clone();
    v.project(this.camera);
    const x = ((v.x + 1) / 2) * this.width;
    const y = ((-v.y + 1) / 2) * this.height;
    const visible = v.z > -1 && v.z < 1;
    return { x, y, visible, world };
  }

  setGuidance(target) {
    if (!this.guideGroup) return;
    if (!target || !Number.isFinite(Number(target.x)) || !Number.isFinite(Number(target.z))) {
      this.guideTarget = null;
      this.guideGroup.visible = false;
      return;
    }
    const x = Number(target.x);
    const z = Number(target.z);
    const changed = !this.guideTarget || Math.abs(this.guideTarget.x - x) > 0.02 || Math.abs(this.guideTarget.z - z) > 0.02;
    this.guideTarget = { x, z };
    if (changed) this.guideGroup.position.set(x, 0, z);
    this.guideGroup.visible = true;
  }

  _listen(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._listeners.push([target, type, fn, opts]);
  }

  _resize() {
    if (!this.mount.isConnected) return;
    const w = Math.floor(this.mount.clientWidth);
    const h = Math.floor(this.mount.clientHeight);
    if (w < 2 || h < 2) return;
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- O‘yinchilar ro‘yxati va belgilar ----------

  _createLabel(info, isLocal) {
    const el = document.createElement('div');
    el.className = 'plabel';
    el.dataset.id = info.id;
    el.innerHTML = `<div class="plabel-tags"></div>
      <div class="plabel-pill"><img class="plabel-avatar" alt="" draggable="false"><span class="plabel-name"></span></div>
      <span class="plabel-off" hidden>Aloqasiz</span>`;
    if (isLocal) el.classList.add('is-self');
    this.labelsRoot.appendChild(el);
    return el;
  }

  _updateLabel(p) {
    const el = p.labelEl;
    if (!el) return;
    const info = p.info;
    el.classList.toggle('is-self', p.isLocal);
    el.classList.toggle('is-bot', Boolean(info.isBot));
    el.classList.toggle('is-offline', info.connected === false);

    const avatar = el.querySelector('.plabel-avatar');
    const src = avatarSrc(info.avatar);
    if (avatar && avatar.dataset.src !== src) {
      avatar.src = src;
      avatar.dataset.src = src;
    }
    const nameEl = el.querySelector('.plabel-name');
    const name = fullName(info);
    if (nameEl && nameEl.textContent !== name) nameEl.textContent = name;

    const tags = el.querySelector('.plabel-tags');
    const tagsHtml = `${p.isLocal ? '<span class="plabel-tag tag-you">Siz</span>' : ''}${
      info.isHost ? `<span class="plabel-tag tag-host">${icon('crown')} Egasi</span>` : ''
    }${info.isBot ? '<span class="plabel-tag tag-bot">Bot</span>' : ''}`;
    if (tags && tags.dataset.html !== tagsHtml) {
      tags.innerHTML = tagsHtml;
      tags.dataset.html = tagsHtml;
    }
    const off = el.querySelector('.plabel-off');
    if (off) off.hidden = info.connected !== false;
  }

  _addPlayer(info) {
    const isLocal = info.id === this.localPlayerId;
    const style = pickCharacterLook(info.id, info.avatar);
    const parts = createCharacter(this, style, { isLocal, equipped: info.equipped || null });
    const spawn = spawnForSlot(this.spawnSlot);
    this.spawnSlot += 1;

    const p = {
      info: { ...info },
      isLocal,
      parts,
      labelEl: this._createLabel(info, isLocal),
      srvX: spawn.x,
      srvZ: spawn.z,
      srvYaw: spawn.yaw,
      srvMoving: false,
      srvConnected: info.connected !== false,
      rx: spawn.x,
      rz: spawn.z,
      ryaw: spawn.yaw,
      targetYaw: spawn.yaw,
      animTime: (hashString(info.id) % 100) / 30,
      walkBlend: 0,
      movingVis: false,
      hasState: false,
    };
    parts.root.position.set(p.rx, 0, p.rz);
    parts.root.rotation.y = p.ryaw;
    this.scene.add(parts.root);
    this._updateLabel(p);
    return p;
  }

  setPlayers(list) {
    if (!Array.isArray(list)) return;
    const seen = new Set();
    for (const info of list) {
      if (!info || typeof info.id !== 'string') continue;
      seen.add(info.id);
      let p = this.players.get(info.id);
      if (!p) {
        p = this._addPlayer(info);
        this.players.set(info.id, p);
      } else {
        p.info = { ...info };
        const prevKey = p.parts.getEquippedKey?.();
        const nextKey = info.equipped
          ? `${info.equipped.hat || '-'}|${info.equipped.clothes || '-'}|${info.equipped.color || '-'}`
          : '-|-|-';
        if (prevKey !== nextKey) p.parts.applyEquipped?.(info.equipped || null);
        this._updateLabel(p);
      }
    }
    for (const [id, p] of [...this.players]) {
      if (seen.has(id)) continue;
      p.parts.root.removeFromParent();
      p.labelEl?.remove();
      this.players.delete(id);
      if (this.local === p) this.local = null;
    }
    this.local = this.players.get(this.localPlayerId) || null;
    if (this.local && !this.local.hasState) {
      this.predX = this.local.rx;
      this.predZ = this.local.rz;
      this.predYawTarget = this.local.ryaw;
      this.followX = this.local.rx;
      this.followZ = this.local.rz;
    }
  }

  applyServerState(payload) {
    if (!payload || !Array.isArray(payload.players)) return;
    for (const s of payload.players) {
      if (!s || typeof s.id !== 'string') continue;
      const p = this.players.get(s.id);
      if (!p) continue;
      const x = Number(s.x);
      const z = Number(s.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      p.srvX = x;
      p.srvZ = z;
      const yaw = Number(s.yaw);
      if (Number.isFinite(yaw)) p.srvYaw = yaw;
      p.srvMoving = Boolean(s.moving);
      if (s.connected === false) p.srvConnected = false;
      if (!p.hasState) {
        p.hasState = true;
        p.rx = x;
        p.rz = z;
        p.ryaw = p.srvYaw;
        p.targetYaw = p.srvYaw;
        if (p.isLocal) {
          this.predX = x;
          this.predZ = z;
          this.predYawTarget = p.srvYaw;
          this.followX = x;
          this.followZ = z;
          this.localMoving = false;
        }
      }
    }
    if (Array.isArray(payload.customers)) this.syncCustomers(payload.customers);
  }

  // ---------- NPC xaridorlar (3-bosqich) ----------

  syncCustomers(list) {
    const seen = new Set();
    for (const c of list) {
      if (!c || typeof c.id !== 'string') continue;
      seen.add(c.id);
      let v = this.customers.get(c.id);
      const cx = Number.isFinite(Number(c.x)) ? Number(c.x) : 0;
      const cz = Number.isFinite(Number(c.z)) ? Number(c.z) : 0;
      const cyaw = Number.isFinite(Number(c.yaw)) ? Number(c.yaw) : 0;
      if (!v) {
        const style = pickCharacterLook(`customer:${c.id}`, null);
        const parts = createCharacter(this, style, { isLocal: false });
        const label = document.createElement('div');
        label.className = 'clabel';
        label.textContent = 'Xaridor';
        this.labelsRoot.appendChild(label);
        parts.root.position.set(cx, 0, cz);
        parts.root.rotation.y = cyaw;
        this.scene.add(parts.root);
        v = {
          parts,
          label,
          x: cx,
          z: cz,
          yaw: cyaw,
          tx: cx,
          tz: cz,
          tyaw: cyaw,
          active: c.state !== 'buying',
          movingVis: false,
          animTime: (hashString(c.id) % 100) / 30,
        };
        this.customers.set(c.id, v);
      }
      v.tx = cx;
      v.tz = cz;
      v.tyaw = cyaw;
      v.active = c.state !== 'buying';
    }
    for (const [id, v] of [...this.customers]) {
      if (seen.has(id)) continue;
      v.parts.root.removeFromParent();
      v.label?.remove();
      this.customers.delete(id);
    }
  }

  _updateCustomers(dt) {
    const k = 1 - Math.exp(-12 * dt);
    for (const v of this.customers.values()) {
      const ox = v.x;
      const oz = v.z;
      v.x += (v.tx - v.x) * k;
      v.z += (v.tz - v.z) * k;
      const speed = Math.hypot(v.x - ox, v.z - oz) / Math.max(dt, 0.0001);
      const remaining = Math.hypot(v.tx - v.x, v.tz - v.z);
      v.movingVis = v.active && (speed > 0.18 || remaining > 0.12);
      let d = v.tyaw - v.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      v.yaw += d * Math.min(1, dt * 11);
      v.animTime += dt * (v.movingVis ? 9.5 : 1.5);
      const parts = v.parts;
      const swing = Math.sin(v.animTime) * 0.62 * (v.movingVis ? 1 : 0);
      parts.legL.rotation.x = swing;
      parts.legR.rotation.x = -swing;
      parts.armL.rotation.x = -swing * 0.85;
      parts.armR.rotation.x = swing * 0.85;
      parts.body.position.y = Math.abs(Math.sin(v.animTime)) * 0.05 * (v.movingVis ? 1 : 0);
      parts.body.rotation.z = Math.sin(v.animTime) * 0.03 * (v.movingVis ? 1 : 0);
      parts.root.position.set(v.x, 0, v.z);
      parts.root.rotation.y = v.yaw;
    }
  }

  // ---------- Har bir kadr ----------

  _tick(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._frame);
    const dt = clamp((now - this.lastTime) / 1000, 0.001, 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    this._updateLocal(dt);
    this._updateRemotePlayers(dt);
    this._updateCustomers(dt);
    this._animatePlayers(dt, now);
    this.scenery.animate(this.elapsed);
    this.fashionHouse?.animate(dt, this.elapsed);
    if (this.guideGroup && this.guideGroup.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 4.2) * 0.1;
      if (this.guideRing) this.guideRing.scale.set(pulse, pulse, 1);
      if (this.guideArrow) {
        this.guideArrow.position.y = 2.85 + Math.sin(this.elapsed * 3.1) * 0.22;
        this.guideArrow.rotation.y = this.elapsed * 1.7;
      }
    }
    this._updateCamera(dt);
    this._updateLabels();
    this.renderer.render(this.scene, this.camera);

    this.fpsFrames += 1;
    if (now - this.fpsAt >= 500) {
      this.fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsAt));
      this.fpsFrames = 0;
      this.fpsAt = now;
    }
  }

  _updateLocal(dt) {
    const local = this.local;
    const online = this.isOnline();
    const blocked =
      document.body.classList.contains('modal-open') || document.body.classList.contains('game-finished');

    let kx = 0;
    let ky = 0;
    if (!blocked) {
      for (const code of this.keys) {
        if (code === 'KeyW' || code === 'ArrowUp') ky += 1;
        else if (code === 'KeyS' || code === 'ArrowDown') ky -= 1;
        else if (code === 'KeyD' || code === 'ArrowRight') kx += 1;
        else if (code === 'KeyA' || code === 'ArrowLeft') kx -= 1;
      }
    }
    kx = clamp(kx, -1, 1);
    ky = clamp(ky, -1, 1);

    let ix = clamp(this.joy.x + kx, -1, 1);
    let iy = clamp(this.joy.y + ky, -1, 1);
    let mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
      mag = 1;
    }
    if (mag < 0.18) {
      ix = 0;
      iy = 0;
      mag = 0;
    }

    const canMove = Boolean(local && local.hasState && online && !blocked);
    let dirX = 0;
    let dirZ = 0;
    if (canMove && mag > 0) {
      // Kamera yo‘nalishiga nisbatan: yuqori = oldinga, o‘ng = o‘ngga
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      dirX = fx * iy + -fz * ix;
      dirZ = fz * iy + fx * ix;
      const len = Math.hypot(dirX, dirZ);
      if (len > 1) {
        dirX /= len;
        dirZ /= len;
      }
    }

    if (canMove) {
      const moving = dirX !== 0 || dirZ !== 0;
      if (moving) {
        const step = WORLD_CFG.moveSpeed * dt;
        const next = resolveWorldMove(this.predX, this.predZ, dirX * step, dirZ * step);
        const moved = Math.hypot(next.x - this.predX, next.z - this.predZ);
        this.predX = next.x;
        this.predZ = next.z;
        this.predYawTarget = Math.atan2(dirX, dirZ);
        this.localMoving = moved > 0.0005;
      } else {
        this.localMoving = false;
      }

      // Shift Lock: qahramon kamera qaratgan tomonga burilib turadi (strafe ham shu holatda).
      if (this.shiftLock) {
        const fx = -Math.sin(this.camYaw);
        const fz = -Math.cos(this.camYaw);
        this.predYawTarget = Math.atan2(fx, fz);
      }

      // Serverga moslash: harakat paytida faqat katta farqda, to‘xtaganda yumshoq tuzatish.
      if (local.hasState) {
        const ex = local.srvX - this.predX;
        const ez = local.srvZ - this.predZ;
        const err = Math.hypot(ex, ez);
        if (err > WORLD_CFG.reconcileSnapDistance) {
          this.predX = local.srvX;
          this.predZ = local.srvZ;
        } else if (err > WORLD_CFG.reconcileDeadband && !moving) {
          const k = 1 - Math.exp(-WORLD_CFG.reconcileSharpness * dt);
          this.predX += ex * k;
          this.predZ += ez * k;
        }
      }
    } else {
      this.localMoving = false;
    }

    this.localReady = Boolean(local && local.hasState);
    this.sendAcc += dt * 1000;

    const moving = dirX !== 0 || dirZ !== 0;
    const changed = Math.abs(dirX - this.sentDirX) > 0.03 || Math.abs(dirZ - this.sentDirZ) > 0.03;
    const canSend = Boolean(local && local.hasState && online && this.onInput);
    if (canSend) {
      const needStop = !moving && (this.sentDirX !== 0 || this.sentDirZ !== 0);
      if (changed || needStop || (moving && this.sendAcc >= WORLD_CFG.inputSendMs)) {
        this.sentDirX = dirX;
        this.sentDirZ = dirZ;
        this.sendAcc = 0;
        this.inputSeq += 1;
        this.onInput({ x: round3(dirX), z: round3(dirZ), seq: this.inputSeq });
      }
    } else {
      this.sentDirX = 0;
      this.sentDirZ = 0;
    }
  }

  _updateRemotePlayers(dt) {
    const k = 1 - Math.exp(-WORLD_CFG.remoteLerpSharpness * dt);
    for (const p of this.players.values()) {
      if (p.isLocal || !p.hasState) continue;
      const gap = Math.hypot(p.srvX - p.rx, p.srvZ - p.rz);
      if (gap > 4) {
        p.rx = p.srvX;
        p.rz = p.srvZ;
        p.movingVis = false;
        continue;
      }
      const ox = p.rx;
      const oz = p.rz;
      p.rx += (p.srvX - p.rx) * k;
      p.rz += (p.srvZ - p.rz) * k;
      const speed = Math.hypot(p.rx - ox, p.rz - oz) / Math.max(dt, 0.0001);
      p.movingVis = speed > 0.35 || (p.srvMoving && Math.hypot(p.srvX - p.rx, p.srvZ - p.rz) > 0.1);
      p.animTime += dt * (p.movingVis ? 10.5 : 1.6);
    }
  }

  _animatePlayers(dt, now) {
    if (this.actionTime > 0) this.actionTime = Math.max(0, this.actionTime - dt);
    for (const p of this.players.values()) {
      if (p.isLocal) {
        const moving = Boolean(this.localMoving && this.localReady);
        p.rx = this.predX;
        p.rz = this.predZ;
        p.movingVis = moving;
        p.animTime += dt * (moving ? 10.5 : 1.6);
      }

      p.walkBlend += ((p.movingVis ? 1 : 0) - p.walkBlend) * Math.min(1, dt * 11);
      let targetYaw = p.ryaw;
      if (p.isLocal) {
        if (p.movingVis || this.shiftLock) targetYaw = this.predYawTarget;
      } else if (p.hasState) {
        targetYaw = p.srvYaw;
      }
      p.ryaw += angleDelta(p.ryaw, targetYaw) * Math.min(1, dt * 12);

      const parts = p.parts;
      const swing = Math.sin(p.animTime) * 0.68 * p.walkBlend;
      parts.legL.rotation.x = swing;
      parts.legR.rotation.x = -swing;
      parts.armL.rotation.x = -swing * 0.85;
      parts.armR.rotation.x = swing * 0.85;

      // Sakrash (action) animatsiyasi — faqat mahalliy o‘yinchi uchun.
      let jump = 0;
      let spin = 0;
      if (p.isLocal && this.actionTime > 0) {
        const progress = 1 - this.actionTime / this.actionDuration;
        jump = Math.sin(progress * Math.PI) * 0.8;
        spin = Math.sin(progress * Math.PI) * Math.PI * 2;
        parts.armL.rotation.x = -2.1 * Math.sin(progress * Math.PI);
        parts.armR.rotation.x = -2.1 * Math.sin(progress * Math.PI);
      }
      parts.body.position.y =
        Math.abs(Math.sin(p.animTime)) * 0.065 * p.walkBlend +
        Math.sin(p.animTime * 0.55) * 0.014 * (1 - p.walkBlend) +
        jump;
      parts.body.rotation.z = Math.sin(p.animTime) * 0.035 * p.walkBlend;
      parts.body.rotation.y = spin;
      parts.root.position.set(p.rx, 0, p.rz);
      parts.root.rotation.y = p.ryaw;
      if (parts.ring) {
        const s = 1 + Math.sin(now * 0.004) * 0.07;
        parts.ring.scale.set(s, s, 1);
      }
      // Yurmayotgan (aloqasi uzilgan) o‘yinchini biroz xiralashtiramiz
      parts.root.visible = p.info.connected !== false || p.isLocal;
    }
  }

  /** Mahalliy qahramonning quvnoq sakrashi (Space yoki amal tugmasi). */
  triggerJump() {
    this.actionTime = this.actionDuration;
  }

  /** E / amal tugmasi: yaqin joyda panel bo‘lmasa qahramon sakraydi. */
  triggerAction() {
    this.triggerJump();
  }

  _updateCamera(dt) {
    const k = dt > 0 ? 1 - Math.exp(-CAM.followSharpness * dt) : 1;
    this.followX += (this.predX - this.followX) * k;
    this.followZ += (this.predZ - this.followZ) * k;

    const shift = Boolean(this.shiftLock);
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    const rx = -fz;
    const rz = fx;
    const lookAhead = shift ? CAM.shiftLookAhead ?? 0.5 : CAM.lookAhead;
    const lookHeight = shift ? CAM.shiftLookHeight ?? 1.62 : CAM.lookHeight;
    const shoulder = shift ? CAM.shiftShoulder ?? 0.72 : 0;
    const dist = clamp(
      this.camDist,
      shift ? CAM.shiftMinDistance ?? 3.6 : CAM.minDistance,
      shift ? CAM.shiftMaxDistance ?? 7.2 : CAM.maxDistance
    );

    const lookX = this.followX + fx * lookAhead + rx * shoulder;
    const lookZ = this.followZ + fz * lookAhead + rz * shoulder;
    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);
    const wantX = lookX + Math.sin(this.camYaw) * cosP * dist;
    const wantZ = lookZ + Math.cos(this.camYaw) * cosP * dist;
    const wantY = lookHeight + sinP * dist;

    // Kamera to‘siqlarga kirib ketmasligi uchun o‘yinchidan kameragacha bo‘lgan
    // chiziqni tekshiramiz va kerak bo‘lsa kamerani yaqinroq tortamiz.
    const ox = this.followX;
    const oz = this.followZ;
    const camRadius = CAM.cameraRadius ?? 0.3;
    const minHeight = CAM.cameraMinHeight ?? 0.62;
    let maxT = 1;
    const samples = 12;
    for (let i = 1; i <= samples; i += 1) {
      const t = i / samples;
      const sx = ox + (wantX - ox) * t;
      const sz = oz + (wantZ - oz) * t;
      const sy = lookHeight + (wantY - lookHeight) * t;
      if (sy < minHeight || (t > 0.18 && !isWorldPointFree(sx, sz, camRadius))) {
        maxT = Math.max(0.1, (i - 1) / samples);
        break;
      }
    }
    if (dt <= 0) {
      this.camRayT = maxT;
    } else if (maxT < this.camRayT) {
      this.camRayT = maxT;
    } else {
      this.camRayT += (maxT - this.camRayT) * (1 - Math.exp(-4.5 * dt));
    }
    const t = Math.max(0.1, Math.min(1, this.camRayT));
    const cx = ox + (wantX - ox) * t;
    const cz = oz + (wantZ - oz) * t;
    const cy = lookHeight + (wantY - lookHeight) * t;

    this.camera.position.set(cx, Math.max(minHeight, cy), cz);
    this.lookVec.set(lookX, lookHeight, lookZ);
    this.camera.lookAt(this.lookVec);
  }

  _updateLabels() {
    const w = this.width;
    const h = this.height;
    if (w < 2 || h < 2) return;
    const v = this._v;
    const camPos = this.camera.position;
    for (const p of this.players.values()) {
      const el = p.labelEl;
      if (!el) continue;
      const dx = p.rx - camPos.x;
      const dy = 2.16 - camPos.y;
      const dz = p.rz - camPos.z;
      const dist = Math.hypot(dx, dy, dz);
      v.set(p.rx, 2.16, p.rz).project(this.camera);
      const visible =
        p.parts.root.visible &&
        v.z > -1 &&
        v.z < 1 &&
        Math.abs(v.x) < 1.12 &&
        Math.abs(v.y) < 1.25 &&
        dist < WORLD_CFG.labelVisibleDistance;
      if (!visible) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const scale = clamp(1.12 - dist * 0.014, 0.74, 1.06);
      if (el.style.display === 'none') el.style.display = '';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
      const zIndex = String(2000 - Math.round(dist * 10));
      if (el.style.zIndex !== zIndex) el.style.zIndex = zIndex;
      const opacity = dist > 27 ? Math.max(0.4, 1 - (dist - 27) / 9) : 1;
      const op = opacity.toFixed(2);
      if (el.style.opacity !== op) el.style.opacity = op;
    }

    // NPC xaridorlar belgisi
    for (const v of this.customers.values()) {
      const el = v.label;
      if (!el) continue;
      const dx = v.x - camPos.x;
      const dy = 2.08 - camPos.y;
      const dz = v.z - camPos.z;
      const dist = Math.hypot(dx, dy, dz);
      v._v = v._v || new THREE.Vector3();
      v._v.set(v.x, 2.08, v.z).project(this.camera);
      const visible = v._v.z > -1 && v._v.z < 1 && Math.abs(v._v.x) < 1.1 && Math.abs(v._v.y) < 1.2 && dist < 28;
      if (!visible) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const x = (v._v.x * 0.5 + 0.5) * w;
      const y = (-v._v.y * 0.5 + 0.5) * h;
      if (el.style.display === 'none') el.style.display = '';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      const zIndex = String(1990 - Math.round(dist * 10));
      if (el.style.zIndex !== zIndex) el.style.zIndex = zIndex;
    }
  }

  // ---------- Ishga tushirish / to‘xtatish ----------

  start() {
    if (this.running) return;
    this.running = true;
    this._resize();
    this.lastTime = performance.now();
    this.fpsAt = this.lastTime;
    this.fpsFrames = 0;
    this.loadingEl?.remove();
    this.raf = requestAnimationFrame(this._frame);
  }

  destroy() {
    this.running = false;
    try {
      this.exitShiftLock?.();
    } catch {
      // e’tiborsiz
    }
    document.body.classList.remove('shift-lock-on');
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      this.resizeObserver?.disconnect();
    } catch {
      // e’tiborsiz
    }
    for (const [target, type, fn, opts] of this._listeners) {
      try {
        target.removeEventListener(type, fn, opts);
      } catch {
        // e’tiborsiz
      }
    }
    this._listeners = [];
    for (const p of this.players.values()) {
      p.labelEl?.remove();
    }
    this.players.clear();
    this.local = null;
    for (const v of this.customers.values()) {
      v.parts.root.removeFromParent();
      v.label?.remove();
    }
    this.customers.clear();
    this.guideGroup?.removeFromParent();
    this.guideGroup = null;
    this.guideRing = null;
    this.guideArrow = null;
    this.guideTarget = null;

    for (const m of this.matCache.values()) {
      try {
        m.map?.dispose?.();
        m.dispose();
      } catch {
        // e’tiborsiz
      }
    }
    for (const g of this.geoCache.values()) {
      try {
        g.dispose();
      } catch {
        // e’tiborsiz
      }
    }
    for (const t of this.texCache.values()) {
      try {
        t.dispose();
      } catch {
        // e’tiborsiz
      }
    }
    for (const t of this.extraTextures) {
      try {
        t.dispose();
      } catch {
        // e’tiborsiz
      }
    }
    this.matCache.clear();
    this.geoCache.clear();
    this.texCache.clear();
    this.extraTextures = [];
    this.scene.background = null;

    try {
      this.renderer.dispose();
      this.renderer.forceContextLoss?.();
    } catch {
      // e’tiborsiz
    }
    try {
      this.canvas.remove();
    } catch {
      // e’tiborsiz
    }
  }

  /** Test va diagnostika uchun qisqa holat. */
  getDebugInfo() {
    const info = this.renderer.info.render;
    return {
      fps: this.fps,
      running: this.running,
      width: this.width,
      height: this.height,
      drawCalls: info.calls,
      triangles: info.triangles,
      camYaw: round3(this.camYaw),
      camPitch: round3(this.camPitch),
      camDist: round3(this.camDist),
      shiftLock: Boolean(this.shiftLock),
      pointerLocked: Boolean(this.pointerLocked),
      customers: this.customers.size,
      local: this.local
        ? {
            id: this.local.id,
            x: round3(this.predX),
            z: round3(this.predZ),
            srvX: round3(this.local.srvX),
            srvZ: round3(this.local.srvZ),
            yaw: round3(this.local.ryaw),
            ready: this.localReady,
            moving: this.localMoving,
            hasState: this.local.hasState,
          }
        : null,
      players: [...this.players.values()].map((p) => ({
        id: p.info.id,
        name: fullName(p.info),
        isBot: Boolean(p.info.isBot),
        isLocal: p.isLocal,
        x: round3(p.rx),
        z: round3(p.rz),
        srvX: round3(p.srvX),
        srvZ: round3(p.srvZ),
        hasState: p.hasState,
        connected: p.info.connected !== false,
      })),
    };
  }
}
