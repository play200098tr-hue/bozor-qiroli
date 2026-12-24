// Bozor Qiroli — 2-bosqich: 3D dunyo uchun umumiy yordamchilar, palitra va teksturalar.
// Barcha teksturalar brauzer canvas’ida yasaladi — tashqi fayl/font yuklanmaydi.

import * as THREE from 'three';
import { CONFIG } from '../../config.js';

export const CAM = CONFIG.world.camera;

export const PALETTE = {
  plaster: [0xfff0d2, 0xffe4bd, 0xfff6e2, 0xf9d9ae],
  plasterDark: 0xe2b884,
  teal: 0x12a595,
  tealDeep: 0x0b7a70,
  tealMid: 0x2ec8b8,
  gold: 0xffc531,
  goldSoft: 0xffe07a,
  coral: 0xff6b3f,
  coralDeep: 0xd6471f,
  pink: 0xe0487a,
  cream: 0xfff6e0,
  paper: 0xfffaf0,
  stone: 0xf0d6a6,
  stoneDark: 0xd4ab74,
  wood: 0xc07a3e,
  woodDark: 0x7c4a25,
  leaf: [0x45b85c, 0x3aa94f, 0x63cf6f, 0x2f9a49],
  water: 0x3fc4dc,
  waterLight: 0xa9eeff,
  skin: [0xf6c9a0, 0xdfa67e, 0xf8d0ad, 0xcc9066, 0xba7e56, 0xdb9f76, 0xb2764e, 0x91603f],
  shirt: [0x0fa696, 0xff6b3f, 0xffc531, 0x35c2b3, 0x4f9ee8, 0x9a7ae6, 0xe0487a, 0x35b36b],
  pants: [0x2c3e4a, 0x4a3528, 0x34476b, 0x5c4636],
  hat: [0xffc531, 0x12a595, 0xff6b3f, 0xfff6e0, 0x9a7ae6],
  hair: 0x2a211c,
  city: [0xffe0b0, 0xf6cf9a, 0xffe9c6, 0xecc490, 0xf8d5a4, 0x38b7a8, 0xff7b52, 0xffd76b],
};

export const STALL_GOODS = {
  spice: [0xffc531, 0xff6b3f, 0xf09a1f],
  fruit: [0xff5a36, 0xffc531, 0x5cc45e],
  textile: [0x2ec8b8, 0x4f9ee8, 0xfff4d6],
  bakery: [0xe8b04b, 0xd99738, 0xf4c56c],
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
    g.addColorStop(0, '#45aee6');
    g.addColorStop(0.36, '#86dcf1');
    g.addColorStop(0.64, '#ffe7b0');
    g.addColorStop(1, '#fff3d4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function makeCobbleTexture(repeatX, repeatY) {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#e9cb98';
      ctx.fillRect(0, 0, w, h);
      const colors = ['#fbe4b8', '#f4d49f', '#fff0cd', '#efcc96', '#f8dfb0', '#ffd9a0'];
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
    ctx.fillStyle = '#f7dca8';
    ctx.fillRect(0, 0, w, h);

    const sectors = 20;
    for (let i = 0; i < sectors; i += 2) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 246, (i / sectors) * Math.PI * 2, ((i + 1) / sectors) * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(232,164,74,0.24)';
      ctx.fill();
    }

    const rings = [
      [249, 238, '#e3a85e'],
      [234, 227, '#fff1d2'],
      [182, 174, '#f0bb74'],
      [170, 164, '#ffefcf'],
      [114, 106, '#f0bb74'],
      [102, 96, '#fff3d8'],
    ];
    for (const [ro, ri, col] of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, ro, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, ri, 0, Math.PI * 2);
      ctx.fillStyle = '#f7dca8';
      ctx.fill();
    }

    ctx.strokeStyle = '#12a595';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(176,118,54,0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < sectors; i += 1) {
      const a = (i / sectors) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 172, cy + Math.sin(a) * 172);
      ctx.lineTo(cx + Math.cos(a) * 222, cy + Math.sin(a) * 222);
      ctx.stroke();
    }

    ctx.fillStyle = '#12a595';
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
