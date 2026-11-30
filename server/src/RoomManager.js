'use strict';
const config = require('./config');
const Room = require('./Room');
const { makeCode } = require('./util');

class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.reaper = setInterval(() => this.reap(), 30 * 1000);
    this.reaper.unref();
  }

  create(opts) {
    if (this.rooms.size >= config.MAX_ROOMS) this.reap(true);
    if (this.rooms.size >= config.MAX_ROOMS) return null;
    let code;
    do code = makeCode(4); while (this.rooms.has(code));
    const room = new Room(this.io, code, opts);
    this.rooms.set(code, room);
    return room;
  }

  get(code) {
    return this.rooms.get(String(code || '').toUpperCase().trim());
  }

  /** Remove idle rooms and stale player slots. */
  reap(aggressive = false) {
    const now = Date.now();
    const idleMs = aggressive ? config.ROOM_IDLE_MS / 3 : config.ROOM_IDLE_MS;
    for (const [code, room] of this.rooms) {
      room.prunePlayers();
      const empty = !room.hostSocketId && room.connectedPlayers().length === 0;
      if (now - room.lastActivity > idleMs || (empty && now - room.lastActivity > 5 * 60 * 1000)) {
        room.destroy();
        this.rooms.delete(code);
      }
    }
  }

  stats() {
    let players = 0;
    for (const r of this.rooms.values()) players += r.connectedPlayers().length;
    return { rooms: this.rooms.size, players };
  }
}

module.exports = RoomManager;
