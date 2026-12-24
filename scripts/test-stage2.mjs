// Bozor Qiroli — 2-bosqich integratsiya testlari:
// 3D ko‘chadagi harakat serverda hisoblanadi, tekshiriladi va barcha o‘yinchilarga tarqatiladi.
// Ishga tushirish: npm run test:stage2

import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { createBozorServer } from '../server/index.js';
import { CONFIG } from '../config.js';
import { FOUNTAIN, spawnForSlot, isWorldPointFree } from '../world.js';

const GRACE_MS = 2000;
const TICK_MS = 25;
const WORLD = CONFIG.world;

const { server, io, manager } = createBozorServer({ graceMs: GRACE_MS, tickMs: TICK_MS });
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

function isRound3(v) {
  return typeof v === 'number' && Math.abs(v - Math.round(v * 1000) / 1000) < 1e-9;
}

function stateOf(payload, id) {
  return payload.players.find((p) => p.id === id);
}

function fakeMember(code, playerId) {
  return { data: { membership: { code, playerId } } };
}

function input(socket, x, z, seq) {
  socket.emit('game:input', { x, z, seq });
}

console.log('\nBozor Qiroli — 2-bosqich: 3D ko‘cha va harakat testlari\n');

// ============================================================
// Boshlang‘ich tayyorgarlik: 3 o‘rinli xona, 2 odam + 1 bot
// ============================================================

const a = await connect();
const created = await emit(a, 'room:create', { name: 'Ko‘cha sinovi', playerCount: 3, profile: profiles.A });
assert.equal(created.ok, true, JSON.stringify(created.error));
const code = created.room.code;
const hostId = created.playerId;
const tokenA = created.token;
assert.equal(created.room.game, null, 'boshlanmagan xonada game bo‘lmasligi kerak');

const b = await connect();
const joined = await emit(b, 'room:join', { code, profile: profiles.B });
assert.equal(joined.ok, true, JSON.stringify(joined.error));
const guestId = joined.playerId;
const tokenB = joined.token;

// Boshlanishdan oldin yuborilgan harakat e’tiborsiz qoldirilishi kerak
input(b, 0, -1, 1);
await emit(a, 'room:ready', { ready: true });
await emit(b, 'room:ready', { ready: true });

let roomRef = null;
let botId = null;
let startState = null;

await test('O‘yin boshlanganda hamma spawn nuqtalarida turadi, game:state tarqaladi', async () => {
  const firstState = waitFor(b, 'game:state', (s) => s.code === code && s.players.length === 3);
  const started = await emit(a, 'room:start');
  assert.equal(started.ok, true, JSON.stringify(started.error));
  assert.equal(started.room.started, true);
  assert.ok(started.room.game && Array.isArray(started.room.game.players));
  assert.equal(started.room.game.players.length, 3);

  startState = await waitFor(a, 'game:state', (s) => s.code === code && s.players.length === 3);
  await firstState;

  roomRef = manager.rooms.get(code);
  assert.ok(roomRef && roomRef.game);
  assert.equal(typeof roomRef.game.tickTimer, 'object');

  const ids = [...roomRef.players.keys()];
  assert.equal(ids[0], hostId);
  assert.equal(ids[1], guestId);
  botId = ids[2];
  const bot = roomRef.players.get(botId);
  assert.equal(bot.isBot, true);
  assert.ok([1, -1].includes(bot.botDir));
  assert.ok(Number.isInteger(bot.botWp));

  // Spawn joylari spawnForSlot bilan mos (slot tartibida)
  for (let i = 0; i < 3; i += 1) {
    const spawn = spawnForSlot(i);
    const s = stateOf(startState, ids[i]);
    assert.ok(s, `state da ${i}-o‘yinchi yo‘q`);
    assert.ok(Math.abs(s.x - spawn.x) < 0.2 || i === 2, `spawn x mos emas (${i})`);
    if (!roomRef.players.get(ids[i]).isBot) {
      assert.ok(Math.abs(s.x - spawn.x) < 0.05, `spawn x mos emas (${i})`);
      assert.ok(Math.abs(s.z - spawn.z) < 0.05, `spawn z mos emas (${i})`);
      assert.ok(Math.abs(s.yaw - spawn.yaw) < 0.05, `spawn yaw mos emas (${i})`);
    }
    assert.equal(typeof s.id, 'string');
    assert.equal(typeof s.moving, 'boolean');
    assert.equal(s.connected, true);
  }

  // Rounding: barcha sonlar 3 xonagacha yaxlitlangan
  assert.ok(isRound3(startState.t));
  for (const p of startState.players) {
    assert.ok(isRound3(p.x), `x yaxlitlanmagan: ${p.x}`);
    assert.ok(isRound3(p.z), `z yaxlitlanmagan: ${p.z}`);
    assert.ok(isRound3(p.yaw), `yaw yaxlitlanmagan: ${p.yaw}`);
  }

  // Boshlanishdan oldingi kirish ta’sir qilmagan: mehmon spawn da
  const spawnGuest = spawnForSlot(1);
  const guestNow = stateOf(startState, guestId);
  assert.ok(Math.abs(guestNow.x - spawnGuest.x) < 0.05);
  assert.ok(Math.abs(guestNow.z - spawnGuest.z) < 0.05);
});

