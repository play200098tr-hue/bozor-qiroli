// Bozor Qiroli — 2-bosqich: bozor ko‘chasi joylashuvi va umumiy to‘siqlar.
// Bu fayl ham serverda (vakolatli harakat), ham brauzerda (3D sahna va oldindan hisoblash) ishlatiladi.

import { CONFIG } from './config.js';

export const PLAZA_RADIUS = 10.6;

// Favvora / markaziy yodgorlik
export const FOUNTAIN = { x: 0, z: 0, radius: 2.3 };

// To‘rtta yopiq do‘kon (3–5-bosqichlarda ochiladi)
export const SHOPS = [
  { index: 1, x: -11.4, z: -7.5, accent: 0xe85d3f, dome: 0x2fa8a0, label: 'Do‘kon 1' },
  { index: 2, x: 11.4, z: -7.5, accent: 0x2fa8a0, dome: 0xf6b93b, label: 'Do‘kon 2' },
  { index: 3, x: -11.4, z: 7.5, accent: 0xf6b93b, dome: 0x2fa8a0, label: 'Do‘kon 3' },
  { index: 4, x: 11.4, z: 7.5, accent: 0x8c6bd8, dome: 0xf6b93b, label: 'Do‘kon 4' },
];

// Ko‘cha bo‘ylab rastalardagi savdo rastalar
export const STALLS = [
  { x: -6.8, z: -16.6, side: 'left', type: 'spice', hue: 0xf6b93b },
  { x: 6.8, z: -16.6, side: 'right', type: 'fruit', hue: 0xe85d3f },
  { x: -6.8, z: -22.8, side: 'left', type: 'textile', hue: 0x2fa8a0 },
  { x: 6.8, z: -22.8, side: 'right', type: 'bakery', hue: 0xd9a441 },
  { x: -6.8, z: 16.8, side: 'left', type: 'fruit', hue: 0xf6b93b },
  { x: 6.8, z: 16.8, side: 'right', type: 'spice', hue: 0xe85d3f },
  { x: -6.8, z: 22.6, side: 'left', type: 'bakery', hue: 0x2fa8a0 },
  { x: 6.8, z: 22.6, side: 'right', type: 'textile', hue: 0xd9a441 },
];

// Daraxtlar: favvora atrofida 4 ta, ko‘cha bo‘ylab 8 ta
export const TREES = [
  { x: -5.4, z: -5.4, scale: 1.0 },
  { x: 5.4, z: -5.4, scale: 0.95 },
  { x: -5.4, z: 5.4, scale: 1.05 },
  { x: 5.4, z: 5.4, scale: 1.0 },
  { x: -12.6, z: -14.4, scale: 1.05 },
  { x: 12.6, z: -14.4, scale: 0.95 },
  { x: -12.8, z: 14.6, scale: 1.0 },
  { x: 12.8, z: 14.6, scale: 1.05 },
  { x: -12.2, z: -21.4, scale: 0.9 },
  { x: 12.2, z: -21.4, scale: 1.0 },
  { x: -12.2, z: 21.2, scale: 1.0 },
  { x: 12.2, z: 21.2, scale: 0.92 },
];

// Ko‘cha chiroqlari (ustunlar)
export const LAMPS = [
  { x: -4.7, z: -16.3 },
  { x: 4.7, z: -16.3 },
  { x: -4.7, z: -22.6 },
  { x: 4.7, z: -22.6 },
  { x: -4.7, z: 16.5 },
  { x: 4.7, z: 16.5 },
  { x: -4.7, z: 22.3 },
  { x: 4.7, z: 22.3 },
];

// Darvozalar (shahar chekkasidagi ko‘cha darvozalari; o‘yinchi chegaradan chiqolmaydi)
export const GATES = [
  { x: 0, z: 27.3, direction: 1 },
  { x: 0, z: -27.3, direction: -1 },
];

const rectCol = (x, z, hw, hd) => ({ type: 'rect', x, z, hw, hd });
const circleCol = (x, z, r) => ({ type: 'circle', x, z, r });

// O‘yinchi markazi urib bo‘lmaydigan to‘siqlar
export const WORLD_COLLIDERS = [
  ...SHOPS.map((s) => rectCol(s.x, s.z, 3.3, 2.7)),
  ...STALLS.map((s) => rectCol(s.x, s.z, 1.25, 1.65)),
  ...TREES.map((t) => circleCol(t.x, t.z, 0.48)),
  ...LAMPS.map((l) => circleCol(l.x, l.z, 0.3)),
  circleCol(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.radius),
];

export function stallRotation(stall) {
  return stall.side === 'left' ? Math.PI / 2 : -Math.PI / 2;
}

export function shopRotation(shop) {
  return Math.atan2(-shop.x, -shop.z);
}

export function spawnForSlot(index) {
  const points = CONFIG.world.spawnPoints;
  const p = points[index % points.length];
  return { x: p.x, z: p.z, yaw: Math.PI };
}

function blocked(x, z, radius) {
  const b = CONFIG.world.bounds;
  if (x < b.minX + radius || x > b.maxX - radius) return true;
  if (z < b.minZ + radius || z > b.maxZ - radius) return true;

  for (const c of WORLD_COLLIDERS) {
    if (c.type === 'rect') {
      const cx = Math.max(c.x - c.hw, Math.min(x, c.x + c.hw));
      const cz = Math.max(c.z - c.hd, Math.min(z, c.z + c.hd));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    } else {
      const dx = x - c.x;
      const dz = z - c.z;
      const rr = radius + c.r;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
  }
  return false;
}

export function isWorldPointFree(x, z, radius = CONFIG.world.playerRadius) {
  return !blocked(x, z, radius);
}

/**
 * Harakatni server va mijoz uchun bir xil qoidalar bilan hisoblaydi:
 * o‘qlar bo‘yicha siljish, devor/to‘siq bo‘ylab sirg‘anish.
 */
export function resolveWorldMove(x, z, dx, dz, radius = CONFIG.world.playerRadius) {
  let nx = x;
  let nz = z;

  if (dx !== 0) {
    const candidate = nx + dx;
    if (!blocked(candidate, nz, radius)) nx = candidate;
  }
  if (dz !== 0) {
    const candidate = nz + dz;
    if (!blocked(nx, candidate, radius)) nz = candidate;
  }
  return { x: nx, z: nz };
}

export function distance2D(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}
