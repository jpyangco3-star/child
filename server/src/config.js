'use strict';
// Central server configuration. All values can be overridden with env vars on Render.
const int = (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);

const TIME_SCALE = Number(process.env.TIME_SCALE) > 0 ? Number(process.env.TIME_SCALE) : 1;
const scale = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * TIME_SCALE)]));

module.exports = {
  TIME_SCALE,
  PORT: int(process.env.PORT, 3000),
  // Comma-separated list of allowed frontend origins, e.g. "https://you.github.io".
  // "*" allows any origin (fine for local dev; set it explicitly in production).
  CLIENT_ORIGINS: (process.env.CLIENT_ORIGIN || '*').split(',').map((s) => s.trim()).filter(Boolean),
  // Serve ../docs (the frontend) statically (handy for local dev / single-host deploys).
  SERVE_CLIENT: process.env.SERVE_CLIENT !== 'false',
  RATE_PER_SEC: int(process.env.RATE_PER_SEC, 8), // events per second per socket (burst = 2.5x)
  MAX_PLAYERS: int(process.env.MAX_PLAYERS, 30),
  MAX_ROOMS: int(process.env.MAX_ROOMS, 500),
  ROOM_IDLE_MS: int(process.env.ROOM_IDLE_MINUTES, 30) * 60 * 1000,
  PLAYER_GRACE_MS: 2 * 60 * 1000, // keep a disconnected player's slot this long
  ROUNDS_PER_GAME: int(process.env.ROUNDS_PER_GAME, 4),
  // TIME_SCALE < 1 speeds everything up (used by the automated tests).
  TIMING: scale({
    introMs: 4500,
    roundEndMs: 4000,
    finishLineMs: 5000, // after the Team Meter fills, others still get a moment to help
    betweenGamesMs: 7000,
  }),
};
