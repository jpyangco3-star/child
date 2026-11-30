'use strict';
const { ANIMALS, WORLDS } = require('../content');
const { pick } = require('../util');
const { choiceCount, buildChoices } = require('./helpers');

const VARIANTS = ['sound', 'food', 'home'];
const toChoice = (a) => ({ id: a.id, emoji: a.emoji, label: a.name });

/** ANIMAL MATCH — who says / eats / lives …? Three rotating variants. */
module.exports = {
  id: 'animalMatch',
  title: 'Animal Match',
  emoji: '🐾',
  kind: 'choice',
  timeLimitMs: 35000,
  goalRatio: 0.6,
  howTo: 'Listen to the clue on the TV. Then tap the animal that matches!',

  createRound({ used, roundIndex }) {
    const variant = VARIANTS[roundIndex % VARIANTS.length];
    const fresh = ANIMALS.filter((a) => !used.has(a.id));
    const animal = pick(fresh.length ? fresh : ANIMALS);
    used.add(animal.id);
    const world = WORLDS.find((w) => w.id === animal.world);

    let clue; let say; let pool; let revealSay;
    if (variant === 'sound') {
      clue = { emoji: '🔊', text: `"${animal.sound}"` };
      say = `Who says ${animal.sound}`;
      pool = ANIMALS.filter((a) => a.id !== animal.id && a.sound !== animal.sound);
      revealSay = `The ${animal.name} says ${animal.sound}`;
    } else if (variant === 'food') {
      clue = { emoji: animal.food, text: animal.foodName };
      say = `Who likes to eat ${animal.foodName}?`;
      pool = ANIMALS.filter((a) => a.id !== animal.id && a.food !== animal.food);
      revealSay = `The ${animal.name} loves ${animal.foodName}!`;
    } else {
      clue = { emoji: world.home, text: world.homeName };
      say = `Who lives in ${world.homeName}?`;
      pool = ANIMALS.filter((a) => a.world !== animal.world);
      revealSay = `The ${animal.name} lives in ${world.homeName}!`;
    }

    return {
      tv: { type: 'animal', variant, clue },
      say,
      answerId: animal.id,
      reveal: { emoji: animal.emoji, say: revealSay },
      padFor(band) {
        const n = choiceCount(band, { little: 2, middle: 3, big: 4 });
        return { kind: 'choice', title: say, say, choices: buildChoices(animal, pool, n, toChoice) };
      },
      check(choiceId) {
        if (choiceId === animal.id) return { ok: true, tvExtra: { show: animal.emoji } };
        return { ok: false, hint: variant === 'sound' ? `Listen: ${animal.sound}` : 'Let\'s look again!' };
      },
    };
  },
};
