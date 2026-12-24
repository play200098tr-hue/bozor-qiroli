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

const AUCTION_CFG = CONFIG.market.auctionPoint;

// 6-bosqich: ichiga kirib bo‘ladigan 3D "Moda uyi" (4-do‘kon).
// Eshik bo‘shlig‘i va devor to‘siqlari shu yerda hisoblanadi — server va mijoz bir xil qoidani ko‘radi.
export const FASHION_HOUSE = (() => {
  const shop = SHOPS.find((s) => s.index === 4) || SHOPS[0];
  const rotation = Math.atan2(-shop.x, -shop.z);
  return {
    shopIndex: shop.index,
    name: 'Moda uyi',
    x: shop.x,
    z: shop.z,
    rotation,
    halfW: 2.8,
    halfD: 2.3,
    doorHalf: 1.15,
    doorZ: 2.32,
    interiorHalfW: 2.12,
    interiorHalfD: 1.66,
    label: 'Moda uyi',
  };
})();

export function fashionWorldPoint(lx, lz) {
  const c = Math.cos(FASHION_HOUSE.rotation);
  const s = Math.sin(FASHION_HOUSE.rotation);
  return {
    x: FASHION_HOUSE.x + lx * c + lz * s,
    z: FASHION_HOUSE.z - lx * s + lz * c,
  };
}

export function fashionLocalPoint(wx, wz) {
  const dx = wx - FASHION_HOUSE.x;
  const dz = wz - FASHION_HOUSE.z;
  const c = Math.cos(FASHION_HOUSE.rotation);
  const s = Math.sin(FASHION_HOUSE.rotation);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

export function isInsideFashionHouse(wx, wz) {
  if (!Number.isFinite(Number(wx)) || !Number.isFinite(Number(wz))) return false;
  const l = fashionLocalPoint(Number(wx), Number(wz));
  return (
    l.x >= -FASHION_HOUSE.halfW + 0.35 &&
    l.x <= FASHION_HOUSE.halfW - 0.35 &&
    l.z >= -FASHION_HOUSE.halfD - 0.05 &&
    l.z <= FASHION_HOUSE.halfD + 0.18
  );
}

/** Moda uyi ichidagi tokcha zonasi: 'hat' | 'clothes' | 'color' | null */
export function fashionShelfCategoryAt(wx, wz) {
  if (!isInsideFashionHouse(wx, wz)) return null;
  const l = fashionLocalPoint(Number(wx), Number(wz));
  if (l.x >= 0.92) return 'clothes';
  if (l.x <= -0.92) return 'color';
  if (l.z <= -0.55) return 'hat';
  return null;
}

export const FASHION_SHELVES = {
  hat: { ...fashionWorldPoint(0, -1.55), label: 'Bosh kiyimlar tokchasi' },
  clothes: { ...fashionWorldPoint(1.72, -0.1), label: 'Kiyimlar tokchasi' },
  color: { ...fashionWorldPoint(-1.72, -0.1), label: 'Ranglar tokchasi' },
};

export const FASHION_DOOR = fashionWorldPoint(0, FASHION_HOUSE.doorZ);
export const FASHION_INSIDE_POINT = fashionWorldPoint(0, 0.55);

function fashionWallColliders() {
  const list = [];
  const { halfW, halfD, doorHalf } = FASHION_HOUSE;
  const addSegment = (x1, z1, x2, z2, r = 0.12, step = 0.3) => {
    const dist = Math.hypot(x2 - x1, z2 - z1);
    const count = Math.max(1, Math.ceil(dist / step));
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      const p = fashionWorldPoint(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t);
      list.push(circleCol(p.x, p.z, r));
    }
  };
  addSegment(-halfW, -halfD, halfW, -halfD);
  addSegment(-halfW, -halfD, -halfW, halfD);
  addSegment(halfW, -halfD, halfW, halfD);
  addSegment(-halfW, halfD, -doorHalf, halfD);
  addSegment(doorHalf, halfD, halfW, halfD);
  return list;
}

