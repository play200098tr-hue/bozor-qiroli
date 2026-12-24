// 6-bosqich: ichiga kirib bo‘ladigan 3D "Moda uyi" (4-do‘kon).
// Tashqi bino, ichki tokchalar, kiyimlar, oynalar va tokchaga qo‘yish animatsiyasi.

import * as THREE from 'three';
import { FASHION_HOUSE, SHOPS } from '../../world.js';
import { COSMETIC_BY_ID, COSMETIC_SLOTS, cosmeticsForSlot } from '../../cosmetics.js';
import { PALETTE, canvasTexture, clamp } from './shared.js';

function makeShopSignTexture() {
  return canvasTexture(640, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9b7be8');
    g.addColorStop(1, '#6f4bc4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffc531';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fffaf0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 92px "Arial Rounded MT Bold", "Segoe UI", Arial, sans-serif';
    ctx.fillText('MODA UYI', w / 2, 82);
    ctx.fillStyle = '#ffe07a';
    ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
    ctx.fillText('KIYIM  ·  RANG  ·  DO‘PPI', w / 2, 152);
  });
}

function makeCategoryTagTexture(text, bg) {
  return canvasTexture(256, 84, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#33221a';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#fffaf0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 38px "Arial Rounded MT Bold", "Segoe UI", Arial, sans-serif';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

/** Kichik 3D do‘ppi / salla / qalpoq / toj / olma ko‘rinishi. */
function buildHatModel(w, item) {
  const g = new THREE.Group();
  const body = w.lam(item.color);
  const accent = w.lam(item.accent || 0xffc531);
  const dark = w.lam(0x33221a);
  const gold = w.lam(PALETTE.gold);
  const add = (geometry, mat, x, y, z, opts = {}) => w.mesh(geometry, mat, g, x, y, z, opts);

  if (item.style === 'salla') {
    add(w.geo('fhHatSalla', () => new THREE.SphereGeometry(0.17, 9, 6)), body, 0, 0.07, 0, {
      sy: 0.72,
    });
    add(w.geo('fhHatSallaWrap', () => new THREE.TorusGeometry(0.15, 0.045, 5, 10)), accent, 0, 0.08, 0, {
      rx: Math.PI / 2,
    });
    add(w.geo('fhHatSallaJewel', () => new THREE.SphereGeometry(0.04, 6, 4)), gold, 0, 0.09, 0.16);
  } else if (item.style === 'qalpoq') {
    add(w.geo('fhHatQalpoqCone', () => new THREE.ConeGeometry(0.16, 0.25, 7)), body, 0, 0.15, 0);
    add(w.geo('fhHatQalpoqBrim', () => new THREE.CylinderGeometry(0.19, 0.2, 0.045, 8)), accent, 0, 0.02, 0);
    add(w.geo('fhHatQalpoqTip', () => new THREE.SphereGeometry(0.035, 5, 4)), gold, 0, 0.3, 0);
  } else if (item.style === 'toj') {
    add(w.geo('fhHatTojRing', () => new THREE.CylinderGeometry(0.14, 0.125, 0.11, 8)), body, 0, 0.05, 0);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      add(
        w.geo('fhHatTojSpike', () => new THREE.ConeGeometry(0.045, 0.15, 4)),
        body,
        Math.cos(a) * 0.125,
        0.18,
        Math.sin(a) * 0.125
      );
      add(
        w.geo('fhHatTojGem', () => new THREE.SphereGeometry(0.024, 5, 4)),
        accent,
        Math.cos(a) * 0.14,
        0.05,
        Math.sin(a) * 0.14
      );
    }
    add(w.geo('fhHatTojBall', () => new THREE.SphereGeometry(0.045, 6, 4)), accent, 0, 0.2, 0);
  } else if (item.style === 'olma') {
    add(w.geo('fhHatOlmaBody', () => new THREE.SphereGeometry(0.17, 8, 6)), body, 0, 0.1, 0, {
      sy: 0.88,
    });
    add(w.geo('fhHatOlmaStem', () => new THREE.CylinderGeometry(0.02, 0.03, 0.1, 5)), dark, 0, 0.29, 0, {
      rz: 0.22,
    });
    add(w.geo('fhHatOlmaLeaf', () => new THREE.SphereGeometry(0.07, 6, 4)), accent, 0.09, 0.29, 0.01, {
      sx: 1.3,
      sy: 0.35,
      sz: 0.75,
      rz: -0.35,
    });
    add(w.geo('fhHatOlmaBand', () => new THREE.CylinderGeometry(0.155, 0.135, 0.04, 7)), accent, 0, 0.02, 0);
  } else {
    // doppi
    add(w.geo('fhHatDoppi', () => new THREE.CylinderGeometry(0.155, 0.135, 0.13, 7)), body, 0, 0.08, 0);
    add(w.geo('fhHatDoppiBand', () => new THREE.CylinderGeometry(0.14, 0.14, 0.04, 7)), accent, 0, 0.02, 0);
    add(w.geo('fhHatDoppiDot', () => new THREE.SphereGeometry(0.032, 5, 4)), accent, 0, 0.16, 0);
    add(w.geo('fhHatDoppiDot2', () => new THREE.SphereGeometry(0.026, 5, 4)), accent, 0.1, 0.08, 0.1);
  }
  return g;
}

/** Kiyim — ilgichda osilgan kichik kiyim ko‘rinishi. */
function buildClothesModel(w, item) {
  const g = new THREE.Group();
  const main = w.lam(item.color || 0xfff1d0);
  const accent = w.lam(item.accent || 0xffc531);
  const dark = w.lam(0x2e313f);
  const white = w.lam(PALETTE.cream);
  const wood = w.lam(PALETTE.woodDark);
  const add = (geometry, mat, x, y, z, opts = {}) => w.mesh(geometry, mat, g, x, y, z, opts);

  // Ilgich
  add(w.geo('fhHangerBar', () => new THREE.BoxGeometry(0.46, 0.035, 0.04)), wood, 0, 0.28, 0);
  add(w.geo('fhHangerHook', () => new THREE.TorusGeometry(0.045, 0.015, 4, 8, Math.PI)), wood, 0, 0.32, 0, {
    rz: Math.PI,
  });

  if (item.style === 'kostyum') {
    add(w.geo('fhClKostyumBody', () => new THREE.BoxGeometry(0.4, 0.5, 0.14)), dark, 0, -0.04, 0);
    add(w.geo('fhClKostyumShirt', () => new THREE.BoxGeometry(0.16, 0.4, 0.045)), white, 0, -0.04, 0.085);
    add(w.geo('fhClKostyumTie', () => new THREE.BoxGeometry(0.065, 0.27, 0.04)), accent, 0, -0.05, 0.115);
    add(w.geo('fhClKostyumSleeveL', () => new THREE.BoxGeometry(0.12, 0.44, 0.14)), dark, -0.255, -0.05, 0);
    add(w.geo('fhClKostyumSleeveR', () => new THREE.BoxGeometry(0.12, 0.44, 0.14)), dark, 0.255, -0.05, 0);
  } else if (item.style === 'xalat') {
    add(w.geo('fhClXalatBody', () => new THREE.CylinderGeometry(0.16, 0.27, 0.62, 7)), main, 0, -0.07, 0);
    add(w.geo('fhClXalatTrim', () => new THREE.BoxGeometry(0.06, 0.58, 0.04)), accent, 0.02, -0.07, 0.19);
    add(w.geo('fhClXalatHem', () => new THREE.CylinderGeometry(0.27, 0.28, 0.075, 7)), accent, 0, -0.34, 0);
    add(w.geo('fhClXalatSleeveL', () => new THREE.BoxGeometry(0.14, 0.4, 0.16)), main, -0.255, -0.02, 0, {
      rz: -0.22,
    });
    add(w.geo('fhClXalatSleeveR', () => new THREE.BoxGeometry(0.14, 0.4, 0.16)), main, 0.255, -0.02, 0, {
      rz: 0.22,
    });
  } else {
    const bodyColor = item.style === 'kashta' ? white : main;
    add(w.geo('fhClBody', () => new THREE.BoxGeometry(0.38, 0.46, 0.14)), bodyColor, 0, -0.04, 0);
    add(w.geo('fhClSleeveL', () => new THREE.BoxGeometry(0.12, 0.4, 0.14)), bodyColor, -0.245, -0.02, 0, {
      rz: -0.16,
    });
    add(w.geo('fhClSleeveR', () => new THREE.BoxGeometry(0.12, 0.4, 0.14)), bodyColor, 0.245, -0.02, 0, {
      rz: 0.16,
    });
    if (item.style === 'kashta') {
      add(w.geo('fhClKashtaChest', () => new THREE.BoxGeometry(0.22, 0.24, 0.045)), accent, 0, 0.02, 0.085);
      add(w.geo('fhClKashtaGem', () => new THREE.SphereGeometry(0.045, 6, 4)), accent, 0, 0.04, 0.115, {
        sz: 0.55,
      });
    } else {
      add(w.geo('fhClTrim', () => new THREE.BoxGeometry(0.05, 0.44, 0.04)), accent, 0, -0.04, 0.085);
      add(w.geo('fhClHem', () => new THREE.BoxGeometry(0.4, 0.06, 0.155)), accent, 0, -0.27, 0);
    }
  }
  return g;
}

/** Ranglar — rangli bo‘yoq idishlari. */
function buildColorModel(w, item) {
  const g = new THREE.Group();
  const body = w.lam(item.color);
  const accent = w.lam(item.accent || 0xffc531);
  const paper = w.lam(PALETTE.paper);
  const add = (geometry, mat, x, y, z, opts = {}) => w.mesh(geometry, mat, g, x, y, z, opts);
  add(w.geo('fhColorJar', () => new THREE.CylinderGeometry(0.13, 0.12, 0.26, 9)), body, 0, 0.13, 0);
  add(w.geo('fhColorLid', () => new THREE.CylinderGeometry(0.145, 0.145, 0.055, 9)), accent, 0, 0.285, 0);
  add(w.geo('fhColorLabel', () => new THREE.CylinderGeometry(0.133, 0.13, 0.09, 9, 1, true)), paper, 0, 0.13, 0);
  add(w.geo('fhColorDot', () => new THREE.SphereGeometry(0.045, 6, 4)), body, 0, 0.35, 0);
  return g;
}

export function buildFashionHouse(w) {
  const shop = SHOPS.find((s) => s.index === FASHION_HOUSE.shopIndex) || SHOPS[3];
  const g = w.group(w.scene, shop.x, 0, shop.z, shop.rotation);

  const purple = w.lam(0x8c6bd8);
  const purpleDeep = w.lam(0x5e3fa6);
  const purpleSoft = w.lam(0xc9b4f4);
  const gold = w.lam(PALETTE.gold);
  const goldSoft = w.lam(PALETTE.goldSoft);
  const cream = w.lam(0xfff6e0);
  const paper = w.lam(PALETTE.paper);
  const stone = w.lam(PALETTE.stone);
  const wood = w.lam(PALETTE.wood);
  const woodDark = w.lam(PALETTE.woodDark);
  const teal = w.lam(PALETTE.tealMid);
  const coral = w.lam(PALETTE.coral);
  const pink = w.lam(PALETTE.pink);
  const dark = w.lam(0x33221a);
  const glass = w.mat(
    'fhGlassMat',
    () =>
      new THREE.MeshLambertMaterial({
        color: 0xa9eeff,
        transparent: true,
        opacity: 0.55,
      })
  );
  const glow = w.mat(
    'fhGlowMat',
    () => new THREE.MeshBasicMaterial({ color: 0xffe9a6 })
  );
  const rugMat = w.lam(0xe86a8f);
  const floorMat = w.mat(
    'fhFloorMat',
    () =>
      new THREE.MeshLambertMaterial({
        map: canvasTexture(256, 256, (ctx, cw, ch) => {
          ctx.fillStyle = '#f6e4c4';
          ctx.fillRect(0, 0, cw, ch);
          const tile = cw / 4;
          for (let r = 0; r < 4; r += 1) {
            for (let c = 0; c < 4; c += 1) {
              ctx.fillStyle = (r + c) % 2 ? '#ffeccf' : '#f2d5aa';
              ctx.fillRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
            }
          }
          ctx.strokeStyle = 'rgba(140,107,216,0.45)';
          ctx.lineWidth = 5;
          ctx.strokeRect(8, 8, cw - 16, ch - 16);
        }),
      })
  );

  const box = (mat, size, pos, opts = {}) => w.mesh(w.geo(`fhBox:${size.join(':')}`, () => new THREE.BoxGeometry(...size)), mat, g, pos[0], pos[1], pos[2], opts);
  const cyl = (mat, [rt, rb, h, seg], pos, opts = {}) =>
    w.mesh(w.geo(`fhCyl:${rt}:${rb}:${h}:${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat, g, pos[0], pos[1], pos[2], opts);
  const sphere = (mat, [r, ws, hs], pos, opts = {}) =>
    w.mesh(w.geo(`fhSph:${r}:${ws}:${hs}`, () => new THREE.SphereGeometry(r, ws, hs)), mat, g, pos[0], pos[1], pos[2], opts);

  // ---------- Tashqi poydevor va zamin ----------
  // Pol (o‘yinchi y=0 da turadi — pol yuzasi deyarli tekis)
  w.mesh(
    w.geo('fhFloor', () => new THREE.BoxGeometry(5.72, 0.06, 4.72)),
    floorMat,
    g,
    0,
    0.008,
    0
  );
  // Tashqi poydevor hoshiyasi (ichki qismdan tashqarida)
  box(stone, [6.05, 0.26, 0.32], [0, 0.13, -2.42]);
  box(stone, [0.34, 0.26, 5.0], [-2.94, 0.13, 0]);
  box(stone, [0.34, 0.26, 5.0], [2.94, 0.13, 0]);
  box(stone, [1.66, 0.26, 0.32], [-2.14, 0.13, 2.42]);
  box(stone, [1.66, 0.26, 0.32], [2.14, 0.13, 2.42]);
  // Eshik oldidagi zinapoya
  box(stone, [2.3, 0.12, 0.7], [0, 0.06, 2.86]);

  // ---------- Devorlar (bo‘sh, eshik teshigi bilan) ----------
  const wallH = 3.72;
  box(paper, [5.72, wallH, 0.26], [0, wallH / 2, -2.3]); // orqa devor
  box(purpleSoft, [5.72, 0.95, 0.06], [0, 0.5, -2.15]); // orqa devor pastki panel
  box(cream, [0.26, wallH, 4.72], [-2.8, wallH / 2, 0]); // chap devor
  box(purpleSoft, [0.06, 0.95, 4.72], [-2.65, 0.5, 0]);
  box(cream, [0.26, wallH, 4.72], [2.8, wallH / 2, 0]); // o‘ng devor
  box(purpleSoft, [0.06, 0.95, 4.72], [2.65, 0.5, 0]);
  // Old devor: eshik ikki yoni + ustki qism
  box(cream, [1.66, wallH, 0.26], [-1.98, wallH / 2, 2.3]);
  box(cream, [1.66, wallH, 0.26], [1.98, wallH / 2, 2.3]);
  box(cream, [2.34, 1.08, 0.26], [0, 3.18, 2.3]);
  box(purpleSoft, [1.66, 0.95, 0.06], [-1.98, 0.5, 2.155]);
  box(purpleSoft, [1.66, 0.95, 0.06], [1.98, 0.5, 2.155]);
  // Eshik ramkasi
  box(woodDark, [0.16, 2.72, 0.3], [-1.16, 1.36, 2.32]);
  box(woodDark, [0.16, 2.72, 0.3], [1.16, 1.36, 2.32]);
  box(woodDark, [2.5, 0.18, 0.32], [0, 2.72, 2.32]);
  box(gold, [2.34, 0.07, 0.07], [0, 2.6, 2.49]);
  // Eshik oldidagi kiyim tashvishlari (kichik bezak)
  sphere(gold, [0.06, 6, 4], [-1.16, 2.72, 2.49]);
  sphere(gold, [0.06, 6, 4], [1.16, 2.72, 2.49]);

  // Yuqori korniz (tom yopilmaydi — kamera ichkarini ko‘rishi uchun)
  box(purple, [5.92, 0.34, 0.36], [0, 3.86, -2.34]);
  box(purple, [5.92, 0.34, 0.36], [0, 3.86, 2.34]);
  box(purple, [0.36, 0.34, 4.82], [-2.9, 3.86, 0]);
  box(purple, [0.36, 0.34, 4.82], [2.9, 3.86, 0]);
  // Kichik gumbaz va oltin cho‘qqi old tomonda
  box(purpleDeep, [2.0, 0.24, 2.0], [0, 4.12, 0.7]);
  w.mesh(
    w.geo('fhDome', () => new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)),
    goldSoft,
    g,
    0,
    4.2,
    0.7,
    { sx: 0.86, sy: 1.1, sz: 0.86 }
  );
  w.cone(g, gold, [0.11, 0.5, 6], [0, 5.55, 0.7]);

  // Old fasaddagi derazalar
  for (const sx of [-1, 1]) {
    box(purple, [1.06, 1.32, 0.1], [sx * 1.98, 1.82, 2.44]);
    box(glass, [0.86, 1.1, 0.08], [sx * 1.98, 1.82, 2.47]);
    box(gold, [1.16, 0.09, 0.14], [sx * 1.98, 2.52, 2.46]);
    box(purpleSoft, [1.1, 0.16, 0.26], [sx * 1.98, 1.09, 2.5]);
    // Deraza ichida kiyim nusxasi
    box(sx < 0 ? teal : coral, [0.34, 0.46, 0.08], [sx * 1.98, 1.88, 2.5]);
    box(gold, [0.06, 0.36, 0.04], [sx * 1.98, 1.88, 2.54]);
  }

  // Tabel
  const signTex = makeShopSignTexture();
  w.extraTextures.push(signTex);
  const signMat = w.mat('fhSignMat', () => new THREE.MeshBasicMaterial({ map: signTex }));
  box(woodDark, [4.4, 1.36, 0.16], [0, 3.24, 2.46]);
  w.mesh(
    w.geo('fhSignPlane', () => new THREE.PlaneGeometry(4.14, 1.18)),
    signMat,
    g,
    0,
    3.24,
    2.56
  );
  // Tabel chiroqlari
  for (const sx of [-1, 1]) {
    sphere(glow, [0.11, 6, 5], [sx * 2.06, 3.86, 2.6]);
    box(woodDark, [0.07, 0.2, 0.07], [sx * 2.06, 4.0, 2.58]);
  }
  // Chodir (chiziqli baxmal)
  const awnTex = canvasTexture(192, 32, (ctx, cw, ch) => {
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 ? '#8c6bd8' : '#fff6e0';
      ctx.fillRect((cw / 8) * i, 0, cw / 8 + 1, ch);
    }
  });
  w.extraTextures.push(awnTex);
  const awnMat = w.mat('fhAwnMat', () => new THREE.MeshLambertMaterial({ map: awnTex }));
  w.mesh(
    w.geo('fhAwning', () => new THREE.BoxGeometry(5.24, 0.07, 1.35)),
    awnMat,
    g,
    0,
    2.94,
    3.06,
    { rx: 0.34 }
  );
  box(purple, [5.24, 0.17, 0.07], [0, 2.66, 3.7]);
  box(gold, [5.34, 0.09, 0.09], [0, 2.58, 3.72]);
  // Chodir scallop bezaklari
  for (let i = 0; i < 9; i += 1) {
    w.mesh(
      w.geo('fhScallop', () => new THREE.SphereGeometry(0.16, 6, 4)),
      i % 2 ? purple : cream,
      g,
      -2.24 + i * 0.56,
      2.5,
      3.74,
      { sx: 1, sy: 1.05, sz: 0.5 }
    );
  }

  // ---------- Ichki qism ----------
  // Gilam
  box(rugMat, [2.3, 0.025, 1.9], [0, 0.045, 0.55]);
  box(gold, [2.34, 0.015, 0.12], [0, 0.052, -0.4]);
  box(gold, [2.34, 0.015, 0.12], [0, 0.052, 1.5]);
  box(gold, [0.12, 0.015, 1.9], [-1.13, 0.052, 0.55]);
  box(gold, [0.12, 0.015, 1.9], [1.13, 0.052, 0.55]);

  // Shiftdagi/osma chiroqlar va gulchambarlar
  const bulbColors = [0xffc531, 0xe0487a, 0x14a89a, 0xff6b3f, 0x9a7ae6];
  for (let i = 0; i < 7; i += 1) {
    const z = -1.5 + i * 0.5;
    for (const sx of [-1, 1]) {
      sphere(
        w.lam(bulbColors[i % bulbColors.length]),
        [0.075, 6, 4],
        [sx * 2.4, 3.05 + Math.sin(i * 1.1) * 0.14, z]
      );
    }
  }
  for (const [lx, lz, col] of [
    [0, -0.4, glow],
    [0, 0.9, glow],
    [0.9, -1.0, goldSoft],
    [-0.9, -1.0, goldSoft],
  ]) {
    box(woodDark, [0.04, 0.55, 0.04], [lx, 3.45, lz]);
    sphere(col, [0.16, 6, 5], [lx, 3.18, lz], { sy: 1.25 });
  }

  // ---------- Tokchalar ----------
  const shelfBoards = [];
  // Orqa devor: bosh kiyimlar tokchasi
  box(purpleDeep, [2.7, 0.86, 0.55], [0, 0.43, -1.86]);
  box(gold, [2.78, 0.09, 0.6], [0, 0.9, -1.84]);
  box(purpleSoft, [2.5, 0.06, 0.48], [0, 1.52, -1.94]);
  box(purpleSoft, [2.5, 0.06, 0.48], [0, 2.12, -1.94]);
  box(purple, [2.74, 0.12, 0.06], [0, 1.54, -1.69]);
  box(purple, [2.74, 0.12, 0.06], [0, 2.14, -1.69]);
  const hatTag = w.mat('fhHatTag', () => new THREE.MeshBasicMaterial({ map: makeCategoryTagTexture('DO‘PPILAR', '#6f4bc4') }));
  w.extraTextures.push(hatTag.map);
  w.mesh(w.geo('fhHatTagPlane', () => new THREE.PlaneGeometry(1.35, 0.42)), hatTag, g, 0, 2.76, -2.16);
  for (let i = 0; i < 4; i += 1) {
    box(gold, [0.05, 0.38, 0.05], [-0.68 + i * 0.45, 2.5, -2.05]);
  }

  // O‘ng devor: kiyimlar tokchasi (x = +2.4)
  box(purpleDeep, [0.42, 0.26, 2.96], [2.5, 0.13, -0.1]);
  box(gold, [0.5, 0.08, 3.04], [2.48, 0.3, -0.1]);
  box(woodDark, [0.07, 0.07, 2.96], [2.3, 2.52, -0.1]);
  box(woodDark, [0.07, 2.22, 0.09], [2.34, 1.41, -1.58]);
  box(woodDark, [0.07, 2.22, 0.09], [2.34, 1.41, 1.38]);
  const clothesTag = w.mat('fhClothesTag', () => new THREE.MeshBasicMaterial({ map: makeCategoryTagTexture('KIYIMLAR', '#14a89a') }));
  w.extraTextures.push(clothesTag.map);
  w.mesh(w.geo('fhClothesTagPlane', () => new THREE.PlaneGeometry(1.35, 0.42)), clothesTag, g, 2.66, 2.72, -0.1, {
    ry: -Math.PI / 2,
  });
  for (let i = 0; i < 4; i += 1) {
    box(gold, [0.05, 0.5, 0.05], [2.5, 2.25, -1.05 + i * 0.64]);
  }

  // Chap devor: ranglar tokchasi (x = -2.4)
  box(purpleDeep, [0.42, 0.26, 2.96], [-2.5, 0.13, -0.1]);
  box(gold, [0.5, 0.08, 3.04], [-2.48, 0.3, -0.1]);
  for (const y of [0.92, 1.52]) {
    box(purpleSoft, [0.48, 0.06, 2.14], [-2.42, y, -0.1]);
    box(purple, [0.06, 0.1, 2.18], [-2.16, y, -0.1]);
  }
  const colorTag = w.mat('fhColorTag', () => new THREE.MeshBasicMaterial({ map: makeCategoryTagTexture('RANGLAR', '#ff6b3f') }));
  w.extraTextures.push(colorTag.map);
  w.mesh(w.geo('fhColorTagPlane', () => new THREE.PlaneGeometry(1.35, 0.42)), colorTag, g, -2.66, 2.5, -0.1, {
    ry: Math.PI / 2,
  });

  // Ko‘zgu (oldingi chap burchakda) va maneken (oldingi o‘ng burchakda)
  const mirrorG = new THREE.Group();
  mirrorG.position.set(-1.82, 0, 1.55);
  mirrorG.rotation.y = 0.55;
  g.add(mirrorG);
  w.mesh(w.geo('fhMirrorFrame', () => new THREE.BoxGeometry(0.74, 1.92, 0.12)), gold, mirrorG, 0, 1.06, 0);
  w.mesh(w.geo('fhMirrorGlass', () => new THREE.PlaneGeometry(0.58, 1.72)), glass, mirrorG, 0, 1.08, 0.065);
  w.mesh(w.geo('fhMirrorLegL', () => new THREE.BoxGeometry(0.08, 0.34, 0.36)), woodDark, mirrorG, -0.26, 0.15, 0);
  w.mesh(w.geo('fhMirrorLegR', () => new THREE.BoxGeometry(0.08, 0.34, 0.36)), woodDark, mirrorG, 0.26, 0.15, 0);

  const mannequin = new THREE.Group();
  mannequin.position.set(1.86, 0, 1.58);
  mannequin.rotation.y = -0.5;
  g.add(mannequin);
  w.mesh(w.geo('fhMannequinBase', () => new THREE.CylinderGeometry(0.28, 0.34, 0.12, 8)), woodDark, mannequin, 0, 0.06, 0);
  w.mesh(w.geo('fhMannequinPole', () => new THREE.CylinderGeometry(0.045, 0.06, 0.55, 6)), gold, mannequin, 0, 0.38, 0);
  w.mesh(w.geo('fhMannequinBody', () => new THREE.CylinderGeometry(0.2, 0.31, 0.66, 7)), teal, mannequin, 0, 0.95, 0);
  w.mesh(w.geo('fhMannequinSash', () => new THREE.CylinderGeometry(0.26, 0.24, 0.12, 7)), gold, mannequin, 0, 0.72, 0);
  w.mesh(w.geo('fhMannequinHead', () => new THREE.SphereGeometry(0.18, 8, 6)), paper, mannequin, 0, 1.46, 0);
  w.mesh(w.geo('fhMannequinHat', () => new THREE.CylinderGeometry(0.17, 0.14, 0.14, 7)), coral, mannequin, 0, 1.66, 0);
  w.mesh(w.geo('fhMannequinHatDot', () => new THREE.SphereGeometry(0.035, 5, 4)), gold, mannequin, 0, 1.75, 0);

  // Savdogar peshtaxtasi (orqa o‘ng burchak oldida)
  const counter = new THREE.Group();
  counter.position.set(1.55, 0, -0.92);
  g.add(counter);
  w.mesh(w.geo('fhCounterBody', () => new THREE.BoxGeometry(0.76, 0.82, 0.52)), wood, counter, 0, 0.41, 0);
  w.mesh(w.geo('fhCounterTop', () => new THREE.BoxGeometry(0.86, 0.1, 0.6)), goldSoft, counter, 0, 0.86, 0);
  w.mesh(w.geo('fhCounterCloth', () => new THREE.BoxGeometry(0.5, 0.08, 0.42)), purpleSoft, counter, 0, 0.95, 0);
  w.mesh(w.geo('fhCounterBell', () => new THREE.SphereGeometry(0.08, 6, 5)), gold, counter, 0.2, 0.97, 0.08);
  // Kichik savdogar qo‘g‘irchog‘i orqasida
  w.mesh(w.geo('fhKeeperBody', () => new THREE.CylinderGeometry(0.16, 0.22, 0.55, 7)), coral, counter, -0.2, 1.3, -0.08);
  w.mesh(w.geo('fhKeeperHead', () => new THREE.SphereGeometry(0.15, 8, 6)), w.lam(PALETTE.skin[1]), counter, -0.2, 1.68, -0.08);
  w.mesh(w.geo('fhKeeperHat', () => new THREE.CylinderGeometry(0.15, 0.12, 0.11, 7)), teal, counter, -0.2, 1.86, -0.08);
  w.mesh(w.geo('fhKeeperDot', () => new THREE.SphereGeometry(0.03, 5, 4)), gold, counter, -0.2, 1.93, -0.08);

  // ---------- Tokchalardagi buyumlar (inventar bo‘yicha) ----------
  const models = {
    hat: (item) => buildHatModel(w, item),
    clothes: (item) => buildClothesModel(w, item),
    color: (item) => buildColorModel(w, item),
  };
  const originalY = {
    hat: (item) => 0.97 + (item.id === 'hat_toj' ? 0.1 : 0),
    clothes: () => 1.58,
    color: () => 0.4,
  };
  const slotPos = {
    hat: (item, index) => {
      const layout = [
        [-1.0, 1.64, -1.82],
        [-0.5, 1.64, -1.82],
        [0, 2.26, -1.82],
        [0.5, 1.64, -1.82],
        [1.0, 1.64, -1.82],
      ];
      return layout[index] || [0, 1.3, -1.82];
    },
    clothes: (item, index) => [2.22, 1.58 + (index % 2) * 0.08, -1.2 + index * 0.7],
    color: (item, index) => {
      const cols = [-1.02, -0.34, 0.34, 1.02];
      const tier = index < 4 ? 0 : 1;
      const col = index % 4;
      return [-2.28, (tier === 0 ? 0.38 : 0.98) + 0.26, cols[col]];
    },
  };

  const displays = {}; // category -> Map(itemId -> entry)
  const allDisplays = [];
  for (const slot of COSMETIC_SLOTS) {
    displays[slot] = new Map();
    cosmeticsForSlot(slot).forEach((item, index) => {
      const model = models[slot](item);
      const pos = slotPos[slot](item, index);
      model.position.set(pos[0], pos[1], pos[2]);
      if (slot === 'hat') model.rotation.y = 0;
      if (slot === 'clothes') model.rotation.y = -Math.PI / 2;
      if (slot === 'color') model.rotation.y = 0;
      model.visible = false;
      g.add(model);
      const entry = {
        item,
        slot,
        group: model,
        baseX: pos[0],
        baseY: pos[1],
        baseZ: pos[2],
        baseRotY: model.rotation.y,
        baseScale: slot === 'clothes' ? 0.92 : slot === 'color' ? 0.95 : 1.02,
        visible: false,
        equipped: false,
        animT: 1,
        pulse: 0,
        phase: index * 0.9 + (slot === 'hat' ? 0 : slot === 'clothes' ? 2 : 4),
      };
      model.scale.setScalar(entry.baseScale);
      displays[slot].set(item.id, entry);
      allDisplays.push(entry);
    });
  }

  // Kiyim osilgan ilgichlar (bo‘sh tayoq ustida)
  for (let i = 0; i < 3; i += 1) {
    box(woodDark, [0.03, 0.24, 0.03], [2.28, 2.38, -1.05 + i * 0.7]);
  }

  // Ko‘rinadigan tokcha nishonlari (DOM uchun)
  const shelfAnchors = {
    hat: new THREE.Vector3(0, 1.8, -1.82),
    clothes: new THREE.Vector3(2.18, 1.6, -0.1),
    color: new THREE.Vector3(-2.18, 1.05, -0.1),
  };

  let firstSync = true;

  function applyVisibility(ownedIds, equipped) {
    const owned = new Set(Array.isArray(ownedIds) ? ownedIds : []);
    const eq = equipped && typeof equipped === 'object' ? equipped : {};
    for (const entry of allDisplays) {
      const has = owned.has(entry.item.id);
      entry.equipped = eq[entry.slot] === entry.item.id;
      if (has && !entry.visible) {
        entry.visible = true;
        entry.group.visible = true;
        entry.animT = firstSync ? 1 : 0;
        entry.pulse = firstSync ? 0 : 1;
      } else if (!has && entry.visible) {
        entry.visible = false;
        entry.group.visible = false;
      }
    }
    firstSync = false;
  }

  function place(slot, itemId) {
    const entry = displays[slot]?.get(itemId);
    if (!entry) return;
    entry.visible = true;
    entry.group.visible = true;
    entry.animT = 0;
    entry.pulse = 1;
  }

  function setInventory(ownedIds, equipped) {
    applyVisibility(ownedIds, equipped);
  }

  function animate(dt, t) {
    for (const entry of allDisplays) {
      if (!entry.visible) continue;
      if (entry.animT < 1) {
        entry.animT = Math.min(1, entry.animT + dt / 0.58);
      }
      if (entry.pulse > 0) entry.pulse = Math.max(0, entry.pulse - dt / 0.9);

      // Tushish (drop) animatsiyasi: yuqoridan sakrab tushadi va joyiga o‘rnashadi.
      const p = entry.animT;
      const eased = 1 - Math.pow(1 - p, 3);
      const overshoot = p < 1 ? Math.sin(p * Math.PI) * 0.12 : 0;
      const drop = (1 - eased) * 1.15;
      const bob = Math.sin(t * 1.8 + entry.phase) * 0.018;
      const px = entry.pulse > 0 ? Math.sin(entry.pulse * Math.PI) : 0;
      const scale = entry.baseScale * (0.55 + 0.45 * eased + overshoot) * (1 + px * 0.1 + (entry.equipped ? 0.05 * (0.5 + 0.5 * Math.sin(t * 4 + entry.phase)) : 0));
      entry.group.position.set(entry.baseX, entry.baseY + drop + bob + (entry.equipped ? 0.055 : 0), entry.baseZ);
      entry.group.rotation.y = entry.baseRotY + (1 - eased) * 0.9 + (entry.equipped ? Math.sin(t * 1.6 + entry.phase) * 0.12 : Math.sin(t * 0.7 + entry.phase) * 0.05);
      entry.group.scale.setScalar(scale);
    }
  }

  function shelfWorldPosition(slot, out = new THREE.Vector3()) {
    const local = shelfAnchors[slot] || shelfAnchors.hat;
    out.copy(local);
    g.updateWorldMatrix(true, false);
    return out.applyMatrix4(g.matrixWorld);
  }

  return {
    group: g,
    setInventory,
    place,
    animate,
    shelfWorldPosition,
    shelfAnchors,
  };
}
