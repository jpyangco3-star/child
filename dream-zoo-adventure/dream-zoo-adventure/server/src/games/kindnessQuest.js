'use strict';
const { KINDNESS_CARDS, HELPED, GARDEN_FLOWERS } = require('../content');
const { pick } = require('../util');

/**
 * KINDNESS QUEST (real world). Do a kind act, tap "I did it!", say who you helped.
 * Every act plants a flower in the family's persistent Kindness Garden.
 */
module.exports = {
  id: 'kindnessQuest',
  title: 'Kindness Quest',
  emoji: '💛',
  kind: 'action',
  timeLimitMs: 75000,
  goalRatio: 0.6,
  howTo: 'Listen to the kindness card. Go and do the kind thing. Then tap I did it!',

  createRound({ used }) {
    const options = KINDNESS_CARDS.filter((c) => !used.has(c.id));
    const card = pick(options.length ? options : KINDNESS_CARDS);
    used.add(card.id);
    return {
      tv: { type: 'kindness', card },
      say: `Kindness Quest! ${card.text}.`,
      reveal: { emoji: '🌷', say: 'Your kindness made the garden bloom! Thank you, kind friends!' },
      padFor() {
        return { kind: 'kind', title: card.text, say: card.text, card, choices: HELPED };
      },
      check(choiceId, extra) {
        if (choiceId !== 'done') return { ok: false };
        const who = HELPED.find((h) => h.id === extra);
        return {
          ok: true,
          kindness: { act: card.text },
          tvExtra: { show: who ? who.emoji : '💛', label: who ? who.label : 'Someone', flower: pick(GARDEN_FLOWERS) },
        };
      },
    };
  },
};
