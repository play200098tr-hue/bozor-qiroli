// Bozor Qiroli — 6-bosqich integratsiya testlari:
// hisoblar, sessiyalar, Postgres/xotira ombori, tangalar, reyting, top-50,
// Moda uyi xaridi/kiyishi (joylashuv va tokcha tekshiruvi) hamda o‘yin mukofotlari.
// Ishga tushirish: npm run test:stage6

import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { createBozorServer } from '../server/index.js';
import { CONFIG } from '../config.js';
import {
  COSMETICS,
  COSMETIC_CATEGORIES,
  COSMETIC_SLOTS,
  DEFAULT_EQUIPPED,
  STARTER_ITEMS,
  rewardForRank,
} from '../cosmetics.js';
import {
  FASHION_DOOR,
  FASHION_HOUSE,
  FASHION_INSIDE_POINT,
  FASHION_SHELVES,
  fashionLocalPoint,
  fashionShelfCategoryAt,
  fashionWorldPoint,
  isInsideFashionHouse,
  resolveWorldMove,
} from '../world.js';
import { MARKET } from '../market.js';

const GRACE_MS = 2000;
const TICK_MS = 25;
const DAY_MS = 1500;

const { server, io, manager, accountStore } = createBozorServer({
  graceMs: GRACE_MS,
  tickMs: TICK_MS,
  dayDurationMs: DAY_MS,
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const URL = `http://127.0.0.1:${port}`;

const PROFILES = {
  A: { firstName: 'Aziz', lastName: 'Karimov', avatar: 'preset:1' },
  B: { firstName: 'Malika', lastName: 'Yusupova', avatar: 'preset:3' },
  C: { firstName: 'Jasur', lastName: 'Toshmatov', avatar: 'preset:5' },
  D: { firstName: 'Dilnoza', lastName: 'Rahimova', avatar: 'preset:2' },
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
    console.log(`  FAIL  ${name}\n        ${error.stack || error.message}`);
  }
}

async function httpJson(path, { method = 'GET', token = '', body = null } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null && body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${URL}${path}`, {
    method,
    headers,
    body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function expectApiError(promiseOrValue, status, code) {
  const { status: gotStatus, data } = await promiseOrValue;
  assert.equal(gotStatus, status, `kutilgan HTTP ${status}, keldi ${gotStatus}: ${JSON.stringify(data)}`);
  assert.equal(data?.ok, false);
  assert.equal(data?.error?.code, code, `xato kodi ${data?.error?.code}, kutilgan ${code}`);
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
    const timer = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), 4000);
    socket.emit(event, payload, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

function waitFor(socket, event, predicate = () => true, timeout = 4000) {
  const promise = new Promise((resolve, reject) => {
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
  // Kutilmagan rad javobi butun test jarayonini yiqitmasin — xato test ichida keyin tekshiriladi.
  promise.catch(() => {});
  return promise;
}

function expectError(response, code) {
  assert.equal(response.ok, false, `kutilgan xato ${code}, lekin ok=true`);
  assert.equal(response.error?.code, code, `xato kodi ${response.error?.code}, kutilgan ${code}`);
}

function placePlayerAt(player, x, z) {
  player.x = x;
  player.z = z;
  player.moving = false;
  player.inputX = 0;
  player.inputZ = 0;
  player.lastInputAt = 0;
}

const tokens = {}; // A, B, E
const accounts = {}; // A, B, E

console.log('\nBozor Qiroli — 6-bosqich: hisoblar, tangalar, reyting va Moda uyi testlari\n');

// ============================================================
// 1. Server holati va katalog
// ============================================================

await test('Health hisoblar omborini ko‘rsatadi (DATABASE_URL yo‘q — xotira rejimi)', async () => {
  const { status, data } = await httpJson('/api/health');
  assert.equal(status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.accounts, 'memory');
  assert.equal(data.accountsReady, true);
  const store = accountStore;
  assert.equal(store.kind, 'memory');
  assert.equal(typeof store.close, 'function');
});

await test('Moda uyi katalogi serverdan to‘g‘ri keladi', async () => {
  const { status, data } = await httpJson('/api/shop/catalog');
  assert.equal(status, 200);
  assert.equal(data.ok, true);
  assert.deepEqual(data.slots, COSMETIC_SLOTS);
  assert.equal(data.categories.length, COSMETIC_CATEGORIES.length);
  assert.equal(data.items.length, COSMETICS.length);
  assert.ok(data.items.every((item) => item.id && item.name && Number.isFinite(item.price) && item.slot));
  assert.equal(data.items.find((item) => item.id === 'hat_toj').price, 360);
});

// ============================================================
// 2. Ro‘yxatdan o‘tish, kirish, sessiya, profil
// ============================================================

await test('Ro‘yxatdan o‘tish: tekshiruvlar, parol xeshi va sessiya tokeni', async () => {
  await expectApiError(
    httpJson('/api/account/register', {
      method: 'POST',
      body: { username: 'A', password: 'sirli1234', profile: PROFILES.A },
    }),
    400,
    'BAD_USERNAME'
  );
  await expectApiError(
    httpJson('/api/account/register', {
      method: 'POST',
      body: { username: 'aziz_savdogar', password: '123', profile: PROFILES.A },
    }),
    400,
    'BAD_PASSWORD'
  );
  await expectApiError(
    httpJson('/api/account/register', {
      method: 'POST',
      body: { username: 'aziz_savdogar', password: 'sirli1234', profile: { firstName: '', lastName: 'X', avatar: 'preset:0' } },
    }),
    400,
    'BAD_FIRST_NAME'
  );

  const reg = await httpJson('/api/account/register', {
    method: 'POST',
    body: { username: 'Aziz_Savdogar', password: 'sirli1234', profile: PROFILES.A },
  });
  assert.equal(reg.status, 200, JSON.stringify(reg.data));
  assert.equal(reg.data.ok, true);
  assert.ok(typeof reg.data.token === 'string' && reg.data.token.length >= 32);
  const account = reg.data.account;
  assert.equal(account.username, 'aziz_savdogar');
  assert.equal(account.coins, 0);
  assert.equal(account.rating, 0);
  assert.deepEqual(account.equipped, DEFAULT_EQUIPPED);
  assert.deepEqual([...account.owned].sort(), [...STARTER_ITEMS].sort());
  assert.equal(account.firstName, 'Aziz');
  assert.equal(account.profile.avatar, 'preset:1');
  assert.equal(account.stats.matches, 0);
  assert.equal('password' in account, false);
  assert.equal('passwordHash' in account, false);
  assert.equal(JSON.stringify(account).includes('sirli1234'), false);
  assert.equal(JSON.stringify(reg.data).includes('sirli1234'), false);

  // Xotiradagi yozuvda ochiq parol yo‘q, faqat xesh va tuz
  const row = accountStore.accounts.get(account.id);
  assert.ok(row && typeof row.password_hash === 'string' && row.password_hash.length === 128);
  assert.ok(typeof row.password_salt === 'string' && row.password_salt.length >= 16);
  assert.equal(JSON.stringify(row).includes('sirli1234'), false);

  tokens.A = reg.data.token;
  accounts.A = account;

  // Bir xil foydalanuvchi nomi bilan qayta ro‘yxatdan o‘tib bo‘lmaydi
  await expectApiError(
    httpJson('/api/account/register', {
      method: 'POST',
      body: { username: 'aziz_savdogar', password: 'boshqa1234', profile: PROFILES.B },
    }),
    409,
    'USERNAME_TAKEN'
  );
});

await test('Kirish, noto‘g‘ri parol, /me va chiqish sessiyani bekor qiladi', async () => {
  await expectApiError(
    httpJson('/api/account/login', {
      method: 'POST',
      body: { username: 'aziz_savdogar', password: 'notogri123' },
    }),
    401,
    'BAD_CREDENTIALS'
  );
  await expectApiError(
    httpJson('/api/account/login', {
      method: 'POST',
      body: { username: 'yoq_bunday', password: 'sirli1234' },
    }),
    401,
    'BAD_CREDENTIALS'
  );

  const login = await httpJson('/api/account/login', {
    method: 'POST',
    body: { username: 'AZIZ_SAVDOGAR', password: 'sirli1234' },
  });
  assert.equal(login.status, 200, JSON.stringify(login.data));
  assert.equal(login.data.account.id, accounts.A.id);
  assert.notEqual(login.data.token, tokens.A);

  const me = await httpJson('/api/account/me', { token: login.data.token });
  assert.equal(me.status, 200);
  assert.equal(me.data.account.username, 'aziz_savdogar');

  await expectApiError(httpJson('/api/account/me'), 401, 'NOT_AUTHENTICATED');
  await expectApiError(httpJson('/api/account/me', { token: 'yolgon-token-0123456789' }), 401, 'SESSION_EXPIRED');

  const logout = await httpJson('/api/account/logout', { method: 'POST', token: login.data.token });
  assert.equal(logout.status, 200);
  assert.equal(logout.data.ok, true);
  await expectApiError(httpJson('/api/account/me', { token: login.data.token }), 401, 'SESSION_EXPIRED');

  // Asosiy sessiya hali ham amalda
  const still = await httpJson('/api/account/me', { token: tokens.A });
  assert.equal(still.status, 200);
});

await test('Profil hisobga saqlanadi va yangilanadi', async () => {
  const updated = { firstName: 'Azizjon', lastName: 'Karimov', avatar: 'preset:4' };
  const res = await httpJson('/api/account/profile', {
    method: 'PUT',
    token: tokens.A,
    body: { profile: updated },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.account.firstName, 'Azizjon');
  assert.equal(res.data.account.profile.avatar, 'preset:4');

  const me = await httpJson('/api/account/me', { token: tokens.A });
  assert.deepEqual(me.data.account.profile, updated);
  accounts.A = me.data.account;

  await expectApiError(
    httpJson('/api/account/profile', {
      method: 'PUT',
      token: tokens.A,
      body: { profile: { firstName: '', lastName: '', avatar: 'preset:0' } },
    }),
    400,
    'BAD_FIRST_NAME'
  );
});

// ============================================================
// 3. Moda uyi xaridi/kiyishi (HTTP) va tangalar
// ============================================================

await test('Xarid va kiyish HTTP orqali: tanga, egalik va jihozlash qoidalari', async () => {
  await expectApiError(
    httpJson('/api/shop/purchase', { method: 'POST', body: { itemId: 'hat_toj' } }),
    401,
    'NOT_AUTHENTICATED'
  );
  await expectApiError(
    httpJson('/api/shop/purchase', { method: 'POST', token: tokens.A, body: { itemId: 'yoq_buyum' } }),
    400,
    'BAD_ITEM'
  );
  // Boshlang‘ich buyumni qayta sotib bo‘lmaydi
  await expectApiError(
    httpJson('/api/shop/purchase', { method: 'POST', token: tokens.A, body: { itemId: 'hat_doppi' } }),
    409,
    'ALREADY_OWNED'
  );
  // 0 tanga bilan 360 tangalik toj olinmaydi
  await expectApiError(
    httpJson('/api/shop/purchase', { method: 'POST', token: tokens.A, body: { itemId: 'hat_toj' } }),
    402,
    'NOT_ENOUGH_COINS'
  );
  // Egalikda bo‘lmagan buyumni kiyib bo‘lmaydi
  await expectApiError(
    httpJson('/api/shop/equip', { method: 'POST', token: tokens.A, body: { itemId: 'clothes_xalat' } }),
    400,
    'NOT_OWNED'
  );

  // O‘yin mukofotini to‘g‘ridan-to‘g‘ri hisoblaymiz (serverning o‘zi beradigan funksiya)
  const afterMatch = await accountStore.recordMatchResult({
    accountId: accounts.A.id,
    coins: 600,
    rating: 40,
    rank: 2,
    won: false,
    top3: true,
  });
  assert.equal(afterMatch.coins, 600);
  assert.equal(afterMatch.rating, 40);
  assert.equal(afterMatch.stats.matches, 1);
  assert.equal(afterMatch.stats.top3, 1);
  assert.equal(afterMatch.stats.wins, 0);
  assert.equal(afterMatch.stats.bestRank, 2);

  const purchase = await httpJson('/api/shop/purchase', {
    method: 'POST',
    token: tokens.A,
    body: { itemId: 'hat_toj' },
  });
  assert.equal(purchase.status, 200, JSON.stringify(purchase.data));
  assert.equal(purchase.data.spent, 360);
  assert.equal(purchase.data.account.coins, 240);
  assert.equal(purchase.data.account.owned.includes('hat_toj'), true);
  assert.equal(purchase.data.account.owned.includes('hat_doppi'), true);

  // Qayta sotib olish mumkin emas
  await expectApiError(
    httpJson('/api/shop/purchase', { method: 'POST', token: tokens.A, body: { itemId: 'hat_toj' } }),
    409,
    'ALREADY_OWNED'
  );

  const equip = await httpJson('/api/shop/equip', {
    method: 'POST',
    token: tokens.A,
    body: { itemId: 'hat_toj' },
  });
  assert.equal(equip.status, 200, JSON.stringify(equip.data));
  assert.equal(equip.data.account.equipped.hat, 'hat_toj');
  assert.equal(equip.data.account.equipped.clothes, DEFAULT_EQUIPPED.clothes);
  assert.equal(equip.data.account.equipped.color, DEFAULT_EQUIPPED.color);
  assert.equal(equip.data.account.coins, 240);

  const me = await httpJson('/api/account/me', { token: tokens.A });
  assert.equal(me.data.account.equipped.hat, 'hat_toj');
  assert.equal(me.data.account.coins, 240);
  assert.equal(me.data.account.rating, 40);
  accounts.A = me.data.account;
});

// ============================================================
// 4. Ikkinchi hisob va top-50 reyting
// ============================================================

await test('Ikkinchi hisob va top-50 reyting: tartib, shaxsiy o‘rin, mehmon uchun me=null', async () => {
  const reg = await httpJson('/api/account/register', {
    method: 'POST',
    body: { username: 'malika_savdogar', password: 'malika77', profile: PROFILES.B },
  });
  assert.equal(reg.status, 200, JSON.stringify(reg.data));
  tokens.B = reg.data.token;
  accounts.B = reg.data.account;
  assert.equal(accounts.B.coins, 0);
  assert.equal(accounts.B.rating, 0);

  const board = await httpJson('/api/leaderboard', { token: tokens.A });
  assert.equal(board.status, 200);
  assert.equal(board.data.ok, true);
  assert.ok(Array.isArray(board.data.top));
  assert.ok(board.data.top.length <= 50);
  assert.equal(board.data.totalPlayers, 2);
  assert.equal(board.data.top[0].accountId, accounts.A.id);
  assert.equal(board.data.top[0].rank, 1);
  assert.equal(board.data.top[0].rating, 40);
  assert.equal(board.data.top[0].coins, 240);
  assert.equal(board.data.top[0].username, 'aziz_savdogar');
  assert.equal(board.data.me.accountId, accounts.A.id);
  assert.equal(board.data.me.rank, 1);
  assert.equal(board.data.me.inTop, true);

  const guestBoard = await httpJson('/api/leaderboard');
  assert.equal(guestBoard.status, 200);
  assert.equal(guestBoard.data.me, null);
  assert.equal(guestBoard.data.top.length, 2);
});

// ============================================================
// 5. Socket: hisobga bog‘lash va Moda uyi joylashuv tekshiruvi
// ============================================================

await test('Mehmon hisobga bog‘lanadi (account:link) va kiyimi o‘yinchi nusxasiga o‘tadi', async () => {
  const d = await connect();
  const created = await emit(d, 'room:create', { name: 'Bog‘lash sinovi', playerCount: 2, profile: PROFILES.D });
  assert.equal(created.ok, true, JSON.stringify(created.error));
  const code = created.room.code;
  const selfBefore = created.room.players.find((p) => p.id === created.playerId);
  assert.equal(selfBefore.account, false);
  assert.equal(selfBefore.equipped, null);

  // Ro‘yxatdan o‘tish ekranidagi kabi yangi hisob
  const reg = await httpJson('/api/account/register', {
    method: 'POST',
    body: { username: 'dilnoza_uy', password: 'dilnoza12', profile: PROFILES.D },
  });
  assert.equal(reg.status, 200, JSON.stringify(reg.data));
  tokens.E = reg.data.token;
  accounts.E = reg.data.account;

  // O‘yin boshlanmasdan turib Moda uyida xarid qilib bo‘lmaydi
  const early = await emit(d, 'shop:purchase', { itemId: 'color_zar', accountToken: tokens.E });
  expectError(early, 'GAME_NOT_RUNNING');

  const linkState = waitFor(d, 'room:state', (room) => room.code === code && room.players.some((p) => p.id === created.playerId && p.account));
  const linked = await emit(d, 'account:link', { accountToken: tokens.E });
  assert.equal(linked.ok, true, JSON.stringify(linked.error));
  assert.equal(linked.linked, true);
  assert.equal(linked.account.username, 'dilnoza_uy');
  const room = await linkState;
  const selfAfter = room.players.find((p) => p.id === created.playerId);
  assert.equal(selfAfter.account, true);
  assert.deepEqual(selfAfter.equipped, DEFAULT_EQUIPPED);
  assert.equal(selfAfter.firstName, PROFILES.D.firstName);

  // Mehmonlar hisobsiz sotib ololmaydi
  const d2 = await connect();
  const guestRoom = await emit(d2, 'room:create', { name: 'Mehmon sinovi', playerCount: 2, profile: PROFILES.C });
  assert.equal(guestRoom.ok, true, JSON.stringify(guestRoom.error));
  await emit(d2, 'room:ready', { ready: true });
  const started = await emit(d2, 'room:start');
  assert.equal(started.ok, true, JSON.stringify(started.error));
  const guestPlayer = manager.rooms.get(guestRoom.room.code).players.get(guestRoom.playerId);
  placePlayerAt(guestPlayer, FASHION_SHELVES.color.x, FASHION_SHELVES.color.z);
  const guestBuy = await emit(d2, 'shop:purchase', { itemId: 'color_zar' });
  expectError(guestBuy, 'NOT_AUTHENTICATED');
  await emit(d2, 'room:close');

  await emit(d, 'room:close');
});

await test('Moda uyida xarid va kiyish faqat ichida va tegishli tokcha oldida ishlaydi', async () => {
  const a = await connect();
  const created = await emit(a, 'room:create', {
    name: 'Moda uyi sinovi',
    playerCount: 2,
    profile: PROFILES.A,
    accountToken: tokens.A,
  });
  assert.equal(created.ok, true, JSON.stringify(created.error));
  const code = created.room.code;
  const room = manager.rooms.get(code);
  const me = room.players.get(created.playerId);
  assert.equal(created.room.players.find((p) => p.id === created.playerId).account, true);
  assert.equal(me.accountId, accounts.A.id);
  assert.equal(created.room.players.find((p) => p.id === created.playerId).firstName, 'Azizjon');
  assert.deepEqual(me.equipped, { ...DEFAULT_EQUIPPED, hat: 'hat_toj' });

  await emit(a, 'room:ready', { ready: true });
  const started = await emit(a, 'room:start');
  assert.equal(started.ok, true, JSON.stringify(started.error));
  const bot = [...room.players.values()].find((p) => p.isBot);
  assert.ok(bot, 'bo‘sh joy bot bilan to‘ldirilishi kerak');
  assert.ok(bot.equipped && bot.equipped.hat && bot.equipped.clothes && bot.equipped.color, 'bot ham Moda uyi kiyimida');

  // 1) Spawn — Moda uyidan uzoqda
  const far = await emit(a, 'shop:purchase', { itemId: 'clothes_kashta', accountToken: tokens.A });
  expectError(far, 'TOO_FAR');

  // 2) Eshik oldi (tashqarida) — hali ham uzoq
  const outsideDoor = fashionWorldPoint(0, FASHION_HOUSE.doorZ + 0.7);
  placePlayerAt(me, outsideDoor.x, outsideDoor.z);
  const atDoor = await emit(a, 'shop:equip', { itemId: 'hat_toj', accountToken: tokens.A });
  expectError(atDoor, 'TOO_FAR');

  // 3) Ichkarida, lekin tokcha zonasidan tashqarida
  placePlayerAt(me, FASHION_INSIDE_POINT.x, FASHION_INSIDE_POINT.z);
  const inCenter = await emit(a, 'shop:purchase', { itemId: 'clothes_kashta', accountToken: tokens.A });
  expectError(inCenter, 'WRONG_SHELF');

  // 4) Bosh kiyimlar tokchasi oldida kiyim sotib olish — noto‘g‘ri tokcha
  placePlayerAt(me, FASHION_SHELVES.hat.x, FASHION_SHELVES.hat.z);
  const wrongShelf = await emit(a, 'shop:purchase', { itemId: 'clothes_kashta', accountToken: tokens.A });
  expectError(wrongShelf, 'WRONG_SHELF');
  // Token bo‘lmasa ham rad etiladi
  const noToken = await emit(a, 'shop:equip', { itemId: 'hat_toj' });
  expectError(noToken, 'NOT_AUTHENTICATED');

  // 5) Kiyimlar tokchasi oldida kiyim sotib olinadi va kiyiladi
  placePlayerAt(me, FASHION_SHELVES.clothes.x, FASHION_SHELVES.clothes.z);
  const gameStatePromise = waitFor(
    a,
    'game:state',
    (s) => s.code === code && s.players.some((p) => p.id === me.id && p.equipped?.clothes === 'clothes_kashta'),
    3000
  );
  const buy = await emit(a, 'shop:purchase', {
    itemId: 'clothes_kashta',
    accountToken: tokens.A,
    // Eski narx/coin mijozdan yuborilsa ham server o‘zi hisoblaydi
    price: 0,
    coins: 999999,
  });
  assert.equal(buy.ok, true, JSON.stringify(buy.error));
  assert.equal(buy.spent, 160);
  assert.equal(buy.account.coins, 80);
  assert.equal(buy.account.owned.includes('clothes_kashta'), true);

  const equip = await emit(a, 'shop:equip', { itemId: 'clothes_kashta', accountToken: tokens.A });
  assert.equal(equip.ok, true, JSON.stringify(equip.error));
  assert.equal(equip.account.equipped.clothes, 'clothes_kashta');
  assert.equal(equip.account.equipped.hat, 'hat_toj');
  assert.equal(equip.account.coins, 80);

  // 6) Hamma o‘yinchilarga kiyim yangilangan holda tarqaladi
  const state = await gameStatePromise;
  const meState = state.players.find((p) => p.id === me.id);
  assert.equal(meState.equipped.clothes, 'clothes_kashta');
  assert.equal(meState.equipped.hat, 'hat_toj');
  assert.equal(state.players.find((p) => p.id === bot.id).isBot, true);
  assert.equal(room.players.get(me.id).accountId, accounts.A.id);

  // 7) Tangasi yetmaydigan qimmat buyum rad etiladi (80 < 360)
  placePlayerAt(me, FASHION_SHELVES.hat.x, FASHION_SHELVES.hat.z);
  const tooPoor = await emit(a, 'shop:purchase', { itemId: 'hat_salla', accountToken: tokens.A });
  expectError(tooPoor, 'NOT_ENOUGH_COINS');
  const still80 = await httpJson('/api/account/me', { token: tokens.A });
  assert.equal(still80.data.account.coins, 80);
  assert.equal(still80.data.account.equipped.clothes, 'clothes_kashta');

  // 8) Ranglar tokchasida rang olinadi (starter rang allaqachon bor)
  placePlayerAt(me, FASHION_SHELVES.color.x, FASHION_SHELVES.color.z);
  const starter = await emit(a, 'shop:purchase', { itemId: 'color_zumrad', accountToken: tokens.A });
  expectError(starter, 'ALREADY_OWNED');
  const color = await emit(a, 'shop:purchase', { itemId: 'color_zar', accountToken: tokens.A });
  assert.equal(color.ok, true, JSON.stringify(color.error));
  assert.equal(color.account.coins, 0);
  const equipColor = await emit(a, 'shop:equip', { itemId: 'color_zar', accountToken: tokens.A });
  assert.equal(equipColor.ok, true, JSON.stringify(equipColor.error));
  assert.equal(equipColor.account.equipped.color, 'color_zar');

  // O‘yin tugagach Moda uyida xarid yopiladi
  const finished = await waitFor(a, 'game:state', (s) => s.code === code && s.phase === 'finished', DAY_MS * 7 + 4000);
  assert.ok(finished.rankings.length >= 2);
  // (keyingi testda mukofot batafsil tekshiriladi)
  accounts.A = (await httpJson('/api/account/me', { token: tokens.A })).data.account;
  await emit(a, 'room:close');
});

// ============================================================
// 6. O‘yin yakunidagi tanga va reyting mukofotlari
// ============================================================

await test('O‘yin tugagach tanga va reyting server tomonidan beriladi (yakka odam — kam, 2 odam — to‘liq)', async () => {
  // A: hisobli o‘yinchi + bot (humanCount = 1 -> low = true)
  const a = await connect();
  const roomA = await emit(a, 'room:create', {
    name: 'Mukofot yakka',
    playerCount: 2,
    profile: PROFILES.A,
    accountToken: tokens.A,
  });
  assert.equal(roomA.ok, true, JSON.stringify(roomA.error));
  await emit(a, 'room:ready', { ready: true });
  const codeA = roomA.room.code;
  const finishA = waitFor(a, 'game:state', (s) => s.code === codeA && s.phase === 'finished', DAY_MS * 7 + 5000);
  const updateA = waitFor(a, 'account:update', (p) => p.account?.username === 'aziz_savdogar', DAY_MS * 7 + 5000);

  // B: hisobli uy egasi + mehmon C (humanCount = 2 -> low = false)
  const b = await connect();
  const c = await connect();
  const roomB = await emit(b, 'room:create', {
    name: 'Mukofot juft',
    playerCount: 2,
    profile: PROFILES.B,
    accountToken: tokens.B,
  });
  assert.equal(roomB.ok, true, JSON.stringify(roomB.error));
  const codeB = roomB.room.code;
  const joinC = await emit(c, 'room:join', { code: codeB, profile: PROFILES.C });
  assert.equal(joinC.ok, true, JSON.stringify(joinC.error));
  const cPlayer = joinC.room.players.find((p) => p.id === joinC.playerId);
  assert.equal(cPlayer.account, false);
  assert.equal(cPlayer.equipped, null);
  await emit(b, 'room:ready', { ready: true });
  await emit(c, 'room:ready', { ready: true });
  const finishB = waitFor(b, 'game:state', (s) => s.code === codeB && s.phase === 'finished', DAY_MS * 7 + 5000);
  const updateB = waitFor(b, 'account:update', (p) => p.account?.username === 'malika_savdogar', DAY_MS * 7 + 5000);

  const beforeA = accounts.A;
  const beforeB = accounts.B;

  const startedA = await emit(a, 'room:start');
  assert.equal(startedA.ok, true, JSON.stringify(startedA.error));
  const startedB = await emit(b, 'room:start');
  assert.equal(startedB.ok, true, JSON.stringify(startedB.error));

  // Boshlanganda hisob tangalari o‘yin puliga aralashmaydi
  const roomABefore = manager.rooms.get(codeA);
  const aPlayer = [...roomABefore.players.values()].find((p) => p.accountId === accounts.A.id);
  assert.equal(aPlayer.money, MARKET.startingMoney);

  const [finishedA, finishedB] = await Promise.all([finishA, finishB]);

  // --- Yakka (bot bilan) o‘yin ---
  const rankA = finishedA.rankings.find((r) => r.playerId === roomA.playerId);
  assert.ok(rankA, 'A reytingda bo‘lishi kerak');
  const expectedA = rewardForRank(rankA.rank, { low: true });
  assert.deepEqual(rankA.reward, { ...expectedA, low: true });
  assert.ok(rankA.reward.coins < 10, 'botlarga qarshi o‘yinda tanga juda kam bo‘lishi kerak');
  const botRank = finishedA.rankings.find((r) => r.isBot);
  assert.equal(botRank.reward, null);

  const updatedA = (await updateA).account;
  assert.equal(updatedA.id, accounts.A.id);
  assert.equal(updatedA.coins, beforeA.coins + expectedA.coins);
  assert.equal(updatedA.rating, beforeA.rating + expectedA.rating);
  assert.equal(updatedA.stats.matches, beforeA.stats.matches + 1);
  assert.equal(updatedA.stats.wins, beforeA.stats.wins + (rankA.rank === 1 ? 1 : 0));
  assert.equal(updatedA.stats.bestRank, 1);

  // --- Ikki odamli o‘yin ---
  const rankB = finishedB.rankings.find((r) => r.playerId === roomB.playerId);
  assert.ok(rankB, 'B reytingda bo‘lishi kerak');
  const expectedB = rewardForRank(rankB.rank, { low: false });
  assert.deepEqual(rankB.reward, { ...expectedB, low: false });
  assert.ok(expectedB.coins >= 10, '2 odamli o‘yinda mukofot to‘liq bo‘lishi kerak');
  for (const guestRank of finishedB.rankings.filter((r) => r.isBot || r.playerId === joinC.playerId)) {
    assert.equal(guestRank.reward, null, 'mehmon va botlar tanga olmaydi');
  }

  const updatedB = (await updateB).account;
  assert.equal(updatedB.id, accounts.B.id);
  assert.equal(updatedB.coins, beforeB.coins + expectedB.coins);
  assert.equal(updatedB.rating, beforeB.rating + expectedB.rating);
  assert.equal(updatedB.stats.matches, beforeB.stats.matches + 1);
  assert.equal(updatedB.stats.bestRank, rankB.rank);

  // --- /me va reyting jadvali yangilangan ---
  const meA = await httpJson('/api/account/me', { token: tokens.A });
  const meB = await httpJson('/api/account/me', { token: tokens.B });
  assert.equal(meA.data.account.coins, updatedA.coins);
  assert.equal(meA.data.account.rating, updatedA.rating);
  assert.equal(meB.data.account.coins, updatedB.coins);
  assert.equal(meB.data.account.rating, updatedB.rating);
  accounts.A = meA.data.account;
  accounts.B = meB.data.account;

  const board = await httpJson('/api/leaderboard', { token: tokens.A });
  assert.equal(board.status, 200);
  assert.equal(board.data.top[0].accountId, accounts.B.id, 'B (to‘liq mukofot) birinchi bo‘lishi kerak');
  assert.equal(board.data.top[1].accountId, accounts.A.id);
  assert.equal(board.data.me.rank, 2);
  assert.equal(board.data.me.rating, accounts.A.rating);
  assert.equal(board.data.me.inTop, true);
  assert.equal(board.data.totalPlayers, 3);

  // --- O‘yin tugagach Moda uyida xarid mumkin emas ---
  const lateBuy = await emit(a, 'shop:equip', { itemId: 'hat_toj', accountToken: tokens.A });
  expectError(lateBuy, 'GAME_NOT_RUNNING');

  await emit(a, 'room:close');
  await emit(b, 'room:close');
});

// ============================================================
// 7. Moda uyi 3D dunyo geometriyasi va eshikdan kirish
// ============================================================

await test('Moda uyi geometriyasi: ichi, eshik teshigi va tokcha zonalari mos', async () => {
  assert.equal(FASHION_HOUSE.shopIndex, 4);
  assert.equal(isInsideFashionHouse(FASHION_INSIDE_POINT.x, FASHION_INSIDE_POINT.z), true);
  assert.equal(isInsideFashionHouse(FASHION_DOOR.x, FASHION_DOOR.z), true);

  // Eshik oldi tashqarida
  const outsideDoor = fashionWorldPoint(0, FASHION_HOUSE.doorZ + 0.6);
  assert.equal(isInsideFashionHouse(outsideDoor.x, outsideDoor.z), false);
  assert.equal(fashionShelfCategoryAt(outsideDoor.x, outsideDoor.z), null);

  // Oddiy do‘konlardan biri (masalan, 0-do‘kon) Moda uyi emas
  assert.equal(isInsideFashionHouse(11.4, 0), false);

  // Ichki markaz — zona yo‘q
  assert.equal(fashionShelfCategoryAt(FASHION_INSIDE_POINT.x, FASHION_INSIDE_POINT.z), null);

  // Uch tokcha zonasi
  assert.equal(fashionShelfCategoryAt(FASHION_SHELVES.hat.x, FASHION_SHELVES.hat.z), 'hat');
  assert.equal(fashionShelfCategoryAt(FASHION_SHELVES.clothes.x, FASHION_SHELVES.clothes.z), 'clothes');
  assert.equal(fashionShelfCategoryAt(FASHION_SHELVES.color.x, FASHION_SHELVES.color.z), 'color');
  for (const category of ['hat', 'clothes', 'color']) {
    const p = FASHION_SHELVES[category];
    assert.equal(isInsideFashionHouse(p.x, p.z), true, `${category} tokchasi uy ichida bo‘lishi kerak`);
  }

  // Eshik teshigi orqali tashqaridan ichkariga erkin kiriladi
  const startLocal = { x: 0, z: FASHION_HOUSE.halfD + 2.0 };
  const targetLocal = { x: 0, z: 0.4 };
  const start = fashionWorldPoint(startLocal.x, startLocal.z);
  const target = fashionWorldPoint(targetLocal.x, targetLocal.z);
  let pos = { x: start.x, z: start.z };
  for (let i = 0; i < 60; i += 1) {
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) break;
    const step = Math.min(0.14, dist);
    const next = resolveWorldMove(pos.x, pos.z, (dx / dist) * step, (dz / dist) * step);
    pos = { x: next.x, z: next.z };
  }
  const reached = fashionLocalPoint(pos.x, pos.z);
  assert.ok(Math.abs(reached.x) < 0.6 && reached.z < 0.9, `eshikdan kirib bo‘lmadi: local=(${reached.x.toFixed(2)}, ${reached.z.toFixed(2)})`);
  assert.equal(isInsideFashionHouse(pos.x, pos.z), true);

  // Yon devordan esa o‘tib bo‘lmaydi
  const inside = fashionWorldPoint(0, 0);
  const leftOutside = fashionWorldPoint(-4.2, 0);
  const wallDx = leftOutside.x - inside.x;
  const wallDz = leftOutside.z - inside.z;
  const blocked = resolveWorldMove(inside.x, inside.z, wallDx, wallDz);
  const blockedLocal = fashionLocalPoint(blocked.x, blocked.z);
  assert.ok(blockedLocal.x > -FASHION_HOUSE.halfW, `devordan o‘tib ketdi: local.x=${blockedLocal.x}`);
  assert.ok(Math.abs(blockedLocal.z) < 0.6);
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
