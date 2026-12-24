// 2-bosqich: osmon, bozor maydoni, ko‘cha qoplamasi va markaziy favvora.

import * as THREE from 'three';
import { FOUNTAIN, PLAZA_RADIUS } from '../../world.js';
import { makeSkyTexture, makeCobbleTexture, makePlazaTexture, PALETTE } from './shared.js';

export function buildGround(w) {
  const { geo, lam, lamTex, tex, group, mesh, scene } = w;

  // Osmon gradienti va tuman
  const sky = tex('sky', makeSkyTexture);
  w.extraTextures.push(sky);
  scene.background = sky;
  scene.fog = new THREE.Fog(0xffe1b6, 44, 88);

  // Chekka tuproq
  mesh(
    geo('ground', () => new THREE.PlaneGeometry(180, 180)),
    lam(0xd9bb8d),
    scene,
    0,
    -0.02,
    0,
    { rx: -Math.PI / 2 }
  );

  // Asosiy ko‘cha (tosh yotqizma)
  const streetTex = tex('streetCobble', () => makeCobbleTexture(2, 16));
  mesh(
    geo('street', () => new THREE.PlaneGeometry(7.4, 68)),
    lamTex('streetMat', streetTex),
    scene,
    0,
    0.012,
    0,
    { rx: -Math.PI / 2 }
  );

  // Ko‘cha chetlari (bordyur)
  const curb = lam(0xc2a576);
  mesh(geo('curb', () => new THREE.BoxGeometry(0.26, 0.14, 68)), curb, scene, -3.86, 0.07, 0);
  mesh(geo('curb', () => new THREE.BoxGeometry(0.26, 0.14, 68)), curb, scene, 3.86, 0.07, 0);

  // Markaziy maydon
  const plazaTex = tex('plaza', makePlazaTexture);
  mesh(
    geo('plaza', () => new THREE.CircleGeometry(PLAZA_RADIUS, 44)),
    lamTex('plazaMat', plazaTex),
    scene,
    0,
    0.018,
    0,
    { rx: -Math.PI / 2 }
  );
  mesh(
    geo('plazaRim', () => new THREE.RingGeometry(PLAZA_RADIUS, PLAZA_RADIUS + 0.38, 48)),
    lam(0xb99a6f),
    scene,
    0,
    0.022,
    0,
    { rx: -Math.PI / 2 }
  );
  // Maydon tashqarisidagi yengil tosh halqa
  mesh(
    geo('plazaOuter', () => new THREE.RingGeometry(PLAZA_RADIUS + 0.95, PLAZA_RADIUS + 1.12, 48)),
    lam(0xcaa877),
    scene,
    0,
    0.02,
    0,
    { rx: -Math.PI / 2 }
  );

  // ---------- Favvora ----------
  const f = group(scene, FOUNTAIN.x, 0, FOUNTAIN.z);

  const stone = lam(0xcdb58d);
  const lightStone = lam(0xf0dfbd);
  const water = lam(0x49b6c8);
  const waterLight = lam(0x8fdfec, { transparent: true, opacity: 0.85 });
  const gold = lam(PALETTE.gold);

  w.cyl(f, stone, [2.12, 2.28, 0.5, 12], [0, 0.25, 0]);
  mesh(
    geo('fountainRim', () => new THREE.TorusGeometry(2.06, 0.22, 6, 18)),
    lightStone,
    f,
    0,
    0.58,
    0,
    { rx: Math.PI / 2 }
  );
  // Suv yuzasi
  mesh(
    geo('fountainPool', () => new THREE.CircleGeometry(1.94, 20)),
    water,
    f,
    0,
    0.6,
    0,
    { rx: -Math.PI / 2 }
  );

  // Markaziy ustun va kosalar
  w.cyl(f, lam(0xd9c29b), [0.34, 0.56, 1.45, 8], [0, 1.3, 0]);
  w.cyl(f, lightStone, [0.95, 0.34, 0.34, 12], [0, 2.15, 0]);
  const bowlWater = mesh(
    geo('fountainBowlWater', () => new THREE.CircleGeometry(0.8, 14)),
    lam(0x6ccbd9),
    f,
    0,
    2.33,
    0,
    { rx: -Math.PI / 2 }
  );
  w.cyl(f, lightStone, [0.4, 0.22, 0.26, 8], [0, 2.55, 0]);
  w.cone(f, gold, [0.16, 0.55, 6], [0, 2.95, 0]);
  mesh(geo('fountainBall', () => new THREE.SphereGeometry(0.12, 7, 5)), gold, f, 0, 2.66, 0);

  // Suv oqimi
  w.cyl(f, waterLight, [0.06, 0.13, 0.66, 6], [0, 2.74, 0]);

  // Tomchilar (jonli animatsiya)
  const droplets = [];
  const dropGeo = geo('fountainDrop', () => new THREE.SphereGeometry(0.085, 6, 5));
  for (let i = 0; i < 6; i += 1) {
    const drop = mesh(dropGeo, waterLight, f, 0, 2.5, 0);
    droplets.push({ drop, phase: (i / 6) * Math.PI * 2 });
  }

  // To‘rt tomonga ingichka suv oqimlari (torus yoylari)
  const arcGeo = geo('fountainArc', () => new THREE.TorusGeometry(0.62, 0.035, 4, 10, Math.PI));
  const arcs = [];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const arc = mesh(arcGeo, waterLight, f, Math.sin(a) * 0.62, 2.36, Math.cos(a) * 0.62, { ry: a });
    arcs.push(arc);
  }

  // Bayroqchalar (favvora atrofidagi ustunlarda emas, maydon chetida kichik gulzorlar)
  const flowerGeo = geo('flower', () => new THREE.SphereGeometry(0.11, 6, 4));
  const flowers = [];
  const flowerColors = [0xe85d3f, 0xf6b93b, 0xffffff, 0xd85c8a];
  for (let i = 0; i < 28; i += 1) {
    const a = (i / 28) * Math.PI * 2;
    const r = PLAZA_RADIUS - 0.55 + (i % 3) * 0.12;
    const m = mesh(
      flowerGeo,
      lam(flowerColors[i % flowerColors.length]),
      scene,
      Math.sin(a) * r,
      0.13,
      Math.cos(a) * r,
      { sy: 0.75 }
    );
    flowers.push({ mesh: m, phase: i * 0.7 });
  }

  return {
    animate(t) {
      for (const d of droplets) {
        const a = d.phase + t * 1.9;
        const r = 0.72 + Math.sin(a * 1.3) * 0.14;
        d.drop.position.set(Math.sin(a) * r, 2.28 - Math.abs(Math.sin(a)) * 0.42 + 0.1, Math.cos(a) * r);
      }
      const s = 1 + Math.sin(t * 2.4) * 0.045;
      bowlWater.scale.set(s, s, 1);
      for (const arc of arcs) {
        arc.scale.setScalar(1 + Math.sin(t * 3 + arc.position.x * 2) * 0.04);
      }
      for (const fl of flowers) {
        fl.mesh.rotation.z = Math.sin(t * 1.6 + fl.phase) * 0.12;
      }
    },
  };
}
