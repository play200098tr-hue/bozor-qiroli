// Bozor Qiroli — 3-bosqich integratsiya testlari:
// auktsion -> ombor -> tokcha -> narx -> NPC xarid -> kun almashinuvi -> g‘olib.
// Ishga tushirish: npm run test:stage3

import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { createBozorServer } from '../server/index.js';
import { CONFIG } from '../config.js';
import { STALLS } from '../world.js';
import {
  AUCTION_POINT,
  MARKET,
  PRODUCTS,
  PRODUCT_KEYS,
  clampPrice,
  dailyAuctionPrice,
  defaultPrices,
  emptyStock,
  priceBounds,
  productBasePrice,
  totalUnits,
} from '../market.js';

const GRACE_MS = 2000;
const TICK_MS = 25;
const DAY_MS = 25000;

const { server, io, manager } = createBozorServer({
  graceMs: GRACE_MS,
  tickMs: TICK_MS,
  dayDurationMs: DAY_MS,
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const URL = `http://127.0.0.1:${port}`;

const profiles = {
  A: { firstName: 'Aziz', lastName: 'Karimov', avatar: 'preset:0' },
  B: { firstName: 'Malika', lastName: 'Yusupova', avatar: 'preset:3' },
  C: { firstName: 'Jasur', lastName: 'Toshmatov', avatar: 'preset:5' },
};

let passed = 0;
const failures = [];
const sockets = new Set();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.log(`  FAIL  ${name}\n        ${error.message}`);
  }
}

