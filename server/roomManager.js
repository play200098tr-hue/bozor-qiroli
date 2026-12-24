import crypto from 'node:crypto';
import { CONFIG } from '../config.js';
import {
  FASHION_HOUSE,
  STALLS,
  fashionShelfCategoryAt,
  isInsideFashionHouse,
  spawnForSlot,
  resolveWorldMove,
} from '../world.js';
import {
  AUCTION_POINT,
  MARKET,
  PLAYER_STALLS,
  PRODUCT_KEYS,
  PRODUCTS,
  clampPrice,
  dailyAuctionPrice,
  defaultPrices,
  emptyAuction,
  emptyStock,
  productBasePrice,
  productName,
  stallFrontPoint,
  stallIndexOfSlot,
  totalUnits,
} from '../market.js';
import {
  REWARD_CONFIG,
  cosmeticById,
  randomStarterEquipped,
  resolveEquipped,
  rewardForRank,
} from '../cosmetics.js';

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
  constructor(
    io,
    { graceMs = CONFIG.room.reconnectGraceMs, tickMs = CONFIG.world.serverTickMs, dayDurationMs, accountStore = null } = {}
  ) {
    this.io = io;
    this.graceMs = graceMs;
    this.tickMs = Math.max(10, Number.isFinite(Number(tickMs)) ? Number(tickMs) : CONFIG.world.serverTickMs);
    const customDay = Number(dayDurationMs);
    this.dayDurationMs = Math.max(
      200,
      Number.isFinite(customDay) && customDay > 0 ? customDay : CONFIG.market.dayDurationMs
    );
    this.accountStore = accountStore;
    this.rooms = new Map();
    this.pendingPersistence = new Set();
  }

  _trackPersistence(promise) {
    const tracked = Promise.resolve(promise);
    this.pendingPersistence.add(tracked);
    tracked.finally(() => this.pendingPersistence.delete(tracked)).catch(() => {});
    return tracked;
  }

  /** Test va diagnostika uchun: hisoblar bazasiga yozish tugashini kutadi. */
  async flushPersistence() {
    while (this.pendingPersistence.size) {
      await Promise.allSettled([...this.pendingPersistence]);
    }
  }

  async _resolveAccount(token) {
    if (!this.accountStore || typeof token !== 'string' || !token) return null;
    try {
      return await this.accountStore.getSessionAccount(token);
    } catch {
      // Baza vaqtincha ishlamasa, mehmon sifatida davom etish mumkin.
      return null;
    }
  }

  async _resolveAccountById(accountId) {
    if (!this.accountStore || typeof accountId !== 'string' || !accountId) return null;
    try {
      return await this.accountStore.getAccount(accountId);
    } catch {
      return null;
    }
  }

  _profileFromAccount(account) {
    if (!account || !account.profile) return null;
    return {
      firstName: account.profile.firstName,
      lastName: account.profile.lastName,
      avatar: account.profile.avatar,
    };
  }

  /** Hisob profili yoki kiyimi o‘zgarganda xonalardagi nusxasini yangilaydi. */
  syncAccount(account) {
    if (!account || typeof account.id !== 'string') return;
    for (const room of this.rooms.values()) {
      let changed = false;
      for (const player of room.players.values()) {
        if (player.accountId !== account.id) continue;
        if (account.profile) {
          player.firstName = account.profile.firstName;
          player.lastName = account.profile.lastName;
          player.avatar = account.profile.avatar;
        }
        player.equipped = resolveEquipped(account.equipped);
        changed = true;
      }
      if (changed) {
        this._emitRoomState(room);
        if (room.started && room.game) this._emitGameState(room);
      }
    }
  }

  /** O‘yin paytida hisobga kirgan mehmonni joriy xonadagi o‘yinchiga bog‘laydi. */
  async linkAccount(socket, payload = {}) {
    const membership = this._membership(socket);
    if (!membership) return { linked: false };
    const account = await this._resolveAccount(payload?.accountToken);
    if (!account) {
      throw new AppError('NOT_AUTHENTICATED', 'Hisob sessiyasi topilmadi. Qaytadan kiring.');
    }
    const { room, player } = membership;
    if (player.accountId && player.accountId !== account.id) {
      throw new AppError('ALREADY_LINKED', 'Bu o‘yinchi boshqa hisobga bog‘langan.');
    }
    player.accountId = account.id;
    const fresh = this._profileFromAccount(account);
    if (fresh) {
      player.firstName = fresh.firstName;
      player.lastName = fresh.lastName;
      player.avatar = fresh.avatar;
    }
    player.equipped = resolveEquipped(account.equipped);
    this._emitRoomState(room);
    if (room.started && room.game) this._emitGameState(room);
    return { linked: true, account };
  }

  /** O‘yindan chiqmasdan hisobdan chiqilganda xonadagi bog‘lanishni uzadi. */
  unlinkAccount(socket) {
    const membership = this._membership(socket);
    if (!membership) return { unlinked: false };
    const { room, player } = membership;
    if (!player.accountId) return { unlinked: false };
    player.accountId = null;
    player.equipped = null;
    this._emitRoomState(room);
    if (room.started && room.game) this._emitGameState(room);
    return { unlinked: true };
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
        account: Boolean(p.accountId),
        equipped: p.equipped ? { ...p.equipped } : null,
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
      isBot: Boolean(p.isBot),
      money: Math.round(Number(p.money) || 0),
      stallIndex: Number.isInteger(p.stallIndex) ? p.stallIndex : 0,
      stock: { ...(p.stock || emptyStock()) },
      shelf: { ...(p.shelf || emptyStock()) },
      prices: { ...(p.prices || defaultPrices()) },
      sales: Math.round(Number(p.totalSales) || 0),
      unitsSold: Math.round(Number(p.unitsSold) || 0),
      account: Boolean(p.accountId),
      equipped: p.equipped ? { ...p.equipped } : null,
    }));
  }

  _publicGameState(room) {
    const game = room.game;
    const now = Date.now();
    const finished = game.phase === 'finished';
    return {
      startedAt: room.startedAt,
      serverNow: now,
      day: game.day,
      daysTotal: MARKET.days,
      dayEndsAt: game.dayEndsAt,
      phase: game.phase,
      players: this._gamePlayers(room),
      auction: {
        day: game.auction.day,
        lots: Object.fromEntries(
          PRODUCT_KEYS.map((key) => [
            key,
            { left: game.auction.lots[key].left, price: game.auction.lots[key].price },
          ])
        ),
      },
      customers: (game.customers || []).map((c) => ({
        id: c.id,
        playerId: c.playerId,
        product: c.product,
        stallIndex: c.stallIndex,
        state: c.state,
        x: this._round3(c.x),
        z: this._round3(c.z),
        yaw: this._round3(c.yaw),
      })),
      rankings: finished ? game.rankings.map((r) => ({ ...r })) : [],
      winner: finished && game.winner ? { ...game.winner } : null,
      finishedAt: game.finishedAt || null,
    };
  }

  _emitGameState(room, now = Date.now()) {
    if (!room.game) return;
    this.io.to(channelFor(room.code)).emit('game:state', {
      code: room.code,
      t: now,
      ...this._publicGameState(room),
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
    const now = Date.now();
    const spawnEveryMs = Math.max(
      MARKET.customers.minSpawnMs,
      Math.min(MARKET.customers.maxSpawnMs, Math.round(this.dayDurationMs / MARKET.customers.perDay))
    );
    room.game = {
      startedAt: room.startedAt || now,
      tickTimer: null,
      lastTickAt: now,
      ticks: 0,
      phase: 'playing',
      day: 1,
      dayEndsAt: now + this.dayDurationMs,
      auction: emptyAuction(1, room.code),
      customers: [],
      nextCustomerId: 1,
      nextCustomerAt: now + Math.min(900, spawnEveryMs),
      spawnEveryMs,
      finishedAt: null,
      rankings: [],
      winner: null,
    };

    let slot = 0;
    for (const p of room.players.values()) {
      const spawn = spawnForSlot(slot);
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

      // 3-bosqich: savdogar holati
      p.money = MARKET.startingMoney;
      p.stallIndex = stallIndexOfSlot(slot);
      p.stock = emptyStock();
      p.shelf = emptyStock();
      p.prices = defaultPrices();
      p.totalSales = 0;
      p.unitsSold = 0;
      p.botShopAt = p.isBot ? 0 : null;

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
        // Botlar sal narxni xilma-xil qilib qo‘yadi (raqobat uchun)
        for (const key of PRODUCT_KEYS) {
          const base = productBasePrice(key);
          const bump = ((slot + key.length) % 3) - 1; // -1, 0, 1
          p.prices[key] = clampPrice(key, base + bump);
        }
      }
      slot += 1;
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

  // ---------- 3-bosqich: bozor iqtisodiyoti, xaridorlar, kunlar ----------

  _botAutoRestock(bot) {
    if (!bot.shelf || !bot.stock) return false;
    let moved = false;
    for (const key of PRODUCT_KEYS) {
      const have = Math.max(0, Number(bot.stock[key]) || 0);
      const room = Math.max(0, MARKET.shelfCapacity - (Number(bot.shelf[key]) || 0));
      if (have > 0 && room > 0) {
        const take = Math.min(have, room);
        bot.stock[key] = have - take;
        bot.shelf[key] = (Number(bot.shelf[key]) || 0) + take;
        moved = true;
      }
    }
    return moved;
  }

  _tickBotMerchant(bot, room, now) {
    const game = room.game;
    if (!game || game.phase !== 'playing') return;
    this._botAutoRestock(bot);
    if (now < (bot.botShopAt || 0)) return;

    // Bot omboridagi mahsulotlar tugasa yoki kam bo‘lsa auktsiondan oladi.
    const total = totalUnits(bot.shelf) + totalUnits(bot.stock);
    if (total >= 9) {
      bot.botShopAt = now + 700;
      return;
    }
    const candidates = PRODUCT_KEYS.map((key) => ({
      key,
      left: game.auction.lots[key].left,
      price: game.auction.lots[key].price,
      have: (Number(bot.shelf[key]) || 0) + (Number(bot.stock[key]) || 0),
    }))
      .filter((c) => c.left >= MARKET.lotSize)
      .sort((a, b) => a.have - b.have || a.price - b.price);

    let bought = false;
    for (const c of candidates) {
      const cost = c.price * MARKET.lotSize;
      if (bot.money < cost) continue;
      if ((Number(bot.stock[c.key]) || 0) + MARKET.lotSize > MARKET.stockCapacity) continue;
      bot.money -= cost;
      bot.stock[c.key] = (Number(bot.stock[c.key]) || 0) + MARKET.lotSize;
      game.auction.lots[c.key].left -= MARKET.lotSize;
      bought = true;
      break;
    }
    if (bought) this._botAutoRestock(bot);
    const pause = 2200 + ((Math.round(Math.abs(bot.x) * 10 + Math.abs(bot.z) * 10) + bot.joinedAt) % 1800);
    bot.botShopAt = now + pause;
  }

  _advanceDay(room, now) {
    const game = room.game;
    if (game.day >= MARKET.days) {
      this._finishGame(room, now);
      return;
    }
    game.day += 1;
    game.dayEndsAt = now + this.dayDurationMs;
    game.auction = emptyAuction(game.day, room.code);
    game.nextCustomerAt = now + Math.min(900, game.spawnEveryMs);
    this._pushSystem(room, `${game.day}-kun boshlandi! Auktsion yangilandi.`);
  }

  _computeRankings(room) {
    const list = [...room.players.values()].map((p) => ({
      playerId: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      avatar: p.avatar,
      isBot: Boolean(p.isBot),
      money: Math.round(Number(p.money) || 0),
      sales: Math.round(Number(p.totalSales) || 0),
      units: Math.round(Number(p.unitsSold) || 0),
      stockUnits: totalUnits(p.shelf || {}) + totalUnits(p.stock || {}),
    }));
    list.sort(
      (a, b) =>
        b.money - a.money ||
        b.sales - a.sales ||
        b.units - a.units ||
        b.stockUnits - a.stockUnits ||
        a.playerId.localeCompare(b.playerId)
    );
    return list.map((item, index) => ({ ...item, rank: index + 1 }));
  }

  _finishGame(room, now) {
    const game = room.game;
    if (!game || game.phase === 'finished') return;
    game.phase = 'finished';
    game.finishedAt = now;
    game.day = MARKET.days;
    game.dayEndsAt = now;
    game.customers = [];
    game.rankings = this._computeRankings(room);

    // 6-bosqich: tanga va reyting faqat serverda, o'yin tugagach bir marta beriladi.
    // Faqat botlarga qarshi o'ynagan hisobli o'yinchiga kamroq mukofot tegadi.
    const humanCount = [...room.players.values()].filter((p) => !p.isBot).length;
    const low = humanCount < 2;
    const awards = [];
    for (const entry of game.rankings) {
      const player = room.players.get(entry.playerId);
      if (!player || player.isBot || !player.accountId) {
        entry.reward = null;
        continue;
      }
      const reward = rewardForRank(entry.rank, { low });
      entry.reward = { ...reward, low };
      awards.push({ entry, player, reward });
    }

    game.winner = game.rankings[0] ? { ...game.rankings[0] } : null;
    const winnerName = game.winner ? `${game.winner.firstName} ${game.winner.lastName}`.trim() : 'G‘olib';
    this._pushSystem(room, `O‘yin tugadi! Bozor Qiroli — ${winnerName}.`);
    this._emitGameState(room, now);
    this._stopGameLoop(room);

    if (!this.accountStore || !awards.length) return;
    for (const { entry, player, reward } of awards) {
      const accountId = player.accountId;
      const socketId = player.socketId;
      const persist = (async () => {
        try {
          const account = await this.accountStore.recordMatchResult({
            accountId,
            coins: reward.coins,
            rating: reward.rating,
            rank: entry.rank,
            won: entry.rank === 1,
            top3: entry.rank <= 3,
          });
          if (!account) return;
          if (socketId) {
            const s = this.io.sockets.sockets.get(socketId);
            if (s) s.emit('account:update', { account });
          }
          this.syncAccount(account);
        } catch (error) {
          console.error('[roomManager] o‘yin mukofotini saqlash xatosi:', error?.message || error);
        }
      })();
      this._trackPersistence(persist);
    }
  }

  _spawnCustomer(room, now) {
    const game = room.game;
    const cfg = MARKET.customers;
    if (game.customers.length >= cfg.maxActive) return;

    const candidates = [];
    let totalWeight = 0;
    for (const p of room.players.values()) {
      if (p.connected === false || !p.shelf) continue;
      for (const key of PRODUCT_KEYS) {
        const qty = Number(p.shelf[key]) || 0;
        if (qty <= 0) continue;
        const base = productBasePrice(key);
        const price = Number(p.prices?.[key]) || base;
        const ratio = price / base;
        const weight = Math.max(0.08, 1.75 - ratio) * Math.min(qty, 6);
        totalWeight += weight;
        candidates.push({ p, key, weight });
      }
    }
    if (!candidates.length || totalWeight <= 0) return;

    let pick = Math.random() * totalWeight;
    let chosen = candidates[candidates.length - 1];
    for (const c of candidates) {
      pick -= c.weight;
      if (pick <= 0) {
        chosen = c;
        break;
      }
    }

    const stall = STALLS[chosen.p.stallIndex] || PLAYER_STALLS[0];
    const front = stallFrontPoint(stall);
    const north = stall.z > 0;
    const spawnX = (Math.random() * 2 - 1) * 2.4;
    const spawnZ = north ? 27.1 : -27.1;
    const qtyMin = cfg.buyQtyMin;
    const qtyMax = cfg.buyQtyMax;
    const qty = qtyMin + Math.floor(Math.random() * (qtyMax - qtyMin + 1));
    game.customers.push({
      id: `c${game.nextCustomerId++}`,
      playerId: chosen.p.id,
      product: chosen.key,
      stallIndex: chosen.p.stallIndex,
      x: spawnX,
      z: spawnZ,
      yaw: Math.atan2(front.x - spawnX, front.z - spawnZ),
      tx: front.x,
      tz: front.z,
      exitX: spawnX,
      exitZ: spawnZ,
      state: 'to_stall',
      timer: 0,
      qty,
      speed: cfg.walkSpeed * (0.9 + Math.random() * 0.2),
    });
    game.lastCustomerSpawnAt = now;
  }

  _moveCustomer(c, dt) {
    const dx = c.tx - c.x;
    const dz = c.tz - c.z;
    const dist = Math.hypot(dx, dz);
    const step = c.speed * dt;
    if (dist <= 0.001) return true;
    c.yaw = Math.atan2(dx, dz);
    if (dist <= step) {
      c.x = c.tx;
      c.z = c.tz;
      return true;
    }
    c.x += (dx / dist) * step;
    c.z += (dz / dist) * step;
    return false;
  }

  _tickCustomers(room, dt) {
    const game = room.game;
    const customers = game.customers;
    const cfg = MARKET.customers;

    for (let i = customers.length - 1; i >= 0; i -= 1) {
      const c = customers[i];
      if (c.state === 'to_stall') {
        if (this._moveCustomer(c, dt)) {
          c.state = 'buying';
          c.timer = cfg.buyMs;
        }
      } else if (c.state === 'buying') {
        c.timer -= dt * 1000;
        if (c.timer <= 0) {
          const player = room.players.get(c.playerId);
          if (player && player.shelf && (Number(player.shelf[c.product]) || 0) > 0) {
            const take = Math.min(c.qty, Number(player.shelf[c.product]) || 0);
            const base = productBasePrice(c.product);
            const price = clampPrice(c.product, player.prices?.[c.product] ?? base);
            const total = take * price;
            player.shelf[c.product] = (Number(player.shelf[c.product]) || 0) - take;
            player.money = (Number(player.money) || 0) + total;
            player.totalSales = (Number(player.totalSales) || 0) + total;
            player.unitsSold = (Number(player.unitsSold) || 0) + take;
            this.io.to(channelFor(room.code)).emit('game:sale', {
              code: room.code,
              playerId: player.id,
              product: c.product,
              productName: productName(c.product),
              qty: take,
              total,
              day: game.day,
            });
          }
          c.state = 'leaving';
          c.tx = c.exitX;
          c.tz = c.exitZ;
        }
      } else if (c.state === 'leaving') {
        if (this._moveCustomer(c, dt)) {
          customers.splice(i, 1);
        }
      }
    }
  }

  _tickMarket(room, now, dt) {
    const game = room.game;
    if (now >= game.dayEndsAt) {
      this._advanceDay(room, now);
      if (game.phase !== 'playing') return false;
    }
    this._tickCustomers(room, dt);
    if (now >= game.nextCustomerAt) {
      this._spawnCustomer(room, now);
      game.nextCustomerAt = now + game.spawnEveryMs;
    }
    return true;
  }

  _tickRoom(roomCode) {
    const room = this.rooms.get(roomCode);
    if (!room || !room.started || !room.game) return;
    if (room.game.phase === 'finished') return;

    const now = Date.now();
    const dt = Math.min(0.1, Math.max(0, (now - room.game.lastTickAt) / 1000));
    room.game.lastTickAt = now;
    if (dt <= 0) return;

    let connectedHumans = 0;
    const timeout = CONFIG.world.inputTimeoutMs;

    for (const p of room.players.values()) {
      if (p.isBot) {
        this._tickBot(p, dt);
        this._tickBotMerchant(p, room, now);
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

    let stillPlaying = true;
    if (connectedHumans > 0) {
      stillPlaying = this._tickMarket(room, now, dt);
    }
    if (connectedHumans === 0 || !stillPlaying) return;
    this._emitGameState(room, now);
  }

  // ---------- 3-bosqich: mijoz amallari (auktsion, tokcha, narx) ----------

  _requirePlaying(socket) {
    const m = this._requireMembership(socket);
    const { room, player } = m;
    if (!room.started || !room.game) {
      throw new AppError('GAME_NOT_RUNNING', 'O‘yin hali boshlanmagan.');
    }
    if (room.game.phase !== 'playing') {
      throw new AppError('GAME_FINISHED', 'O‘yin allaqachon tugagan.');
    }
    if (player.isBot) {
      throw new AppError('BOT_CONTROL', 'Botni boshqarib bo‘lmaydi.');
    }
    return { room, player };
  }

  _nearPoint(player, point, radius) {
    return Math.hypot((Number(player.x) || 0) - point.x, (Number(player.z) || 0) - point.z) <= radius + 1e-6;
  }

  _nearOwnStall(player) {
    const stall = STALLS[player.stallIndex];
    if (!stall) return false;
    return this._nearPoint(player, stall, MARKET.stallInteractRadius);
  }

  buyAuctionLot(socket, payload = {}) {
    const { room, player } = this._requirePlaying(socket);
    if (!this._nearPoint(player, AUCTION_POINT, AUCTION_POINT.radius)) {
      throw new AppError('TOO_FAR', 'Auktsionga yaqinroq boring.');
    }
    const product = typeof payload.product === 'string' ? payload.product : '';
    if (!PRODUCT_KEYS.includes(product)) {
      throw new AppError('BAD_PRODUCT', 'Tovar turi noto‘g‘ri.');
    }
    const lot = room.game.auction.lots[product];
    if (!lot || lot.left < MARKET.lotSize) {
      throw new AppError('AUCTION_SOLD_OUT', 'Bu tovar auktsionda tugadi.');
    }
    if (!player.stock) player.stock = emptyStock();
    const currentStock = Number(player.stock[product]) || 0;
    if (currentStock + MARKET.lotSize > MARKET.stockCapacity) {
      throw new AppError('STOCK_FULL', 'Ombor to‘la. Avval tokchaga qo‘ying.');
    }
    const cost = lot.price * MARKET.lotSize;
    if ((Number(player.money) || 0) < cost) {
      throw new AppError('NOT_ENOUGH_MONEY', 'Pul yetarli emas.');
    }

    player.money -= cost;
    player.stock[product] = currentStock + MARKET.lotSize;
    lot.left -= MARKET.lotSize;
    this._emitGameState(room, Date.now());
    return {
      product,
      cost,
      money: Math.round(player.money),
      stock: { ...player.stock },
      left: lot.left,
    };
  }

  stockShelf(socket, payload = {}) {
    const { room, player } = this._requirePlaying(socket);
    if (!this._nearOwnStall(player)) {
      throw new AppError('TOO_FAR', 'O‘z rastangizga yaqinroq boring.');
    }
    const product = typeof payload.product === 'string' ? payload.product : '';
    if (!PRODUCT_KEYS.includes(product)) {
      throw new AppError('BAD_PRODUCT', 'Tovar turi noto‘g‘ri.');
    }
    if (!player.stock) player.stock = emptyStock();
    if (!player.shelf) player.shelf = emptyStock();
    const have = Number(player.stock[product]) || 0;
    const roomLeft = MARKET.shelfCapacity - (Number(player.shelf[product]) || 0);
    if (have <= 0) {
      throw new AppError('NO_STOCK', 'Omborda bu tovar yo‘q. Avval auktsiondan oling.');
    }
    if (roomLeft <= 0) {
      throw new AppError('SHELF_FULL', 'Tokcha to‘la.');
    }
    const requested = Number(payload.amount);
    const amount = Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : roomLeft;
    const moved = Math.min(have, roomLeft, amount);
    player.stock[product] = have - moved;
    player.shelf[product] = (Number(player.shelf[product]) || 0) + moved;
    this._emitGameState(room, Date.now());
    return { product, moved, stock: { ...player.stock }, shelf: { ...player.shelf } };
  }

  setShelfPrice(socket, payload = {}) {
    const { room, player } = this._requirePlaying(socket);
    if (!this._nearOwnStall(player)) {
      throw new AppError('TOO_FAR', 'O‘z rastangizga yaqinroq boring.');
    }
    const product = typeof payload.product === 'string' ? payload.product : '';
    if (!PRODUCT_KEYS.includes(product)) {
      throw new AppError('BAD_PRODUCT', 'Tovar turi noto‘g‘ri.');
    }
    if (!player.prices) player.prices = defaultPrices();
    const current = clampPrice(product, player.prices[product] ?? productBasePrice(product));
    let next = current;
    if (Number.isFinite(Number(payload.price))) {
      next = clampPrice(product, Number(payload.price));
    } else if (Number.isFinite(Number(payload.delta))) {
      next = clampPrice(product, current + Math.round(Number(payload.delta)));
    } else {
      throw new AppError('BAD_PRICE', 'Narx qiymati noto‘g‘ri.');
    }
    player.prices[product] = next;
    this._emitGameState(room, Date.now());
    return { product, price: next };
  }

  // ---------- 6-bosqich: Moda uyi (faqat ichida va tokcha zonasi oldida) ----------

  _requireFashionShelf(socket, itemId) {
    const m = this._requireMembership(socket);
    const { room, player } = m;
    if (!room.started || !room.game || room.game.phase !== 'playing') {
      throw new AppError('GAME_NOT_RUNNING', 'Moda uyi faqat o‘yin paytida ochiq.');
    }
    if (player.isBot) throw new AppError('BOT_CONTROL', 'Botni boshqarib bo‘lmaydi.');
    if (!isInsideFashionHouse(player.x, player.z)) {
      throw new AppError('TOO_FAR', 'Avval Moda uyi ichiga kiring.');
    }
    const item = cosmeticById(itemId);
    if (!item) throw new AppError('BAD_ITEM', 'Bunday buyum Moda uyida yo‘q.');
    const zone = fashionShelfCategoryAt(player.x, player.z);
    if (!zone) {
      throw new AppError('WRONG_SHELF', `Tegishli tokcha oldiga boring: ${FASHION_HOUSE.label}.`);
    }
    if (zone !== item.slot) {
      throw new AppError('WRONG_SHELF', 'Bu buyum boshqa tokchada. Tegishli tokcha oldiga boring.');
    }
    return item;
  }

  async shopPurchase(socket, payload = {}) {
    const item = this._requireFashionShelf(socket, payload.itemId);
    const account = await this._resolveAccount(payload.accountToken);
    if (!account) {
      throw new AppError('NOT_AUTHENTICATED', 'Xarid qilish uchun hisobingizga kiring.');
    }
    const result = await this.accountStore.purchaseCosmetic(account.id, item.id);
    if (result.account) this.syncAccount(result.account);
    return result;
  }

  async shopEquip(socket, payload = {}) {
    const item = this._requireFashionShelf(socket, payload.itemId);
    const account = await this._resolveAccount(payload.accountToken);
    if (!account) {
      throw new AppError('NOT_AUTHENTICATED', 'Kiyish uchun hisobingizga kiring.');
    }
    const result = await this.accountStore.equipCosmetic(account.id, item.id);
    if (result.account) this.syncAccount(result.account);
    return result;
  }

  /**
   * Mijozdan kelgan harakat yo‘nalishi (dunyo koordinatalarida, |v| <= 1).
   * Tekshiruvlar yengil: noto‘g‘ri kirish shunchaki e’tiborsiz qoldiriladi.
   */
  handleInput(socket, payload = {}) {
    const m = this._membership(socket);
    if (!m) return false;
    const { room, player } = m;
    if (!room.started || !room.game || room.game.phase !== 'playing' || player.isBot || !player.connected) {
      return false;
    }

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

  _makeHuman(profile, account = null) {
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
      // 6-bosqich: doimiy hisob va Moda uyi kiyimi
      accountId: account ? account.id : null,
      equipped: account ? resolveEquipped(account.equipped) : null,
    };
  }

  async _playerForNewSeat(payload, options = {}) {
    const account = await this._resolveAccount(payload?.accountToken);
    if (account) {
      const profile = this._profileFromAccount(account) || validateProfile(payload?.profile);
      return { profile, account };
    }
    return { profile: validateProfile(payload?.profile), account: null };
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
      accountId: null,
      equipped: randomStarterEquipped(
        room.botsAdded * 7 + room.name.length + room.code.charCodeAt(0) + room.code.charCodeAt(3)
      ),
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

  async createRoom(socket, payload = {}) {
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
    if (this._membership(socket)) {
      throw new AppError('ALREADY_IN_ROOM', 'Siz allaqachon xonadasiz. Avval undan chiqing.');
    }
    if (this.rooms.size >= CONFIG.room.maxRooms) {
      throw new AppError('SERVER_BUSY', 'Serverda xonalar juda ko‘p. Birozdan so‘ng qayta urinib ko‘ring.');
    }
    const { profile, account } = await this._playerForNewSeat(payload);

    const code = this._generateCode();
    const room = new Room({ code, name, maxPlayers: playerCount, password, now: Date.now() });
    const host = this._makeHuman(profile, account);
    room.players.set(host.id, host);
    room.hostId = host.id;
    this.rooms.set(code, room);
    this._bindSocket(socket, room, host);

    this._pushSystem(room, `${fullName(host)} xonani ochdi.`);
    this._emitRoomState(room);
    this._emitRoomsList();

    return { room: this.publicRoom(room), playerId: host.id, token: host.token };
  }

  async joinRoom(socket, payload = {}) {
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

    const { profile, account } = await this._playerForNewSeat(payload);
    // Kutish paytida xona holati o‘zgargan bo‘lishi mumkin.
    if (this._membership(socket)) {
      throw new AppError('ALREADY_IN_ROOM', 'Siz allaqachon xonadasiz. Avval undan chiqing.');
    }
    if (!this.rooms.has(code)) {
      throw new AppError('ROOM_NOT_FOUND', 'Xona topilmadi yoki yopilgan.');
    }
    if (room.started) {
      throw new AppError('ROOM_STARTED', 'Bu o‘yin allaqachon boshlangan. Yangi o‘yinchi kira olmaydi.');
    }
    if (room.players.size >= room.maxPlayers) {
      throw new AppError('ROOM_FULL', 'Xona to‘la. Boshqa xonani tanlang yoki yangisini oching.');
    }
    const player = this._makeHuman(profile, account);
    room.players.set(player.id, player);
    this._bindSocket(socket, room, player);

    this._pushSystem(room, `${fullName(player)} xonaga qo‘shildi.`);
    this._emitRoomState(room);
    this._emitRoomsList();

    return { room: this.publicRoom(room), playerId: player.id, token: player.token };
  }

  async rejoinRoom(socket, payload = {}) {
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

    // Hisob profili yoki kiyimi boshqa qurilmada o‘zgargan bo‘lsa, qaytishda yangilaymiz.
    if (player.accountId && this.accountStore) {
      const account = await this._resolveAccountById(player.accountId);
      if (account) {
        const fresh = this._profileFromAccount(account);
        if (fresh) {
          player.firstName = fresh.firstName;
          player.lastName = fresh.lastName;
          player.avatar = fresh.avatar;
        }
        player.equipped = resolveEquipped(account.equipped);
      }
      const again = this._membership(socket);
      if (again) throw new AppError('ALREADY_IN_ROOM', 'Siz allaqachon boshqa xonadasiz.');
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
