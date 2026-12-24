// 2-bosqich: past-poly o‘yinchi belgisi (tana, kiyim, bosh kiyim, soya va yo‘nalish halqasi).

import * as THREE from 'three';
import { PALETTE, hashString, mulberry32 } from './shared.js';

export function pickCharacterLook(id, avatar) {
  const seed = hashString(`${id}|${avatar || ''}`);
  const rng = mulberry32(seed);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  return {
    skin: pick(PALETTE.skin),
    shirt: pick(PALETTE.shirt),
    pants: pick(PALETTE.pants),
    hatStyle: Math.floor(rng() * 4),
    hatColor: pick(PALETTE.hat),
    accent: pick([PALETTE.gold, PALETTE.goldSoft, PALETTE.coral, PALETTE.tealMid]),
    hair: rng() < 0.5 ? 0x2a211c : 0x3b2a20,
  };
}

export function createCharacter(world, style, { isLocal = false } = {}) {
  const { geo, standard } = world;

  const mats = {
    skin: standard(style.skin),
    shirt: standard(style.shirt),
    pants: standard(style.pants),
    hat: standard(style.hatColor),
    accent: standard(style.accent),
    hair: standard(style.hair),
    dark: standard(0x1f1a17),
    shoe: standard(0x3a2a1e),
  };

  const root = new THREE.Group();

  // Yumshoq soya (haqiqiy soya xaritalarisiz — tez ishlashi uchun)
  const shadowMat = world.mat('charShadowMat', () => new THREE.MeshBasicMaterial({
    color: 0x1a1208,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  }));
  const shadow = new THREE.Mesh(geo('charShadow', () => new THREE.CircleGeometry(0.52, 12)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  root.add(shadow);

  // Mahalliy o‘yinchi ostidagi oltin halqa
  let ring = null;
  if (isLocal) {
    const ringMat = world.mat('charRingMat', () => new THREE.MeshBasicMaterial({
      color: 0xf6b93b,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    ring = new THREE.Mesh(geo('charRing', () => new THREE.RingGeometry(0.54, 0.7, 22)), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.046;
    root.add(ring);
  }

  const body = new THREE.Group();
  root.add(body);

  // Oyoqlar (poyabzal bilan)
  const legGeo = geo('charLeg', () => new THREE.BoxGeometry(0.19, 0.62, 0.23).translate(0, -0.31, 0));
  const shoeGeo = geo('charShoe', () => new THREE.BoxGeometry(0.2, 0.14, 0.32));
  const makeLeg = (side) => {
    const g = new THREE.Group();
    g.position.set(0.145 * side, 0.62, 0);
    g.add(new THREE.Mesh(legGeo, mats.pants));
    const shoe = new THREE.Mesh(shoeGeo, mats.shoe);
    shoe.position.set(0, -0.55, 0.07);
    g.add(shoe);
    body.add(g);
    return g;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Tana, kamar, yoqa
  const torso = new THREE.Mesh(
    geo('charTorso', () => new THREE.CylinderGeometry(0.3, 0.37, 0.66, 7)),
    mats.shirt
  );
  torso.position.y = 0.95;
  body.add(torso);

  const belt = new THREE.Mesh(
    geo('charBelt', () => new THREE.CylinderGeometry(0.365, 0.375, 0.1, 7)),
    mats.accent
  );
  belt.position.y = 0.69;
  body.add(belt);

  const collar = new THREE.Mesh(
    geo('charCollar', () => new THREE.CylinderGeometry(0.17, 0.24, 0.14, 6)),
    mats.accent
  );
  collar.position.y = 1.3;
  body.add(collar);

  // Qo‘llar
  const armGeo = geo('charArm', () => new THREE.BoxGeometry(0.14, 0.54, 0.18).translate(0, -0.27, 0));
  const handGeo = geo('charHand', () => new THREE.SphereGeometry(0.085, 6, 5));
  const makeArm = (side) => {
    const g = new THREE.Group();
    g.position.set(0.37 * side, 1.22, 0);
    g.add(new THREE.Mesh(armGeo, mats.shirt));
    const hand = new THREE.Mesh(handGeo, mats.skin);
    hand.position.y = -0.56;
    g.add(hand);
    body.add(g);
    return g;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Bosh va ko‘zlar
  const head = new THREE.Mesh(geo('charHead', () => new THREE.SphereGeometry(0.225, 8, 6)), mats.skin);
  head.position.y = 1.56;
  head.scale.set(0.96, 1.05, 0.96);
  body.add(head);

  const eyeGeo = geo('charEye', () => new THREE.SphereGeometry(0.032, 5, 4));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, mats.dark);
    eye.position.set(side * 0.078, 1.585, 0.193);
    body.add(eye);
  }

  // Bosh kiyimlar: 0 — do‘ppi, 1 — salla, 2 — qalpoq, 3 — soch
  if (style.hatStyle === 0) {
    const hat = new THREE.Mesh(
      geo('charHatDoppi', () => new THREE.CylinderGeometry(0.2, 0.17, 0.15, 6)),
      mats.hat
    );
    hat.position.y = 1.775;
    body.add(hat);
    const band = new THREE.Mesh(
      geo('charHatBand', () => new THREE.CylinderGeometry(0.181, 0.179, 0.045, 6)),
      mats.accent
    );
    band.position.y = 1.708;
    body.add(band);
  } else if (style.hatStyle === 1) {
    const hat = new THREE.Mesh(
      geo('charHatTurban', () => new THREE.SphereGeometry(0.26, 7, 5)),
      mats.hat
    );
    hat.position.y = 1.755;
    hat.scale.set(1.04, 0.62, 1.04);
    body.add(hat);
    const jewel = new THREE.Mesh(geo('charHatJewel', () => new THREE.SphereGeometry(0.05, 6, 4)), mats.accent);
    jewel.position.set(0, 1.765, 0.255);
    body.add(jewel);
  } else if (style.hatStyle === 2) {
    const hat = new THREE.Mesh(
      geo('charHatCone', () => new THREE.ConeGeometry(0.25, 0.28, 6)),
      mats.hat
    );
    hat.position.y = 1.84;
    body.add(hat);
    const brim = new THREE.Mesh(
      geo('charHatBrim', () => new THREE.CylinderGeometry(0.27, 0.295, 0.055, 8)),
      mats.accent
    );
    brim.position.y = 1.7;
    body.add(brim);
  } else {
    const hair = new THREE.Mesh(
      geo('charHair', () => new THREE.SphereGeometry(0.24, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      mats.hair
    );
    hair.position.y = 1.6;
    hair.scale.set(0.98, 1.04, 0.98);
    body.add(hair);
  }

  return { root, body, legL, legR, armL, armR, head, ring, shadow };
}
