// 2-bosqich + 6-bosqich: past-poly o‘yinchi belgisi (tana, kiyim, bosh kiyim, soya va yo‘nalish halqasi).
// `equipped` — Moda uyidagi tanlangan bosh kiyim / kiyim / rang IDlari (bo‘lmasa — oddiy mehmon ko‘rinishi).

import * as THREE from 'three';
import { PALETTE, hashString, mulberry32 } from './shared.js';
import { COSMETIC_BY_ID, DEFAULT_EQUIPPED, resolveEquipped } from '../../cosmetics.js';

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

function shade(color, factor) {
  const c = new THREE.Color(color);
  c.multiplyScalar(factor);
  return c.getHex();
}

export function createCharacter(world, style, { isLocal = false, equipped = null } = {}) {
  const { geo, standard } = world;

  const mats = {
    skin: standard(style.skin),
    hair: standard(style.hair),
    dark: standard(0x1f1a17),
    shoe: standard(0x3a2a1e),
    shirt: standard(style.shirt),
    pants: standard(style.pants),
    hat: standard(style.hatColor),
    accent: standard(style.accent),
    white: standard(0xfff6e0),
  };

  const root = new THREE.Group();

  // Yumshoq soya (haqiqiy soya xaritalarisiz — tez ishlashi uchun)
  const shadowMat = world.mat('charShadowMat', () => new THREE.MeshBasicMaterial({
    color: 0x2a1608,
    transparent: true,
    opacity: 0.26,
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
      color: 0xffc531,
      transparent: true,
      opacity: 0.95,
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
  const legMeshes = [];
  const makeLeg = (side) => {
    const g = new THREE.Group();
    g.position.set(0.145 * side, 0.62, 0);
    const leg = new THREE.Mesh(legGeo, mats.pants);
    g.add(leg);
    legMeshes.push(leg);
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
  const armMeshes = [];
  const makeArm = (side) => {
    const g = new THREE.Group();
    g.position.set(0.37 * side, 1.22, 0);
    const arm = new THREE.Mesh(armGeo, mats.shirt);
    g.add(arm);
    armMeshes.push(arm);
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

  // ---------- Kiyim uslublari (Moda uyi) ----------
  const clothesGroups = {};
  const clothesMeshes = []; // { mesh, role: 'color' | 'accent' | 'dark' | 'white' }
  const addClothesMesh = (group, geometry, role, pos, opts = {}) => {
    const mesh = new THREE.Mesh(geometry, mats.shirt);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    if (opts.sx !== undefined || opts.sy !== undefined || opts.sz !== undefined) {
      mesh.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
    }
    group.add(mesh);
    clothesMeshes.push({ mesh, role });
    return mesh;
  };

  // 0. Chapan — paxta xalat: oldingi hoshiya va cho‘ntaklar
  {
    const g = new THREE.Group();
    addClothesMesh(g, geo('chapanTrim', () => new THREE.BoxGeometry(0.05, 0.58, 0.045)), 'accent', [0, 1.0, 0.305]);
    addClothesMesh(g, geo('chapanHem', () => new THREE.CylinderGeometry(0.375, 0.385, 0.09, 7)), 'accent', [0, 0.64, 0]);
    addClothesMesh(g, geo('chapanPocket', () => new THREE.BoxGeometry(0.11, 0.1, 0.03)), 'accent', [-0.16, 0.84, 0.318]);
    addClothesMesh(g, geo('chapanPocketR', () => new THREE.BoxGeometry(0.11, 0.1, 0.03)), 'accent', [0.16, 0.84, 0.318]);
    body.add(g);
    clothesGroups.chapan = g;
  }
  // 1. Kashtali kamzul — ko‘krakda rangli kashta va yelka bezaklari
  {
    const g = new THREE.Group();
    addClothesMesh(g, geo('kashtaChest', () => new THREE.BoxGeometry(0.24, 0.28, 0.045)), 'accent', [0, 1.04, 0.305]);
    addClothesMesh(g, geo('kashtaGem', () => new THREE.SphereGeometry(0.055, 6, 4)), 'white', [0, 1.08, 0.335], { sz: 0.5 });
    addClothesMesh(g, geo('kashtaShoulderL', () => new THREE.BoxGeometry(0.16, 0.05, 0.22)), 'accent', [-0.29, 1.27, 0]);
    addClothesMesh(g, geo('kashtaShoulderR', () => new THREE.BoxGeometry(0.16, 0.05, 0.22)), 'accent', [0.29, 1.27, 0]);
    addClothesMesh(g, geo('kashtaDotL', () => new THREE.SphereGeometry(0.035, 6, 4)), 'white', [-0.07, 0.93, 0.335]);
    addClothesMesh(g, geo('kashtaDotR', () => new THREE.SphereGeometry(0.035, 6, 4)), 'white', [0.07, 0.93, 0.335]);
    body.add(g);
    clothesGroups.kashta = g;
  }
  // 2. Savdogar kostyumi — oq ko‘ylak, galstuk va yelkalar
  {
    const g = new THREE.Group();
    addClothesMesh(g, geo('kostyumShirt', () => new THREE.BoxGeometry(0.17, 0.44, 0.05)), 'white', [0, 1.05, 0.302]);
    addClothesMesh(g, geo('kostyumTie', () => new THREE.BoxGeometry(0.07, 0.3, 0.045)), 'accent', [0, 1.02, 0.33]);
    addClothesMesh(g, geo('kostyumKnot', () => new THREE.BoxGeometry(0.1, 0.075, 0.055)), 'accent', [0, 1.2, 0.33]);
    addClothesMesh(g, geo('kostyumLapelL', () => new THREE.BoxGeometry(0.08, 0.36, 0.05)), 'dark', [-0.1, 1.06, 0.318], { rz: 0.2 });
    addClothesMesh(g, geo('kostyumLapelR', () => new THREE.BoxGeometry(0.08, 0.36, 0.05)), 'dark', [0.1, 1.06, 0.318], { rz: -0.2 });
    addClothesMesh(g, geo('kostyumCuffL', () => new THREE.BoxGeometry(0.155, 0.06, 0.195)), 'white', [-0.37, 0.7, 0]);
    addClothesMesh(g, geo('kostyumCuffR', () => new THREE.BoxGeometry(0.155, 0.06, 0.195)), 'white', [0.37, 0.7, 0]);
    body.add(g);
    clothesGroups.kostyum = g;
  }
  // 3. Oltin xalat — uzun etak, keng hoshiya va yelka oltini
  {
    const g = new THREE.Group();
    addClothesMesh(g, geo('xalatSkirt', () => new THREE.CylinderGeometry(0.36, 0.52, 0.56, 7, 1, true)), 'color', [0, 0.46, 0]);
    addClothesMesh(g, geo('xalatHem', () => new THREE.CylinderGeometry(0.515, 0.535, 0.1, 7, 1, true)), 'accent', [0, 0.2, 0]);
    addClothesMesh(g, geo('xalatTrim', () => new THREE.BoxGeometry(0.075, 0.64, 0.055)), 'accent', [0, 0.94, 0.3]);
    addClothesMesh(g, geo('xalatCollar', () => new THREE.CylinderGeometry(0.19, 0.29, 0.16, 6)), 'accent', [0, 1.27, 0]);
    addClothesMesh(g, geo('xalatCuffL', () => new THREE.BoxGeometry(0.17, 0.07, 0.21)), 'accent', [-0.37, 0.69, 0]);
    addClothesMesh(g, geo('xalatCuffR', () => new THREE.BoxGeometry(0.17, 0.07, 0.21)), 'accent', [0.37, 0.69, 0]);
    body.add(g);
    clothesGroups.xalat = g;
  }
  Object.values(clothesGroups).forEach((g) => {
    g.visible = false;
  });

  // ---------- Bosh kiyimlar (Moda uyi) ----------
  const hatGroups = {}; // style -> { group, meshes: [{ mesh, role }] }
  const addHatMesh = (styleName, geometry, role, pos, opts = {}) => {
    const entry = hatGroups[styleName];
    const mesh = new THREE.Mesh(geometry, mats.hat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    if (opts.sx !== undefined || opts.sy !== undefined || opts.sz !== undefined) {
      mesh.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
    }
    entry.group.add(mesh);
    entry.meshes.push({ mesh, role });
    return mesh;
  };
  const startHat = (styleName) => {
    const g = new THREE.Group();
    body.add(g);
    hatGroups[styleName] = { group: g, meshes: [] };
  };

  // doppi — chiroyli kashta do‘ppi
  startHat('doppi');
  addHatMesh('doppi', geo('charHatDoppi', () => new THREE.CylinderGeometry(0.2, 0.17, 0.15, 6)), 'hatColor', [0, 1.775, 0]);
  addHatMesh('doppi', geo('charHatBand', () => new THREE.CylinderGeometry(0.181, 0.179, 0.045, 6)), 'hatAccent', [0, 1.708, 0]);
  addHatMesh('doppi', geo('doppiTopDot', () => new THREE.SphereGeometry(0.035, 5, 4)), 'hatAccent', [0, 1.86, 0]);
  addHatMesh('doppi', geo('doppiSideDot', () => new THREE.SphereGeometry(0.028, 5, 4)), 'hatAccent', [0.12, 1.765, 0.145]);
  addHatMesh('doppi', geo('doppiSideDot2', () => new THREE.SphereGeometry(0.028, 5, 4)), 'hatAccent', [-0.12, 1.765, 0.145]);

  // salla — katta oq salla va oltin jig‘a
  startHat('salla');
  addHatMesh('salla', geo('charHatTurban', () => new THREE.SphereGeometry(0.26, 7, 5)), 'hatColor', [0, 1.755, 0], {
    sx: 1.04,
    sy: 0.62,
    sz: 1.04,
  });
  addHatMesh('salla', geo('sallaWrap', () => new THREE.TorusGeometry(0.235, 0.06, 5, 10)), 'hatAccent', [0, 1.78, 0], {
    rx: Math.PI / 2,
    sy: 0.8,
  });
  addHatMesh('salla', geo('charHatJewel', () => new THREE.SphereGeometry(0.05, 6, 4)), 'gold', [0, 1.765, 0.255]);

  // qalpoq — uchli tog‘ qalpoq’i
  startHat('qalpoq');
  addHatMesh('qalpoq', geo('charHatCone', () => new THREE.ConeGeometry(0.25, 0.28, 6)), 'hatColor', [0, 1.84, 0]);
  addHatMesh('qalpoq', geo('charHatBrim', () => new THREE.CylinderGeometry(0.27, 0.295, 0.055, 8)), 'hatAccent', [0, 1.7, 0]);
  addHatMesh('qalpoq', geo('qalpoqTip', () => new THREE.SphereGeometry(0.04, 5, 4)), 'gold', [0, 2.0, 0]);
  addHatMesh('qalpoq', geo('qalpoqTassel', () => new THREE.BoxGeometry(0.035, 0.14, 0.035)), 'gold', [0.1, 1.99, 0], { rz: -0.35 });

  // toj — Oltin toj
  startHat('toj');
  addHatMesh('toj', geo('tojRing', () => new THREE.CylinderGeometry(0.2, 0.18, 0.13, 8)), 'hatColor', [0, 1.78, 0]);
  addHatMesh('toj', geo('tojBand', () => new THREE.CylinderGeometry(0.195, 0.192, 0.04, 8)), 'hatAccent', [0, 1.72, 0]);
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    addHatMesh(
      'toj',
      geo('tojSpike', () => new THREE.ConeGeometry(0.055, 0.16, 4)),
      'hatColor',
      [Math.cos(a) * 0.18, 1.9, Math.sin(a) * 0.18]
    );
    addHatMesh(
      'toj',
      geo('tojGem', () => new THREE.SphereGeometry(0.028, 5, 4)),
      'hatAccent',
      [Math.cos(a) * 0.2, 1.77, Math.sin(a) * 0.2]
    );
  }
  addHatMesh('toj', geo('tojTopBall', () => new THREE.SphereGeometry(0.055, 6, 4)), 'hatAccent', [0, 1.9, 0]);

  // olma — olma do‘ppi (qizil-olma va yashil barg)
  startHat('olma');
  addHatMesh('olma', geo('olmaBody', () => new THREE.SphereGeometry(0.225, 8, 6)), 'hatColor', [0, 1.82, 0], {
    sy: 0.88,
  });
  addHatMesh('olma', geo('olmaStem', () => new THREE.CylinderGeometry(0.025, 0.035, 0.11, 5)), 'dark', [0, 2.02, 0], {
    rz: 0.22,
  });
  addHatMesh('olma', geo('olmaLeaf', () => new THREE.SphereGeometry(0.085, 6, 4)), 'hatAccent', [0.1, 2.02, 0.02], {
    sx: 1.3,
    sy: 0.35,
    sz: 0.75,
    rz: -0.35,
  });
  addHatMesh('olma', geo('olmaBand', () => new THREE.CylinderGeometry(0.205, 0.175, 0.05, 7)), 'hatAccent', [0, 1.72, 0]);

  // Mehmon/legacy soch
  const hair = new THREE.Mesh(
    geo('charHair', () => new THREE.SphereGeometry(0.24, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    mats.hair
  );
  hair.position.y = 1.6;
  hair.scale.set(0.98, 1.04, 0.98);
  body.add(hair);

  const allHatGroups = Object.values(hatGroups);
  const setHatStyle = (styleName) => {
    allHatGroups.forEach((entry) => {
      entry.group.visible = entry === hatGroups[styleName];
    });
    hair.visible = styleName === 'hair' || !styleName;
  };

  const paintHat = (styleName, color, accent) => {
    const entry = hatGroups[styleName];
    if (!entry) return;
    const colors = {
      hatColor: color,
      hatAccent: accent,
      gold: 0xffc531,
      dark: 0x33221a,
    };
    entry.meshes.forEach(({ mesh, role }) => {
      mesh.material = standard(colors[role] ?? color);
    });
  };

  let currentKey = '';

  function applyEquipped(rawEquipped) {
    const hasEquipped = rawEquipped && typeof rawEquipped === 'object';
    const eq = hasEquipped ? resolveEquipped(rawEquipped) : null;
    const colorItem = eq ? COSMETIC_BY_ID[eq.color] : null;
    const clothesItem = eq ? COSMETIC_BY_ID[eq.clothes] : null;
    const hatItem = eq ? COSMETIC_BY_ID[eq.hat] : null;

    let shirtColor = style.shirt;
    let pantsColor = style.pants;
    let accentColor = style.accent;
    let clothesStyle = null;
    let hatStyleName = null;
    let hatColor = style.hatColor;
    let hatAccent = style.accent;

    if (colorItem) {
      shirtColor = colorItem.color;
      accentColor = colorItem.accent;
      pantsColor = shade(colorItem.color, 0.48);
    }
    if (clothesItem) {
      clothesStyle = clothesItem.style;
      if (clothesItem.style === 'kostyum') pantsColor = 0x2e313f;
      if (clothesItem.style === 'xalat') pantsColor = shade(colorItem ? colorItem.color : clothesItem.color, 0.6);
    }
    if (hatItem) {
      hatStyleName = hatItem.style;
      hatColor = hatItem.color;
      hatAccent = hatItem.accent;
    } else if (!hasEquipped) {
      // Hisobsiz mehmon: eski protsedural ko‘rinish
      hatStyleName = ['doppi', 'salla', 'qalpoq', 'hair'][style.hatStyle] || 'doppi';
    }

    mats.shirt.color.setHex(shirtColor);
    mats.pants.color.setHex(pantsColor);
    mats.accent.color.setHex(accentColor);
    mats.hat.color.setHex(hatColor);
    // Cached standart materiallarni boshqa qahramonlar bilan bo‘lishmaslik uchun
    // har bir meshga rang kaliti bo‘yicha alohida (keshlangan) material beramiz.
    const shirtMat = standard(shirtColor);
    const pantsMat = standard(pantsColor);
    const accentMat = standard(accentColor);
    torso.material = shirtMat;
    armMeshes.forEach((m) => (m.material = shirtMat));
    legMeshes.forEach((m) => (m.material = pantsMat));
    belt.material = accentMat;
    collar.material = accentMat;

    const roleMat = {
      color: shirtMat,
      accent: accentMat,
      dark: standard(0x2a2a34),
      white: mats.white,
    };
    clothesMeshes.forEach(({ mesh, role }) => {
      mesh.material = roleMat[role] || shirtMat;
    });
    Object.entries(clothesGroups).forEach(([name, group]) => {
      group.visible = name === clothesStyle;
    });

    if (hatStyleName && hatStyleName !== 'hair') {
      paintHat(hatStyleName, hatColor, hatAccent);
    }
    setHatStyle(hatStyleName || 'hair');

    currentKey = `${eq?.hat || '-'}|${eq?.clothes || '-'}|${eq?.color || '-'}`;
    return currentKey;
  }

  applyEquipped(equipped);

  return {
    root,
    body,
    legL,
    legR,
    armL,
    armR,
    head,
    ring,
    shadow,
    applyEquipped,
    getEquippedKey: () => currentKey,
    defaultEquipped: { ...DEFAULT_EQUIPPED },
  };
}
