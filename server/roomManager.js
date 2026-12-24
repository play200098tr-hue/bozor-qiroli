import crypto from 'node:crypto';
import { CONFIG } from '../config.js';
import { spawnForSlot, resolveWorldMove } from '../world.js';

const NAME_RE = /^[\p{L}][\p{L}'’‘ʻʼ -]*$/u;
const CODE_RE = /^[A-Z]{4}$/;
const PRESET_RE = new RegExp(`^preset:(\\d+)$`);
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const CONTROL_RE = /[\u0000-\u001f\u007f]/g;

export class AppError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}

export function channelFor(code) {
  return `xona:${code}`;
}

export function fullName(player) {
  return `${player.firstName} ${player.lastName}`.trim();
}

function charLength(value) {
  return [...value].length;
}

export function validateProfile(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new AppError('BAD_PROFILE', 'Profil ma’lumotlari noto‘g‘ri. Sahifani yangilab, qayta urinib ko‘ring.');
  }

  const firstName = String(raw.firstName ?? '').trim().replace(/\s+/g, ' ');
  const lastName = String(raw.lastName ?? '').trim().replace(/\s+/g, ' ');

  if (charLength(firstName) < CONFIG.profile.firstNameMin) {
    throw new AppError('BAD_FIRST_NAME', 'Ism kamida 2 ta harfdan iborat bo‘lishi kerak.');
  }
  if (charLength(firstName) > CONFIG.profile.firstNameMax) {
    throw new AppError('BAD_FIRST_NAME', `Ism ${CONFIG.profile.firstNameMax} ta belgidan oshmasligi kerak.`);
  }
  if (!NAME_RE.test(firstName)) {
    throw new AppError('BAD_FIRST_NAME', 'Ismda faqat harflar, bo‘sh joy, apostrof yoki chiziqcha bo‘lishi mumkin.');
  }

  if (charLength(lastName) < CONFIG.profile.lastNameMin) {
    throw new AppError('BAD_LAST_NAME', 'Familiya kamida 2 ta harfdan iborat bo‘lishi kerak.');
  }
  if (charLength(lastName) > CONFIG.profile.lastNameMax) {
    throw new AppError('BAD_LAST_NAME', `Familiya ${CONFIG.profile.lastNameMax} ta belgidan oshmasligi kerak.`);
  }
  if (!NAME_RE.test(lastName)) {
    throw new AppError('BAD_LAST_NAME', 'Familiyada faqat harflar, bo‘sh joy, apostrof yoki chiziqcha bo‘lishi mumkin.');
  }

  const avatar = raw.avatar;
  if (typeof avatar !== 'string' || !avatar) {
    throw new AppError('BAD_AVATAR', 'Profil rasmini tanlang.');
  }
  const presetMatch = avatar.match(PRESET_RE);
  if (presetMatch) {
    if (Number(presetMatch[1]) >= CONFIG.profile.presetCount) {
      throw new AppError('BAD_AVATAR', 'Profil rasmi noto‘g‘ri. Boshqa rasm tanlang.');
    }
  } else if (PHOTO_RE.test(avatar)) {
    if (avatar.length > CONFIG.profile.photoMaxDataUrl) {
      throw new AppError('BAD_AVATAR', 'Profil rasmi juda katta. Rasmni qaytadan tanlang.');
    }
  } else {
    throw new AppError('BAD_AVATAR', 'Profil rasmi noto‘g‘ri. Boshqa rasm tanlang.');
  }

  return { firstName, lastName, avatar };
}

function validateRoomName(raw) {
  const name = String(raw ?? '').replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!name) throw new AppError('BAD_ROOM_NAME', 'Xona nomini kiriting.');
  const len = charLength(name);
  if (len < CONFIG.room.nameMin) {
    throw new AppError('BAD_ROOM_NAME', `Xona nomi kamida ${CONFIG.room.nameMin} ta belgidan iborat bo‘lsin.`);
  }
  if (len > CONFIG.room.nameMax) {
    throw new AppError('BAD_ROOM_NAME', `Xona nomi ${CONFIG.room.nameMax} ta belgidan oshmasin.`);
  }
  return name;
}

