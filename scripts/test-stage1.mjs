import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { createBozorServer } from '../server/index.js';
import { CONFIG } from '../config.js';

const GRACE_MS = 180;
const { server, io, manager } = createBozorServer({ graceMs: GRACE_MS });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const URL = `http://127.0.0.1:${port}`;

const profiles = {
  A: { firstName: 'Aziz', lastName: 'Karimov', avatar: 'preset:0' },
  B: { firstName: 'Malika', lastName: 'Yusupova', avatar: 'preset:3' },
  C: { firstName: 'Jasur', lastName: 'Toshmatov', avatar: 'preset:5' },
};
const SECRET = 'olma123';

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
  assert.equal(response.ok, false, `expected error ${code}, got ok`);
  assert.equal(response.error.code, code);
  assert.equal(typeof response.error.message, 'string');
  assert.ok(response.error.message.length > 0);
  assert.match(response.error.message, /[o‘g‘]/i);
}

function assertNoSecrets(value, secret = SECRET) {
  const json = JSON.stringify(value);
  assert.ok(!json.includes(secret), 'secret leaked into payload');
  assert.ok(!/"password(Hash|Salt)?"\s*:/.test(json), 'password field leaked into payload');
}

function roomFor(socket, code, extra = () => true) {
  return waitFor(socket, 'room:state', (room) => room.code === code && extra(room));
}

async function refreshRoom(socket, code, token, profile) {
  const res = await emit(socket, 'room:rejoin', { code, token, profile });
  assert.equal(res.ok, true, JSON.stringify(res.error));
  return res;
}

console.log('\nBozor Qiroli — 1-bosqich server integratsiya testlari\n');

function getList(socket, predicate = () => true) {
  const promise = waitFor(socket, 'rooms:list', predicate);
  socket.emit('rooms:list:request');
  return promise;
}

const a = await connect();
const initialList = await getList(a, (list) => Array.isArray(list));
assert.deepEqual(initialList, []);

const health = await (await fetch(`${URL}/api/health`)).json();
assert.equal(health.ok, true);
assert.equal(health.rooms, 0);

await test('Profil, xona nomi, parol va o‘yinchi soni serverda tekshiriladi', async () => {
  const base = { name: 'Shirin bozor', playerCount: 2, profile: profiles.A };
  expectError(await emit(a, 'room:create', { ...base, name: 'ab' }), 'BAD_ROOM_NAME');
  expectError(await emit(a, 'room:create', { ...base, name: '   ' }), 'BAD_ROOM_NAME');
  expectError(await emit(a, 'room:create', { ...base, playerCount: 5 }), 'BAD_PLAYER_COUNT');
  expectError(await emit(a, 'room:create', { ...base, password: '123' }), 'BAD_PASSWORD');
  expectError(
    await emit(a, 'room:create', { ...base, profile: { ...profiles.A, firstName: 'A' } }),
    'BAD_FIRST_NAME'
  );
  expectError(
    await emit(a, 'room:create', { ...base, profile: { ...profiles.A, avatar: 'javascript:alert(1)' } }),
    'BAD_AVATAR'
  );
  expectError(
    await emit(a, 'room:create', { ...base, profile: { ...profiles.A, avatar: 'data:image/svg+xml;base64,PHN2Zz4=' } }),
    'BAD_AVATAR'
  );
  assert.equal(manager.rooms.size, 0);
});

let mainRoom;
let tokenA;
let tokenB;
let mainRoomBId;

await test('Parolli xona ochiladi, parol hech qayerda mijozga yuborilmaydi', async () => {
  const created = await emit(a, 'room:create', {
    name: 'Shirin bozor',
    password: SECRET,
    playerCount: 2,
    profile: profiles.A,
  });
  assert.equal(created.ok, true, JSON.stringify(created.error));
  mainRoom = created.room;
  tokenA = created.token;
  assert.match(mainRoom.code, /^[A-Z]{4}$/);
  assert.equal(mainRoom.hasPassword, true);
  assert.equal(mainRoom.password, undefined);
  assert.equal(mainRoom.players.length, 1);
  assert.equal(mainRoom.players[0].isHost, true);
  assert.equal(mainRoom.players[0].ready, false);
  assertNoSecrets(created, SECRET);

  const b = await connect();
  const list = await getList(b, (l) => l.some((r) => r.code === mainRoom.code));
  const entry = list.find((r) => r.code === mainRoom.code);
  assert.equal(entry.name, 'Shirin bozor');
  assert.equal(entry.playerCount, 1);
  assert.equal(entry.maxPlayers, 2);
  assert.equal(entry.hasPassword, true);
  assert.equal(entry.hostName, 'Aziz Karimov');
  assert.equal(entry.started, false);
  assertNoSecrets(list, SECRET);
  globalThis.b = b;
});

