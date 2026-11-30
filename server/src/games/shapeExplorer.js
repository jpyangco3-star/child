'use strict';
const { SHAPES } = require('../content');
const { pick } = require('../util');
const { choiceCount, buildChoices } = require('./helpers');

const toChoice = (s) => ({ id: s.id, shape: s.id, label: s.name, color: s.color });

/** SHAPE EXPLORER — a real object appears; which shape is it? */
module.exports = {
  id: 'shapeExplorer',
  title: 'Shape Explorer',
  emoji: '🔷',
  kind: 'choice',
  timeLimitMs: 35000,
  goalRatio: 0.6,
  howTo: 'Look at the picture on the TV. What shape is it? Tap the shape!',

  createRound({ difficulty, used }) {
    const allowed = SHAPES.filter((s) => s.level <= difficulty);
    const fresh = allowed.filter((s) => !used.has(s.id));
    const shape = pick(fresh.length ? fresh : allowed);
    used.add(shape.id);
    if (used.size >= allowed.length) used.clear();
    const [objEmoji, objName] = pick(shape.objects);
    const pool = allowed.filter((s) => s.id !== shape.id);
    const say = `What shape is ${objName}?`;

    return {
      tv: { type: 'shape', object: objEmoji, objectName: objName },
      say,
      answerId: shape.id,
      reveal: { emoji: objEmoji, shape: shape.id, color: shape.color, say: `${objName[0].toUpperCase() + objName.slice(1)} is a ${shape.name}!` },
      padFor(band) {
        const n = Math.min(pool.length + 1, choiceCount(band, { little: 2, middle: 3, big: 4 }));
        return { kind: 'shape', title: say, say, choices: buildChoices(shape, pool, n, toChoice) };
      },
      check(choiceId) {
        if (choiceId === shape.id) return { ok: true, tvExtra: { show: objEmoji } };
        return { ok: false, hint: 'Look at the edges and corners!' };
      },
    };
  },
};