function normalizeNewPassword(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') throw new AppError('BAD_PASSWORD', 'Parol noto‘g‘ri kiritildi.');
  const password = raw.trim();
  if (!password) return null;
  const len = charLength(password);
  if (len < CONFIG.room.passwordMin || len > CONFIG.room.passwordMax) {
    throw new AppError(
      'BAD_PASSWORD',
      `Parol ${CONFIG.room.passwordMin}–${CONFIG.room.passwordMax} ta belgidan iborat bo‘lishi kerak.`
    );
  }
  return password;
}

function hashPassword(password, saltHex) {
  const salt = Buffer.from(saltHex, 'hex');
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function verifyPassword(password, saltHex, expectedHash) {
  try {
    const actual = Buffer.from(hashPassword(password, saltHex), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function tokensEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function publicChatMessage(msg) {
  return { ...msg };
}

function normalizeCode(raw) {
  const code = String(raw ?? '').trim().toUpperCase();
  if (!CODE_RE.test(code)) {
    throw new AppError('BAD_ROOM_CODE', 'Xona kodi 4 ta harfdan iborat bo‘lishi kerak.');
  }
  return code;
}

class Room {
  constructor({ code, name, maxPlayers, password, now }) {
    this.code = code;
    this.name = name;
    this.maxPlayers = maxPlayers;
    this.passwordSalt = password
      ? crypto.randomBytes(16).toString('hex')
      : null;
    this.passwordHash = password
      ? hashPassword(password, this.passwordSalt)
      : null;
    this.players = new Map();
    this.chat = [];
    this.hostId = null;
    this.started = false;
    this.createdAt = now;
    this.startedAt = null;
    this.botsAdded = 0;
    this.game = null;
  }
}

export class RoomManager {
  constructor(io, { graceMs = CONFIG.room.reconnectGraceMs, tickMs = CONFIG.world.serverTickMs } = {}) {
    this.io = io;
    this.graceMs = graceMs;
    this.tickMs = Math.max(10, Number.isFinite(Number(tickMs)) ? Number(tickMs) : CONFIG.world.serverTickMs);
    this.rooms = new Map();
  }

  // ---------- Public (sanitized) views ----------

  listRooms() {
    return [...this.rooms.values()]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, CONFIG.room.roomsListLimit)
      .map((room) => {
        const host = room.players.get(room.hostId);
        return {
          code: room.code,
          name: room.name,
          playerCount: room.players.size,
          maxPlayers: room.maxPlayers,
          hasPassword: Boolean(room.passwordHash),
          started: room.started,
          createdAt: room.createdAt,
          hostName: host ? fullName(host) : '',
        };
      });
  }

  publicRoom(room) {
    return {
      code: room.code,
      name: room.name,
      maxPlayers: room.maxPlayers,
      playerCount: room.players.size,
      hasPassword: Boolean(room.passwordHash),
      started: room.started,
      hostId: room.hostId,
      createdAt: room.createdAt,
      startedAt: room.startedAt,
      serverNow: Date.now(),
      players: [...room.players.values()].map((p) => ({
        id: p.id,
        firstName: p.firstName,
        lastName: p.lastName,
        avatar: p.avatar,
        isBot: p.isBot,
        isHost: p.id === room.hostId,
        ready: p.ready,
        connected: p.connected,
        offlineUntil: p.connected ? null : p.offlineUntil,
      })),
      chat: room.chat.map(publicChatMessage),
      game: room.game ? this._publicGameState(room) : null,
    };
  }

  // ---------- 2-bosqich: ko‘cha holati ----------

  _round3(value) {
    return Math.round((Number(value) || 0) * 1000) / 1000;
  }

  _gamePlayers(room) {
    return [...room.players.values()].map((p) => ({
      id: p.id,
      x: this._round3(p.x ?? 0),
      z: this._round3(p.z ?? 0),
      yaw: this._round3(p.yaw ?? Math.PI),
      moving: Boolean(p.moving),
      connected: p.connected !== false,
    }));
  }

  _publicGameState(room) {
    return {
      startedAt: room.startedAt,
      serverNow: Date.now(),
      players: this._gamePlayers(room),
    };
  }

  _emitGameState(room, now = Date.now()) {
    if (!room.game) return;
    this.io.to(channelFor(room.code)).emit('game:state', {
      code: room.code,
      t: now,
      players: this._gamePlayers(room),
    });
  }

  _stopGameLoop(room) {
    if (room.game?.tickTimer) {
      clearInterval(room.game.tickTimer);
      room.game.tickTimer = null;
    }
  }

  stopGameLoop(room) {
    this._stopGameLoop(room);
  }

  _initGame(room) {
    this._stopGameLoop(room);
    room.game = {
      startedAt: room.startedAt || Date.now(),
      tickTimer: null,
      lastTickAt: Date.now(),
      ticks: 0,
    };

    let slot = 0;
    for (const p of room.players.values()) {
      const spawn = spawnForSlot(slot);
      slot += 1;
      p.x = spawn.x;
      p.z = spawn.z;
      p.yaw = spawn.yaw;
      p.moving = false;
      p.inputX = 0;
      p.inputZ = 0;
      p.lastInputAt = 0;
      p.inputSeq = 0;
      p.inputWindowAt = 0;
      p.inputWindowCount = 0;

      if (p.isBot) {
        const waypoints = CONFIG.world.botWaypoints;
        let nearest = 0;
        let best = Infinity;
        for (let i = 0; i < waypoints.length; i += 1) {
          const d = Math.hypot(waypoints[i].x - p.x, waypoints[i].z - p.z);
          if (d < best) {
            best = d;
            nearest = i;
          }
        }
        p.botWp = nearest;
        p.botDir = slot % 2 === 0 ? 1 : -1;
      }
    }

    const timer = setInterval(() => this._tickRoom(room.code), this.tickMs);
    timer.unref?.();
    room.game.tickTimer = timer;
  }

  _tickBot(bot, dt) {
    const waypoints = CONFIG.world.botWaypoints;
    if (!Number.isInteger(bot.botWp) || bot.botWp < 0 || bot.botWp >= waypoints.length) bot.botWp = 0;
    if (bot.botDir !== 1 && bot.botDir !== -1) bot.botDir = 1;

    let target = waypoints[bot.botWp];
    let dx = target.x - bot.x;
    let dz = target.z - bot.z;
    let dist = Math.hypot(dx, dz);

    if (dist <= CONFIG.world.botArriveRadius) {
      bot.botWp = (bot.botWp + bot.botDir + waypoints.length) % waypoints.length;
      target = waypoints[bot.botWp];
      dx = target.x - bot.x;
      dz = target.z - bot.z;
      dist = Math.hypot(dx, dz);
    }
    if (dist < 1e-4) {
      bot.moving = false;
      return;
    }

    const step = Math.min(CONFIG.world.botSpeed * dt, dist);
    const nx = dx / dist;
    const nz = dz / dist;
    const next = resolveWorldMove(bot.x, bot.z, nx * step, nz * step, CONFIG.world.playerRadius);
    const moved = Math.hypot(next.x - bot.x, next.z - bot.z);
    bot.x = next.x;
    bot.z = next.z;
    bot.moving = moved > 0.0004;
    bot.yaw = Math.atan2(nx, nz);

    if (moved <= 0.0004) {
      // Kutilmagan to‘siq: keyingi nuqtaga o‘tib ketamiz.
      bot.botWp = (bot.botWp + bot.botDir + waypoints.length) % waypoints.length;
    }
  }

  _tickRoom(roomCode) {
    const room = this.rooms.get(roomCode);
    if (!room || !room.started || !room.game) return;

    const now = Date.now();
    const dt = Math.min(0.1, Math.max(0, (now - room.game.lastTickAt) / 1000));
    room.game.lastTickAt = now;
    if (dt <= 0) return;

    let connectedHumans = 0;
    const timeout = CONFIG.world.inputTimeoutMs;

    for (const p of room.players.values()) {
      if (p.isBot) {
        this._tickBot(p, dt);
        continue;
      }
      if (p.connected) connectedHumans += 1;

      const fresh = p.lastInputAt > 0 && now - p.lastInputAt <= timeout;
      if (!fresh || !p.connected) {
        p.inputX = 0;
        p.inputZ = 0;
        p.moving = false;
        continue;
      }

      let dx = Number.isFinite(p.inputX) ? p.inputX : 0;
      let dz = Number.isFinite(p.inputZ) ? p.inputZ : 0;
      const len = Math.hypot(dx, dz);
      if (len < 0.02) {
        p.inputX = 0;
        p.inputZ = 0;
        p.moving = false;
        continue;
      }
      if (len > 1) {
        dx /= len;
        dz /= len;
      }

      const step = CONFIG.world.moveSpeed * dt;
      const oldX = p.x;
      const oldZ = p.z;
      const next = resolveWorldMove(p.x, p.z, dx * step, dz * step, CONFIG.world.playerRadius);
      p.x = next.x;
      p.z = next.z;
      p.moving = Math.hypot(p.x - oldX, p.z - oldZ) > 0.0004;
      p.yaw = Math.atan2(dx, dz);
    }

    room.game.ticks += 1;
    if (connectedHumans === 0) return;
    this._emitGameState(room, now);
  }

  /**
   * Mijozdan kelgan harakat yo‘nalishi (dunyo koordinatalarida, |v| <= 1).
   * Tekshiruvlar yengil: noto‘g‘ri kirish shunchaki e’tiborsiz qoldiriladi.
   */
  handleInput(socket, payload = {}) {
    const m = this._membership(socket);
    if (!m) return false;
    const { room, player } = m;
    if (!room.started || !room.game || player.isBot || !player.connected) return false;

    const now = Date.now();
    const limit = CONFIG.world.maxInputsPerSecond || 45;
    if (!player.inputWindowAt || now - player.inputWindowAt >= 1000) {
      player.inputWindowAt = now;
      player.inputWindowCount = 0;
    }
    if (player.inputWindowCount >= limit) return false;
    player.inputWindowCount += 1;

    let x = Number(payload.x);
    let z = Number(payload.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      x = 0;
      z = 0;
    }
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    } else if (len < 0.02) {
      x = 0;
      z = 0;
    }

    const seq = Number(payload.seq);
    if (Number.isFinite(seq)) {
      player.inputSeq = Math.max(player.inputSeq, Math.floor(seq));
    } else {
      player.inputSeq += 1;
    }
    player.inputX = x;
    player.inputZ = z;
    player.lastInputAt = now;
    return true;
  }

  _emitRoomsList() {
    this.io.emit('rooms:list', this.listRooms());
  }

  _emitRoomState(room) {
    this.io.to(channelFor(room.code)).emit('room:state', this.publicRoom(room));
  }

  // ---------- Small internals ----------

  _membership(socket) {
    const m = socket.data?.membership;
    if (!m) return null;
    const room = this.rooms.get(m.code);
    if (!room) {
      socket.data.membership = null;
      return null;
    }
    const player = room.players.get(m.playerId);
    if (!player) {
      socket.data.membership = null;
      return null;
    }
    return { room, player };
  }

  _requireMembership(socket) {
    const m = this._membership(socket);
    if (!m) throw new AppError('NOT_IN_ROOM', 'Siz hech qanday xonada emassiz.');
    return m;
  }

  _assertHost(player, room) {
    if (room.hostId !== player.id) {
      throw new AppError('HOST_ONLY', 'Bu amalni faqat xona egasi bajarishi mumkin.');
    }
  }

  _assertNotStarted(room) {
    if (room.started) {
      throw new AppError('GAME_STARTED', 'O‘yin allaqachon boshlangan.');
    }
  }

  _generateCode() {
    const alphabet = CONFIG.room.codeAlphabet;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      let code = '';
      for (let i = 0; i < CONFIG.room.codeLength; i += 1) {
        code += alphabet[crypto.randomInt(0, alphabet.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new AppError('SERVER_BUSY', 'Hozir xona ochib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.');
  }

  _makeHuman(profile) {
    return {
      id: crypto.randomUUID(),
      token: crypto.randomBytes(24).toString('base64url'),
      socketId: null,
      firstName: profile.firstName,
      lastName: profile.lastName,
      avatar: profile.avatar,
      isBot: false,
      ready: false,
      connected: true,
      offlineUntil: null,
      reconnectTimer: null,
      lastOfflineNoticeAt: 0,
      lastChatAt: 0,
      joinedAt: Date.now(),
    };
  }

  _addBot(room) {
    const used = new Set([...room.players.values()].map((p) => fullName(p)));
    const name = CONFIG.room.botNames.find((n) => !used.has(n)) || `Mehmon Bot ${room.botsAdded + 1}`;
    const [firstName, ...rest] = name.split(' ');
    const lastName = rest.join(' ') || 'Bot';
    const bot = {
      id: crypto.randomUUID(),
      token: null,
      socketId: null,
      firstName,
      lastName,
      avatar: `preset:${(room.botsAdded * 3 + room.name.length) % CONFIG.profile.presetCount}`,
      isBot: true,
      ready: true,
      connected: true,
      offlineUntil: null,
      reconnectTimer: null,
      lastOfflineNoticeAt: 0,
      lastChatAt: 0,
      joinedAt: Date.now(),
    };
    room.botsAdded += 1;
    room.players.set(bot.id, bot);
    return bot;
  }

  _bindSocket(socket, room, player) {
    const previousSocketId = player.socketId;
    if (previousSocketId && previousSocketId !== socket.id) {
      const previous = this.io.sockets.sockets.get(previousSocketId);
      if (previous) {
        previous.emit('session:replaced', {
          code: room.code,
          message: 'Xonaga boshqa oynadan kirdingiz. Bu oyna endi faol emas.',
        });
        previous.data.membership = null;
        previous.leave(channelFor(room.code));
      }
    }

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }

    player.socketId = socket.id;
    player.connected = true;
    player.offlineUntil = null;

    socket.join(channelFor(room.code));
    socket.data.membership = { code: room.code, playerId: player.id };
  }

  _clearPlayerTimer(player) {
    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }
  }

  _pushChat(room, message) {
    room.chat.push(message);
    const overflow = room.chat.length - CONFIG.room.chatHistoryLimit;
    if (overflow > 0) room.chat.splice(0, overflow);
    this.io.to(channelFor(room.code)).emit('room:chat:message', {
      code: room.code,
      message,
    });
  }

  _pushSystem(room, text) {
    this._pushChat(room, {
      id: crypto.randomUUID(),
      type: 'system',
      text,
      at: Date.now(),
    });
  }

  _pickHost(room) {
    const humans = [...room.players.values()].filter((p) => !p.isBot && p.id !== room.hostId);
    humans.sort((a, b) => {
      if (a.connected !== b.connected) return a.connected ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });
    return humans[0] || null;
  }

  _hasHumans(room) {
    for (const p of room.players.values()) {
      if (!p.isBot) return true;
    }
    return false;
  }

  _removePlayerRecord(room, player) {
    this._clearPlayerTimer(player);
    room.players.delete(player.id);
    const wasHost = room.hostId === player.id;
    if (wasHost) {
      const nextHost = this._pickHost(room);
      room.hostId = nextHost ? nextHost.id : null;
    }
    if (!this._hasHumans(room)) {
      this._deleteRoom(room);
      return { deleted: true, wasHost };
    }
    return { deleted: false, wasHost };
  }

  _deleteRoom(room, { reason = null } = {}) {
    this._stopGameLoop(room);
    const channel = channelFor(room.code);
    if (reason) {
      // Avval kanalga e’lon qilamiz, keyin a’zolarni chiqaramiz.
      this.io.to(channel).emit('room:closed', { code: room.code, reason });
    }
    for (const p of room.players) {
      this._clearPlayerTimer(p);
      if (!p.socketId) continue;
      const s = this.io.sockets.sockets.get(p.socketId);
      if (s) {
        s.data.membership = null;
        s.leave(channel);
      }
    }
    this.rooms.delete(room.code);
    this._emitRoomsList();
  }

  // ---------- Client operations ----------

  createRoom(socket, payload = {}) {
    if (this._membership(socket)) {
      throw new AppError('ALREADY_IN_ROOM', 'Siz allaqachon xonadasiz. Avval undan chiqing.');
    }
    if (this.rooms.size >= CONFIG.room.maxRooms) {
      throw new AppError('SERVER_BUSY', 'Serverda xonalar juda ko‘p. Birozdan so‘ng qayta urinib ko‘ring.');
    }

    const name = validateRoomName(payload.name);
    const password = normalizeNewPassword(payload.password);
    const playerCount = Number(payload.playerCount);
    if (!CONFIG.room.playerChoices.includes(playerCount)) {
      throw new AppError('BAD_PLAYER_COUNT', 'O‘yinchi soni 2, 3 yoki 4 bo‘lishi kerak.');
    }
    const profile = validateProfile(payload.profile);

    const code = this._generateCode();
    const room = new Room({ code, name, maxPlayers: playerCount, password, now: Date.now() });
    const host = this._makeHuman(profile);
    room.players.set(host.id, host);
    room.hostId = host.id;
    this.rooms.set(code, room);
    this._bindSocket(socket, room, host);

    this._pushSystem(room, `${fullName(host)} xonani ochdi.`);
    this._emitRoomState(room);
    this._emitRoomsList();

    return { room: this.publicRoom(room), playerId: host.id, token: host.token };
  }

  joinRoom(socket, payload = {}) {
    if (this._membership(socket)) {
      throw new AppError('ALREADY_IN_ROOM', 'Siz allaqachon xonadasiz. Avval undan chiqing.');
    }

    const code = normalizeCode(payload.code);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AppError('ROOM_NOT_FOUND', 'Xona topilmadi yoki yopilgan.');
    }
    if (room.started) {
      throw new AppError('ROOM_STARTED', 'Bu o‘yin allaqachon boshlangan. Yangi o‘yinchi kira olmaydi.');
    }
    if (room.players.size >= room.maxPlayers) {
      throw new AppError('ROOM_FULL', 'Xona to‘la. Boshqa xonani tanlang yoki yangisini oching.');
    }

    if (room.passwordHash) {
      const rawPassword = payload.password;
      if (typeof rawPassword !== 'string' || rawPassword.trim() === '') {
        throw new AppError('PASSWORD_REQUIRED', 'Bu xona parol bilan qulflangan. Parolni kiriting.');
      }
      if (!verifyPassword(rawPassword.trim(), room.passwordSalt, room.passwordHash)) {
        throw new AppError('WRONG_PASSWORD', 'Parol noto‘g‘ri. Qaytadan urinib ko‘ring.');
      }
    }

    const profile = validateProfile(payload.profile);
    const player = this._makeHuman(profile);
    room.players.set(player.id, player);
    this._bindSocket(socket, room, player);

    this._pushSystem(room, `${fullName(player)} xonaga qo‘shildi.`);
    this._emitRoomState(room);
    this._emitRoomsList();

    return { room: this.publicRoom(room), playerId: player.id, token: player.token };
  }

  rejoinRoom(socket, payload = {}) {
    const code = normalizeCode(payload.code);
    const token = typeof payload.token === 'string' ? payload.token : '';
    const existing = this._membership(socket);
    if (existing) {
      if (existing.room.code === code && token && tokensEqual(existing.player.token, token)) {
        return { room: this.publicRoom(existing.room), playerId: existing.player.id };
      }
      throw new AppError('ALREADY_IN_ROOM', 'Siz allaqachon boshqa xonadasiz.');
    }

    const room = this.rooms.get(code);
    if (!room) {
      throw new AppError('ROOM_NOT_FOUND', 'Xona topilmadi yoki yopilgan.');
    }

    let player = null;
    if (token) {
      for (const candidate of room.players.values()) {
        if (!candidate.isBot && candidate.token && tokensEqual(candidate.token, token)) {
          player = candidate;
          break;
        }
      }
    }
    if (!player) {
      throw new AppError('REJOIN_FAILED', 'Xonaga qaytish imkoni yo‘q. Ehtimol, sizni xonadan chiqarishgan.');
    }

    this._bindSocket(socket, room, player);
    this._pushSystem(room, `${fullName(player)} xonaga qaytdi.`);
    this._emitRoomState(room);
    this._emitRoomsList();

    return { room: this.publicRoom(room), playerId: player.id };
  }

  leaveRoom(socket) {
    const m = this._membership(socket);
    if (!m) return {};
    const { room, player } = m;
    socket.data.membership = null;
    socket.leave(channelFor(room.code));

    const { deleted, wasHost } = this._removePlayerRecord(room, player);
    if (deleted) return {};

    this._pushSystem(room, `${fullName(player)} xonadan chiqdi.`);
    if (wasHost && room.hostId) {
      const next = room.players.get(room.hostId);
      if (next) this._pushSystem(room, `Yangi xona egasi — ${fullName(next)}.`);
    }
    this._emitRoomState(room);
    this._emitRoomsList();
    return {};
  }

  closeRoom(socket) {
    const { room, player } = this._requireMembership(socket);
    this._assertHost(player, room);
    this._deleteRoom(room, { reason: 'Xona egasi xonani yopdi.' });
    return {};
  }

  setReady(socket, payload = {}) {
    const { room, player } = this._requireMembership(socket);
    this._assertNotStarted(room);
    player.ready = Boolean(payload.ready);
    this._emitRoomState(room);
    return {};
  }

  sendChat(socket, payload = {}) {
    const { room, player } = this._requireMembership(socket);
    const raw = typeof payload.text === 'string' ? payload.text : '';
    const text = raw.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();
    if (!text) throw new AppError('CHAT_EMPTY', 'Xabar bo‘sh bo‘lishi mumkin emas.');
    if (charLength(text) > CONFIG.room.chatMaxLength) {
      throw new AppError('CHAT_TOO_LONG', `Xabar ${CONFIG.room.chatMaxLength} ta belgidan oshmasligi kerak.`);
    }
    const now = Date.now();
    if (player.lastChatAt && now - player.lastChatAt < CONFIG.room.chatMinIntervalMs) {
      throw new AppError('CHAT_SLOW', 'Shoshilmang, birozdan so‘ng yana yozing.');
    }
    player.lastChatAt = now;

    const message = {
      id: crypto.randomUUID(),
      type: 'chat',
      playerId: player.id,
      firstName: player.firstName,
      lastName: player.lastName,
      avatar: player.avatar,
      text,
      at: now,
    };
    this._pushChat(room, message);
    return { message };
  }

  kickPlayer(socket, payload = {}) {
    const { room, player } = this._requireMembership(socket);
    this._assertHost(player, room);
    this._assertNotStarted(room);

    const targetId = typeof payload.playerId === 'string' ? payload.playerId : '';
    const target = room.players.get(targetId);
    if (!target) throw new AppError('PLAYER_NOT_FOUND', 'Bu o‘yinchi xonada topilmadi.');
    if (target.id === player.id) {
      throw new AppError('CANNOT_KICK_SELF', 'O‘zingizni xonadan chiqara olmaysiz. Chiqish tugmasidan foydalaning.');
    }

    if (target.socketId) {
      const targetSocket = this.io.sockets.sockets.get(target.socketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', {
          code: room.code,
          message: 'Xona egasi sizni xonadan chiqardi.',
        });
        targetSocket.data.membership = null;
        targetSocket.leave(channelFor(room.code));
      }
    }

    this._clearPlayerTimer(target);
    room.players.delete(target.id);

    this._pushSystem(room, `${fullName(player)} ${fullName(target)}ni xonadan chiqardi.`);
    this._emitRoomState(room);
    this._emitRoomsList();
    return {};
  }

  addBot(socket) {
    const { room, player } = this._requireMembership(socket);
    this._assertHost(player, room);
    this._assertNotStarted(room);
    if (room.players.size >= room.maxPlayers) {
      throw new AppError('ROOM_FULL', 'Xonada bo‘sh joy yo‘q.');
    }

    const bot = this._addBot(room);
    this._pushSystem(room, `${fullName(bot)} (bot) xonaga qo‘shildi.`);
    this._emitRoomState(room);
    this._emitRoomsList();
    return {};
  }

  startRoom(socket) {
    const { room, player } = this._requireMembership(socket);
    this._assertHost(player, room);
    this._assertNotStarted(room);

    const humans = [...room.players.values()].filter((p) => !p.isBot);
    if (humans.some((p) => !p.connected)) {
      throw new AppError(
        'NOT_ALL_CONNECTED',
        'Aloqasi uzilgan o‘yinchi bor. Uning qaytishini kuting yoki uni xonadan chiqaring.'
      );
    }
    if (humans.some((p) => !p.ready)) {
      throw new AppError('NOT_ALL_READY', 'Barcha o‘yinchilar tayyor bo‘lishi kerak.');
    }

    let added = 0;
    while (room.players.size < room.maxPlayers) {
      this._addBot(room);
      added += 1;
    }

    room.started = true;
    room.startedAt = Date.now();
    this._initGame(room);

    if (added > 0) {
      this._pushSystem(room, `Bo‘sh joylar botlar bilan to‘ldirildi (${added} ta). O‘yin boshlandi!`);
    } else {
      this._pushSystem(room, 'Xona egasi o‘yinni boshladi!');
    }
    this._emitRoomState(room);
    this._emitRoomsList();
    return { room: this.publicRoom(room) };
  }

  // ---------- Connection lifecycle ----------

  handleDisconnect(socket) {
    const m = this._membership(socket);
    if (!m) return;
    const { room, player } = m;
    socket.data.membership = null;

    // Agar bu eski socket bo‘lsa (o‘rnini boshqasi egallagan bo‘lsa), tegmaymiz.
    if (player.socketId !== socket.id) return;

    const now = Date.now();
    this._clearPlayerTimer(player);
    player.socketId = null;
    player.connected = false;
    player.offlineUntil = now + this.graceMs;

    player.reconnectTimer = setTimeout(() => {
      player.reconnectTimer = null;
      this._expirePlayer(room.code, player.id);
    }, this.graceMs);
    player.reconnectTimer.unref?.();

    const seconds = Math.round(this.graceMs / 1000);
    if (now - player.lastOfflineNoticeAt > CONFIG.room.offlineNoticeCooldownMs) {
      player.lastOfflineNoticeAt = now;
      this._pushSystem(
        room,
        `${fullName(player)} bilan aloqa uzildi. ${seconds} soniya ichida qaytishi mumkin.`
      );
    }

    this._emitRoomState(room);
    this._emitRoomsList();
  }

  _expirePlayer(roomCode, playerId) {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const player = room.players.get(playerId);
    if (!player || player.isBot || player.connected) return;

    const { deleted, wasHost } = this._removePlayerRecord(room, player);
    if (deleted) {
      this._emitRoomsList();
      return;
    }

    this._pushSystem(room, `${fullName(player)} bilan aloqa tiklolmadi va u xonadan chiqarildi.`);
    if (wasHost && room.hostId) {
      const next = room.players.get(room.hostId);
      if (next) this._pushSystem(room, `Yangi xona egasi — ${fullName(next)}.`);
    }
    this._emitRoomState(room);
    this._emitRoomsList();
  }
}
