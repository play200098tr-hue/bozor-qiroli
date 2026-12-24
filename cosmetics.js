// Bozor Qiroli — 6-bosqich: Moda uyi katalogi va jihozlarni hisoblash qoidalari.
// Server ham (narx, egalik, jihozlash), ham mijoz (3D ko'rinish, inventar) shu fayldan foydalanadi.

import { CONFIG } from './config.js';

export const COSMETIC_SLOTS = ['hat', 'clothes', 'color'];

export const COSMETIC_CATEGORIES = [
  { id: 'hat', name: 'Bosh kiyimlar', short: 'Do‘ppilar', icon: 'hat' },
  { id: 'clothes', name: 'Kiyimlar', short: 'Kiyimlar', icon: 'shirt' },
  { id: 'color', name: 'Ranglar', short: 'Ranglar', icon: 'palette' },
];

export const COSMETICS = [
  // ---------- Bosh kiyimlar ----------
  {
    id: 'hat_doppi',
    slot: 'hat',
    name: 'Paxta do‘ppi',
    price: 0,
    starter: true,
    style: 'doppi',
    color: 0xffc531,
    accent: 0x12a595,
    swatch: '#ffc531',
    desc: 'Yorqin baxmal do‘ppi — har bir savdogarning faxri.',
  },
  {
    id: 'hat_salla',
    slot: 'hat',
    name: 'Oq salla',
    price: 90,
    style: 'salla',
    color: 0xfff6e0,
    accent: 0xffc531,
    swatch: '#fff6e0',
    desc: 'Hurmadli savdogarlar kiyadigan katta oq salla.',
  },
  {
    id: 'hat_qalpoq',
    slot: 'hat',
    name: 'Tog‘ qalpoq’i',
    price: 140,
    style: 'qalpoq',
    color: 0x9a7ae6,
    accent: 0xffc531,
    swatch: '#9a7ae6',
    desc: 'Uchli qalpoq va tilla hoshiya — chaqqon savdogar uchun.',
  },
  {
    id: 'hat_toj',
    slot: 'hat',
    name: 'Oltin toj',
    price: 360,
    style: 'toj',
    color: 0xffc531,
    accent: 0xe0487a,
    swatch: '#ffc531',
    desc: 'Faqat bozor qirollariga munosib yaltiroq toj.',
  },
  {
    id: 'hat_duppi_olma',
    slot: 'hat',
    name: 'Olma do‘ppi',
    price: 180,
    style: 'olma',
    color: 0xe0487a,
    accent: 0x35b36b,
    swatch: '#e0487a',
    desc: 'Bog‘ning eng shirin olmasi — boshda yaltirab turadi.',
  },

  // ---------- Kiyimlar ----------
  {
    id: 'clothes_chapan',
    slot: 'clothes',
    name: 'Paxta chapan',
    price: 0,
    starter: true,
    style: 'chapan',
    color: 0xfff1d0,
    accent: 0x7c4a25,
    swatch: '#fff1d0',
    desc: 'Yengil paxta chapan — issiq bozorda eng qulay kiyim.',
  },
  {
    id: 'clothes_kashta',
    slot: 'clothes',
    name: 'Kashtali kamzul',
    price: 160,
    style: 'kashta',
    color: 0xfff6e0,
    accent: 0xe0487a,
    swatch: '#e0487a',
    desc: 'Ko‘krak qismi rangli kashta bilan bezalgan kamzul.',
  },
  {
    id: 'clothes_kostyum',
    slot: 'clothes',
    name: 'Savdogar kostyumi',
    price: 220,
    style: 'kostyum',
    color: 0x3a3a48,
    accent: 0xffc531,
    swatch: '#3a3a48',
    desc: 'Bozor bitimlari uchun jiddiy ko‘rinish: galstuk va yelka chizig‘i.',
  },
  {
    id: 'clothes_xalat',
    slot: 'clothes',
    name: 'Oltin xalat',
    price: 320,
    style: 'xalat',
    color: 0xffc531,
    accent: 0xff6b3f,
    swatch: '#ffc531',
    desc: 'Oltin hoshiyali shoh xalati — hasham va boylik ramzi.',
  },

  // ---------- Ranglar ----------
  {
    id: 'color_zumrad',
    slot: 'color',
    name: 'Zumrad yashil',
    price: 0,
    starter: true,
    color: 0x14a89a,
    accent: 0xffc531,
    swatch: '#14a89a',
    desc: 'Bozor ranglarining asosiysi — yorqin zumrad ko‘k-yashil.',
  },
  {
    id: 'color_zar',
    slot: 'color',
    name: 'Zar oltin',
    price: 80,
    color: 0xffc531,
    accent: 0xd6471f,
    swatch: '#ffc531',
    desc: 'Quyoshdek sariq va oltin rang — hamma ko‘z tushadigan libos.',
  },
  {
    id: 'color_lola',
    slot: 'color',
    name: 'Lola qizil',
    price: 100,
    color: 0xff6b3f,
    accent: 0xfff6e0,
    swatch: '#ff6b3f',
    desc: 'Loladek qip-qizil rang — bozorda darhol ko‘zga tashlanadi.',
  },
  {
    id: 'color_binafsha',
    slot: 'color',
    name: 'Binafsha',
    price: 120,
    color: 0x9a7ae6,
    accent: 0xffe27a,
    swatch: '#9a7ae6',
    desc: 'Sirli binafsha tus va oltin jimjimador bezak.',
  },
  {
    id: 'color_feruza',
    slot: 'color',
    name: 'Feruza',
    price: 140,
    color: 0x35c2b3,
    accent: 0xff6b3f,
    swatch: '#35c2b3',
    desc: 'Tiniq feruza rang — salqin va musaffo kayfiyat.',
  },
  {
    id: 'color_shohona',
    slot: 'color',
    name: 'Shohona qirmizi',
    price: 200,
    color: 0xa9143f,
    accent: 0xffc531,
    swatch: '#a9143f',
    desc: 'Chuqur qirmizi va oltin jilo — haqiqiy shohona libos.',
  },
];

