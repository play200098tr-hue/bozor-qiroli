// Bozor Qiroli — 2-bosqich: 3D dunyo uchun umumiy yordamchilar, palitra va teksturalar.
// Barcha teksturalar brauzer canvas’ida yasaladi — tashqi fayl/font yuklanmaydi.

import * as THREE from 'three';
import { CONFIG } from '../../config.js';

export const CAM = CONFIG.world.camera;

export const PALETTE = {
  plaster: [0xf3e0bd, 0xecd4ad, 0xf6e7c9, 0xe8cda6],
  plasterDark: 0xc9a97b,
  teal: 0x0e5a53,
  tealDeep: 0x0a403b,
  tealMid: 0x2f8f83,
  gold: 0xf6b93b,
  goldSoft: 0xffe8ad,
  coral: 0xe85d3f,
  coralDeep: 0xc24328,
  cream: 0xfff6e5,
  paper: 0xfffaf0,
  stone: 0xd8c19a,
  stoneDark: 0xb99a6f,
  wood: 0x9b6a3c,
  woodDark: 0x6b4426,
  leaf: [0x3f8d5a, 0x358252, 0x4b9a63, 0x2f7a4c],
  water: 0x49b6c8,
  waterLight: 0x9fe4ef,
  skin: [0xf2c29b, 0xdba27a, 0xf4cba7, 0xc98c63, 0xb77a52, 0xd9a074, 0xae724c, 0x8c5a3c],
  shirt: [0x0e5a53, 0xe85d3f, 0xf6b93b, 0x2f8f83, 0x4f86c6, 0x8c6bd8, 0xc95d7a, 0x2c9a6a],
  pants: [0x233b3a, 0x3d2f2a, 0x2c3e57, 0x4a3f36],
  hat: [0xf6b93b, 0x0e5a53, 0xe85d3f, 0xfff6e5, 0x8c6bd8],
  hair: 0x2a211c,
  city: [0xe9d3ad, 0xdfc397, 0xf1dfc0, 0xd8b98a, 0xe4c8a0, 0x2f6f6a, 0xc65f45, 0xead8b8],
};

export const STALL_GOODS = {
  spice: [0xf6b93b, 0xe85d3f, 0xd9902a],
  fruit: [0xe85d3f, 0xf6b93b, 0x5aa85e],
  textile: [0x2f8f83, 0x4f86c6, 0xfff4d6],
  bakery: [0xd9a441, 0xc98a35, 0xe8b766],
};

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hex(color) {
  return `#${(color >>> 0).toString(16).padStart(6, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function canvasTexture(width, height, draw, { repeatX = 1, repeatY = 1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

export function makeSkyTexture() {
  return canvasTexture(8, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3d8cbc');
    g.addColorStop(0.38, '#82c0d8');
    g.addColorStop(0.68, '#ffe0b4');
    g.addColorStop(1, '#ffedcf');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function makeCobbleTexture(repeatX, repeatY) {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#c4a778';
      ctx.fillRect(0, 0, w, h);
      const colors = ['#dcc59c', '#d2b98d', '#e2cda6', '#cdb183', '#d8c096'];
      const rng = mulberry32(7);
      const rows = 4;
      const cols = 4;
      const sh = h / rows;
      const sw = w / cols;
      for (let r = 0; r < rows; r += 1) {
        for (let c = -1; c <= cols; c += 1) {
          const x = c * sw + (r % 2 ? sw / 2 : 0) + 1.5;
          const y = r * sh + 1.5;
          const bw = sw - 3;
          const bh = sh - 3;
          ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
          roundRect(ctx, x, y, bw, bh, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          roundRect(ctx, x + 2, y + 2, bw - 4, 5, 3);
          ctx.fill();
        }
      }
    },
    { repeatX, repeatY }
  );
}

export function makePlazaTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#e6cfa6';
    ctx.fillRect(0, 0, w, h);

    const sectors = 20;
    for (let i = 0; i < sectors; i += 2) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 246, (i / sectors) * Math.PI * 2, ((i + 1) / sectors) * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(190,155,105,0.22)';
      ctx.fill();
    }

    const rings = [
      [249, 238, '#b8955f'],
      [234, 227, '#f3e2c2'],
      [182, 174, '#c9a978'],
      [170, 164, '#efdcb9'],
      [114, 106, '#c9a978'],
      [102, 96, '#f1dfbe'],
    ];
    for (const [ro, ri, col] of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, ro, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, ri, 0, Math.PI * 2);
      ctx.fillStyle = '#e6cfa6';
      ctx.fill();
    }

    ctx.strokeStyle = '#1c746b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(140,105,65,0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < sectors; i += 1) {
      const a = (i / sectors) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 172, cy + Math.sin(a) * 172);
      ctx.lineTo(cx + Math.cos(a) * 222, cy + Math.sin(a) * 222);
      ctx.stroke();
    }

    ctx.fillStyle = '#1c746b';
    for (let i = 0; i < sectors; i += 1) {
      const a = ((i + 0.5) / sectors) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 206, cy + Math.sin(a) * 206, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function makeStripeTexture(colorA, colorB, stripes = 6) {
  return canvasTexture(96, 16, (ctx, w, h) => {
    const sw = w / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 ? hex(colorB) : hex(colorA);
      ctx.fillRect(i * sw, 0, sw + 1, h);
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}