await test('Odam kiritmasi tezlikni saqlaydi, to‘xtash kiritmasi va timeout harakatni to‘xtatadi', async () => {
  const samples = [];
  const onState = (s) => {
    if (s.code === code) samples.push(s);
  };
  a.on('game:state', onState);

  // 1) ~450ms davomida oldinga (-z) harakat kiritmasini yuboramiz
  let seq = 10;
  const sender = setInterval(() => {
    seq += 1;
    input(a, 0, -1, seq);
  }, 30);
  await sleep(480);
  clearInterval(sender);
  input(a, 0, 0, (seq += 1));
  await sleep(120);

  // 2) Harakatlanayotgan paytdagi tezlikni o‘lchaymiz
  const movingIdx = samples.findIndex((s) => stateOf(s, hostId)?.moving === true);
  assert.ok(movingIdx >= 0, 'harakat holati kuzatilmadi');
  let farIdx = movingIdx;
  for (let i = movingIdx + 1; i < samples.length; i += 1) {
    farIdx = i;
    if (samples[i].t - samples[movingIdx].t >= 220) break;
  }
  const s0 = stateOf(samples[movingIdx], hostId);
  const s1 = stateOf(samples[farIdx], hostId);
  const dt = (samples[farIdx].t - samples[movingIdx].t) / 1000;
  assert.ok(dt >= 0.18, `o‘lchash oralig‘i juda qisqa: ${dt}`);
  const dz = s1.z - s0.z;
  assert.ok(dz < -0.5, `oldiga harakat kutilgan edi, dz=${dz}`);
  const speed = Math.abs(dz) / dt;
  assert.ok(
    speed > WORLD.moveSpeed * 0.82 && speed < WORLD.moveSpeed * 1.18,
    `tezlik ${speed.toFixed(2)} m/s, kutilgan ~${WORLD.moveSpeed}`
  );
  assert.ok(Math.abs(s1.x - s0.x) < 0.06, `x o‘zgarmasligi kerak edi: ${s0.x} -> ${s1.x}`);
  assert.ok(Math.abs(s1.yaw - Math.PI) < 0.06, `yaw ${s1.yaw}, kutilgan π`);
  assert.ok(s1.moving === true);

  // 3) To‘xtash kiritmasidan keyin darhol to‘xtaydi
  const stopped = await waitFor(a, 'game:state', (s) => s.code === code && stateOf(s, hostId)?.moving === false, 1000);
  const stopPos = stateOf(stopped, hostId);
  await sleep(160);
  const latest = await waitFor(a, 'game:state', (s) => s.code === code);
  assert.ok(Math.abs(stateOf(latest, hostId).z - stopPos.z) < 0.01, 'to‘xtagach joy o‘zgarmasligi kerak');

  // 4) Timeout: bitta impuls yuborib, boshqa yubormasak — inputTimeoutMs dan keyin to‘xtaydi
  const guardBefore = stateOf(latest, hostId).z;
  assert.ok(guardBefore > FOUNTAIN.radius + 3, 'favvoradan yetarlicha uzoqda bo‘lishi kerak');
  input(a, 0, -1, (seq += 1));
  await sleep(WORLD.inputTimeoutMs + 140);
  const timedOut = await waitFor(a, 'game:state', (s) => {
    if (s.code !== code) return false;
    const p = stateOf(s, hostId);
    return p && p.moving === false;
  }, 1000);
  const posA = stateOf(timedOut, hostId);
  await sleep(140);
  const after = await waitFor(a, 'game:state', (s) => s.code === code);
  const posB = stateOf(after, hostId);
  assert.ok(posA.moving === false && posB.moving === false);
  assert.ok(Math.abs(posB.z - posA.z) < 0.01, 'timeoutdan keyin joy o‘zgarmasligi kerak');
  assert.ok(posA.z < guardBefore, 'impuls oldiga ozgina surgan bo‘lishi kerak');

  a.off('game:state', onState);
});

