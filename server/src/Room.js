'use strict';
const config = require('./config');
const progression = require('./progression');
const gamesRegistry = require('./games');
const GameEngine = require('./GameEngine');
const { makeId, sanitizeName } = require('./util');
const { BUDDIES } = require('./content');

const BANDS = ['little', 'middle', 'big'];
const PHOTO_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;

/**
 * A Room = one TV + up to 30 phones. Phases:
 *   lobby → intro → round ⇄ roundEnd → summary → (next game | lobby)
 *   lobby ⇄ zoo   (Zoo Time free play)
 */
class Room {
  constructor(io, code, { zoo, today }) {
    this.io = io;
    this.code = code;
    this.channel = `room:${code}`;
    this.hostToken = makeId('h_');
    this.hostSocketId = null;
    this.players = new Map();
    this.zoo = progression.sanitizeZoo(zoo);
    this.today = today;
    this.pendingStreakBonus = progression.touchStreak(this.zoo, today);
    this.dailyGame = progression.dreamOfTheDay(today, gamesRegistry.ids);
    this.dailyClaimed = false;
    this.settings = { difficulty: 1 };
    this.phase = 'lobby';
    this.engine = null;
    this.lastActivity = Date.now();
  }

  touch() {
    this.lastActivity = Date.now();
  }

  // ---------- messaging ----------
  toHost(event, data) {
    if (this.hostSocketId) this.io.to(this.hostSocketId).emit(event, data);
  }

  toPlayers(event, data) {
    this.io.to(this.channel + ':players').emit(event, data);
  }

  toAll(event, data) {
    this.toHost(event, data);
    this.toPlayers(event, data);
  }

  toPlayer(playerId, event, data) {
    const p = this.players.get(playerId);
    if (p && p.connected && p.socketId) this.io.to(p.socketId).emit(event, data);
  }