await test('Parolsiz, noto‘g‘ri va to‘g‘ri parol bilan kirish; to‘la xona rad etadi', async () => {
  const b = globalThis.b;
  expectError(await emit(b, 'room:join', { code: mainRoom.code, profile: profiles.B }), 'PASSWORD_REQUIRED');
  expectError(
    await emit(b, 'room:join', { code: mainRoom.code, password: 'notogri', profile: profiles.B }),
    'WRONG_PASSWORD'
  );

  const seenByA = roomFor(a, mainRoom.code, (r) => r.players.length === 2);
  const joined = await emit(b, 'room:join', { code: mainRoom.code, password: SECRET, profile: profiles.B });
  assert.equal(joined.ok, true, JSON.stringify(joined.error));
  tokenB = joined.token;
  mainRoomBId = joined.playerId;
  assertNoSecrets(joined, SECRET);
  const stateA = await seenByA;
  assertNoSecrets(stateA, SECRET);
  assert.equal(stateA.players.length, 2);
  assert.equal(stateA.players.find((p) => p.id === joined.playerId).firstName, 'Malika');

  const c = await connect();
  expectError(
    await emit(c, 'room:join', { code: mainRoom.code, password: SECRET, profile: profiles.C }),
    'ROOM_FULL'
  );
  // Xona egasi ham ortig‘icha odam qo‘sha olmaydi
  expectError(await emit(b, 'room:create', { name: 'Boshqa xona', playerCount: 2, profile: profiles.B }), 'ALREADY_IN_ROOM');
  globalThis.c = c;
});

await test('Chat: xabar yetadi, bo‘sh va juda uzun xabar rad etiladi', async () => {
  const b = globalThis.b;
  const receivedByA = waitFor(
    a,
    'room:chat:message',
    (p) => p.code === mainRoom.code && p.message.type === 'chat' && p.message.text === 'Salom, Aziz!'
  );
  const chatAck = await emit(b, 'room:chat', { text: 'Salom, Aziz!' });
  assert.equal(chatAck.ok, true, JSON.stringify(chatAck.error));
  const payload = await receivedByA;
  assert.equal(payload.message.playerId, mainRoomBId);
  assert.equal(payload.message.firstName, 'Malika');
  assert.equal(payload.message.lastName, 'Yusupova');
  assert.ok(payload.message.avatar);

  expectError(await emit(b, 'room:chat', { text: '   ' }), 'CHAT_EMPTY');
  expectError(await emit(b, 'room:chat', { text: 'x'.repeat(CONFIG.room.chatMaxLength + 1) }), 'CHAT_TOO_LONG');
  expectError(await emit(b, 'room:chat', { text: 'y'.repeat(1) }), 'CHAT_SLOW');
  await sleep(CONFIG.room.chatMinIntervalMs + 20);
  const second = await emit(b, 'room:chat', { text: '<b>qalin</b>' });
  assert.equal(second.ok, true);
  assert.equal(second.message.text, '<b>qalin</b>');
});

await test('Tayyorlik, faqat egasi boshlashi va boshlangan xonaga kirishni rad etish', async () => {
  const b = globalThis.b;
  const c = globalThis.c;
  expectError(await emit(b, 'room:start'), 'HOST_ONLY');
  expectError(
    await emit(b, 'room:kick', { playerId: mainRoom.players[0].id }),
    'HOST_ONLY'
  );
  expectError(await emit(a, 'room:start'), 'NOT_ALL_READY');

  const readyA = roomFor(a, mainRoom.code, (r) => r.players.find((p) => p.id === r.hostId)?.ready === true);
  await emit(a, 'room:ready', { ready: true });
  await readyA;
  const readyB = roomFor(b, mainRoom.code, (r) => r.players.find((p) => p.id !== r.hostId)?.ready === true);
  await emit(b, 'room:ready', { ready: true });
  await readyB;

  const startedByB = roomFor(b, mainRoom.code, (r) => r.started === true);
  const startRes = await emit(a, 'room:start');
  assert.equal(startRes.ok, true, JSON.stringify(startRes.error));
  assert.equal(startRes.room.started, true);
  assert.equal(startRes.room.players.length, 2);
  await startedByB;

  expectError(
    await emit(c, 'room:join', { code: mainRoom.code, password: SECRET, profile: profiles.C }),
    'ROOM_STARTED'
  );
  expectError(await emit(b, 'room:ready', { ready: false }), 'GAME_STARTED');
  expectError(await emit(a, 'room:kick', { playerId: startRes.room.players[1].id }), 'GAME_STARTED');
  expectError(await emit(b, 'room:addBot'), 'HOST_ONLY');

  const listC = getList(c, (l) => l.some((r) => r.code === mainRoom.code && r.started === true));
  await listC;
});

