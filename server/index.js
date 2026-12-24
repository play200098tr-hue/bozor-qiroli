import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server as SocketServer } from 'socket.io';
import { CONFIG } from '../config.js';
import { AppError, RoomManager } from './roomManager.js';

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
  app.use(express.json({ limit: '16kb' }));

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
  const manager = new RoomManager(io, {
    graceMs,
    tickMs: options.tickMs,
    dayDurationMs: options.dayDurationMs,
  });
  const distDir = options.distDir ?? DIST_DIR;

  // ---------- HTTP ----------

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      rooms: manager.rooms.size,
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, error: 'So‘ralgan API yo‘li topilmadi.' });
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
    let response;
    try {
      const result = fn() || {};
      response = { ok: true, ...result };
    } catch (error) {
      if (error instanceof AppError) {
        response = { ok: false, error: { code: error.code, message: error.message } };
      } else {
        console.error(`[socket:${event}]`, error);
        response = { ok: false, error: { code: 'INTERNAL', message: UNEXPECTED_ERROR } };
      }
    }
    if (typeof ack === 'function') ack(response);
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

    socket.on('disconnect', () => {
      manager.handleDisconnect(socket);
    });
  });

  return { app, server, io, manager };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST || '0.0.0.0';
  const { server, io, manager } = createBozorServer();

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
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 1500).unref();
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
