// 2-bosqich: ufqdagi shahar silueti, minoralar, quyosh va bulutlar.

import * as THREE from 'three';
import { PALETTE, mulberry32 } from './shared.js';

export function buildSkyline(w) {
  const { geo, lam, basic, instanced, scene } = w;
  const rng = mulberry32(20261224);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const unitBox = geo('unitBox', () => new THREE.BoxGeometry(1, 1, 1));
  const white = lam(0xffffff);

  const boxes = [];
  const domes = [];

  const addBuilding = (x, z, width, depth, height) => {
    const color = pick(PALETTE.city);
    boxes.push({ x, y: height / 2, z, sx: width, sy: height, sz: depth, color });
    if (height > 6.4 && rng() < 0.42) {
      const s = 1.25 + rng() * 0.65;
      domes.push({
        x,
        y: height,
        z,
        sx: s,
        sy: s * (0.85 + rng() * 0.35),
        sz: s,
        color: pick([PALETTE.tealMid, PALETTE.coral, PALETTE.gold, 0x5bb3f0]),
      });
    }
  };

  // Ko‘cha bo‘ylab ikki qatorli shahar binolari (o‘ynash maydonidan tashqarida)
  for (const side of [-1, 1]) {
    for (let z = -33; z <= 33; z += 6.6) {
      const jitter = (rng() - 0.5) * 1.2;
      addBuilding(
        side * (19.6 + rng() * 1.2),
        z + jitter,
        4.4 + rng() * 1.3,
        4.8 + rng() * 1.4,
        4.8 + rng() * 3.8
      );
    }
    for (let z = -35; z <= 35; z += 7.4) {
      const jitter = (rng() - 0.5) * 1.6;
      addBuilding(
        side * (26.4 + rng() * 2.4),
        z + jitter,
        5.4 + rng() * 1.6,
        5.6 + rng() * 1.8,
        7.6 + rng() * 6.6
      );
    }
  }

  // Darvozalar ortidagi ko‘cha davomi (markazni to‘smasdan)
  for (const side of [-1, 1]) {
    for (let x = 5.4; x <= 22; x += 5.8) {
      for (const dir of [-1, 1]) {
        addBuilding(
          side * (x + rng() * 0.8),
          dir * (33.4 + rng() * 2.8),
          4.6 + rng() * 1.2,
          4.6 + rng() * 1.4,
          5.0 + rng() * 5.4
        );
      }
    }
  }

  instanced(unitBox, white, boxes);
  const domeGeo = geo('domeHalf', () => new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2));
  if (domes.length) instanced(domeGeo, white, domes);

  // Baland minoralar
  const minarets = [
    { x: -17.6, z: -34.5, h: 14.0 },
    { x: 17.6, z: -34.5, h: 15.5 },
    { x: -17.6, z: 34.5, h: 14.8 },
    { x: 17.6, z: 34.5, h: 15.8 },
  ];
  const sand = lam(0xffe3b4);
  const teal = lam(0x1fb3a3);
  const gold = lam(PALETTE.gold);
  instanced(
    geo('minaretBody', () => new THREE.CylinderGeometry(0.62, 0.9, 1, 8).translate(0, 0.5, 0)),
    sand,
    minarets.map((m) => ({ x: m.x, y: 0, z: m.z, sy: m.h }))
  );
  instanced(
    geo('minaretBalcony', () => new THREE.CylinderGeometry(0.84, 0.84, 0.36, 8)),
    teal,
    minarets.map((m) => ({ x: m.x, y: m.h * 0.78, z: m.z }))
  );
  instanced(
    geo('minaretCap', () => new THREE.ConeGeometry(0.74, 2.1, 8)),
    teal,
    minarets.map((m) => ({ x: m.x, y: m.h + 0.95, z: m.z }))
  );
  instanced(
    geo('minaretTip', () => new THREE.SphereGeometry(0.2, 6, 5)),
    gold,
    minarets.map((m) => ({ x: m.x, y: m.h + 2.16, z: m.z }))
  );

  // Quyosh va iliq yog‘du
  const sunMat = w.mat('sunMat', () => new THREE.MeshBasicMaterial({ color: 0xffd45c, fog: false }));
  w.mesh(geo('sunDisc', () => new THREE.SphereGeometry(1, 12, 8)), sunMat, scene, -34, 23, -72, {
    sx: 5.8,
    sy: 5.8,
    sz: 5.8,
  });
  const glowMat = w.mat('sunGlowMat', () => new THREE.MeshBasicMaterial({
    color: 0xffe08a,
    transparent: true,
    opacity: 0.26,
    fog: false,
    depthWrite: false,
  }));
  w.mesh(geo('sunGlow', () => new THREE.SphereGeometry(1, 14, 10)), glowMat, scene, -34, 23, -72, {
    sx: 8.4,
    sy: 8.4,
    sz: 8.4,
  });

  // Bulutlar (bitta InstancedMesh, sekin aylanadi)
  const cloudGroup = w.group(scene, 0, 0, 0);
  const cloudItems = [];
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const r = 36 + rng() * 14;
    const cx = Math.sin(a) * r;
    const cz = Math.cos(a) * r;
    const cy = 19 + rng() * 7;
    const s = 0.85 + rng() * 0.55;
    cloudItems.push({ x: cx, y: cy, z: cz, sx: 4.6 * s, sy: 1.35 * s, sz: 2.4 * s });
    cloudItems.push({ x: cx + 2.4 * s, y: cy + 0.35 * s, z: cz + 0.3, sx: 3.2 * s, sy: 1.05 * s, sz: 2.0 * s });
    cloudItems.push({ x: cx - 2.5 * s, y: cy + 0.15 * s, z: cz - 0.3, sx: 2.8 * s, sy: 0.95 * s, sz: 1.9 * s });
  }
  const cloudMat = w.mat('cloudMat', () => new THREE.MeshBasicMaterial({ color: 0xfffaf0 }));
  instanced(geo('cloudPuff', () => new THREE.IcosahedronGeometry(1, 1)), cloudMat, cloudItems, cloudGroup);

  return { cloudGroup, sunMat };
}
