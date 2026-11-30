'use strict';
/**
 * Dream Zoo progression. Stars are only ever ADDED — nothing can be lost.
 * Unlocks are frequent and close together ("one step at a time").
 */
const { WORLDS, ANIMALS, GARDEN_FLOWERS } = require('./content');
const { isDayString, dayDiff, hashString } = require('./util');

const STARTER_ANIMALS = ['cow', 'duck'];

// Unlock order: finish a world before the next one opens, so each world feels like a chapter.
const UNLOCK_ORDER = ANIMALS.map((a) => a.id).filter((id) => !STARTER_ANIMALS.includes(id));

/** Cumulative stars needed for the n-th unlock (0-based): 8, 18, 30, 44, ... (+2 each step) */
function starsForUnlock(n) {
  return 8 * (n + 1) + n * (n + 1);
}

const DECORATIONS = [
  { id: 'flowers', name: 'Flower Beds', emoji: '🌷', stars: 5 },
  { id: 'fountain', name: 'Wishing Fountain', emoji: '⛲', stars: 15 },
  { id: 'rainbow', name: 'Rainbow Arch', emoji: '🌈', stars: 35 },
  { id: 'balloons', name: 'Balloon Party', emoji: '🎈', stars: 60 },
  { id: 'lanterns', name: 'Dream Lanterns', emoji: '🏮', stars: 90 },
  { id: 'carousel', name: 'Carousel', emoji: '🎠', stars: 130 },
  { id: 'castle', name: 'Dream Castle', emoji: '🏰', stars: 200 },
  { id: 'ferris', name: 'Sky Wheel', emoji: '🎡', stars: 300 },
];

// Animations unlocked by number of animals in the zoo.
const ANIMATIONS = [
  { id: 'wander', name: 'Wandering animals', animals: 0 },
  { id: 'dance', name: 'Dance party', animals: 5 },
  { id: 'fireworks', name: 'Star fireworks', animals: 10 },
  { id: 'night', name: 'Firefly night', animals: 15 },
  { id: 'parade', name: 'Grand parade', animals: 20 },
];

const BADGES = [
  { id: 'rainbow', name: 'Rainbow Finders', emoji: '🌈', how: 'Play 8 rounds of Color Hunt', test: (z) => (z.stats.rounds.colorHunt || 0) >= 8 },
  { id: 'animals', name: 'Animal Friends', emoji: '🐾', how: 'Play 8 rounds of Animal Match', test: (z) => (z.stats.rounds.animalMatch || 0) >= 8 },
  { id: 'counters', name: 'Super Counters', emoji: '🔢', how: 'Play 8 rounds of Counting Safari', test: (z) => (z.stats.rounds.countingSafari || 0) >= 8 },
  { id: 'shapes', name: 'Shape Detectives', emoji: '🔷', how: 'Play 8 rounds of Shape Explorer', test: (z) => (z.stats.rounds.shapeExplorer || 0) >= 8 },
  { id: 'kindness', name: 'Kindness Crew', emoji: '💛', how: 'Do 10 kind acts', test: (z) => z.stats.kindnessActs >= 10 },
  { id: 'journey', name: 'Dream Team', emoji: '🚀', how: 'Finish a Dream Journey', test: (z) => z.stats.journeys >= 1 },
  { id: 'steady', name: 'Steady Steps', emoji: '👣', how: 'Play on 3 days in a row', test: (z) => z.streak.best >= 3 },
  { id: 'bigzoo', name: 'Zoo Keepers', emoji: '🏆', how: 'Welcome 12 animals', test: (z) => z.unlocked.length >= 12 },
];

function freshZoo() {
  return {
    version: 1,
    stars: 0,
    unlocked: STARTER_ANIMALS.slice(),
    decorations: [],
    badges: [],
    garden: [], // [{flower, act}]
    stats: { rounds: {}, kindnessActs: 0, journeys: 0, games: 0 },
    streak: { lastDay: null, count: 0, best: 0 },
  };
}