function connect() {
  return new Promise((resolve, reject) => {
    const socket = ioClient(URL, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      timeout: 3000,
    });
    sockets.add(socket);
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emit(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), 3000);
    socket.emit(event, payload, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

function waitFor(socket, event, predicate = () => true, timeout = 2500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Event timeout: ${event}`));
    }, timeout);
    function handler(payload) {
      let matches = false;
      try {
        matches = predicate(payload);
      } catch {
        matches = false;
      }
      if (matches) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    }
    socket.on(event, handler);
  });
}

function expectError(response, code) {
  assert.equal(response.ok, false, `kutilgan xato ${code}, lekin ok=true`);
  assert.equal(response.error?.code, code, `xato kodi ${response.error?.code}, kutilgan ${code}`);
}

function stateOf(payload, id) {
  return payload.players.find((p) => p.id === id);
}

console.log('\nBozor Qiroli — 3-bosqich: bozor iqtisodiyoti va 7 kunlik musobaqa testlari\n');

// ============================================================
// Boshlang‘ich tayyorgarlik: 2 odamli xona (botsiz)
// ============================================================

const a = await connect();
const created = await emit(a, 'room:create', {
  name: 'Bozor sinovi',
  playerCount: 2,
  profile: profiles.A,
});
assert.equal(created.ok, true, JSON.stringify(created.error));
const code = created.room.code;
const hostId = created.playerId;

const b = await connect();
const joined = await emit(b, 'room:join', { code, profile: profiles.B });
assert.equal(joined.ok, true, JSON.stringify(joined.error));
const guestId = joined.playerId;

await emit(a, 'room:ready', { ready: true });
await emit(b, 'room:ready', { ready: true });

let roomRef = null;
let host = null;
let guest = null;
let startState = null;
let auctionSpent = 0;
let spiceUnitPrice = 0;
let hostShelfPrice = 0;
let guestBoughtFruit = false;

await test('O‘yin boshlanganda 3-bosqich holati: pul, rasta, ombor, tokcha, narx va auktsion', async () => {
  const firstState = waitFor(b, 'game:state', (s) => s.code === code && s.players.length === 2);
  const started = await emit(a, 'room:start');
  assert.equal(started.ok, true, JSON.stringify(started.error));
  assert.equal(started.room.game.players.length, 2);

  startState = await waitFor(a, 'game:state', (s) => s.code === code && s.players.length === 2);
  await firstState;

  roomRef = manager.rooms.get(code);
  assert.ok(roomRef && roomRef.game);
  host = roomRef.players.get(hostId);
  guest = roomRef.players.get(guestId);
  assert.ok(host && guest);
  assert.equal(host.isBot, false);
  assert.equal(guest.isBot, false);

  // 2-bosqich maydonlari saqlanib qolgan
  for (const p of startState.players) {
    assert.equal(typeof p.id, 'string');
    assert.equal(typeof p.x, 'number');
    assert.equal(typeof p.z, 'number');
    assert.equal(typeof p.yaw, 'number');
    assert.equal(typeof p.moving, 'boolean');
    assert.equal(p.connected, true);
  }

  // 3-bosqich: har bir o‘yinchiga alohida rasta va boshlang‘ich pul
  assert.equal(host.stallIndex, MARKET.stallIndices[0]);
  assert.equal(guest.stallIndex, MARKET.stallIndices[1]);
  assert.notEqual(host.stallIndex, guest.stallIndex);

  for (const id of [hostId, guestId]) {
    const p = stateOf(startState, id);
    assert.equal(p.money, MARKET.startingMoney);
    assert.deepEqual(p.stock, emptyStock());
    assert.deepEqual(p.shelf, emptyStock());
    assert.deepEqual(p.prices, defaultPrices());
    assert.equal(p.sales, 0);
    assert.equal(p.unitsSold, 0);
    assert.ok(Number.isInteger(p.stallIndex));
    assert.ok(STALLS[p.stallIndex], 'rasta mavjud bo‘lishi kerak');
  }

  // Kun va 7 kunlik musobaqa
  assert.equal(startState.phase, 'playing');
  assert.equal(startState.day, 1);
  assert.equal(startState.daysTotal, MARKET.days);
  assert.equal(startState.daysTotal, 7);
  assert.ok(startState.dayEndsAt > Date.now());
  assert.ok(startState.dayEndsAt - Date.now() <= DAY_MS + 500);
  assert.deepEqual(startState.rankings, []);
  assert.equal(startState.winner, null);
  assert.equal(startState.finishedAt, null);

  // Auktsion: har bir tovar uchun 25 dona, kunlik deterministik narx
  assert.equal(startState.auction.day, 1);
  assert.deepEqual(Object.keys(startState.auction.lots).sort(), [...PRODUCT_KEYS].sort());
  for (const key of PRODUCT_KEYS) {
    const lot = startState.auction.lots[key];
    assert.equal(lot.left, MARKET.dailyAuctionUnits);
    assert.equal(lot.price, dailyAuctionPrice(code, 1, key));
    assert.ok(lot.price > 0);
  }
});

await test('Uzoqdan amal bajarib bo‘lmaydi; noto‘g‘ri va buzuq so‘rovlar xavfsiz rad etiladi', async () => {
  // Spawn nuqtasi auktsiondan ham, o‘z rastasidan ham uzoq
  expectError(await emit(a, 'game:auction:buy', { product: 'spice' }), 'TOO_FAR');
  expectError(await emit(a, 'game:stall:stock', { product: 'spice' }), 'TOO_FAR');
  expectError(await emit(a, 'game:stall:price', { product: 'spice', delta: 1 }), 'TOO_FAR');

  // Boshqa odamning rastasi o‘ziniki hisoblanmaydi
  const hostStall = STALLS[host.stallIndex];
  const ownGuestStall = STALLS[guest.stallIndex];
  assert.ok(Math.hypot(hostStall.x - ownGuestStall.x, hostStall.z - ownGuestStall.z) > MARKET.stallInteractRadius);
  guest.x = hostStall.x;
  guest.z = hostStall.z;
  expectError(await emit(b, 'game:stall:stock', { product: 'spice' }), 'TOO_FAR');
  expectError(await emit(b, 'game:stall:price', { product: 'spice', delta: 1 }), 'TOO_FAR');

  // Auktsionga yaqin, lekin noto‘g‘ri tovar
  host.x = AUCTION_POINT.x;
  host.z = AUCTION_POINT.z;
  expectError(await emit(a, 'game:auction:buy', { product: 'olma' }), 'BAD_PRODUCT');
  expectError(await emit(a, 'game:auction:buy', { product: ['spice'] }), 'BAD_PRODUCT');

  // Buzuq paketlar server yiqilishiga olib kelmaydi
  const malformed = await new Promise((resolve) => a.emit('game:auction:buy', null, resolve));
  expectError(malformed, 'BAD_PRODUCT');
  const malformed2 = await new Promise((resolve) => a.emit('game:auction:buy', 'spice', resolve));
  expectError(malformed2, 'BAD_PRODUCT');

  // Hech narsa o‘zgarmagan
  assert.equal(host.money, MARKET.startingMoney);
  assert.equal(totalUnits(host.stock), 0);
  assert.equal(roomRef.game.auction.lots.spice.left, MARKET.dailyAuctionUnits);

  // Rastaga yaqin bo‘lsa ham ombor bo‘sh bo‘lsa tokchaga qo‘yib bo‘lmaydi
  host.x = hostStall.x;
  host.z = hostStall.z;
  expectError(await emit(a, 'game:stall:stock', { product: 'spice' }), 'NO_STOCK');
  expectError(await emit(a, 'game:stall:stock', { product: 'olma' }), 'BAD_PRODUCT');
  expectError(await emit(a, 'game:stall:price', { product: 'olma', delta: 1 }), 'BAD_PRODUCT');
  expectError(await emit(a, 'game:stall:price', { product: 'spice' }), 'BAD_PRICE');
});

await test('Auktsiondan lot olish: pul, ombor va lot qoldig‘i serverda hisoblanadi; lot tugaydi', async () => {
  host.x = AUCTION_POINT.x;
  host.z = AUCTION_POINT.z;

  spiceUnitPrice = dailyAuctionPrice(code, 1, 'spice');
  const lotCost = spiceUnitPrice * MARKET.lotSize;
  const lotsAvailable = Math.floor(MARKET.dailyAuctionUnits / MARKET.lotSize);
  assert.equal(lotsAvailable, 5);
  // Kunlik 25 dona = 5 lot; ombor sig‘imi 40 dona, boshlang‘ich pul yetarli.
  assert.ok(lotCost * lotsAvailable < MARKET.startingMoney, 'boshlang‘ich pul yetarli bo‘lishi kerak');

  let expectedMoney = MARKET.startingMoney;
  let expectedStock = 0;

  for (let i = 0; i < lotsAvailable; i += 1) {
    const targetStock = expectedStock + MARKET.lotSize;
    const statePromise = waitFor(
      b,
      'game:state',
      (s) => s.code === code && stateOf(s, hostId)?.stock?.spice === targetStock,
      1500
    );
    const res = await emit(a, 'game:auction:buy', { product: 'spice' });
    assert.equal(res.ok, true, JSON.stringify(res.error));
    expectedMoney -= lotCost;
    expectedStock = targetStock;
    assert.equal(res.product, 'spice');
    assert.equal(res.cost, lotCost);
    assert.equal(res.money, expectedMoney);
    assert.equal(res.stock.spice, expectedStock);
    assert.equal(res.left, MARKET.dailyAuctionUnits - expectedStock);
    const st = await statePromise;
    const p = stateOf(st, hostId);
    assert.equal(p.money, expectedMoney);
    assert.equal(p.stock.spice, expectedStock);
    assert.equal(p.shelf.spice, 0);
    assert.equal(st.auction.lots.spice.left, MARKET.dailyAuctionUnits - expectedStock);
    assert.equal(st.auction.lots.spice.price, spiceUnitPrice);
  }
  auctionSpent = MARKET.startingMoney - expectedMoney;

  // Lot tugagach yana olish mumkin emas
  expectError(await emit(a, 'game:auction:buy', { product: 'spice' }), 'AUCTION_SOLD_OUT');
  assert.equal(host.money, expectedMoney);
  assert.equal(host.stock.spice, expectedStock);

  // Ikkinchi o‘yinchi ham auktsiondan oladi — lot umumiy
  guest.x = AUCTION_POINT.x;
  guest.z = AUCTION_POINT.z;
  const fruitPrice = dailyAuctionPrice(code, 1, 'fruit');
  const fruitCost = fruitPrice * MARKET.lotSize;
  const guestState = waitFor(
    b,
    'game:state',
    (s) => s.code === code && stateOf(s, guestId)?.stock?.fruit === MARKET.lotSize,
    1500
  );
  const guestRes = await emit(b, 'game:auction:buy', { product: 'fruit' });
  assert.equal(guestRes.ok, true, JSON.stringify(guestRes.error));
  assert.equal(guestRes.cost, fruitCost);
  assert.equal(guestRes.money, MARKET.startingMoney - fruitCost);
  assert.equal(guestRes.left, MARKET.dailyAuctionUnits - MARKET.lotSize);
  await guestState;
  guestBoughtFruit = true;

  // Qolgan lotlar hamon mavjud
  assert.equal(roomRef.game.auction.lots.spice.left, 0);
  assert.equal(roomRef.game.auction.lots.fruit.left, MARKET.dailyAuctionUnits - MARKET.lotSize);
  assert.equal(roomRef.game.auction.lots.fruit.price, fruitPrice);
});

await test('Tokchaga tovar qo‘yish va narxni belgilash; chegaralar va to‘la tokcha', async () => {
  const hostStall = STALLS[host.stallIndex];
  host.x = hostStall.x;
  host.z = hostStall.z;
  const haveTotal = host.stock.spice;
  assert.equal(haveTotal, MARKET.dailyAuctionUnits);

  // Avval kichik qismini qo‘yamiz (amount bilan)
  const st1 = waitFor(
    b,
    'game:state',
    (s) => s.code === code && stateOf(s, hostId)?.shelf?.spice === 3,
    1500
  );
  const move3 = await emit(a, 'game:stall:stock', { product: 'spice', amount: 3 });
  assert.equal(move3.ok, true, JSON.stringify(move3.error));
  assert.equal(move3.moved, 3);
  assert.equal(move3.stock.spice, haveTotal - 3);
  assert.equal(move3.shelf.spice, 3);
  await st1;

  // Amount berilmasa tokcha sig‘imigacha to‘ldiradi
  const roomLeft = MARKET.shelfCapacity - 3;
  const st2 = waitFor(
    b,
    'game:state',
    (s) => s.code === code && stateOf(s, hostId)?.shelf?.spice === MARKET.shelfCapacity,
    1500
  );
  const fill = await emit(a, 'game:stall:stock', { product: 'spice' });
  assert.equal(fill.ok, true, JSON.stringify(fill.error));
  assert.equal(fill.moved, roomLeft);
  assert.equal(fill.stock.spice, haveTotal - MARKET.shelfCapacity);
  assert.equal(fill.shelf.spice, MARKET.shelfCapacity);
  await st2;

  // Tokcha to‘la yoki omborda yo‘q
  expectError(await emit(a, 'game:stall:stock', { product: 'spice' }), 'SHELF_FULL');
  expectError(await emit(a, 'game:stall:stock', { product: 'fruit' }), 'NO_STOCK');

  // Mijoz buyrug‘i: amount juda katta bo‘lsa ham qolgan sig‘imdan oshmaydi
  guest.x = STALLS[guest.stallIndex].x;
  guest.z = STALLS[guest.stallIndex].z;
  const guestMove = await emit(b, 'game:stall:stock', { product: 'fruit', amount: 999 });
  assert.equal(guestMove.ok, true, JSON.stringify(guestMove.error));
  assert.equal(guestMove.moved, MARKET.lotSize);

  // Narx: delta va to‘g‘ridan-to‘g‘ri qiymat, chegaralar clamp qilinadi
  const bounds = priceBounds('spice');
  const base = productBasePrice('spice');

  const priceUp = await emit(a, 'game:stall:price', { product: 'spice', delta: 1 });
  assert.equal(priceUp.ok, true, JSON.stringify(priceUp.error));
  assert.equal(priceUp.price, base + 1);

  const priceMax = await emit(a, 'game:stall:price', { product: 'spice', delta: 9999 });
  assert.equal(priceMax.ok, true);
  assert.equal(priceMax.price, bounds.max);

  const priceMin = await emit(a, 'game:stall:price', { product: 'spice', delta: -9999 });
  assert.equal(priceMin.ok, true);
  assert.equal(priceMin.price, bounds.min);

  const priceAbs = await emit(a, 'game:stall:price', { product: 'spice', price: base - 4 });
  assert.equal(priceAbs.ok, true);
  assert.equal(priceAbs.price, base - 4);
  hostShelfPrice = base - 4;
  assert.equal(host.prices.spice, hostShelfPrice);
  assert.equal(clampPrice('spice', base - 4), hostShelfPrice);

  // Guest o‘z rastasida narxni o‘zgartiradi: pastki va yuqori chegaralar
  const fruitBounds = priceBounds('fruit');
  const guestLow = await emit(b, 'game:stall:price', { product: 'fruit', price: 1 });
  assert.equal(guestLow.ok, true, JSON.stringify(guestLow.error));
  assert.equal(guestLow.price, fruitBounds.min);
  const guestHigh = await emit(b, 'game:stall:price', { product: 'fruit', price: 9999 });
  assert.equal(guestHigh.ok, true, JSON.stringify(guestHigh.error));
  assert.equal(guestHigh.price, fruitBounds.max);

  // Holatda ham aks etadi
  const state = await waitFor(b, 'game:state', (s) => s.code === code, 1500);
  const hp = stateOf(state, hostId);
  assert.equal(hp.shelf.spice, MARKET.shelfCapacity);
  assert.equal(hp.stock.spice, haveTotal - MARKET.shelfCapacity);
  assert.equal(hp.prices.spice, hostShelfPrice);
  const gp = stateOf(state, guestId);
  assert.equal(gp.shelf.fruit, MARKET.lotSize);
  assert.equal(gp.prices.fruit, fruitBounds.max);
});

await test('NPC xaridor rastaga keladi, tokchadan sotib oladi va pul o‘yinchiga qo‘shiladi', async () => {
  assert.ok(guestBoughtFruit, 'mehmon auktsiondan olgan bo‘lishi kerak');
  const moneyBefore = host.money;
  const shelfBefore = host.shelf.spice;
  const salesBefore = host.totalSales;
  const unitsBefore = host.unitsSold;

  const seenStates = [];
  const onState = (s) => {
    if (s.code === code) seenStates.push(s);
  };
  b.on('game:state', onState);

  const salePromise = waitFor(
    b,
    'game:sale',
    (p) => p.code === code && p.playerId === hostId && p.product === 'spice',
    14000
  );
  const sale = await salePromise;

  assert.equal(sale.productName, PRODUCTS.spice.name);
  assert.equal(sale.day, 1);
  assert.ok(Number.isInteger(sale.qty) && sale.qty >= MARKET.customers.buyQtyMin && sale.qty <= MARKET.customers.buyQtyMax, `qty=${sale.qty}`);
  assert.equal(sale.total, sale.qty * hostShelfPrice);

  const afterState = await waitFor(
    b,
    'game:state',
    (s) => s.code === code && stateOf(s, hostId)?.unitsSold >= unitsBefore + sale.qty,
    1500
  );
  b.off('game:state', onState);

  const p = stateOf(afterState, hostId);
  assert.ok(p.money >= moneyBefore + sale.total, `pul qo‘shilmadi: ${moneyBefore} -> ${p.money}`);
  assert.ok(p.sales >= salesBefore + sale.total);
  assert.ok(p.unitsSold >= unitsBefore + sale.qty);
  assert.equal(host.money, MARKET.startingMoney - auctionSpent + host.totalSales);
  assert.equal(totalUnits(host.shelf) + host.unitsSold, MARKET.shelfCapacity);

  // Xaridorlar ro‘yxati game:state ichida keladi (mijoz ularni chizadi)
  const customerState = seenStates.find((s) =>
    Array.isArray(s.customers) &&
    s.customers.some(
      (c) =>
        c.playerId === hostId &&
        c.product === 'spice' &&
        c.stallIndex === host.stallIndex &&
        ['to_stall', 'buying', 'leaving'].includes(c.state)
    )
  );
  assert.ok(customerState, 'NPC xaridor holati game:state da kuzatilmadi');
  const customer = customerState.customers.find((c) => c.playerId === hostId && c.product === 'spice');
  assert.equal(typeof customer.id, 'string');
  assert.ok(Number.isFinite(customer.x) && Number.isFinite(customer.z));
  assert.ok(Number.isFinite(customer.yaw));

  // O‘yin davomida kun hali 1 bo‘lishi kerak (savdo erta yakunlandi)
  assert.equal(roomRef.game.day, 1);
  assert.equal(roomRef.game.phase, 'playing');

  // Sotuvdan keyin ham mahsulot qoldig‘i to‘g‘ri
  assert.ok(host.shelf.spice < shelfBefore);
  assert.equal(host.shelf.spice + host.unitsSold, MARKET.shelfCapacity);
});

await test('Kun tugagach keyingi kun boshlanadi va auktsion yangilanadi', async () => {
  // Kun almashinuvi paytida tasodifiy savdo bo‘lmasligi uchun xaridorlarni vaqtincha to‘xtatamiz
  roomRef.game.customers = [];
  roomRef.game.nextCustomerAt = Date.now() + 60000;
  const beforeMoney = host.money;
  const beforeStock = { ...host.stock };
  const beforeShelf = { ...host.shelf };

  roomRef.game.dayEndsAt = Date.now() - 5;
  const day2 = await waitFor(b, 'game:state', (s) => s.code === code && s.day === 2, 2500);

  assert.equal(day2.phase, 'playing');
  assert.equal(day2.day, 2);
  assert.ok(day2.dayEndsAt > Date.now() + DAY_MS - 1500, 'yangi kun taymeri to‘liq boshlanishi kerak');
  assert.equal(day2.auction.day, 2);
  for (const key of PRODUCT_KEYS) {
    const lot = day2.auction.lots[key];
    assert.equal(lot.left, MARKET.dailyAuctionUnits, `${key} loti yangilanmadi`);
    assert.equal(lot.price, dailyAuctionPrice(code, 2, key));
  }

  // O‘yinchi boyligi keyingi kunga o‘tadi
  const hp = stateOf(day2, hostId);
  assert.equal(hp.money, beforeMoney);
  assert.deepEqual(hp.stock, beforeStock);
  assert.deepEqual(hp.shelf, beforeShelf);

  // Tizim xabari chatga tushadi
  assert.ok(
    roomRef.chat.some((m) => m.type === 'system' && m.text.includes('2-kun boshlandi')),
    '2-kun haqida tizim xabari bo‘lishi kerak'
  );
});

await test('7-kun oxirida o‘yin tugaydi: reyting, g‘olib va keyingi amallar bloklanadi', async () => {
  // Yakuniy kunni tezlashtiramiz (7-kun)
  roomRef.game.day = MARKET.days;
  host.x = AUCTION_POINT.x;
  host.z = AUCTION_POINT.z;
  const finishedOnB = waitFor(b, 'game:state', (s) => s.code === code && s.phase === 'finished', 2500);
  roomRef.game.dayEndsAt = Date.now() - 5;
  const finished = await finishedOnB;

  assert.equal(finished.phase, 'finished');
  assert.equal(finished.day, MARKET.days);
  assert.equal(finished.winner !== null, true);
  assert.equal(finished.rankings.length, 2);
  assert.ok(Number.isFinite(finished.finishedAt) && finished.finishedAt > 0);
  assert.deepEqual(finished.customers, []);

  // Reyting kamayish tartibida va rank 1..2
  const r0 = finished.rankings[0];
  const r1 = finished.rankings[1];
  assert.equal(r0.rank, 1);
  assert.equal(r1.rank, 2);
  assert.ok(r0.money >= r1.money, 'reyting pul bo‘yicha kamayishi kerak');
  const expectedWinnerId = host.money >= guest.money ? hostId : guestId;
  assert.equal(r0.playerId, expectedWinnerId);
  assert.equal(finished.winner.playerId, r0.playerId);
  assert.equal(finished.winner.money, r0.money);
  assert.equal(finished.winner.rank, 1);

  for (const r of finished.rankings) {
    assert.equal(typeof r.playerId, 'string');
    assert.equal(typeof r.firstName, 'string');
    assert.equal(typeof r.lastName, 'string');
    assert.equal(typeof r.avatar, 'string');
    assert.equal(r.isBot, false);
    assert.equal(typeof r.sales, 'number');
    assert.equal(typeof r.units, 'number');
    assert.equal(typeof r.stockUnits, 'number');
    assert.equal(r.stockUnits, totalUnits(roomRef.players.get(r.playerId).shelf) + totalUnits(roomRef.players.get(r.playerId).stock));
  }

  // O‘yin sikli to‘xtaydi
  assert.equal(roomRef.game.tickTimer, null);
  const ticksAtFinish = roomRef.game.ticks;
  await sleep(160);
  assert.equal(roomRef.game.ticks, ticksAtFinish, 'tugagach tick davom etmasligi kerak');

  // Tugagach amallar rad etiladi
  expectError(await emit(a, 'game:auction:buy', { product: 'fruit' }), 'GAME_FINISHED');
  expectError(await emit(a, 'game:stall:stock', { product: 'spice' }), 'GAME_FINISHED');
  expectError(await emit(a, 'game:stall:price', { product: 'spice', delta: 1 }), 'GAME_FINISHED');

  // Boshqa o‘yinchi ham tugash holatini olgan
  const finalForA = await waitFor(a, 'game:state', (s) => s.code === code && s.phase === 'finished', 1000).catch(() => null);
  // (a uchun state allaqachon kelgan bo‘lishi mumkin; roomRef holati tekshirilgan)
  if (finalForA) assert.equal(finalForA.winner.playerId, expectedWinnerId);

  const health = await (await fetch(`${URL}/api/health`)).json();
  assert.equal(health.ok, true);
});

await test('Bot savdogar auktsiondan tovar olib tokchaga qo‘yadi va xaridorlarga sotadi', async () => {
  const c = await connect();
  const botRoom = await emit(c, 'room:create', {
    name: 'Bot savdo sinovi',
    playerCount: 2,
    profile: profiles.C,
  });
  assert.equal(botRoom.ok, true, JSON.stringify(botRoom.error));
  const botCode = botRoom.room.code;
  await emit(c, 'room:ready', { ready: true });
  const started = await emit(c, 'room:start');
  assert.equal(started.ok, true, JSON.stringify(started.error));

  const botState = await waitFor(
    c,
    'game:state',
    (s) => {
      if (s.code !== botCode || s.players.length !== 2) return false;
      const bot = s.players.find((p) => p.id !== botRoom.playerId);
      return bot && totalUnits(bot.shelf) + totalUnits(bot.stock) > 0;
    },
    3000
  );
  const bot = botState.players.find((p) => p.id !== botRoom.playerId);
  assert.equal(bot.money < MARKET.startingMoney, true, 'bot auktsionga pul sarflashi kerak');
  assert.ok(totalUnits(bot.shelf) > 0, 'bot tokchaga tovar qo‘yishi kerak');
  assert.ok(totalUnits(bot.stock) + totalUnits(bot.shelf) >= MARKET.lotSize);
  const lotsLeftTotal = PRODUCT_KEYS.reduce((sum, k) => sum + botState.auction.lots[k].left, 0);
  assert.ok(
    lotsLeftTotal < MARKET.dailyAuctionUnits * PRODUCT_KEYS.length,
    'bot auktsion lotlarini kamaytirishi kerak'
  );

  // Bot xaridorlari sotib olishi: bot tokchasida tovar bor, xaridor paydo bo‘ladi
  const sale = await waitFor(
    c,
    'game:sale',
    (p) => p.code === botCode && p.playerId === bot.id,
    14000
  );
  assert.ok(sale.qty > 0 && sale.total > 0);

  // Xona yopilganda hammasi tozalanadi
  const closed = await emit(c, 'room:close');
  assert.equal(closed.ok, true);
  assert.equal(manager.rooms.has(botCode), false);
});

// ============================================================
// Tozalash
// ============================================================

for (const s of sockets) {
  try {
    if (s.connected) s.disconnect();
  } catch {
    // e’tiborsiz
  }
}
await new Promise((resolve) => io.close(resolve));
await new Promise((resolve) => server.close(resolve));

console.log(`\nNatija: ${passed} ta test o‘tdi, ${failures.length} ta xato.`);
if (failures.length) {
  for (const f of failures) console.error(`\n[${f.name}]\n`, f.error);
  process.exitCode = 1;
}
