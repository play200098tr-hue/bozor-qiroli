// Bozor Qiroli — 6-bosqich: hisoblar, sessiyalar, tangalar, inventar va reyting ombori.
// DATABASE_URL mavjud bo'lsa Supabase Postgres (pg) ishlatiladi; testlarda xotira ombori.
// Baza paroli va ulanish qatori faqat server muhitidan olinadi — mijozga hech qachon yuborilmaydi.

import crypto from 'node:crypto';
import pg from 'pg';
import { CONFIG } from '../config.js';
import {
  COSMETIC_BY_ID,
  COSMETIC_SLOTS,
  DEFAULT_EQUIPPED,
  STARTER_ITEMS,
  cosmeticById,
  resolveEquipped,
} from '../cosmetics.js';
import { AppError } from './roomManager.js';

const USERNAME_RE = /^[a-z][a-z0-9_.]{2,19}$/;
const DB_UNAVAILABLE_MSG =
  'Hisoblar bazasiga ulanib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring yoki mehmon sifatida davom eting.';

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function hashPassword(password, saltHex) {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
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

export function validateUsername(raw) {
  const username = String(raw ?? '').trim().toLowerCase();
  if (!username) throw new AppError('BAD_USERNAME', 'Foydalanuvchi nomini kiriting.');
  const len = [...username].length;
  if (len < CONFIG.account.usernameMin) {
    throw new AppError(
      'BAD_USERNAME',
      `Foydalanuvchi nomi kamida ${CONFIG.account.usernameMin} ta belgidan iborat bo‘lsin.`
    );
  }
  if (len > CONFIG.account.usernameMax) {
    throw new AppError(
      'BAD_USERNAME',
      `Foydalanuvchi nomi ${CONFIG.account.usernameMax} ta belgidan oshmasin.`
    );
  }
  if (!USERNAME_RE.test(username)) {
    throw new AppError(
      'BAD_USERNAME',
      'Foydalanuvchi nomida faqat lotin harflari, raqamlar, nuqta va pastki chiziq bo‘lishi mumkin (boshida harf).'
    );
  }
  return username;
}

export function validateAccountPassword(raw) {
  if (typeof raw !== 'string') {
    throw new AppError('BAD_PASSWORD', 'Parolni kiriting.');
  }
  const password = raw.trim();
  const len = [...password].length;
  if (len < CONFIG.account.passwordMin) {
    throw new AppError(
      'BAD_PASSWORD',
      `Parol kamida ${CONFIG.account.passwordMin} ta belgidan iborat bo‘lishi kerak.`
    );
  }
  if (len > CONFIG.account.passwordMax) {
    throw new AppError(
      'BAD_PASSWORD',
      `Parol ${CONFIG.account.passwordMax} ta belgidan oshmasligi kerak.`
    );
  }
  return password;
}

function publicAccountFromRow(row, owned) {
  const equipped = resolveEquipped({
    hat: row.equipped_hat,
    clothes: row.equipped_clothes,
    color: row.equipped_color,
  });
  return {
    id: row.id,
    username: row.username,
    profile: {
      firstName: row.first_name,
      lastName: row.last_name,
      avatar: row.avatar,
    },
    firstName: row.first_name,
    lastName: row.last_name,
    avatar: row.avatar,
    coins: Math.max(0, Math.round(Number(row.coins) || 0)),
    rating: Math.max(0, Math.round(Number(row.rating) || 0)),
    stats: {
      matches: Math.max(0, Math.round(Number(row.matches_played) || 0)),
      wins: Math.max(0, Math.round(Number(row.wins) || 0)),
      top3: Math.max(0, Math.round(Number(row.top3) || 0)),
      bestRank: row.best_rank === null || row.best_rank === undefined ? null : Number(row.best_rank),
      coinsEarned: Math.max(0, Math.round(Number(row.coins_earned) || 0)),
    },
    equipped,
    owned: Array.isArray(owned) ? owned.filter((id) => COSMETIC_BY_ID[id]) : [],
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

function leaderboardEntry(account, rank) {
  return {
    rank,
    accountId: account.id,
    username: account.username,
    firstName: account.firstName,
    lastName: account.lastName,
    avatar: account.avatar,
    rating: account.rating,
    coins: account.coins,
    wins: account.stats?.wins ?? 0,
    top3: account.stats?.top3 ?? 0,
    matches: account.stats?.matches ?? 0,
  };
}

/** Sinovlar va DATABASE_URL bo'lmagan mahalliy ishga tushirish uchun xotira ombori. */
export class MemoryAccountStore {
  constructor() {
    this.kind = 'memory';
    this.accounts = new Map(); // id -> record (row shape)
    this.byUsername = new Map(); // username -> id
    this.sessions = new Map(); // tokenHash -> { accountId, expiresAt }
    this.inventory = new Map(); // accountId -> Set(itemId)
    this._ready = true;
  }

  async ready() {
    return true;
  }

  isReady() {
    return true;
  }

  async close() {}

  _requireAccount(accountId) {
    const row = this.accounts.get(accountId);
    if (!row) throw new AppError('ACCOUNT_NOT_FOUND', 'Hisob topilmadi.');
    return row;
  }

  _public(accountId) {
    const row = this._requireAccount(accountId);
    return publicAccountFromRow(row, [...(this.inventory.get(accountId) || [])]);
  }

  async _createSession(accountId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + CONFIG.account.sessionDays * 24 * 60 * 60 * 1000;
    this.sessions.set(hashToken(token), { accountId, expiresAt });
    return token;
  }

  async register({ username: rawUsername, password: rawPassword, profile }) {
    const username = validateUsername(rawUsername);
    const password = validateAccountPassword(rawPassword);
    if (this.byUsername.has(username)) {
      throw new AppError('USERNAME_TAKEN', 'Bu foydalanuvchi nomi allaqachon band. Boshqasini tanlang.');
    }
    const id = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    const now = new Date();
    const row = {
      id,
      username,
      password_hash: hashPassword(password, salt),
      password_salt: salt,
      first_name: profile.firstName,
      last_name: profile.lastName,
      avatar: profile.avatar,
      coins: 0,
      rating: 0,
      matches_played: 0,
      wins: 0,
      top3: 0,
      best_rank: null,
      coins_earned: 0,
      equipped_hat: DEFAULT_EQUIPPED.hat,
      equipped_clothes: DEFAULT_EQUIPPED.clothes,
      equipped_color: DEFAULT_EQUIPPED.color,
      created_at: now,
      updated_at: now,
    };
    this.accounts.set(id, row);
    this.byUsername.set(username, id);
    this.inventory.set(id, new Set(STARTER_ITEMS));
    const token = await this._createSession(id);
    return { token, account: this._public(id) };
  }

  async login({ username: rawUsername, password: rawPassword }) {
    const username = validateUsername(rawUsername);
    const password = typeof rawPassword === 'string' ? rawPassword.trim() : '';
    if (!password) {
      throw new AppError('BAD_CREDENTIALS', 'Foydalanuvchi nomi yoki parol noto‘g‘ri.');
    }
    const id = this.byUsername.get(username);
    const row = id ? this.accounts.get(id) : null;
    if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
      throw new AppError('BAD_CREDENTIALS', 'Foydalanuvchi nomi yoki parol noto‘g‘ri.');
    }
    const token = await this._createSession(id);
    return { token, account: this._public(id) };
  }

  async getSessionAccount(token) {
    if (typeof token !== 'string' || !token) return null;
    const key = hashToken(token);
    const session = this.sessions.get(key);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      this.sessions.delete(key);
      return null;
    }
    if (!this.accounts.has(session.accountId)) {
      this.sessions.delete(key);
      return null;
    }
    return this._public(session.accountId);
  }

  async logout(token) {
    if (typeof token !== 'string' || !token) return { ok: true };
    this.sessions.delete(hashToken(token));
    return { ok: true };
  }

  async getAccount(accountId) {
    if (!accountId || !this.accounts.has(accountId)) return null;
    return this._public(accountId);
  }

  async updateProfile(accountId, profile) {
    const row = this._requireAccount(accountId);
    row.first_name = profile.firstName;
    row.last_name = profile.lastName;
    row.avatar = profile.avatar;
    row.updated_at = new Date();
    return this._public(accountId);
  }

  async purchaseCosmetic(accountId, itemId) {
    const item = cosmeticById(itemId);
    if (!item) throw new AppError('BAD_ITEM', 'Bunday buyum Moda uyida yo‘q.');
    const row = this._requireAccount(accountId);
    const owned = this.inventory.get(accountId) || new Set();
    if (owned.has(item.id)) {
      throw new AppError('ALREADY_OWNED', 'Bu buyum allaqachon inventaringizda bor.');
    }
    if (item.starter || item.price <= 0) {
      owned.add(item.id);
      this.inventory.set(accountId, owned);
      return { spent: 0, account: this._public(accountId) };
    }
    if ((Number(row.coins) || 0) < item.price) {
      throw new AppError(
        'NOT_ENOUGH_COINS',
        `Tanga yetarli emas. Bu buyum ${item.price} tanga turadi, sizda ${Math.round(row.coins)} tanga bor.`
      );
    }
    row.coins = Math.round(row.coins) - item.price;
    owned.add(item.id);
    this.inventory.set(accountId, owned);
    row.updated_at = new Date();
    return { spent: item.price, account: this._public(accountId) };
  }

  async equipCosmetic(accountId, itemId) {
    const item = cosmeticById(itemId);
    if (!item || !COSMETIC_SLOTS.includes(item.slot)) {
      throw new AppError('BAD_ITEM', 'Bunday buyum Moda uyida yo‘q.');
    }
    const row = this._requireAccount(accountId);
    const owned = this.inventory.get(accountId) || new Set();
    if (!owned.has(item.id)) {
      throw new AppError('NOT_OWNED', 'Avval bu buyumni Moda uyidan sotib oling.');
    }
    if (item.slot === 'hat') row.equipped_hat = item.id;
    if (item.slot === 'clothes') row.equipped_clothes = item.id;
    if (item.slot === 'color') row.equipped_color = item.id;
    row.updated_at = new Date();
    return { account: this._public(accountId) };
  }

  async recordMatchResult({ accountId, coins = 0, rating = 0, rank = null, won = false, top3 = false }) {
    const row = this.accounts.get(accountId);
    if (!row) return null;
    const addCoins = Math.max(0, Math.round(Number(coins) || 0));
    const addRating = Math.max(0, Math.round(Number(rating) || 0));
    row.coins = (Number(row.coins) || 0) + addCoins;
    row.coins_earned = (Number(row.coins_earned) || 0) + addCoins;
    row.rating = (Number(row.rating) || 0) + addRating;
    row.matches_played = (Number(row.matches_played) || 0) + 1;
    if (won) row.wins = (Number(row.wins) || 0) + 1;
    if (top3) row.top3 = (Number(row.top3) || 0) + 1;
    if (Number.isInteger(rank) && (row.best_rank === null || rank < row.best_rank)) row.best_rank = rank;
    row.updated_at = new Date();
    return this._public(accountId);
  }

  async getLeaderboard(accountId = null, limit = CONFIG.account.leaderboardLimit) {
    const max = Math.min(50, Math.max(1, Math.round(Number(limit) || 50)));
    const sorted = [...this.accounts.values()].sort(
      (a, b) =>
        b.rating - a.rating ||
        b.wins - a.wins ||
        b.top3 - a.top3 ||
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime() ||
        a.id.localeCompare(b.id)
    );
    const top = sorted.slice(0, max).map((row, index) => leaderboardEntry(this._public(row.id), index + 1));
    let me = null;
    if (accountId) {
      const index = sorted.findIndex((row) => row.id === accountId);
      if (index >= 0) {
        const account = this._public(accountId);
        me = { ...leaderboardEntry(account, index + 1), inTop: index < max };
      }
    }
    return { top, me, totalPlayers: sorted.length };
  }
}

/** Supabase Postgres (pg) ombori. Jadvallar birinchi ulanishda avtomatik yaratiladi. */
export class PostgresAccountStore {
  constructor(databaseUrl, { max = 5 } = {}) {
    this.kind = 'postgres';
    const url = String(databaseUrl || '').trim();
    if (!url) throw new Error('DATABASE_URL bo‘sh.');
    const isLocal = /(^|@)(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url);
    this.pool = new pg.Pool({
      connectionString: url,
      max: Math.max(1, Math.min(10, Number(max) || 5)),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
    this.pool.on('error', (error) => {
      console.error('[accountStore] bo‘sh turgan ulanish xatosi:', error.message);
    });
    this._ready = false;
    this._initPromise = null;
    this.lastError = null;
  }

  async ready() {
    if (this._ready) return true;
    if (!this._initPromise) this._initPromise = this._init();
    try {
      await this._initPromise;
      this._ready = true;
      this.lastError = null;
      return true;
    } catch (error) {
      this._initPromise = null;
      this.lastError = error.message || String(error);
      console.error('[accountStore] bazani tayyorlash xatosi:', this.lastError);
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  isReady() {
    return this._ready;
  }

  async _init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS bq_accounts (
        id uuid PRIMARY KEY,
        username text NOT NULL,
        username_key text UNIQUE NOT NULL,
        password_hash text NOT NULL,
        password_salt text NOT NULL,
        first_name text NOT NULL,
        last_name text NOT NULL,
        avatar text NOT NULL,
        coins integer NOT NULL DEFAULT 0,
        rating integer NOT NULL DEFAULT 0,
        matches_played integer NOT NULL DEFAULT 0,
        wins integer NOT NULL DEFAULT 0,
        top3 integer NOT NULL DEFAULT 0,
        best_rank integer,
        coins_earned integer NOT NULL DEFAULT 0,
        equipped_hat text NOT NULL DEFAULT '${DEFAULT_EQUIPPED.hat}',
        equipped_clothes text NOT NULL DEFAULT '${DEFAULT_EQUIPPED.clothes}',
        equipped_color text NOT NULL DEFAULT '${DEFAULT_EQUIPPED.color}',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS bq_sessions (
        token_hash text PRIMARY KEY,
        account_id uuid NOT NULL REFERENCES bq_accounts(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        last_used_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS bq_inventory (
        account_id uuid NOT NULL REFERENCES bq_accounts(id) ON DELETE CASCADE,
        item_id text NOT NULL,
        acquired_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (account_id, item_id)
      );
      CREATE INDEX IF NOT EXISTS bq_sessions_account_idx ON bq_sessions(account_id);
      CREATE INDEX IF NOT EXISTS bq_accounts_rating_idx ON bq_accounts(rating DESC, wins DESC, top3 DESC, created_at ASC);
    `);
  }

  async close() {
    try {
      await this.pool.end();
    } catch {
      // e'tiborsiz
    }
  }

  async _query(text, params) {
    await this.ready();
    try {
      return await this.pool.query(text, params);
    } catch (error) {
      if (error?.code === '42P01' || error?.code === '3D000') {
        this._ready = false;
        this._initPromise = null;
      }
      throw error;
    }
  }

  async _withTransaction(fn) {
    await this.ready();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // e'tiborsiz
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async _ownedFor(accountId, client = null) {
    const runner = client || this.pool;
    const res = await runner.query('SELECT item_id FROM bq_inventory WHERE account_id = $1 ORDER BY acquired_at ASC', [
      accountId,
    ]);
    return res.rows.map((r) => r.item_id);
  }

  async _publicAccount(accountId, client = null) {
    const runner = client || this.pool;
    const res = await runner.query('SELECT * FROM bq_accounts WHERE id = $1', [accountId]);
    if (!res.rows[0]) return null;
    const owned = await this._ownedFor(accountId, runner);
    return publicAccountFromRow(res.rows[0], owned);
  }

  async _insertSession(client, accountId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + CONFIG.account.sessionDays * 24 * 60 * 60 * 1000);
    await client.query('INSERT INTO bq_sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)', [
      hashToken(token),
      accountId,
      expiresAt,
    ]);
    return token;
  }

  async register({ username: rawUsername, password: rawPassword, profile }) {
    const username = validateUsername(rawUsername);
    const password = validateAccountPassword(rawPassword);
    const id = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    try {
      const result = await this._withTransaction(async (client) => {
        const exists = await client.query('SELECT 1 FROM bq_accounts WHERE username_key = $1', [username]);
        if (exists.rows.length) {
          throw new AppError('USERNAME_TAKEN', 'Bu foydalanuvchi nomi allaqachon band. Boshqasini tanlang.');
        }
        await client.query(
          `INSERT INTO bq_accounts
            (id, username, username_key, password_hash, password_salt, first_name, last_name, avatar,
             equipped_hat, equipped_clothes, equipped_color)
           VALUES ($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            id,
            username,
            passwordHash,
            salt,
            profile.firstName,
            profile.lastName,
            profile.avatar,
            DEFAULT_EQUIPPED.hat,
            DEFAULT_EQUIPPED.clothes,
            DEFAULT_EQUIPPED.color,
          ]
        );
        for (const itemId of STARTER_ITEMS) {
          await client.query(
            'INSERT INTO bq_inventory (account_id, item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [id, itemId]
          );
        }
        const token = await this._insertSession(client, id);
        const account = await this._publicAccount(id, client);
        return { token, account };
      });
      return result;
    } catch (error) {
      if (error?.code === '23505') {
        throw new AppError('USERNAME_TAKEN', 'Bu foydalanuvchi nomi allaqachon band. Boshqasini tanlang.');
      }
      if (error instanceof AppError) throw error;
      console.error('[accountStore] register xatosi:', error?.message || error);
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  async login({ username: rawUsername, password: rawPassword }) {
    const username = validateUsername(rawUsername);
    const password = typeof rawPassword === 'string' ? rawPassword.trim() : '';
    if (!password) {
      throw new AppError('BAD_CREDENTIALS', 'Foydalanuvchi nomi yoki parol noto‘g‘ri.');
    }
    try {
      await this.ready();
      const found = await this.pool.query('SELECT * FROM bq_accounts WHERE username_key = $1', [username]);
      const row = found.rows[0];
      if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
        throw new AppError('BAD_CREDENTIALS', 'Foydalanuvchi nomi yoki parol noto‘g‘ri.');
      }
      return await this._withTransaction(async (client) => {
        const token = await this._insertSession(client, row.id);
        const account = await this._publicAccount(row.id, client);
        return { token, account };
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[accountStore] login xatosi:', error?.message || error);
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  async getSessionAccount(token) {
    if (typeof token !== 'string' || !token) return null;
    try {
      await this.ready();
      const key = hashToken(token);
      const res = await this.pool.query(
        `SELECT a.* FROM bq_sessions s
         JOIN bq_accounts a ON a.id = s.account_id
         WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [key]
      );
      if (!res.rows[0]) {
        if (token) await this.pool.query('DELETE FROM bq_sessions WHERE token_hash = $1 AND expires_at <= now()', [key]);
        return null;
      }
      const accountId = res.rows[0].id;
      // Oxirgi foydalanish vaqtini kamdan-kam yangilaymiz (yozish yukini tejash uchun).
      await this.pool.query(
        'UPDATE bq_sessions SET last_used_at = now() WHERE token_hash = $1 AND last_used_at < now() - interval \'1 day\'',
        [key]
      );
      return this._publicAccount(accountId);
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[accountStore] sessiya tekshiruvi xatosi:', error?.message || error);
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  async logout(token) {
    if (typeof token !== 'string' || !token) return { ok: true };
    try {
      await this._query('DELETE FROM bq_sessions WHERE token_hash = $1', [hashToken(token)]);
    } catch {
      // Chiqishda bazaga ulanish xatosi foydalanuvchini ushlab turmasin.
    }
    return { ok: true };
  }

  async getAccount(accountId) {
    if (!accountId) return null;
    try {
      await this.ready();
      return await this._publicAccount(accountId);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  async updateProfile(accountId, profile) {
    try {
      await this.ready();
      const res = await this.pool.query(
        `UPDATE bq_accounts
         SET first_name = $2, last_name = $3, avatar = $4, updated_at = now()
         WHERE id = $1`,
        [accountId, profile.firstName, profile.lastName, profile.avatar]
      );
      if (!res.rowCount) throw new AppError('ACCOUNT_NOT_FOUND', 'Hisob topilmadi.');
      return await this._publicAccount(accountId);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  async purchaseCosmetic(accountId, itemId) {
    const item = cosmeticById(itemId);
    if (!item) throw new AppError('BAD_ITEM', 'Bunday buyum Moda uyida yo‘q.');
    try {
      return await this._withTransaction(async (client) => {
        const accRes = await client.query('SELECT id, coins FROM bq_accounts WHERE id = $1 FOR UPDATE', [accountId]);
        if (!accRes.rows[0]) throw new AppError('ACCOUNT_NOT_FOUND', 'Hisob topilmadi.');
        const ownRes = await client.query(
          'SELECT 1 FROM bq_inventory WHERE account_id = $1 AND item_id = $2',
          [accountId, item.id]
        );
        if (ownRes.rows.length) {
          throw new AppError('ALREADY_OWNED', 'Bu buyum allaqachon inventaringizda bor.');
        }
        const price = Math.max(0, Number(item.price) || 0);
        if (price > 0 && Number(accRes.rows[0].coins) < price) {
          throw new AppError(
            'NOT_ENOUGH_COINS',
            `Tanga yetarli emas. Bu buyum ${price} tanga turadi, sizda ${Math.round(Number(accRes.rows[0].coins) || 0)} tanga bor.`
          );
        }
        if (price > 0) {
          await client.query('UPDATE bq_accounts SET coins = coins - $2, updated_at = now() WHERE id = $1', [
            accountId,
            price,
          ]);
        }
        await client.query('INSERT INTO bq_inventory (account_id, item_id) VALUES ($1, $2)', [accountId, item.id]);
        const account = await this._publicAccount(accountId, client);
        return { spent: price, account };
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[accountStore] xarid xatosi:', error?.message || error);
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  async equipCosmetic(accountId, itemId) {
    const item = cosmeticById(itemId);
    if (!item || !COSMETIC_SLOTS.includes(item.slot)) {
      throw new AppError('BAD_ITEM', 'Bunday buyum Moda uyida yo‘q.');
    }
    const columns = { hat: 'equipped_hat', clothes: 'equipped_clothes', color: 'equipped_color' };
    const column = columns[item.slot];
    try {
      return await this._withTransaction(async (client) => {
        const ownRes = await client.query(
          'SELECT 1 FROM bq_inventory WHERE account_id = $1 AND item_id = $2',
          [accountId, item.id]
        );
        if (!ownRes.rows.length) {
          throw new AppError('NOT_OWNED', 'Avval bu buyumni Moda uyidan sotib oling.');
        }
        await client.query(`UPDATE bq_accounts SET ${column} = $2, updated_at = now() WHERE id = $1`, [
          accountId,
          item.id,
        ]);
        const account = await this._publicAccount(accountId, client);
        return { account };
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[accountStore] jihozlash xatosi:', error?.message || error);
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }

  async recordMatchResult({ accountId, coins = 0, rating = 0, rank = null, won = false, top3 = false }) {
    if (!accountId) return null;
    const addCoins = Math.max(0, Math.round(Number(coins) || 0));
    const addRating = Math.max(0, Math.round(Number(rating) || 0));
    const safeRank = Number.isInteger(rank) && rank > 0 ? rank : null;
    try {
      await this.ready();
      await this.pool.query(
        `UPDATE bq_accounts
         SET coins = coins + $2,
             coins_earned = coins_earned + $2,
             rating = rating + $3,
             matches_played = matches_played + 1,
             wins = wins + $4,
             top3 = top3 + $5,
             best_rank = CASE WHEN $6::int IS NOT NULL AND (best_rank IS NULL OR $6::int < best_rank) THEN $6::int ELSE best_rank END,
             updated_at = now()
         WHERE id = $1`,
        [accountId, addCoins, addRating, won ? 1 : 0, top3 ? 1 : 0, safeRank]
      );
      return await this._publicAccount(accountId);
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[accountStore] o‘yin natijasini yozish xatosi:', error?.message || error);
      return null;
    }
  }

  async getLeaderboard(accountId = null, limit = CONFIG.account.leaderboardLimit) {
    const max = Math.min(50, Math.max(1, Math.round(Number(limit) || 50)));
    try {
      await this.ready();
      const res = await this.pool.query(
        `SELECT * FROM bq_accounts
         ORDER BY rating DESC, wins DESC, top3 DESC, created_at ASC, id ASC
         LIMIT $1`,
        [max]
      );
      const top = [];
      for (let i = 0; i < res.rows.length; i += 1) {
        const account = publicAccountFromRow(res.rows[i], await this._ownedFor(res.rows[i].id));
        top.push(leaderboardEntry(account, i + 1));
      }
      const totalRes = await this.pool.query('SELECT COUNT(*)::int AS n FROM bq_accounts');
      const totalPlayers = Number(totalRes.rows[0]?.n) || 0;
      let me = null;
      if (accountId) {
        const myRes = await this.pool.query('SELECT * FROM bq_accounts WHERE id = $1', [accountId]);
        const row = myRes.rows[0];
        if (row) {
          const ahead = await this.pool.query(
            `SELECT COUNT(*)::int AS n FROM bq_accounts
             WHERE (rating > $1)
                OR (rating = $1 AND wins > $2)
                OR (rating = $1 AND wins = $2 AND top3 > $3)
                OR (rating = $1 AND wins = $2 AND top3 = $3 AND created_at < $4)
                OR (rating = $1 AND wins = $2 AND top3 = $3 AND created_at = $4 AND id < $5)`,
            [row.rating, row.wins, row.top3, row.created_at, row.id]
          );
          const account = publicAccountFromRow(row, await this._ownedFor(row.id));
          const rank = (Number(ahead.rows[0]?.n) || 0) + 1;
          me = { ...leaderboardEntry(account, rank), inTop: rank <= max };
        }
      }
      return { top, me, totalPlayers };
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[accountStore] reyting xatosi:', error?.message || error);
      throw new AppError('DB_UNAVAILABLE', DB_UNAVAILABLE_MSG);
    }
  }
}

export function createAccountStore({ databaseUrl } = {}) {
  const url = databaseUrl === undefined ? process.env.DATABASE_URL : databaseUrl;
  if (url && String(url).trim()) return new PostgresAccountStore(url);
  return new MemoryAccountStore();
}
