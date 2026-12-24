// 3-bosqich: auktsion rastasi (markaziy savdo maydonchasi yonida).

import * as THREE from 'three';
import { AUCTION_POINT, PRODUCT_KEYS, productName } from '../../market.js';
import { PALETTE, makeStripeTexture } from './shared.js';

function makeSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#fff0b8');
  g.addColorStop(1, '#ffc531');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#33221a';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);
  ctx.fillStyle = '#33221a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AUKTSION', canvas.width / 2, 70);
  ctx.fillStyle = '#d6471f';
  ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ARZON TOVARLAR', canvas.width / 2, 124);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export function buildMarketProps(w) {
  const { geo, lam, lamTex, basic, mesh, group, scene, tex } = w;
  const g = group(scene, AUCTION_POINT.x, 0, AUCTION_POINT.z, 0);
  const wood = lam(PALETTE.wood);
  const woodDark = lam(PALETTE.woodDark);
  const stone = lam(PALETTE.stone);
  const gold = lam(PALETTE.gold);
  const cream = lam(PALETTE.cream);
  const teal = lam(PALETTE.teal);
  const lamp = basic(0xffe9a6);

  const box = (material, size, pos, opts = {}) =>
    mesh(
      geo(`box:${size[0]}:${size[1]}:${size[2]}`, () => new THREE.BoxGeometry(size[0], size[1], size[2])),
      material,
      g,
      pos[0],
      pos[1],
      pos[2],
      opts
    );

  // Poydevor va tayyor peshtaxta
  box(stone, [2.45, 0.2, 1.7], [0, 0.1, 0]);
  box(wood, [1.95, 0.86, 1.06], [0, 0.63, 0.06]);
  box(woodDark, [2.06, 0.12, 1.16], [0, 1.11, 0.06]);
  box(gold, [2.1, 0.07, 1.2], [0, 1.18, 0.06]);

  // Ustunlar
  for (const sx of [-0.92, 0.92]) {
    for (const sz of [-0.48, 0.56]) {
      box(woodDark, [0.11, 2.28, 0.11], [sx, 1.44, sz]);
    }
  }

  // Chodir
  const stripeTex = tex('auctionAwningTex', () => makeStripeTexture(0xffc531, 0xe85d3f, 6));
  const awningMat = lamTex('auctionAwningMat', stripeTex);
  mesh(geo('auctionRoof', () => new THREE.BoxGeometry(2.45, 0.09, 1.72)), awningMat, g, 0, 2.68, 0.04, {
    rx: 0.12,
  });
  box(teal, [2.52, 0.16, 0.08], [0, 2.58, 0.88]);
  box(gold, [2.58, 0.08, 0.1], [0, 2.68, 0.88]);

  // Chodir chetidagi yumaloq bezaklar
  for (let i = 0; i < 7; i += 1) {
    mesh(
      geo('auctionScallop', () => new THREE.SphereGeometry(0.15, 6, 4)),
      i % 2 ? lam(PALETTE.coral) : cream,
      g,
      -0.92 + i * 0.306,
      2.45,
      0.9,
      { sy: 0.8, sz: 0.55 }
    );
  }

  // Tabel
  const signTex = tex('auctionSignTex', makeSignTexture);
  const signMat = lamTex('auctionSignMat', signTex);
  mesh(geo('auctionSign', () => new THREE.PlaneGeometry(1.86, 0.58)), signMat, g, 0, 2.08, 0.435);
  box(woodDark, [1.98, 0.68, 0.06], [0, 2.08, 0.4]);

  // Bolg‘acha (gavel) va oltin tangalar
  box(woodDark, [0.07, 0.62, 0.07], [-0.62, 1.45, 0.58], { rz: -0.5 });
  box(gold, [0.34, 0.2, 0.2], [-0.42, 1.75, 0.58], { rz: -0.5 });
  for (let i = 0; i < 4; i += 1) {
    mesh(
      geo('auctionCoin', () => new THREE.CylinderGeometry(0.12, 0.12, 0.045, 10)),
      gold,
      g,
      0.45 + (i % 2) * 0.22,
      1.23 + Math.floor(i / 2) * 0.045,
      0.38 + Math.floor(i / 2) * 0.1,
      { ry: i * 0.5 }
    );
  }

  // Tovar qutilari (mahsulot ranglari)
  PRODUCT_KEYS.slice(0, 3).forEach((key, i) => {
    const color = PRODUCTS_COLOR[key] || 0xe85d3f;
    box(woodDark, [0.38, 0.24, 0.34], [-0.62 + i * 0.46, 1.26, -0.28]);
    mesh(
      geo('auctionGoods', () => new THREE.SphereGeometry(0.14, 6, 4)),
      lam(color),
      g,
      -0.62 + i * 0.46,
      1.45,
      -0.28,
      { sy: 0.65 }
    );
  });

  // Osma chiroqlar
  for (const sx of [-0.56, 0.56]) {
    mesh(geo('auctionLamp', () => new THREE.SphereGeometry(0.11, 6, 5)), lamp, g, sx, 2.22, 0.5);
  }

  return { group: g };
}

const PRODUCTS_COLOR = Object.fromEntries(
  PRODUCT_KEYS.map((key, index) => [key, [0xf09a1f, 0xff6b3f, 0x2fa8a0, 0xd99738][index] || 0xe85d3f])
);
