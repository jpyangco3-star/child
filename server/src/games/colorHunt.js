'use strict';
const { COLORS, FOUND_CATEGORIES } = require('../content');
const { pick } = require('../util');

/**
 * COLOR HUNT (real world). Kids run and find a matching object, tap "I found it!",
 * then say WHAT they found — the TV turns into a show-and-tell. Always succeeds.
 */
module.exports = {
  id: 'colorHunt',
  title: 'Color Hunt',
  emoji: '🎨',
  kind: 'action',
  timeLimitMs: 60000,
  goalRatio: 0.6,
  howTo: 'Look at the color. Find something in your room with the same color. Then tap I found it!',

  createRound({ used }) {
    const options = COLORS.filter((c) => !used.has(c.id));
    const color = pick(options.length ? options : COLORS);
    used.add(color.id);
    return {
      tv: { type: 'color', color },
      say: `Can you find something ${color.name}? ${color.name}, like ${color.exampleName}!`,
      reveal: { emoji: '🌈', say: `Wow! Look at all the ${color.name} things you found!` },
      padFor() {
        return {
          kind: 'found',
          title: `Find something ${color.name}!`,
          say: `Find something ${color.name}!`,
          color,
          choices: FOUND_CATEGORIES,
        };
      },
      check(choiceId, extra) {
        if (choiceId !== 'found') return { ok: false };
        const cat = FOUND_CATEGORIES.find((c) => c.id === extra) || FOUND_CATEGORIES[FOUND_CATEGORIES.length - 1];
        return { ok: true, tvExtra: { show: cat.emoji, label: cat.label } };
      },
    };
  },
};
