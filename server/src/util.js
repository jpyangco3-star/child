'use strict';

// Room codes avoid vowels (no accidental words) and look-alike letters (no I/O/0/1).
const CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function pick(arr) {
  return arr[randomInt(arr.length)];
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick `n` distinct items, optionally excluding some. */
function sample(arr, n, exclude = []) {
  return shuffle(arr.filter((x) => !exclude.includes(x))).slice(0, n);
}

function makeCode(len = 4) {
  let s = '';
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

function makeId(prefix = '') {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

const BLOCKLIST = ['poop', 'stupid', 'dumb', 'hate', 'kill', 'butt', 'idiot', 'ugly'];

/** Children's names: first names / nicknames only, letters + spaces, max 12 chars. */
function sanitizeName(raw) {
  let name = String(raw || '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
  if (BLOCKLIST.some((w) => name.toLowerCase().includes(w))) name = '';
  return name;
}

function isDayString(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function dayDiff(a, b) {
  // whole days between two YYYY-MM-DD strings
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Simple per-socket token bucket to stop accidental (or toddler!) button mashing floods. */
function rateLimiter(perSecond = 8, burst = 16) {
  let tokens = burst;
  let last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

module.exports = { randomInt, pick, shuffle, sample, makeCode, makeId, sanitizeName, isDayString, dayDiff, hashString, rateLimiter };
