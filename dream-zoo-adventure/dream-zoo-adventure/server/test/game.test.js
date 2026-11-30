'use strict';
// End-to-end protocol test: 1 TV + 3 phones play every microgame through the real server.
process.env.PORT = '3999';
process.env.TIME_SCALE = '0.02';
process.env.SERVE_CLIENT = 'false';
process.env.RATE_PER_SEC = '500';
const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const progression = require('../src/progression');
const { server } = require('../src/index');

const URL = 'http://localhost:3999';
const call = (s, ev, data) => new Promise((res) => s.emit(ev, data, res));
const once = (s, ev) => new Promise((res) => s.once(ev, res));

test('progression: stars only grow and unlocks are derived', () => {
  const z = progression.freshZoo();
  assert.deepStrictEqual(z.unlocked, ['cow', 'duck']);
  const u = progression.awardStars(z, 20);
  assert.strictEqual(u.animals.length, 2); // 8 and 18
  const tampered = progression.sanitizeZoo({ stars: -5, unlocked: ['dragon'], garden: 'x' });
  assert.strictEqual(tampered.stars, 0);
  assert.deepStrictEqual(tampered.unlocked, ['cow', 'duck']);
});

test('full cooperative session for all five games', async (t) => {
  const host = connect(URL, { transports: ['websocket'] });
  const created = await call(host, 'host:create', { zoo: null, joinBase: 'http://localhost/play.html', today: '2026-11-30' });
  assert.ok(created.ok, JSON.stringify(created));
  assert.match(created.code, /^[A-Z]{4}$/);
  assert.ok(created.qr.startsWith('data:image/png'));

  const phones = [];
  for (const [i, band] of ['little', 'middle', 'big'].entries()) {
    const s = connect(URL, { transports: ['websocket'] });
    const j = await call(s, 'player:join', { code: created.code.toLowerCase(), name: `Kid${i}<script>`, buddy: '🐶', band });
    assert.ok(j.ok);
    assert.strictEqual(j.player.name, `Kid${i}script`);
    // Phones answer: first a wrong choice when possible (gentle retry), then the right one by trying all.
    s.on('round:pad', async (pad) => {
      assert.ok(!('answerId' in pad), 'answers must never reach phones');
      if (pad.kind === 'found') return call(s, 'player:answer', { roundId: pad.roundId, choiceId: 'found', extra: 'toy' });
      if (pad.kind === 'kind') return call(s, 'player:answer', { roundId: pad.roundId, choiceId: 'done', extra: 'mom' });
      for (const c of pad.choices) {
        const r = await call(s, 'player:answer', { roundId: pad.roundId, choiceId: c.id });
        if (r.ok || r.stale) break;
        assert.ok(r.hint, JSON.stringify(r));
      }
    });
    phones.push(s);
  }
  // pad size follows age band
  const sizes = {};
  phones.forEach((s, i) => s.once('round:pad', (p) => (sizes[i] = p.choices.length)));

  let zoo;
  for (const gameId of ['animalMatch', 'colorHunt', 'countingSafari', 'shapeExplorer', 'kindnessQuest']) {
    const ends = [];
    host.on('round:end', (e) => ends.push(e));
    const done = once(host, 'game:end');
    const r = await call(host, 'host:start', { mode: 'single', gameId });
    assert.ok(r.ok, JSON.stringify(r));
    const end = await done;
    host.off('round:end');
    assert.strictEqual(ends.length, 4);
    for (const e of ends) assert.strictEqual(e.stars, 3, `${gameId}: everyone helped → 3 stars`);
    assert.ok(end.starsEarned >= 12);
    zoo = end.zoo;
  }
  assert.strictEqual(sizes[0], 2, 'little band sees 2 animal choices');
  assert.strictEqual(sizes[2], 4, 'big band sees 4 animal choices');
  assert.ok(zoo.stars >= 60);
  assert.ok(zoo.unlocked.length > 2);
  assert.strictEqual(zoo.stats.kindnessActs, 12);
  assert.strictEqual(zoo.garden.length, 12);

  // Rounds still end (and still earn a star) when nobody answers.
  phones.forEach((s) => s.removeAllListeners('round:pad'));
  const ended = once(host, 'round:end');
  await call(host, 'host:start', { mode: 'single', gameId: 'shapeExplorer' });
  const e = await ended;
  assert.strictEqual(e.stars, 1);
  assert.strictEqual(e.reason, 'time');
  await call(host, 'host:home', {});

  for (const s of [host, ...phones]) s.close();
});

test('dream journey plays all five games then celebrates', async () => {
  const host = connect(URL, { transports: ['websocket'] });
  const created = await call(host, 'host:create', { zoo: null, joinBase: 'https://example.github.io/dz/play.html', today: '2026-11-30' });
  const kid = connect(URL, { transports: ['websocket'] });
  await call(kid, 'player:join', { code: created.code, name: 'Ava', buddy: '🐰', band: 'middle' });
  kid.on('round:pad', async (pad) => {
    if (pad.kind === 'found' || pad.kind === 'kind') return call(kid, 'player:answer', { roundId: pad.roundId, choiceId: pad.kind === 'found' ? 'found' : 'done', extra: 'other' });
    for (const c of pad.choices) { const r = await call(kid, 'player:answer', { roundId: pad.roundId, choiceId: c.id }); if (r.ok || r.stale) break; }
  });
  const ends = [];
  const finished = new Promise((res) => host.on('game:end', (e) => { ends.push(e); if (e.journey.done) res(e); }));
  assert.ok((await call(host, 'host:start', { mode: 'journey' })).ok);
  const last = await finished;
  assert.strictEqual(ends.length, 5);
  assert.deepStrictEqual(new Set(ends.map((e) => e.gameId)).size, 5);
  assert.ok(last.zoo.badges.includes('journey'));
  assert.ok(last.breakdown.some((b) => /Journey/.test(b.label)));
  host.close(); kid.close();
});

test.after(() => server.close());