  // ---------- players ----------
  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.connected);
  }

  /** Photos are big, so the frequent player-list broadcast leaves them out; the TV caches them by id. */
  publicPlayers(withPhotos = false) {
    return [...this.players.values()].map(({ id, name, buddy, band, connected, photo }) =>
      (withPhotos ? { id, name, buddy, band, connected, photo: photo || null } : { id, name, buddy, band, connected }));
  }

  broadcastPlayers() {
    this.toHost('room:players', this.publicPlayers());
  }

  /** Join or rejoin. Returns { player } or { error }. */
  join(socket, { name, buddy, band, playerId, photo }) {
    this.touch();
    let player = playerId ? this.players.get(String(playerId)) : null;
    if (!player) {
      if (this.players.size >= config.MAX_PLAYERS) {
        // Free a slot from someone who left long ago, if possible.
        const stale = [...this.players.values()].find((p) => !p.connected);
        if (stale) this.players.delete(stale.id);
        else return { error: 'This zoo is full right now (30 friends max).' };
      }
      player = { id: makeId('p_'), joinedAt: Date.now() };
      this.players.set(player.id, player);
    }
    player.name = sanitizeName(name) || player.name || 'Friend';
    player.buddy = BUDDIES.includes(buddy) ? buddy : player.buddy || BUDDIES[this.players.size % BUDDIES.length];
    player.band = BANDS.includes(band) ? band : player.band || 'middle';
    // Selfie avatar: kept in memory only for this room, never written to disk.
    if (photo === null) player.photo = null;
    else if (typeof photo === 'string' && photo.length < 30000 && PHOTO_RE.test(photo)) player.photo = photo;
    player.socketId = socket.id;
    player.connected = true;
    player.leftAt = null;
    socket.join(this.channel + ':players');
    this.broadcastPlayers();
    this.toHost('player:arrived', { id: player.id, name: player.name, buddy: player.buddy, photo: player.photo || null });
    if (this.engine) setTimeout(() => this.engine && this.engine.checkRoundEnd(), 0);
    return { player };
  }

  /** What a (re)joining phone should show right now. */
  stateFor(player) {
    const state = { phase: this.phase, zooOpen: this.phase === 'zoo' };
    if (this.engine && this.phase === 'round') state.pad = this.engine.padFor(player);
    if (this.engine && this.engine.game) state.game = { id: this.engine.game.id, title: this.engine.game.title, emoji: this.engine.game.emoji };
    return state;
  }

  playerDisconnected(socketId) {
    for (const p of this.players.values()) {
      if (p.socketId === socketId && p.connected) {
        p.connected = false;
        p.leftAt = Date.now();
        this.broadcastPlayers();
        if (this.engine) this.engine.checkRoundEnd();
      }
    }
  }

  removePlayer(playerId) {
    const p = this.players.get(playerId);
    if (!p) return;
    this.toPlayer(playerId, 'player:removed', {});
    const sock = p.socketId && this.io.sockets.sockets.get(p.socketId);
    if (sock) sock.leave(this.channel + ':players');
    this.players.delete(playerId);
    this.broadcastPlayers();
    if (this.engine) this.engine.checkRoundEnd();
  }

  /** Drop slots of players who have been gone longer than the grace period. */
  prunePlayers() {
    const now = Date.now();
    let changed = false;
    for (const p of this.players.values()) {
      if (!p.connected && p.leftAt && now - p.leftAt > config.PLAYER_GRACE_MS) {
        this.players.delete(p.id);
        changed = true;
      }
    }
    if (changed) this.broadcastPlayers();
  }

  // ---------- host ----------
  attachHost(socket) {
    clearTimeout(this.hostAwayTimer);
    this.hostSocketId = socket.id;
    socket.join(this.channel + ':host');
    this.touch();
  }

  hostDisconnected() {
    this.hostSocketId = null;
    this.toPlayers('room:hostAway', {});
    // A TV Wi-Fi blip shouldn't end the fun: give it 20 s to come back before returning to the lobby.
    clearTimeout(this.hostAwayTimer);
    this.hostAwayTimer = setTimeout(() => {
      if (this.hostSocketId) return;
      this.stopEngine();
      this.phase = 'lobby';
      this.toPlayers('room:lobby', { zoo: this.zoo });
    }, 20000);
  }

  hostView() {
    return {
      code: this.code,
      phase: this.phase,
      zoo: this.zoo,
      players: this.publicPlayers(true),
      settings: this.settings,
      dailyGame: this.dailyGame,
      dailyClaimed: this.dailyClaimed,
      streakBonus: this.pendingStreakBonus,
      nextGoal: progression.nextGoal(this.zoo),
      games: gamesRegistry.summary,
      catalog: progression.catalog(),
      current: this.engine ? this.engine.snapshot() : null,
    };
  }

  setSettings({ difficulty }) {
    if ([1, 2, 3].includes(difficulty)) this.settings.difficulty = difficulty;
    this.toHost('room:settings', this.settings);
  }

  start({ mode, gameId }) {
    this.touch();
    if (this.engine) return { error: 'A game is already running.' };
    if (this.connectedPlayers().length === 0) return { error: 'Scan the QR code with a phone to join first!' };
    if (mode === 'zoo') return this.openZoo();
    if (mode === 'single' && !gamesRegistry.byId[gameId]) return { error: 'Unknown game.' };
    if (mode !== 'single' && mode !== 'journey') return { error: 'Unknown mode.' };
    this.engine = new GameEngine(this, { mode, gameId });
    this.engine.start();
    return { ok: true };
  }

  openZoo() {
    this.phase = 'zoo';
    this.toAll('zoo:open', {});
    return { ok: true };
  }

  stopEngine() {
    if (this.engine) this.engine.stop();
    this.engine = null;
  }

  /** Called by the engine after the last game, or by the host's Home button. */
  finishSession() {
    this.engine = null;
  }

  goHome() {
    this.stopEngine();
    this.phase = 'lobby';
    this.toAll('room:lobby', { zoo: this.zoo, nextGoal: progression.nextGoal(this.zoo) });
  }

  destroy() {
    clearTimeout(this.hostAwayTimer);
    this.stopEngine();
    this.toAll('room:closed', {});
  }
}

module.exports = Room;
