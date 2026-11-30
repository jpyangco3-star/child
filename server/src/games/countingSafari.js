'use strict';
const { ANIMALS } = require('../content');
const { pick, shuffle, randomInt } = require('../util');
const { choiceCount } = require('./helpers');

const MAX_BY_DIFFICULTY = { 1: 5, 2: 8, 3: 12 };

/** COUNTING SAFARI — animals hop in one by one; tap the number (numeral + dots). */
module.exports = {
  id: 'countingSafari',
  title: 'Counting Safari',
  emoji: '🔢',
  kind: 'choice',
  timeLimitMs: 40000,
  goalRatio: 0.6,
  howTo: 'Count the animals on the TV. Then tap the right number!',

  createRound({ difficulty, used }) {
    const max = MAX_BY_DIFFICULTY[difficulty] || 5;
    let n;
    do { n = 1 + randomInt(max); } while (used.has('n' + n) && used.size < max);
    used.add('n' + n);
    const animal = pick(ANIMALS);
    const plural = animal.name.endsWith('sh') ? animal.name : animal.name + 's';

    return {
      tv: { type: 'count', n, emoji: animal.emoji, name: plural },
      say: `How many ${plural} can you count?`,
      answerId: String(n),
      reveal: { emoji: animal.emoji, say: `There ${n === 1 ? 'is' : 'are'} ${n}! ${Array.from({ length: n }, (_, i) => i + 1).join(', ')}!` },
      padFor(band) {
        const count = choiceCount(band, { little: 3, middle: 4, big: 4 });
        // Nearby numbers make a gentle, fair challenge; never below 1 or above max+2.
        const near = [];
        for (let d = 1; near.length < 8 && d < 15; d++) {
          if (n - d >= 1) near.push(n - d);
          if (n + d <= Math.max(max, 5) + 2) near.push(n + d);
        }
        const nums = shuffle([n, ...shuffle(near.slice(0, 4)).slice(0, count - 1)]).sort((a, b) => a - b);
        return {
          kind: 'number',
          title: `How many ${plural}?`,
          say: `How many ${plural}?`,
          choices: nums.map((x) => ({ id: String(x), label: String(x), dots: x })),
        };
      },
      check(choiceId) {
        if (choiceId === String(n)) return { ok: true, tvExtra: { show: String(n) } };
        return { ok: false, hint: 'Let\'s count again together!' };
      },
    };
  },
};
