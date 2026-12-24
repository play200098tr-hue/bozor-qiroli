// 2-bosqich: do‘konlar, savdo rastalar, daraxtlar, chiroqlar, darvozalar va bayroqchalar.

import * as THREE from 'three';
import { SHOPS, STALLS, TREES, LAMPS, GATES, FASHION_HOUSE } from '../../world.js';
import { PALETTE, STALL_GOODS, makeStripeTexture } from './shared.js';
import { buildFashionHouse } from './fashionHouse.js';

export function buildBuildings(w) {
  const { geo, lam, lamTex, basic, tex, group, mesh, instanced, cyl, cone, sphere, scene } = w;

  const wood = lam(PALETTE.wood);
  const woodDark = lam(PALETTE.woodDark);
  const stone = lam(PALETTE.stone);
  const gold = lam(PALETTE.gold);
  const cream = lam(PALETTE.cream);
  const lampGlow = basic(0xffe9a6);
  const white = lam(0xffffff);
  const awningCream = lam(0xfff6e0);
  // Chodirlarning qirqim (scallop) bezaklari — bitta instanced to‘plamda
  const scallopItems = [];

  const box = (parent, material, size, pos, opts = {}) =>
    mesh(
      geo(`box:${size[0]}:${size[1]}:${size[2]}`, () => new THREE.BoxGeometry(size[0], size[1], size[2])),
      material,
      parent,
      pos[0],
      pos[1],
      pos[2],
      opts
    );

  const domeGeo = geo('domeHalf', () => new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2));

  // ---------- Do‘konlar (4-do‘kon — ichiga kiriladigan "Moda uyi") ----------
  let fashionHouse = null;
  SHOPS.forEach((shop, idx) => {
    if (shop.index === FASHION_HOUSE.shopIndex) {
      fashionHouse = buildFashionHouse(w);
      return;
    }
    const g = group(scene, shop.x, 0, shop.z, Math.atan2(-shop.x, -shop.z));
    const plaster = lam(PALETTE.plaster[idx % PALETTE.plaster.length]);
    const plasterDark = lam(PALETTE.plasterDark);
    const accent = lam(shop.accent);
    const domeMat = lam(shop.dome);

    box(g, stone, [5.95, 0.45, 4.95], [0, 0.225, 0]);
    box(g, plaster, [5.6, 3.9, 4.6], [0, 1.95, 0]);
    box(g, plasterDark, [6.0, 0.34, 5.0], [0, 4.02, 0]);
    box(g, accent, [5.88, 0.16, 4.88], [0, 3.68, 0]);

    // Gumbaz
    box(g, plasterDark, [2.5, 0.28, 2.5], [0, 4.28, 0]);
    mesh(domeGeo, domeMat, g, 0, 4.4, 0, { sx: 1.15, sy: 1.3, sz: 1.15 });
    cone(g, gold, [0.12, 0.5, 6], [0, 5.92, 0]);

    // Eshik
    box(g, woodDark, [1.62, 2.28, 0.12], [0, 1.14, 2.32]);
    box(g, lam(0x0c4d47), [1.28, 2.0, 0.14], [0, 1.0, 2.36]);
    sphere(g, gold, [0.07, 6, 4], [0.42, 1.05, 2.45]);

    // Derazalar va chiroqlar
    for (const sx of [-1, 1]) {
      box(g, woodDark, [1.28, 1.24, 0.1], [sx * 1.86, 1.58, 2.31]);
      box(g, lam(0x2f95a3), [1.04, 1.0, 0.12], [sx * 1.86, 1.58, 2.35]);
      box(g, wood, [1.34, 0.12, 0.26], [sx * 1.86, 0.92, 2.4]);
      sphere(g, lampGlow, [0.13, 6, 5], [sx * 1.55, 2.62, 2.44]);
      box(g, woodDark, [0.08, 0.24, 0.08], [sx * 1.55, 2.82, 2.44]);
    }

    // Tabel
    box(g, woodDark, [2.2, 0.52, 0.1], [0, 3.38, 2.38]);
    box(g, accent, [2.0, 0.34, 0.12], [0, 3.38, 2.41]);
    sphere(g, gold, [0.12, 7, 5], [0, 3.38, 2.5]);

    // Chodir (chiziqli mato)
    const awnTex = tex(`awning:${shop.accent}`, () => makeStripeTexture(shop.accent, 0xfff6e5, 6));
    const awnMat = lamTex(`awnMat:${shop.accent}`, awnTex);
    mesh(geo('shopAwning', () => new THREE.BoxGeometry(5.1, 0.07, 1.5)), awnMat, g, 0, 2.86, 3.0, { rx: 0.3 });
    box(g, accent, [5.1, 0.16, 0.07], [0, 2.64, 3.71]);
    box(g, gold, [5.24, 0.09, 0.1], [0, 2.56, 3.73]);

    // Chodir chetidagi rang-barang scallop bezaklar
    for (let i = 0; i < 9; i += 1) {
      const lx = -2.24 + i * 0.56;
      const cos = Math.cos(Math.atan2(-shop.x, -shop.z));
      const sin = Math.sin(Math.atan2(-shop.x, -shop.z));
      scallopItems.push({
        x: shop.x + lx * cos + 3.76 * sin,
        y: 2.47,
        z: shop.z - lx * sin + 3.76 * cos,
        sx: 0.17,
        sy: 0.2,
        sz: 0.17,
        ry: Math.atan2(-shop.x, -shop.z),
        color: i % 2 ? shop.accent : 0xfff6e0,
      });
    }
  });

  // Do‘kon chodirlari scallop bezaklari
  instanced(geo('shopScallop', () => new THREE.SphereGeometry(0.17, 6, 4)), white, scallopItems);

  // ---------- Savdo rastalar ----------
  STALLS.forEach((stall) => {
    const g = group(scene, stall.x, 0, stall.z, stall.x < 0 ? Math.PI / 2 : -Math.PI / 2);
    const hue = lam(stall.hue);

    box(g, wood, [2.3, 0.95, 1.15], [0, 0.475, 0]);
    box(g, hue, [2.34, 0.5, 0.08], [0, 0.56, 0.6]);
    box(g, cream, [2.34, 0.1, 0.1], [0, 0.86, 0.6]);

    // Chodir
    const awnTex = tex(`stallAwning:${stall.hue}`, () => makeStripeTexture(stall.hue, 0xfff6e5, 5));
    const awnMat = lamTex(`stallAwnMat:${stall.hue}`, awnTex);
    mesh(geo('stallCanopy', () => new THREE.BoxGeometry(2.7, 0.06, 2.4)), awnMat, g, 0, 2.58, 0.12, { rx: 0.22 });
    box(g, hue, [2.7, 0.18, 0.06], [0, 2.32, 1.3]);
    box(g, gold, [2.78, 0.09, 0.09], [0, 2.43, 1.32]);

    // Rasta chodiri chetida rangli scallop bezaklar (lokal guruh ichida)
    for (let i = 0; i < 7; i += 1) {
      const lx = -0.98 + i * 0.327;
      mesh(
        geo('stallScallop', () => new THREE.SphereGeometry(0.16, 6, 4)),
        i % 2 ? hue : awningCream,
        g,
        lx,
        2.2,
        1.32,
        { sy: 0.85, sz: 0.55 }
      );
    }

    // Tepada kichik oltin yulduzcha-bayroqcha
    box(g, woodDark, [0.045, 0.56, 0.045], [0, 2.86, 0.16]);
    mesh(geo('stallFinial', () => new THREE.ConeGeometry(0.16, 0.38, 4)), gold, g, 0, 3.22, 0.16, { ry: Math.PI / 4 });

    // Tovarlar
    const goods = STALL_GOODS[stall.type] || STALL_GOODS.spice;
    for (let i = 0; i < 3; i += 1) {
      const x = -0.76 + i * 0.76;
      if (stall.type === 'textile') {
        box(g, lam(goods[i]), [0.58, 0.2, 0.62], [x, 1.05 + (i % 2) * 0.16, 0.06]);
        box(g, lam(goods[(i + 1) % 3]), [0.52, 0.16, 0.58], [x, 1.13 + (i % 2) * 0.16, 0.06]);
      } else {
        box(g, woodDark, [0.6, 0.16, 0.64], [x, 1.03, 0.06]);
        sphere(g, lam(goods[i]), [0.28, 6, 4], [x, 1.12, 0.06], { sy: 0.55 });
      }
    }

    // Osma chiroq
    sphere(g, lampGlow, [0.11, 6, 5], [0.9, 2.05, 0.95]);
  });

  // Rasta ustunlari — bitta InstancedMesh (32 ta ustun, 1 ta draw call)
  const postItems = [];
  for (const stall of STALLS) {
    const ry = stall.x < 0 ? Math.PI / 2 : -Math.PI / 2;
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    for (const lx of [-1.08, 1.08]) {
      for (const lz of [-0.62, 0.62]) {
        postItems.push({
          x: stall.x + lx * cos + lz * sin,
          y: 1.22,
          z: stall.z - lx * sin + lz * cos,
        });
      }
    }
  }
  instanced(geo('stallPost', () => new THREE.CylinderGeometry(0.055, 0.068, 2.44, 5)), woodDark, postItems);

  // ---------- Daraxtlar (instanced) ----------
  const trunkGeo = geo('treeTrunk', () => new THREE.CylinderGeometry(0.2, 0.32, 2.0, 6));
  const leafGeo1 = geo('treeLeaf1', () => new THREE.ConeGeometry(1.45, 2.2, 7));
  const leafGeo2 = geo('treeLeaf2', () => new THREE.ConeGeometry(1.05, 1.8, 7));
  const leafGeo3 = geo('treeLeaf3', () => new THREE.ConeGeometry(0.68, 1.25, 7));

  instanced(
    trunkGeo,
    woodDark,
    TREES.map((t) => ({ x: t.x, y: 1.0 * t.scale, z: t.z, sx: t.scale, sy: t.scale, sz: t.scale }))
  );
  const leafLayers = [
    { g: leafGeo1, y: 2.78, i: 0 },
    { g: leafGeo2, y: 3.96, i: 1 },
    { g: leafGeo3, y: 4.98, i: 2 },
  ];
  for (const layer of leafLayers) {
    instanced(
      layer.g,
      white,
      TREES.map((t, i) => ({
        x: t.x,
        y: layer.y * t.scale,
        z: t.z,
        sx: t.scale,
        sy: t.scale,
        sz: t.scale,
        ry: i * 0.7 + layer.i,
        color: PALETTE.leaf[(i + layer.i) % PALETTE.leaf.length],
      }))
    );
  }

  // Daraxtlardagi rangli mevalar / sharlar (bir draw call)
  const fruitGeo = geo('treeFruit', () => new THREE.SphereGeometry(0.16, 6, 4));
  const fruitColors = [PALETTE.gold, PALETTE.coral, 0xfff6e0, PALETTE.pink];
  const fruitItems = [];
  TREES.forEach((t, i) => {
    for (let k = 0; k < 4; k += 1) {
      const a = (k / 4) * Math.PI * 2 + i * 0.85;
      const rr = (1.24 - (k % 2) * 0.24) * t.scale;
      fruitItems.push({
        x: t.x + Math.cos(a) * rr,
        y: (2.16 + (k % 2) * 0.4) * t.scale,
        z: t.z + Math.sin(a) * rr,
        sx: t.scale,
        sy: t.scale,
        sz: t.scale,
        color: fruitColors[(i + k) % fruitColors.length],
      });
    }
  });
  instanced(fruitGeo, white, fruitItems);

  // ---------- Ko‘cha chiroqlari (instanced) ----------
  const lampMetal = lam(0x2f4c47);
  const lampCap = lam(0xb5822b);
  instanced(geo('lampPost', () => new THREE.CylinderGeometry(0.08, 0.15, 4.0, 6)), lampMetal, LAMPS.map((l) => ({ x: l.x, y: 2.0, z: l.z })));
  instanced(geo('lampBase', () => new THREE.CylinderGeometry(0.22, 0.32, 0.36, 6)), lampMetal, LAMPS.map((l) => ({ x: l.x, y: 0.18, z: l.z })));
  instanced(
    geo('lampGlass', () => new THREE.BoxGeometry(0.42, 0.54, 0.42)),
    lampGlow,
    LAMPS.map((l) => ({ x: l.x, y: 4.24, z: l.z }))
  );
  instanced(
    geo('lampCap', () => new THREE.ConeGeometry(0.37, 0.3, 4)),
    lampCap,
    LAMPS.map((l) => ({ x: l.x, y: 4.64, z: l.z, ry: Math.PI / 4 }))
  );

  // ---------- Shahar darvozalari ----------
  GATES.forEach((gate) => {
    const g = group(scene, gate.x, 0, gate.z, gate.direction === 1 ? Math.PI : 0);
    const plaster = lam(0xffe6b8);
    const plasterDark = lam(0xe2b27a);
    const teal = lam(PALETTE.tealMid);

    for (const sx of [-1, 1]) {
      box(g, plasterDark, [1.9, 0.5, 1.9], [sx * 4.1, 0.25, 0]);
      box(g, plaster, [1.6, 5.3, 1.6], [sx * 4.1, 2.9, 0]);
      box(g, teal, [1.68, 0.36, 1.68], [sx * 4.1, 4.72, 0]);
      box(g, plasterDark, [1.82, 0.22, 1.82], [sx * 4.1, 5.62, 0]);
      mesh(domeGeo, teal, g, sx * 4.1, 5.72, 0, { sx: 0.78, sy: 1.05, sz: 0.78 });
      cone(g, gold, [0.1, 0.5, 5], [sx * 4.1, 6.9, 0]);
    }

    // Yuqori to‘sin va naqsh
    box(g, plaster, [6.6, 1.2, 1.5], [0, 4.8, 0]);
    box(g, teal, [6.66, 0.24, 1.56], [0, 4.3, 0]);
    box(g, plasterDark, [6.7, 0.16, 1.6], [0, 5.46, 0]);
    mesh(geo('gateMedal', () => new THREE.CylinderGeometry(0.56, 0.56, 0.14, 12)), gold, g, 0, 4.82, 0.78, {
      rx: Math.PI / 2,
    });
    mesh(geo('gateMedalDot', () => new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10)), lam(PALETTE.coral), g, 0, 4.82, 0.8, {
      rx: Math.PI / 2,
    });
    for (let i = 0; i < 5; i += 1) {
      box(g, plasterDark, [0.5, 0.32, 1.62], [-2.6 + i * 1.3, 5.68, 0]);
    }
  });

  // ---------- Ko‘cha uzra osilgan rangli bayroqchalar ----------
  const buntingZ = [-22.6, -16.3, -9.6, 9.6, 16.5, 22.3];
  const flagGeo = geo('buntingFlag', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0, 0, 0.2, 0, 0, 0, -0.46, 0], 3));
    g.computeVertexNormals();
    return g;
  });
  const flagMat = w.mat('buntingMat', () => new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  const flagColors = [PALETTE.gold, PALETTE.coral, PALETTE.tealMid, PALETTE.cream, 0x5bb3f0, PALETTE.pink];
  const flagItems = [];
  const linePositions = [];
  let flagIndex = 0;
  for (const z of buntingZ) {
    const segs = 14;
    let prev = null;
    for (let s = 0; s <= segs; s += 1) {
      const x = -4.7 + (9.4 * s) / segs;
      const y = 3.92 - 0.55 * (1 - (x / 4.7) * (x / 4.7));
      const point = [x, y, z];
      if (prev) linePositions.push(...prev, ...point);
      prev = point;
    }
    for (let i = 0; i < 10; i += 1) {
      const x = -3.78 + i * 0.84;
      const y = 3.92 - 0.55 * (1 - (x / 4.7) * (x / 4.7));
      flagItems.push({ x, y, z, color: flagColors[flagIndex % flagColors.length] });
      flagIndex += 1;
    }
  }
  instanced(flagGeo, flagMat, flagItems);
  const lineGeo = geo('buntingLine', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    return g;
  });
  scene.add(new THREE.LineSegments(lineGeo, w.mat('buntingLineMat', () => new THREE.LineBasicMaterial({ color: 0x5a4632 }))));

  return { fashionHouse };
}