await test('Egasi xonani yopadi, barcha chiqariladi va xona ro‘yxatdan o‘chadi', async () => {
  const b = globalThis.b;
  const c = globalThis.c;
  const closedForB = waitFor(b, 'room:closed', (p) => p.code === mainRoom.code);
  const emptyForC = waitFor(c, 'rooms:list', (l) => l.length === 0);
  const res = await emit(a, 'room:close');
  assert.equal(res.ok, true);
  await closedForB;
  await emptyForC;
  expectError(await emit(b, 'room:rejoin', { code: mainRoom.code, token: tokenB }), 'ROOM_NOT_FOUND');
  // Eski token bilan boshqa xonaga kirib bo‘lmaydi; chiqarilgan socket yangi xona ocha oladi
  const again = await emit(b, 'room:create', { name: 'Yangi xona', playerCount: 3, profile: profiles.B });
  assert.equal(again.ok, true, JSON.stringify(again.error));
  await emit(b, 'room:leave');
});

let roomBots;
await test('Botlar bo‘sh joyga qo‘shiladi va egasi tomonidan chiqariladi', async () => {
  const c = globalThis.c;
  const created = await emit(c, 'room:create', { name: 'Botlar sinovi', playerCount: 3, profile: profiles.C });
  assert.equal(created.ok, true, JSON.stringify(created.error));
  roomBots = created.room;
  assert.equal(roomBots.hasPassword, false);
  assert.equal(roomBots.players.length, 1);
  const tokenC = created.token;
  roomBots.tokenC = tokenC;

  const b = globalThis.b;
  const joinedB = await emit(b, 'room:join', { code: roomBots.code.toLowerCase(), profile: profiles.B });
  assert.equal(joinedB.ok, true, JSON.stringify(joinedB.error));
  roomBots.tokenB = joinedB.token;
  roomBots.idB = joinedB.playerId;
  const joinedA = await emit(a, 'room:join', { code: roomBots.code, profile: profiles.A });
  assert.equal(joinedA.ok, true, JSON.stringify(joinedA.error));

  expectError(await emit(c, 'room:addBot'), 'ROOM_FULL');

  const leftA = roomFor(c, roomBots.code, (r) => r.players.length === 2 && r.players.every((p) => !p.isBot));
  await emit(a, 'room:leave');
  await leftA;

  const botState = roomFor(c, roomBots.code, (r) => r.players.length === 3 && r.players.some((p) => p.isBot));
  const addRes = await emit(c, 'room:addBot');
  assert.equal(addRes.ok, true, JSON.stringify(addRes.error));
  const withBot = await botState;
  const bot = withBot.players.find((p) => p.isBot);
  assert.ok(bot);
  assert.equal(bot.ready, true);
  assert.equal(bot.connected, true);
  assert.equal(bot.firstName, 'Aziz');
  assert.equal(bot.lastName, 'Bot');
  assert.match(bot.avatar, /^preset:\d+$/);

  expectError(await emit(b, 'room:addBot'), 'HOST_ONLY');
  expectError(await emit(b, 'room:kick', { playerId: 'yoq-bunday-odam' }), 'HOST_ONLY');
  expectError(await emit(c, 'room:kick', { playerId: 'yoq-bunday-odam' }), 'PLAYER_NOT_FOUND');
  expectError(await emit(c, 'room:kick', { playerId: created.playerId }), 'CANNOT_KICK_SELF');

  const kickedBotState = roomFor(c, roomBots.code, (r) => r.players.length === 2 && r.players.every((p) => !p.isBot));
  await emit(c, 'room:kick', { playerId: bot.id });
  await kickedBotState;
  // A qayta kiradi, keyin egasi uni chiqaradi
  const joinedA2 = await emit(a, 'room:join', { code: roomBots.code, profile: profiles.A });
  assert.equal(joinedA2.ok, true, JSON.stringify(joinedA2.error));
  const kickedA = waitFor(a, 'room:kicked', (p) => p.code === roomBots.code);
  const stateAfterKick = roomFor(c, roomBots.code, (r) => r.players.length === 2);
  await emit(c, 'room:kick', { playerId: joinedA2.playerId });
  const kickedPayload = await kickedA;
  assert.equal(typeof kickedPayload.message, 'string');
  await stateAfterKick;
  expectError(await emit(a, 'room:chat', { text: 'hali ham bormi?' }), 'NOT_IN_ROOM');
});

