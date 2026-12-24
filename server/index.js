import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server as SocketServer } from 'socket.io';
import { CONFIG } from '../config.js';
import { AppError, RoomManager, validateProfile } from './roomManager.js';
import { createAccountStore } from './accountStore.js';
import { COSMETICS, COSMETIC_CATEGORIES, COSMETIC_SLOTS } from '../cosmetics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const UNEXPECTED_ERROR = 'Serverda kutilmagan xatolik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring.';

/**
 * HTTP + Socket.IO xizmatini yaratadi (tinglashni boshlamaydi).
 * Testlar ham shu funksiyadan foydalanadi.
 */
export function createBozorServer(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Profil rasmi data-URL bo‘lishi mumkin (128x128 JPEG), shuning uchun biroz kengroq.
  app.use(express.json({ limit: '128kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  const server = http.createServer(app);

  const corsOrigin = options.corsOrigin ?? process.env.CLIENT_ORIGIN;
  const ioOptions = {
    serveClient: false,
    pingInterval: 20000,
    pingTimeout: 20000,
  };
  if (corsOrigin) {
    const origins = corsOrigin.split(',').map((s) => s.trim()).filter(Boolean);
    ioOptions.cors = { origin: origins, methods: ['GET', 'POST'] };
  }

  const io = new SocketServer(server, ioOptions);
  const envGrace = Number(process.env.RECONNECT_GRACE_MS);
  const graceMs =
    options.graceMs ?? (Number.isFinite(envGrace) && envGrace > 0 ? envGrace : CONFIG.room.reconnectGraceMs);
  const accountStore = options.accountStore ?? createAccountStore({ databaseUrl: options.databaseUrl });
  const manager = new RoomManager(io, {
    graceMs,
    tickMs: options.tickMs,
    dayDurationMs: options.dayDurationMs,
    accountStore,
  });
  const distDir = options.distDir ?? DIST_DIR;

  // ---------- HTTP ----------

  const bearerToken = (req) => {
    const raw = req.headers.authorization;
    if (typeof raw !== 'string') return '';
    const match = raw.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : '';
  };

  const requireAccount = async (req) => {
    const token = bearerToken(req);
    if (!token) throw new AppError('NOT_AUTHENTICATED', 'Avval hisobingizga kiring yoki ro‘yxatdan o‘ting.');
    const account = await accountStore.getSessionAccount(token);
    if (!account) {
      throw new AppError('SESSION_EXPIRED', 'Hisob sessiyasi tugagan. Qaytadan kiring.');
    }
    return { token, account };
  };

  const httpStatusFor = (code) => {
    if (code === 'DB_UNAVAILABLE') return 503;
    if (code === 'NOT_AUTHENTICATED' || code === 'SESSION_EXPIRED' || code === 'BAD_CREDENTIALS') return 401;
    if (code === 'NOT_FOUND' || code === 'ACCOUNT_NOT_FOUND') return 404;
    if (code === 'USERNAME_TAKEN' || code === 'ALREADY_OWNED') return 409;
    if (code === 'NOT_ENOUGH_COINS') return 402;
    return 400;
  };

  const apiRoute = (fn) => async (req, res) => {
    try {
      const data = (await fn(req)) || {};
      res.json({ ok: true, ...data });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(httpStatusFor(error.code)).json({
          ok: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      console.error('[api] kutilmagan xatolik:', error);
      res.status(500).json({ ok: false, error: { code: 'INTERNAL', message: UNEXPECTED_ERROR } });
    }
  };

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      rooms: manager.rooms.size,
      accounts: accountStore.kind || 'memory',
      accountsReady: accountStore.isReady(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // ---------- 6-bosqich: hisoblar, profil, Moda uyi, reyting ----------

  app.post(
    '/api/account/register',
    apiRoute(async (req) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const profile = validateProfile(body.profile);
      return accountStore.register({
        username: body.username,
        password: body.password,
        profile,
      });
    })
  );

  app.post(
    '/api/account/login',
    apiRoute(async (req) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      return accountStore.login({ username: body.username, password: body.password });
    })
  );

  app.post(
    '/api/account/logout',
    apiRoute(async (req) => {
      const token = bearerToken(req);
      if (token) await accountStore.logout(token);
      return {};
    })
  );

  app.get(
    '/api/account/me',
    apiRoute(async (req) => {
      const { account } = await requireAccount(req);
      return { account };
    })
  );

  app.put(
    '/api/account/profile',
    apiRoute(async (req) => {
      const { account } = await requireAccount(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const profile = validateProfile(body.profile);
      const updated = await accountStore.updateProfile(account.id, profile);
      if (updated) manager.syncAccount(updated);
      return { account: updated };
    })
  );

  app.get(
    '/api/shop/catalog',
    apiRoute(async () => ({
      slots: COSMETIC_SLOTS,
      categories: COSMETIC_CATEGORIES,
      items: COSMETICS,
    }))
  );

  app.post(
    '/api/shop/purchase',
    apiRoute(async (req) => {
      const { account } = await requireAccount(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await accountStore.purchaseCosmetic(account.id, body.itemId);
      if (result.account) manager.syncAccount(result.account);
      return result;
    })
  );

  app.post(
    '/api/shop/equip',
    apiRoute(async (req) => {
      const { account } = await requireAccount(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await accountStore.equipCosmetic(account.id, body.itemId);
      if (result.account) manager.syncAccount(result.account);
      return result;
    })
  );

  app.get(
    '/api/leaderboard',
    apiRoute(async (req) => {
      const token = bearerToken(req);
      let accountId = null;
      if (token) {
        try {
          const account = await accountStore.getSessionAccount(token);
          accountId = account ? account.id : null;
        } catch (error) {
          if (error instanceof AppError && error.code === 'DB_UNAVAILABLE') throw error;
          accountId = null;
        }
      }
      const limitRaw = Number(req.query.limit);
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : CONFIG.account.leaderboardLimit;
      const board = await accountStore.getLeaderboard(accountId, limit);
      return board;
    })
  );

  app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'So‘ralgan API yo‘li topilmadi.' } });
  });

  const indexFile = path.join(distDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (/[\\/]assets[\\/]/.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    // SPA fallback (Express 4 va 5 bilan bir xil ishlaydi)
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexFile);
    });
  } else {
    app.use((req, res) => {
      res
        .status(200)
        .type('text/plain; charset=utf-8')
        .send('Bozor Qiroli serveri ishlayapti. Mijozni yig‘ish uchun: npm run build');
    });
  }

  // ---------- Socket.IO ----------

  function send(socket, event, ack, fn) {
    Promise.resolve()
      .then(() => fn())
      .then(
        (result) => {
          if (typeof ack === 'function') ack({ ok: true, ...(result || {}) });
        },
        (error) => {
          let response;
          if (error instanceof AppError) {
            response = { ok: false, error: { code: error.code, message: error.message } };
          } else {
            console.error(`[socket:${event}]`, error);
            response = { ok: false, error: { code: 'INTERNAL', message: UNEXPECTED_ERROR } };
          }
          if (typeof ack === 'function') ack(response);
        }
      );
  }

  function payloadOf(raw) {
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  io.on('connection', (socket) => {
    socket.data.membership = null;
    socket.emit('rooms:list', manager.listRooms());

    socket.on('rooms:list:request', () => {
      socket.emit('rooms:list', manager.listRooms());
    });

    socket.on('room:create', (raw, ack) => {
      const payload = payloadOf(raw);
      send(socket, 'room:create', ack, () => manager.createRoom(socket, payload));
    });

    socket.on('room:join', (raw, ack) => {
      const payload = payloadOf(raw);
      send(socket, 'room:join', ack, () => manager.joinRoom(socket, payload));
    });

    socket.on('room:rejoin', (raw, ack) => {
      const payload = payloadOf(raw);
      send(socket, 'room:rejoin', ack, () => manager.rejoinRoom(socket, payload));
    });

    socket.on('account:link', (raw, ack) => {
      const payload = payloadOf(raw);
      send(socket, 'account:link', ack, () => manager.linkAccount(socket, payload));
    });

    socket.on('account:unlink', (raw, ack) => {
      send(socket, 'account:unlink', ack, () => manager.unlinkAccount(socket));
    });

    socket.on('room:leave', (raw, ack) => {
      send(socket, 'room:leave', ack, () => manager.leaveRoom(socket));
    });

    socket.on('room:close', (raw, ack) => {
      send(socket, 'room:close', ack, () => manager.closeRoom(socket));
    });

    socket.on('room:ready', (raw, ack) => {
      const payload = payloadOf(raw);
      send(socket, 'room:ready', ack, () => manager.setReady(socket, payload));
    });

    socket.on('room:chat', (raw, ack) => {
      const payload = payloadOf(raw);
      send(socket, 'room:chat', ack, () => manager.sendChat(socket, payload));
    });

    socket.on('room:kick', (raw, ack) => {
      const payload = payloadOf(raw);
      send(socket, 'room:kick', ack, () => manager.kickPlayer(socket, payload));
    });

    socket.on('room:addBot', (raw, ack) => {
      send(socket, 'room:addBot', ack, () => manager.addBot(socket));
    });

    socket.on('room:start', (raw, ack) => {
      send(socket, 'room:start', ack, () => manager.startRoom(socket));
    });

    // 2-bosqich: harakat kirishi (ack talab qilmaydi, noto‘g‘ri ma’lumot e’tiborsiz qoldiriladi)
    socket.on('game:input', (raw) => {
      manager.handleInput(socket, payloadOf(raw));
    });

    // 3-bosqich: auktsion, tokcha va narx amallari
    socket.on('game:auction:buy', (raw, ack) => {
      send(socket, 'game:auction:buy', ack, () => manager.buyAuctionLot(socket, payloadOf(raw)));
    });

    socket.on('game:stall:stock', (raw, ack) => {
      send(socket, 'game:stall:stock', ack, () => manager.stockShelf(socket, payloadOf(raw)));
    });

    socket.on('game:stall:price', (raw, ack) => {
      send(socket, 'game:stall:price', ack, () => manager.setShelfPrice(socket, payloadOf(raw)));
    });

    // 6-bosqich: Moda uyi xaridi va kiyish (server joylashuvni tekshiradi)
    socket.on('shop:purchase', (raw, ack) => {
      send(socket, 'shop:purchase', ack, () => manager.shopPurchase(socket, payloadOf(raw)));
    });

    socket.on('shop:equip', (raw, ack) => {
      send(socket, 'shop:equip', ack, () => manager.shopEquip(socket, payloadOf(raw)));
    });

    socket.on('disconnect', () => {
      manager.handleDisconnect(socket);
    });
  });

  return { app, server, io, manager, accountStore };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST || '0.0.0.0';
  const { server, io, manager, accountStore } = createBozorServer();

  server.listen(port, host, () => {
    console.log(`Bozor Qiroli serveri ${port}-portda ishlayapti (http://localhost:${port}).`);
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} qabul qilindi, server yopilmoqda…`);
    for (const room of manager.rooms.values()) {
      for (const player of room.players.values()) manager._clearPlayerTimer(player);
    }
    io.close(() => {
      Promise.resolve()
        .then(() => accountStore.close?.())
        .catch(() => {})
        .finally(() => {
          server.close(() => process.exit(0));
          setTimeout(() => process.exit(0), 1500).unref();
        });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
