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
const { classify, judge } = require('../src/color');
const { COLORS } = require('../src/content');
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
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

test('color judge: every game colour is recognised, and wrong colours are rejected', () => {
  for (const c of COLORS) assert.strictEqual(classify(hexRgb(c.hex)), c.id, c.id);
  const many = (hex) => Array.from({ length: 64 }, () => hexRgb(hex));
  assert.ok(judge(many('#3a86ff'), 'blue').match);
  assert.ok(!judge(many('#38c172'), 'blue').match);
  // an object covering ~40% of the frame on a beige background still counts
  const mixed = [...Array.from({ length: 26 }, () => [200, 40, 40]), ...Array.from({ length: 38 }, () => [225, 210, 190])];
  assert.ok(judge(mixed, 'red').match);
  assert.strictEqual(judge(many('#38c172'), 'red').topName, 'Green');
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
    const j = await call(s, 'player:join', { code: created.code.toLowerCase(), name: `Kid${i}<script>`, buddy: '🐶', band, photo: i === 0 ? 'data:image/jpeg;base64,AAAA' : 'javascript:alert(1)' });
    assert.strictEqual(j.player.hasPhoto, i === 0, 'only valid image data is accepted as a selfie');
    assert.ok(j.ok);
    assert.strictEqual(j.player.name, `Kid${i}script`);
    // Phones answer: first a wrong choice when possible (gentle retry), then the right one by trying all.
    s.on('round:pad', async (pad) => {
      assert.ok(!('answerId' in pad), 'answers must never reach phones');
      if (pad.kind === 'found') {
        // wrong colour first → gentle retry, then the right colour
        const wrong = await call(s, 'player:answer', { roundId: pad.roundId, choiceId: 'found', extra: { samples: Array.from({ length: 40 }, () => (pad.color.id === 'green' ? [58, 134, 255] : [56, 193, 114])) } });
        if (!wrong.stale) assert.strictEqual(wrong.ok, false);
        return call(s, 'player:answer', { roundId: pad.roundId, choiceId: 'found', extra: { samples: Array.from({ length: 40 }, () => hexRgb(pad.color.hex)) } });
      }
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

  // Rounds WAIT for everyone: two answer, the third doesn't → no end until a grown-up skips.
  phones.forEach((s) => s.removeAllListeners('round:pad'));
  const answerFirst = (s) => s.once('round:pad', async (pad) => { for (const c of pad.choices) { const r = await call(s, 'player:answer', { roundId: pad.roundId, choiceId: c.id }); if (r.ok) break; } });
  answerFirst(phones[0]); answerFirst(phones[1]);
  let waiting = null;
  host.on('round:waiting', (w) => (waiting = w));
  let endedEarly = false;
  host.once('round:end', () => (endedEarly = true));
  await call(host, 'host:start', { mode: 'single', gameId: 'shapeExplorer' });
  await new Promise((r) => setTimeout(r, 1500));
  assert.strictEqual(endedEarly, false, 'round must wait for every player');
  assert.strictEqual(waiting.waitingFor.length, 1);
  assert.strictEqual(waiting.waitingFor[0].name, 'Kid2script');
  host.removeAllListeners('round:end');
  const ended = once(host, 'round:end');
  await call(host, 'host:skip', {});
  const e = await ended;
  assert.strictEqual(e.reason, 'skip');
  assert.strictEqual(e.stars, 2, 'meter full but not everyone → 2 stars');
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
