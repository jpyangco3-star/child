'use strict';
/**
 * Dream Zoo Adventure — realtime server.
 * Express (health + optional static client) + Socket.IO (game protocol).
 */
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const QRCode = require('qrcode');
const { Server } = require('socket.io');

const config = require('./config');
const RoomManager = require('./RoomManager');
const { rateLimiter, isDayString } = require('./util');

const app = express();
const corsOrigin = config.CLIENT_ORIGINS.includes('*') ? true : config.CLIENT_ORIGINS;
app.use(cors({ origin: corsOrigin }));
app.disable('x-powered-by');

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: corsOrigin, methods: ['GET', 'POST'] },
  pingInterval: 10000,
  pingTimeout: 8000,
  maxHttpBufferSize: 64 * 1024, // zoo saves are small; refuse giant payloads
});
const rooms = new RoomManager(io);

app.get('/health', (_req, res) => res.json({ ok: true, ...rooms.stats(), uptime: Math.round(process.uptime()) }));

if (config.SERVE_CLIENT) {
  app.use(express.static(path.join(__dirname, '..', '..', 'docs'), { extensions: ['html'] }));
} else {
  app.get('/', (_req, res) => res.send('Dream Zoo Adventure server is running 🦁'));
}

/** Only http(s) URLs are turned into QR codes. */
function safeJoinBase(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (!['http:', 'https:'].includes(u.protocol) || u.href.length > 300) return null;
    u.search = '';
    u.hash = '';
    return u.href;
  } catch {
    return null;
  }
}

const reply = (cb, data) => (typeof cb === 'function' ? cb(data) : undefined);

io.on('connection', (socket) => {
  const allow = rateLimiter(config.RATE_PER_SEC, Math.ceil(config.RATE_PER_SEC * 2.5));
  const ctx = { role: null, room: null, playerId: null };

  /** Wrap handlers with rate limiting + error safety. */
  const on = (event, handler) =>
    socket.on(event, async (data = {}, cb) => {
      if (typeof data !== 'object' || data === null) data = {};
      if (!allow()) return reply(cb, { error: 'Slow down a little, friend! 🐢' });
      try {
        await handler(data, cb);
      } catch (err) {
        console.error(`[${event}]`, err);
        reply(cb, { error: 'Oops! Something went wobbly. Please try again.' });
      }
    });

  const requireHost = () => (ctx.role === 'host' && ctx.room && ctx.room.hostSocketId === socket.id ? ctx.room : null);
  const requirePlayer = () => {
    if (ctx.role !== 'player' || !ctx.room) return null;
    const p = ctx.room.players.get(ctx.playerId);
    return p && p.socketId === socket.id ? p : null;
  };

  // ======== TV / HOST ========
  on('host:create', async ({ zoo, joinBase, today }, cb) => {
    const base = safeJoinBase(joinBase);
    if (!base) return reply(cb, { error: 'Invalid join address.' });
    const room = rooms.create({ zoo, today: isDayString(today) ? today : null });
    if (!room) return reply(cb, { error: 'The zoo is very busy right now. Please try again in a minute.' });
    room.attachHost(socket);
    Object.assign(ctx, { role: 'host', room });
    const joinUrl = `${base}?room=${room.code}`;
    const qr = await QRCode.toDataURL(joinUrl, { margin: 1, width: 360, color: { dark: '#3b2a6b', light: '#ffffff' } });
    room.joinUrl = joinUrl;
    room.qr = qr;
    reply(cb, { ok: true, hostToken: room.hostToken, joinUrl, qr, ...room.hostView() });
  });

  on('host:resume', ({ code, hostToken }, cb) => {
    const room = rooms.get(code);
    if (!room || room.hostToken !== hostToken) return reply(cb, { error: 'Room not found' });
    room.attachHost(socket);
    Object.assign(ctx, { role: 'host', room });
    room.toPlayers('room:hostBack', {});
    reply(cb, { ok: true, hostToken: room.hostToken, joinUrl: room.joinUrl, qr: room.qr, ...room.hostView() });
  });

  on('host:start', ({ mode, gameId }, cb) => {
    const room = requireHost();
    if (!room) return reply(cb, { error: 'Not the host' });
    reply(cb, room.start({ mode, gameId }));
  });

  on('host:skip', (_d, cb) => {
    const room = requireHost();
    if (room && room.engine) room.engine.skipRound();
    reply(cb, { ok: true });
  });

  on('host:home', (_d, cb) => {
    const room = requireHost();
    if (room) room.goHome();
    reply(cb, { ok: true });
  });

  on('host:settings', ({ difficulty }, cb) => {
    const room = requireHost();
    if (room) room.setSettings({ difficulty: Number(difficulty) });
    reply(cb, { ok: true });
  });

  on('host:remove', ({ playerId }, cb) => {
    const room = requireHost();
    if (room) room.removePlayer(String(playerId));
    reply(cb, { ok: true });
  });

  // ======== PHONE / PLAYER ========
  on('player:join', ({ code, name, buddy, band, playerId, photo }, cb) => {
    const room = rooms.get(code);
    if (!room) return reply(cb, { error: "We couldn't find that zoo. Check the letters on the TV!" });
    if (ctx.room && ctx.room !== room && ctx.playerId) ctx.room.playerDisconnected(socket.id);
    const res = room.join(socket, { name, buddy, band, playerId, photo });
    if (res.error) return reply(cb, res);
    Object.assign(ctx, { role: 'player', room, playerId: res.player.id });
    const p = res.player;
    reply(cb, { ok: true, player: { id: p.id, name: p.name, buddy: p.buddy, band: p.band, hasPhoto: !!p.photo }, code: room.code, hostOnline: !!room.hostSocketId, state: room.stateFor(p) });
  });

  on('player:answer', ({ roundId, choiceId, extra }, cb) => {
    const p = requirePlayer();
    if (!p || !ctx.room.engine) return reply(cb, { ok: false, stale: true });
    ctx.room.touch();
    reply(cb, ctx.room.engine.answer(p, { roundId, choiceId, extra }));
  });

  on('player:cheer', (_d, cb) => {
    const p = requirePlayer();
    if (p) ctx.room.toHost('player:cheer', { id: p.id, name: p.name, buddy: p.buddy });
    reply(cb, { ok: true });
  });

  on('zoo:action', ({ action }, cb) => {
    const p = requirePlayer();
    if (!p || ctx.room.phase !== 'zoo') return reply(cb, { ok: false });
    if (!['feed', 'pet', 'dance', 'cheer'].includes(action)) return reply(cb, { ok: false });
    ctx.room.touch();
    ctx.room.toHost('zoo:action', { id: p.id, name: p.name, buddy: p.buddy, action });
    reply(cb, { ok: true });
  });

  on('player:leave', (_d, cb) => {
    const p = requirePlayer();
    if (p) ctx.room.removePlayer(p.id);
    Object.assign(ctx, { role: null, room: null, playerId: null });
    reply(cb, { ok: true });
  });

  socket.on('disconnect', () => {
    if (!ctx.room) return;
    if (ctx.role === 'host' && ctx.room.hostSocketId === socket.id) ctx.room.hostDisconnected();
    if (ctx.role === 'player') ctx.room.playerDisconnected(socket.id);
  });
});

server.listen(config.PORT, () => {
  console.log(`🦁 Dream Zoo server listening on :${config.PORT}  (CORS: ${config.CLIENT_ORIGINS.join(', ')})`);
});

module.exports = { app, server, io, rooms };