await test('Aloqa uzilsa 60 soniyalik joy saqlanadi va token bilan qaytiladi (testda qisqa muddat)', async () => {
  const c = globalThis.c;
  const code = roomBots.code;
  const codeB = roomBots.tokenB;
  const b = globalThis.b;

  const offlineState = roomFor(c, code, (r) => r.players.find((p) => p.id === roomBots.idB)?.connected === false);
  b.disconnect();
  const off = await offlineState;
  const offlinePlayer = off.players.find((p) => p.id === roomBots.idB);
  assert.equal(typeof offlinePlayer.offlineUntil, 'number');
  assert.ok(!('token' in offlinePlayer));
  expectError(await emit(c, 'room:start'), 'NOT_ALL_CONNECTED');

  const b2 = await connect();
  const rejoined = await refreshRoom(b2, code, codeB);
  assert.equal(rejoined.playerId, roomBots.idB);
  assert.equal(rejoined.room.players.find((p) => p.id === roomBots.idB).connected, true);

  b2.disconnect();
  await sleep(GRACE_MS + 120);
  const b3 = await connect();
  expectError(await emit(b3, 'room:rejoin', { code, token: codeB }), 'REJOIN_FAILED');
  // Bo‘shagan joyga yangi o‘yinchi sifatida kirish mumkin
  const afterExpire = roomFor(c, code, (r) => r.players.length === 2 && r.players.every((p) => p.connected));
  const joinedAgain = await emit(b3, 'room:join', { code, profile: profiles.B });
  assert.equal(joinedAgain.ok, true, JSON.stringify(joinedAgain.error));
  await afterExpire;
  globalThis.b = b3;
  roomBots.idB = joinedAgain.playerId;
  roomBots.tokenB = joinedAgain.token;
});

await test('Xona egasi chiqsa boshqaruv boshqa odamga o‘tadi; odam qolmasa xona o‘chadi', async () => {
  const c = globalThis.c;
  const b = globalThis.b;
  const code = roomBots.code;
  const hostChanged = roomFor(b, code, (r) => r.hostId !== roomBots.players[0]?.id && r.players.length === 1 && r.players[0].id === roomBots.idB);
  await emit(c, 'room:leave');
  const next = await hostChanged;
  assert.equal(next.players[0].isHost, true);
  assert.equal(next.hostId, roomBots.idB);

  const cList = waitFor(c, 'rooms:list', (l) => !l.some((r) => r.code === code));
  const bList = waitFor(b, 'rooms:list', (l) => !l.some((r) => r.code === code));
  await emit(b, 'room:leave');
  await cList;
  await bList;
  assert.equal(manager.rooms.has(code), false);
});

await test('Yollanma bot bilan to‘ldirish va boshlash; yolg‘iz odam qolsa ham 2+ ishtirokchi bo‘ladi', async () => {
  const c = globalThis.c;
  const created = await emit(c, 'room:create', { name: 'Yakka kurash', playerCount: 3, profile: profiles.C });
  assert.equal(created.ok, true);
  const code = created.room.code;
  await emit(c, 'room:ready', { ready: true });
  const started = roomFor(c, code, (r) => r.started === true);
  const res = await emit(c, 'room:start');
  assert.equal(res.ok, true, JSON.stringify(res.error));
  const state = await started;
  assert.equal(state.players.length, 3);
  assert.equal(state.players.filter((p) => p.isBot).length, 2);
  assert.ok(state.players.filter((p) => p.isBot).every((p) => p.ready && p.connected));
  await emit(c, 'room:close');
});

await test('Host aloqasi uzilib muddat o‘tsa, xona butunlay o‘chadi', async () => {
  const c = globalThis.c;
  const created = await emit(c, 'room:create', { name: 'Yo‘qolgan xona', playerCount: 2, profile: profiles.C });
  assert.equal(created.ok, true);
  const code = created.room.code;
  // Eski host socketini uzamiz; boshqa ulanish orqali ro‘yxatni kuzatamiz
  c.disconnect();
  await sleep(GRACE_MS + 150);
  const watcher = await connect();
  const list = await getList(watcher, (l) => !l.some((r) => r.code === code));
  assert.ok(Array.isArray(list));
  assert.equal(manager.rooms.has(code), false);
  watcher.disconnect();
});

await test('Bir xil token bilan boshqa oynadan qaytilsa, eski oyna faolsizlanadi', async () => {
  const d = await connect();
  const created = await emit(d, 'room:create', { name: 'Ikki oyna', playerCount: 2, profile: profiles.A });
  assert.equal(created.ok, true);
  const token = created.token;
  const code = created.room.code;
  const replaced = waitFor(d, 'session:replaced', (p) => p.code === code);
  const d2 = await connect();
  const rejoined = await emit(d2, 'room:rejoin', { code, token });
  assert.equal(rejoined.ok, true);
  await replaced;
  expectError(await emit(d, 'room:chat', { text: 'eski oyna' }), 'NOT_IN_ROOM');
  const okChat = await emit(d2, 'room:chat', { text: 'yangi oyna' });
  assert.equal(okChat.ok, true);
  d.disconnect();
  await emit(d2, 'room:close');
  d2.disconnect();
});

// Tozalash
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