/** Zoo data comes from the TV's localStorage → treat as untrusted and rebuild it defensively. */
function sanitizeZoo(raw) {
  const z = freshZoo();
  if (!raw || typeof raw !== 'object') return z;
  const num = (v, max = 1e6) => (Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), max) : 0);
  z.stars = num(raw.stars);
  // Unlocked animals are always derived from stars, so a save can never be "broken".
  z.unlocked = STARTER_ANIMALS.concat(UNLOCK_ORDER.filter((_, i) => z.stars >= starsForUnlock(i)));
  z.decorations = DECORATIONS.filter((d) => z.stars >= d.stars).map((d) => d.id);
  if (raw.stats && typeof raw.stats === 'object') {
    z.stats.kindnessActs = num(raw.stats.kindnessActs);
    z.stats.journeys = num(raw.stats.journeys);
    z.stats.games = num(raw.stats.games);
    if (raw.stats.rounds && typeof raw.stats.rounds === 'object') {
      for (const k of ['colorHunt', 'animalMatch', 'countingSafari', 'shapeExplorer', 'kindnessQuest']) {
        z.stats.rounds[k] = num(raw.stats.rounds[k]);
      }
    }
  }
  if (Array.isArray(raw.garden)) {
    z.garden = raw.garden
      .slice(-120)
      .filter((g) => g && typeof g === 'object')
      .map((g) => ({ flower: GARDEN_FLOWERS.includes(g.flower) ? g.flower : '🌷', act: String(g.act || '').slice(0, 60) }));
  }
  if (raw.streak && typeof raw.streak === 'object') {
    z.streak.lastDay = isDayString(raw.streak.lastDay) ? raw.streak.lastDay : null;
    z.streak.count = num(raw.streak.count, 3650);
    z.streak.best = num(raw.streak.best, 3650);
  }
  z.badges = BADGES.filter((b) => b.test(z)).map((b) => b.id);
  return z;
}

/**
 * Called when a TV opens a room. Positive-only streak: playing on a new day
 * grows the Dream Tree; missing days simply starts a fresh streak ("Welcome back!").
 * Returns the bonus stars to award at the end of the first game today.
 */
function touchStreak(zoo, today) {
  if (!isDayString(today)) return 0;
  const last = zoo.streak.lastDay;
  if (last === today) return 0;
  const gap = last ? dayDiff(last, today) : null;
  zoo.streak.count = gap === 1 ? zoo.streak.count + 1 : 1;
  zoo.streak.best = Math.max(zoo.streak.best, zoo.streak.count);
  zoo.streak.lastDay = today;
  return Math.min(zoo.streak.count, 3); // 1-3 bonus stars, never more
}

/** Featured game of the day, the same for everyone on that date. */
function dreamOfTheDay(today, gameIds) {
  if (!isDayString(today)) return gameIds[0];
  return gameIds[hashString(today) % gameIds.length];
}

/** Add stars and return everything newly unlocked, for the TV's celebration screen. */
function awardStars(zoo, stars) {
  const before = { unlocked: new Set(zoo.unlocked), decorations: new Set(zoo.decorations), badges: new Set(zoo.badges) };
  zoo.stars += Math.max(0, Math.floor(stars));
  zoo.unlocked = STARTER_ANIMALS.concat(UNLOCK_ORDER.filter((_, i) => zoo.stars >= starsForUnlock(i)));
  zoo.decorations = DECORATIONS.filter((d) => zoo.stars >= d.stars).map((d) => d.id);
  zoo.badges = BADGES.filter((b) => b.test(zoo)).map((b) => b.id);
  return {
    animals: zoo.unlocked.filter((id) => !before.unlocked.has(id)),
    decorations: zoo.decorations.filter((id) => !before.decorations.has(id)),
    badges: zoo.badges.filter((id) => !before.badges.has(id)),
  };
}

/** Where is the team on the Dream Path? */
function nextGoal(zoo) {
  const idx = UNLOCK_ORDER.findIndex((id) => !zoo.unlocked.includes(id));
  if (idx === -1) return null;
  const prev = idx === 0 ? 0 : starsForUnlock(idx - 1);
  return { animal: UNLOCK_ORDER[idx], at: starsForUnlock(idx), from: prev };
}

/** Catalog sent to the TV so it can draw everything without duplicating content. */
function catalog() {
  return {
    worlds: WORLDS,
    animals: ANIMALS.map(({ id, name, emoji, world, sound, food }) => ({ id, name, emoji, world, sound, food })),
    decorations: DECORATIONS,
    animations: ANIMATIONS,
    badges: BADGES.map(({ id, name, emoji, how }) => ({ id, name, emoji, how })),
  };
}

module.exports = {
  STARTER_ANIMALS, UNLOCK_ORDER, DECORATIONS, ANIMATIONS, BADGES,
  starsForUnlock, freshZoo, sanitizeZoo, touchStreak, dreamOfTheDay, awardStars, nextGoal, catalog,
};