export const COSMETIC_BY_ID = Object.fromEntries(COSMETICS.map((item) => [item.id, item]));

export const STARTER_ITEMS = COSMETICS.filter((item) => item.starter || item.price === 0).map((item) => item.id);

export const DEFAULT_EQUIPPED = {
  hat: 'hat_doppi',
  clothes: 'clothes_chapan',
  color: 'color_zumrad',
};

export const REWARD_CONFIG = CONFIG.account.rewards;

export function cosmeticById(id) {
  return typeof id === 'string' ? COSMETIC_BY_ID[id] || null : null;
}

export function cosmeticsForSlot(slot) {
  return COSMETICS.filter((item) => item.slot === slot);
}

/** Har qanday noma'lum/o'chirilgan elementlarni xavfsiz almashtiradi. */
export function resolveEquipped(raw) {
  const out = { ...DEFAULT_EQUIPPED };
  if (!raw || typeof raw !== 'object') return out;
  for (const slot of COSMETIC_SLOTS) {
    const item = cosmeticById(raw[slot]);
    if (item && item.slot === slot) out[slot] = item.id;
  }
  return out;
}

export function equippedKey(equipped) {
  if (!equipped) return 'base';
  const eq = resolveEquipped(equipped);
  return `${eq.hat}|${eq.clothes}|${eq.color}`;
}

export function isStarterItem(itemOrId) {
  const item = typeof itemOrId === 'string' ? cosmeticById(itemOrId) : itemOrId;
  return Boolean(item && (item.starter || item.price === 0));
}

/** Bot yoki hisobsiz mehmonlar uchun tasodifiy boshlang'ich ko'rinish. */
export function randomStarterEquipped(seed = 0) {
  const hats = cosmeticsForSlot('hat').filter((item) => item.price <= 180);
  const clothes = cosmeticsForSlot('clothes').filter((item) => item.price <= 220);
  const colors = cosmeticsForSlot('color').filter((item) => item.price <= 140);
  const pick = (list) => list[Math.abs(Math.round(seed)) % list.length] || list[0];
  return {
    hat: pick(hats).id,
    clothes: pick(clothes).id,
    color: pick(colors).id,
  };
}

export function rewardForRank(rank, { low = false } = {}) {
  const index = Math.max(0, Math.min(3, Math.round(Number(rank) || 1) - 1));
  const coins = low ? REWARD_CONFIG.lowCoins : REWARD_CONFIG.coins;
  const rating = low ? REWARD_CONFIG.lowRating : REWARD_CONFIG.rating;
  return {
    coins: Number(coins[index]) || 0,
    rating: Number(rating[index]) || 0,
  };
}