await test('Server to‘siqlar, favvora va chegaralarni hisobga oladi; kiritma normallashtiriladi', async () => {
  const host = roomRef.players.get(hostId);
  const fake = fakeMember(code, hostId);
  const radius = WORLD.playerRadius;

  const reset = (x, z) => {
    host.x = x;
    host.z = z;
    host.moving = false;
    host.inputX = 0;
    host.inputZ = 0;
    host.lastInputAt = 0;
    host.inputWindowAt = 0;
    host.inputWindowCount = 0;
  };

  // Favvora to‘sig‘i: markaz tomon urinish bloklanadi
  reset(FOUNTAIN.radius + radius + 0.06, 0);
  const seqBase = host.inputSeq + 1;
  assert.equal(manager.handleInput(fake, { x: -1, z: 0, seq: seqBase }), true);
  await sleep(TICK_MS * 3);
  assert.ok(Math.abs(host.x - (FOUNTAIN.radius + radius + 0.06)) < 1e-6, `favvora to‘smadi: x=${host.x}`);
  assert.equal(host.moving, false);
  assert.ok(Math.abs(host.yaw - Math.atan2(-1, 0)) < 1e-6);

  // Diagonal urinish: x bloklanadi, z bo‘ylab siljiydi (slide)
  reset(FOUNTAIN.radius + radius + 0.06, 0);
  manager.handleInput(fake, { x: -1, z: 1, seq: seqBase + 1 });
  await sleep(TICK_MS * 4);
  assert.ok(Math.abs(host.x - (FOUNTAIN.radius + radius + 0.06)) < 1e-6, 'x devor bo‘ylab siljib ketmasligi kerak');
  assert.ok(host.z > 0.12, `z bo‘ylab siljishi kerak edi: z=${host.z}`);
  assert.equal(host.moving, true);

  // Chegara: maxX devordan oshib ketolmaydi, z bo‘ylab harakat davom etadi
  const edgeX = WORLD.bounds.maxX - radius - 0.05;
  reset(edgeX, 12.0);
  assert.ok(isWorldPointFree(edgeX, 12.0), 'test nuqtasi to‘siqsiz bo‘lishi kerak');
  manager.handleInput(fake, { x: 1, z: 0.5, seq: seqBase + 2 });
  await sleep(TICK_MS * 4);
  assert.ok(host.x <= WORLD.bounds.maxX - radius + 1e-6, `chegaradan chiqib ketdi: x=${host.x}`);
  assert.ok(host.x >= edgeX - 1e-6);
  assert.ok(host.z > 12.08, `chegara bo‘ylab z harakati kutilgan: z=${host.z}`);

  // Katta qiymat normallashtiriladi: 100 emas, 1 tezlik bilan harakat
  reset(0, 12.0);
  assert.ok(isWorldPointFree(0, 12.0));
  const samples = [];
  const onState = (s) => {
    if (s.code === code) samples.push(s);
  };
  a.on('game:state', onState);
  manager.handleInput(fake, { x: 100, z: 0, seq: seqBase + 3 });
  await sleep(TICK_MS * 5);
  host.inputX = 0;
  host.inputZ = 0;
  await sleep(TICK_MS * 2);
  a.off('game:state', onState);
  const moving = samples.filter((s) => stateOf(s, hostId)?.moving === true);
  assert.ok(moving.length >= 2, 'normallashtirilgan harakat kuzatilmadi');
  const m0 = stateOf(moving[0], hostId);
  const m1 = stateOf(moving[moving.length - 1], hostId);
  const dt = (moving[moving.length - 1].t - moving[0].t) / 1000;
  assert.ok(dt > 0, 'vaqt oralig‘i musbat bo‘lishi kerak');
  const speed = (m1.x - m0.x) / dt;
  assert.ok(speed > WORLD.moveSpeed * 0.7 && speed <= WORLD.moveSpeed * 1.2, `normallashtirish ishlamadi: ${speed}`);
  assert.ok(m1.x - m0.x > 0.2, `juda kam siljish: ${m1.x - m0.x}`);
  assert.ok(m1.x - m0.x < 1.2, 'bitta impulsda 100x siljish bo‘lmasligi kerak');

  // Noto‘g‘ri sonlar 0 ga aylanadi (harakat to‘xtaydi)
  reset(0, 12.0);
  assert.equal(manager.handleInput(fake, { x: 'salom', z: NaN, seq: seqBase + 4 }), true);
  await sleep(TICK_MS * 2);
  assert.equal(host.moving, false);
  assert.equal(host.x, 0);
  assert.equal(host.z, 12.0);

  // Haqiqiy socket orqali buzuq paketlar serverni yiqitmaydi
  a.emit('game:input', null);
  a.emit('game:input', 'matn');
  a.emit('game:input', [1, 2, 3]);
  await sleep(TICK_MS * 2);
  const health = await (await fetch(`${URL}/api/health`)).json();
  assert.equal(health.ok, true);
});

