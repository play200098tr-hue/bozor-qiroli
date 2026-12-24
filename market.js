// Bozor Qiroli — 3-bosqich: bozor o‘yini uchun umumiy qoidalar va joylashuvlar.
// Server ham, mijoz ham shu fayldan foydalanadi (three.js import qilinmaydi).

import { CONFIG } from './config.js';
import { STALLS } from './world.js';

export const MARKET = CONFIG.market;

export const PRODUCTS = Object.fromEntries(MARKET.products.map((p) => [p.key, p]));
export const PRODUCT_KEYS = MARKET.products.map((p) => p.key);

export const AUCTION_POINT = { ...MARKET.auctionPoint };
export const PLAYER_STALLS = MARKET.stallIndices.map((index) => STALLS[index]).filter(Boolean);

export function productName(key) {
  return PRODUCTS[key]?.name || 'Tovar';
}

export function productBasePrice(key) {
  return PRODUCTS[key]?.basePrice || 10;
}

export function productAuctionBase(key) {
  return PRODUCTS[key]?.auctionBase || 6;
}

export function priceBounds(key) {
  const base = productBasePrice(key);
  const min = Math.max(1, Math.ceil(base * MARKET.priceMinFactor));
  const max = Math.max(min + 1, Math.round(base * MARKET.priceMaxFactor));
  return { min, max };
}

export function clampPrice(key, value) {
  const { min, max } = priceBounds(key);
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Kun va tovar uchun barqaror (deterministik) auktsion narxi (1 dona uchun). */
export function dailyAuctionPrice(code, day, key) {
  const seedText = `${code}|${day}|${key}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const unit = ((h >>> 0) % 1000) / 999;
  const factor = 0.84 + unit * 0.28; // 0.84 .. 1.12
  return Math.max(1, Math.round(productAuctionBase(key) * factor));
}

export function stallIndexOfSlot(slot) {
  return MARKET.stallIndices[slot % MARKET.stallIndices.length];
}

export function stallForSlot(slot) {
  const index = stallIndexOfSlot(slot);
  return STALLS[index] || STALLS[0];
}

/** Rasta oldida xaridor turadigan nuqta (markazga qaragan tomon). */
export function stallFrontPoint(stall) {
  const offset = stall.x < 0 ? 2.15 : -2.15;
  return { x: stall.x + offset, z: stall.z };
}

export function emptyStock() {
  return Object.fromEntries(PRODUCT_KEYS.map((k) => [k, 0]));
}

export function defaultPrices() {
  return Object.fromEntries(PRODUCT_KEYS.map((k) => [k, productBasePrice(k)]));
}

export function emptyAuction(day, code) {
  const lots = {};
  for (const key of PRODUCT_KEYS) {
    lots[key] = {
      left: MARKET.dailyAuctionUnits,
      price: dailyAuctionPrice(code, day, key),
    };
  }
  return { day, lots };
}

export function totalUnits(map) {
  let sum = 0;
  for (const key of PRODUCT_KEYS) sum += Number(map?.[key]) || 0;
  return sum;
}