// O'yinchi markazi urib bo'lmaydigan to'siqlar.
// Moda uyi devorlari alohida; uning o'rnida oddiy to'rtburchak to'siq yo'q, chunki eshikdan kiriladi.
export const WORLD_COLLIDERS = [
  ...SHOPS.filter((s) => s.index !== FASHION_HOUSE.shopIndex).map((s) => rectCol(s.x, s.z, 3.3, 2.7)),
  ...fashionWallColliders(),
  ...STALLS.map((s) => rectCol(s.x, s.z, 1.25, 1.65)),
  ...TREES.map((t) => circleCol(t.x, t.z, 0.48)),
  ...LAMPS.map((l) => circleCol(l.x, l.z, 0.3)),
  circleCol(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.radius),
  rectCol(AUCTION_CFG.x, AUCTION_CFG.z, AUCTION_CFG.hw, AUCTION_CFG.hd),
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

function pushOutOfRect(x, z, c, radius) {
  const minX = c.x - c.hw;
  const maxX = c.x + c.hw;
  const minZ = c.z - c.hd;
  const maxZ = c.z + c.hd;
  const cx = Math.max(minX, Math.min(x, maxX));
  const cz = Math.max(minZ, Math.min(z, maxZ));
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= radius * radius) return { x, z };
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    const push = radius - d;
    return { x: x + (dx / d) * push, z: z + (dz / d) * push };
  }
  // Markaz to‘g‘ri to‘rtburchak ichida qoldi — eng yaqin tomonga chiqaramiz.
  const left = x - minX;
  const right = maxX - x;
  const top = z - minZ;
  const bottom = maxZ - z;
  const minSide = Math.min(left, right, top, bottom);
  if (minSide === left) return { x: minX - radius, z };
  if (minSide === right) return { x: maxX + radius, z };
  if (minSide === top) return { x, z: minZ - radius };
  return { x, z: maxZ + radius };
}

/** To‘siq ichida qolib ketgan nuqtani eng yaqin bo‘sh joyga chiqaradi. */
export function pushOutOfColliders(x, z, radius = CONFIG.world.playerRadius) {
  const b = CONFIG.world.bounds;
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 4; pass += 1) {
    let changed = false;
    const cx = Math.max(b.minX + radius, Math.min(px, b.maxX - radius));
    const cz = Math.max(b.minZ + radius, Math.min(pz, b.maxZ - radius));
    if (cx !== px || cz !== pz) {
      px = cx;
      pz = cz;
      changed = true;
    }
    for (const c of WORLD_COLLIDERS) {
      if (c.type === 'rect') {
        const next = pushOutOfRect(px, pz, c, radius);
        if (next.x !== px || next.z !== pz) {
          px = next.x;
          pz = next.z;
          changed = true;
        }
      } else {
        const dx = px - c.x;
        const dz = pz - c.z;
        const rr = radius + c.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2);
          if (d > 1e-9) {
            px = c.x + (dx / d) * rr;
            pz = c.z + (dz / d) * rr;
          } else {
            px = c.x + rr;
          }
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  return { x: px, z: pz };
}

/**
 * Harakatni server va mijoz uchun bir xil qoidalar bilan hisoblaydi:
 * kichik qadamlarga bo‘lish, o‘qlar bo‘yicha sirg‘anish va qisilib qolsa
 * to‘siqdan chiqarish. Mavjud testlar kutgan chegaralarni saqlaydi.
 */
export function resolveWorldMove(x, z, dx, dz, radius = CONFIG.world.playerRadius) {
  let cx = x;
  let cz = z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-9) {
    const safe = pushOutOfColliders(cx, cz, radius);
    return safe;
  }

  const maxStep = Math.max(0.08, radius * 0.36);
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const sx = dx / steps;
  const sz = dz / steps;

  for (let i = 0; i < steps; i += 1) {
    if (!blocked(cx + sx, cz + sz, radius)) {
      cx += sx;
      cz += sz;
      continue;
    }
    let moved = false;
    if (sx !== 0 && !blocked(cx + sx, cz, radius)) {
      cx += sx;
      moved = true;
    }
    if (sz !== 0 && !blocked(cx, cz + sz, radius)) {
      cz += sz;
      moved = true;
    }
    if (!moved) {
      const safe = pushOutOfColliders(cx, cz, radius);
      if (safe.x !== cx || safe.z !== cz) {
        cx = safe.x;
        cz = safe.z;
      } else {
        break;
      }
    }
  }
  return pushOutOfColliders(cx, cz, radius);
}

export function distance2D(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}
