'use strict';
/**
 * GameEngine runs one play session (a single microgame or a 5-game Dream Journey)
 * inside a Room. It is fully server-authoritative: correct answers never leave
 * the server; phones only receive the choices to show.
 *
 * Cooperative loop per round:
 *   prompt → each player's first correct answer fills the shared Team Meter →
 *   the round WAITS until every connected player has chosen (wrong taps can retry,
 *   with a hint glow after two tries) → everyone celebrates together.
 *   Grown-ups can skip with ⏭; a long safety limit prevents a stuck room.
 */
const config = require('./config');
const gamesRegistry = require('./games');
const progression = require('./progression');
const { shuffle } = require('./util');

class GameEngine {
  constructor(room, { mode, gameId }) {
    this.room = room;
    this.mode = mode; // 'journey' | 'single'
    this.queue = mode === 'journey' ? shuffle(gamesRegistry.ids) : [gameId];
    this.gameIndex = -1;
    this.game = null;
    this.round = null;
    this.roundIndex = 0;
    this.gameStars = 0;
    this.timers = new Set();
    this.stopped = false;
  }

  // ---------- timers ----------
  later(ms, fn) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.stopped) fn();
    }, ms);
    this.timers.add(t);
    return t;
  }

  clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  stop() {
    this.stopped = true;
    this.clearTimers();
  }

  /** Lets a reconnecting TV pick up exactly where the game is. */
  snapshot() {
    const inRound = this.round && !this.round.ended && this.room.phase === 'round';
    return {
      intro: this.lastIntro || null,
      round: inRound ? { ...this.lastRoundStart, helped: this.helpedCount(), meterFull: this.round.meterFull } : null,
    };
  }

  // ---------- game flow ----------
  start() {
    this.nextGame();
  }

  nextGame() {
    this.gameIndex += 1;
    const id = this.queue[this.gameIndex];
    this.game = gamesRegistry.byId[id];
    this.roundIndex = 0;
    this.gameStars = 0;
    this.used = new Set(); // avoid repeating content within a game
    this.room.phase = 'intro';
    this.lastIntro = {
      gameId: this.game.id,
      title: this.game.title,
      emoji: this.game.emoji,
      howTo: this.game.howTo,
      kind: this.game.kind,
      journey: this.mode === 'journey' ? { index: this.gameIndex, total: this.queue.length } : null,
      isDreamOfTheDay: this.game.id === this.room.dailyGame,
      introMs: config.TIMING.introMs,
    };
    this.room.toAll('game:intro', this.lastIntro);
    this.later(config.TIMING.introMs, () => this.startRound());
  }

  startRound() {
    const g = this.game;
    const data = g.createRound({
      difficulty: this.room.settings.difficulty,
      used: this.used,
      roundIndex: this.roundIndex,
    });
    const total = Math.max(1, this.room.connectedPlayers().length);
    this.round = {
      id: `${g.id}-${this.gameIndex}-${this.roundIndex}-${Date.now().toString(36)}`,
      data,
      helped: new Map(), // playerId -> { tries, ok }
      pads: new Map(), // playerId -> pad payload (kept for reconnects)
      goal: Math.max(1, Math.ceil(total * g.goalRatio)),
      meterFull: false,
      ended: false,
      startedAt: Date.now(),
    };
    this.room.phase = 'round';

    this.lastRoundStart = {
      roundId: this.round.id,
      gameId: g.id,
      index: this.roundIndex,
      rounds: config.ROUNDS_PER_GAME,
      prompt: data.tv,
      say: data.say,
      goal: this.round.goal,
      total,
      waitingFor: this.waitingFor(),
    };
    this.room.toHost('round:start', this.lastRoundStart);
    for (const p of this.room.connectedPlayers()) this.sendPad(p);

    if (config.ROUND_SAFETY_MS > 0) {
      this.round.timer = this.later(Math.round(config.ROUND_SAFETY_MS * config.TIME_SCALE), () => this.endRound('time'));
    }
  }

  padFor(player) {
    if (!this.round) return null;
    let pad = this.round.pads.get(player.id);
    if (!pad) {
      pad = { roundId: this.round.id, gameId: this.game.id, ...this.round.data.padFor(player.band) };
      this.round.pads.set(player.id, pad);
    }
    const h = this.round.helped.get(player.id);
    return { ...pad, alreadyHelped: !!(h && h.ok) };
  }

  sendPad(player) {
    if (this.room.phase !== 'round' || !this.round || this.round.ended) return;
    this.room.toPlayer(player.id, 'round:pad', this.padFor(player));
  }

  /** A player answered (or confirmed a real-world action). Returns the result for the ack. */
  answer(player, { roundId, choiceId, extra }) {
    const r = this.round;
    if (!r || r.ended || roundId !== r.id) return { ok: false, stale: true };
    const entry = r.helped.get(player.id) || { tries: 0, ok: false };
    if (entry.ok) return { ok: true, already: true };

    const ex = typeof extra === 'string' ? extra.slice(0, 20) : extra && typeof extra === 'object' ? extra : undefined;
    const result = r.data.check(String(choiceId || ''), ex);
    entry.tries += 1;
    r.helped.set(player.id, entry);

    if (!result.ok) {
      // Gentle scaffolding: after two tries the right answer softly glows on that phone.
      const glow = entry.tries >= 2 && r.data.answerId ? r.data.answerId : null;
      return { ok: false, hint: result.hint || "Let's look again!", glow, seen: result.seen, tries: entry.tries };
    }

    entry.ok = true;
    if (result.kindness) {
      const zoo = this.room.zoo;
      zoo.stats.kindnessActs += 1;
      zoo.garden.push({ flower: result.tvExtra.flower, act: result.kindness.act });
      if (zoo.garden.length > 120) zoo.garden.shift();
    }

    const helpedCount = this.helpedCount();
    this.room.toHost('round:progress', {
      roundId: r.id,
      helped: helpedCount,
      goal: r.goal,
      total: this.room.connectedPlayers().length,
      helper: { id: player.id, name: player.name, buddy: player.buddy },
      extra: result.tvExtra || null,
      waitingFor: this.waitingFor(),
    });
    this.checkRoundEnd();
    return { ok: true };
  }

  /** Who still needs to choose (shown gently on the TV). */
  waitingFor() {
    const r = this.round;
    if (!r) return [];
    return this.room.connectedPlayers().filter((p) => !r.helped.get(p.id)?.ok).map((p) => ({ id: p.id, name: p.name, buddy: p.buddy }));
  }

  helpedCount() {
    let n = 0;
    for (const h of this.round.helped.values()) if (h.ok) n++;
    return n;
  }

  /** Called after answers and whenever players join/leave. The round only ends when everyone has chosen. */
  checkRoundEnd() {
    const r = this.round;
    if (!r || r.ended || this.room.phase !== 'round') return;
    const connected = this.room.connectedPlayers();
    const everyone = connected.length > 0 && connected.every((p) => r.helped.get(p.id)?.ok);
    if (everyone) return this.later(900, () => this.endRound('everyone')); // a beat to see the last helper arrive
    if (!r.meterFull && this.helpedCount() >= r.goal) {
      r.meterFull = true;
      this.room.toHost('round:meterFull', { roundId: r.id });
    }
    this.room.toHost('round:waiting', { roundId: r.id, waitingFor: this.waitingFor(), total: connected.length });
  }

  skipRound() {
    if (this.room.phase === 'round') this.endRound('skip');
  }

  endRound(reason) {
    const r = this.round;
    if (!r || r.ended) return;
    r.ended = true;
    const helped = this.helpedCount();
    const connected = this.room.connectedPlayers();
    const everyone = reason === 'everyone' || (connected.length > 0 && connected.every((p) => r.helped.get(p.id)?.ok));
    const meterFull = r.meterFull || helped >= r.goal;
    // Every round earns at least one star: trying together is what counts.
    const stars = 1 + (meterFull ? 1 : 0) + (everyone ? 1 : 0);
    this.gameStars += stars;
    const zoo = this.room.zoo;
    zoo.stats.rounds[this.game.id] = (zoo.stats.rounds[this.game.id] || 0) + 1;

    this.room.phase = 'roundEnd';
    this.room.toAll('round:end', {
      roundId: r.id,
      reason,
      stars,
      meterFull,
      everyone,
      helped,
      reveal: r.data.reveal,
      last: this.roundIndex + 1 >= config.ROUNDS_PER_GAME,
    });

    this.later(config.TIMING.roundEndMs, () => {
      this.roundIndex += 1;
      if (this.roundIndex < config.ROUNDS_PER_GAME) this.startRound();
      else this.endGame();
    });
  }

  endGame() {
    const room = this.room;
    const zoo = room.zoo;
    const breakdown = [{ label: 'Teamwork stars', emoji: '⭐', stars: this.gameStars }];

    if (this.game.id === room.dailyGame && !room.dailyClaimed) {
      room.dailyClaimed = true;
      breakdown.push({ label: 'Dream of the Day', emoji: '🌞', stars: 2 });
    }
    if (room.pendingStreakBonus > 0) {
      breakdown.push({ label: `Dream Streak · day ${zoo.streak.count}`, emoji: '🌳', stars: room.pendingStreakBonus });
      room.pendingStreakBonus = 0;
    }
    const journeyDone = this.mode === 'journey' && this.gameIndex + 1 >= this.queue.length;
    if (journeyDone) {
      zoo.stats.journeys += 1;
      breakdown.push({ label: 'Dream Journey complete', emoji: '🚀', stars: 3 });
    }
    zoo.stats.games += 1;

    const total = breakdown.reduce((s, b) => s + b.stars, 0);
    const unlocks = progression.awardStars(zoo, total);
    const hasMore = this.mode === 'journey' && !journeyDone;
    const unlockCount = unlocks.animals.length + unlocks.decorations.length + unlocks.badges.length;
    // Give the TV time to celebrate each new unlock before the next game starts.
    const waitMs = config.TIMING.betweenGamesMs + Math.min(unlockCount, 4) * 2500;

    room.phase = 'summary';
    room.toAll('game:end', {
      gameId: this.game.id,
      title: this.game.title,
      starsEarned: total,
      breakdown,
      unlocks,
      zoo,
      nextGoal: progression.nextGoal(zoo),
      journey: this.mode === 'journey' ? { index: this.gameIndex, total: this.queue.length, done: journeyDone } : null,
      nextInMs: hasMore ? waitMs : null,
    });

    if (hasMore) this.later(waitMs, () => this.nextGame());
    else room.finishSession();
  }
}

module.exports = GameEngine;