await test('Flood himoyasi: bir soniyada ruxsat etilgan kiritmalar soni cheklanadi', async () => {
  const guest = roomRef.players.get(guestId);
  const fake = fakeMember(code, guestId);
  guest.x = 0;
  guest.z = 14.0;
  guest.inputX = 0;
  guest.inputZ = 0;
  guest.lastInputAt = 0;
  guest.inputWindowAt = 0;
  guest.inputWindowCount = 0;

  let accepted = 0;
  for (let i = 0; i < WORLD.maxInputsPerSecond + 25; i += 1) {
    if (manager.handleInput(fake, { x: 0.2, z: 0.2, seq: i + 1 })) accepted += 1;
  }
  assert.equal(accepted, WORLD.maxInputsPerSecond, `qabul qilingan: ${accepted}`);
  assert.equal(manager.handleInput(fake, { x: 0.2, z: 0.2, seq: 999 }), false);
  assert.equal(guest.inputWindowCount, WORLD.maxInputsPerSecond);

  // Botni boshqarib bo‘lmaydi (a’zolik yo‘q / bot egasi emas)
  assert.equal(manager.handleInput(fakeMember(code, botId), { x: 1, z: 0 }), false);
  assert.equal(manager.handleInput({ data: { membership: null } }, { x: 1, z: 0 }), false);

  // Tozalash: keyingi testlar uchun mehmonni to‘xtatamiz
  guest.inputX = 0;
  guest.inputZ = 0;
  guest.lastInputAt = 0;
  guest.inputWindowAt = 0;
  guest.inputWindowCount = 0;
});

await test('Botlar favvora atrofida mustaqil harakatlanadi va to‘siqlarga urilmaydi', async () => {
  const bot = roomRef.players.get(botId);
  const samples = [];
  const onState = (s) => {
    if (s.code === code) samples.push(s);
  };
  b.on('game:state', onState);
  await sleep(600);
  b.off('game:state', onState);

  assert.ok(samples.length >= 5, `kam namuna: ${samples.length}`);
  const first = stateOf(samples[0], botId);
  const last = stateOf(samples[samples.length - 1], botId);
  const moved = Math.hypot(last.x - first.x, last.z - first.z);
  const elapsed = (samples[samples.length - 1].t - samples[0].t) / 1000;
  assert.ok(moved > 0.35, `bot deyarli qimirlamadi: ${moved.toFixed(3)}m`);
  const speed = moved / Math.max(elapsed, 0.001);
  assert.ok(speed > WORLD.botSpeed * 0.5 && speed <= WORLD.botSpeed * 1.35, `bot tezligi: ${speed.toFixed(2)} m/s`);
  assert.ok(samples.some((s) => stateOf(s, botId)?.moving === true), 'bot harakatlanayotgan bo‘lishi kerak');

  for (const s of samples) {
    const p = stateOf(s, botId);
    assert.equal(isWorldPointFree(p.x, p.z, WORLD.playerRadius - 0.03), true, `bot to‘siqqa kirib ketdi: ${p.x},${p.z}`);
  }
  // Yaqin atrofdagi yo‘naltirish nuqtasi tomon yurishi kerak
  const waypoint = WORLD.botWaypoints[bot.botWp];
  assert.ok(waypoint, 'bot waypoint mavjud bo‘lishi kerak');
  const beforeD = Math.hypot(waypoint.x - bot.x, waypoint.z - bot.z);
  await sleep(140);
  const afterD = Math.hypot(waypoint.x - bot.x, waypoint.z - bot.z);
  assert.ok(afterD < beforeD + 0.15, 'bot nishonga tomon yaqinlashishi kerak');
});

let savedPos = null;
let a2 = null;

