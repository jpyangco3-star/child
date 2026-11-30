'use strict';
const { COLORS } = require('../content');
const { pick } = require('../util');
const { judge, cleanSamples } = require('../color');

const PHOTO_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;

/**
 * COLOR HUNT (real world + camera). Kids find an object, point the phone camera at it
 * and tap "Check my color!". The server judges the colour from pixel samples, so it
 * really has to match. No camera? A grown-up can check and confirm instead.
 */
module.exports = {
  id: 'colorHunt',
  title: 'Color Hunt',
  emoji: '🎨',
  kind: 'action',
  goalRatio: 0.6,
  howTo: 'Look at the color. Find something with the same color, point your phone camera at it, and tap Check my color!',

  createRound({ used }) {
    const options = COLORS.filter((c) => !used.has(c.id));
    const color = pick(options.length ? options : COLORS);
    used.add(color.id);
    return {
      tv: { type: 'color', color },
      say: `Can you find something ${color.name}? ${color.name}, like ${color.exampleName}!`,
      reveal: { emoji: '🌈', say: `Wow! Look at all the ${color.name} things you found!` },
      padFor() {
        return { kind: 'found', title: `Find something ${color.name}!`, say: `Find something ${color.name}. Point your camera at it!`, color };
      },
      check(choiceId, extra) {
        if (choiceId !== 'found' || !extra || typeof extra !== 'object') return { ok: false };
        const photo = typeof extra.photo === 'string' && extra.photo.length < 24000 && PHOTO_RE.test(extra.photo) ? extra.photo : null;
        if (extra.manual === true) {
          return { ok: true, tvExtra: { show: color.example, label: `something ${color.name.toLowerCase()} (grown-up check)`, photo } };
        }
        const samples = cleanSamples(extra.samples);
        const res = judge(samples, color.id);
        if (!res.match) {
          return {
            ok: false,
            seen: res.top,
            hint: res.top === 'gray'
              ? `Hmm, I can't see a color yet. Hold it closer to the camera!`
              : `That looks ${res.topName}! Let's find something ${color.name}.`,
          };
        }
        return { ok: true, tvExtra: { show: color.example, label: `something ${color.name.toLowerCase()}`, photo } };
      },
    };
  },
};