await test('Aloqa uzilsa o‘yinchi joyida saqlanadi, token bilan qaytganda o‘sha joydan davom etadi', async () => {
  const host = roomRef.players.get(hostId);
  const fake = fakeMember(code, hostId);
  // Toza joyga qo‘yib, biroz yurgizamiz
  host.x = 0;
  host.z = 14.0;
  host.inputX = 0;
  host.inputZ = 0;
  host.lastInputAt = 0;
  host.inputWindowAt = 0;
  host.inputWindowCount = 0;
  manager.handleInput(fake, { x: -0.5, z: 0.8, seq: host.inputSeq + 1 });
  await sleep(180);
  host.inputX = 0;
  host.inputZ = 0;
  await sleep(60);
  savedPos = { x: host.x, z: host.z };
  assert.ok(savedPos.x < -0.15 && savedPos.z > 14.1, `harakat kutilgan: ${JSON.stringify(savedPos)}`);

  const offlineState = waitFor(b, 'game:state', (s) => s.code === code && stateOf(s, hostId)?.connected === false, 1500);
  a.disconnect();
  const off = await offlineState;
  const offPlayer = stateOf(off, hostId);
  assert.ok(Math.abs(offPlayer.x - savedPos.x) < 0.002);
  assert.ok(Math.abs(offPlayer.z - savedPos.z) < 0.002);

  // Aloqa uzilganda harakat to‘xtaydi (oxirgi kirish eskirgan bo‘lsa ham)
  await sleep(WORLD.inputTimeoutMs + 80);
  const stillOffline = await waitFor(b, 'game:state', (s) => s.code === code && s.players.length === 3);
  const hostRec = roomRef.players.get(hostId);
  assert.equal(hostRec.connected, false);
  assert.ok(Math.abs(hostRec.x - savedPos.x) < 0.03);
  assert.ok(Math.abs(hostRec.z - savedPos.z) < 0.03);
  assert.equal(hostRec.moving, false);
  assert.ok(stillOffline.players.some((p) => p.id === hostId));

  a2 = await connect();
  const rejoined = await emit(a2, 'room:rejoin', { code, token: tokenA });
  assert.equal(rejoined.ok, true, JSON.stringify(rejoined.error));
  assert.equal(rejoined.playerId, hostId);
  assert.equal(rejoined.room.code, code);
  assert.ok(rejoined.room.game && Array.isArray(rejoined.room.game.players));
  const rp = stateOf(rejoined.room.game, hostId);
  assert.ok(Math.abs(rp.x - savedPos.x) < 0.01, `qaytganda x: ${rp.x} vs ${savedPos.x}`);
  assert.ok(Math.abs(rp.z - savedPos.z) < 0.01, `qaytganda z: ${rp.z} vs ${savedPos.z}`);
  assert.equal(rp.connected, true);
  assert.equal(roomRef.players.get(hostId).connected, true);
  assert.equal(roomRef.game.startedAt, rejoined.room.game.startedAt);

  // Qaytgandan keyin game:state yana keladi
  const resumed = await waitFor(a2, 'game:state', (s) => s.code === code && stateOf(s, hostId)?.connected === true, 1500);
  assert.ok(resumed);

  // Chiqqan eski socket endi hech narsa yubora olmaydi
  expectNoCrashOnEmit(b, 'game:input', { x: 1, z: 1, seq: 1 });
  await sleep(TICK_MS * 2);
  const health = await (await fetch(`${URL}/api/health`)).json();
  assert.equal(health.ok, true);
});

function expectNoCrashOnEmit(socket, event, payload) {
  socket.emit(event, payload);
}

await test('Xona yopilganda o‘yin sikli to‘xtaydi va resurslar bo‘shaladi', async () => {
  const captured = roomRef;
  const ticksBeforeClose = captured.game.ticks;
  assert.ok(ticksBeforeClose > 0);

  const closedForB = waitFor(b, 'room:closed', (p) => p.code === code, 2000);
  const closedForA = waitFor(a2, 'room:closed', (p) => p.code === code, 2000);
  const res = await emit(a2, 'room:close');
  assert.equal(res.ok, true, JSON.stringify(res.error));
  await closedForB;
  await closedForA;

  assert.equal(captured.game.tickTimer, null);
  assert.equal(manager.rooms.has(code), false);
  const ticksAtClose = captured.game.ticks;
  await sleep(160);
  assert.equal(captured.game.ticks, ticksAtClose, 'xona yopilgach tick davom etmasligi kerak');

  const list = await new Promise((resolve) => {
    const probe = ioClient(URL, { transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.add(probe);
    probe.once('rooms:list', (l) => resolve(l));
  });
  assert.ok(!list.some((r) => r.code === code));
});

// ============================================================
// Tozalash
// ============================================================

for (const s of sockets) {
  try {
    if (s.connected) s.disconnect();
  } catch {
    // e’tibsiz
  }
}
await new Promise((resolve) => io.close(resolve));
await new Promise((resolve) => server.close(resolve));

console.log(`\nNatija: ${passed} ta test o‘tdi, ${failures.length} ta xato.`);
if (failures.length) {
  for (const f of failures) console.error(`\n[${f.name}]\n`, f.error);
  process.exitCode = 1;
}
