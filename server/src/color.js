'use strict';
/**
 * Colour judging for Color Hunt. The phone camera sends a small grid of pixel
 * samples from the centre of the viewfinder; the SERVER decides the colour, so
 * the result is consistent on every phone. Rules are tuned to be forgiving of
 * indoor lighting while still telling colours apart.
 */

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

/** One pixel → colour name. */
function classify([r, g, b]) {
  const { h, s, v } = rgbToHsv(r, g, b);
  if (v < 0.3) return 'black';
  if (s < 0.2) return v > 0.7 ? 'white' : v < 0.45 ? 'black' : 'gray';
  if (h >= 5 && h < 45 && (v < 0.65 || (s < 0.45 && v < 0.8))) return 'brown';
  if (h < 12 || h >= 345) return s < 0.5 && v > 0.7 ? 'pink' : 'red';
  if (h < 42) return 'orange';
  if (h < 70) return 'yellow';
  if (h < 165) return 'green';
  if (h < 255) return 'blue';
  if (h < 290) return 'purple';
  return 'pink';
}

const NAMES = { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple', pink: 'Pink', brown: 'Brown', white: 'White', black: 'Black', gray: 'Gray' };

/** Validate and clamp the samples a phone sent. */
function cleanSamples(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 400)
    .filter((p) => Array.isArray(p) && p.length === 3 && p.every((n) => Number.isFinite(n)))
    .map((p) => p.map((n) => Math.max(0, Math.min(255, Math.round(n)))));
}

/**
 * Does this look like the target colour? Accept when the target is the most
 * common colour, or covers at least 30% of the centre (objects rarely fill the frame).
 */
function judge(samples, target) {
  const votes = {};
  for (const p of samples) {
    const c = classify(p);
    votes[c] = (votes[c] || 0) + 1;
  }
  const total = samples.length || 1;
  let share = (votes[target] || 0) / total;
  if (target === 'white') share += ((votes.gray || 0) / total) * 0.5; // white things look greyish indoors
  const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  const top = ranked.length ? ranked[0][0] : 'gray';
  return { match: samples.length >= 16 && (top === target || share >= 0.3), top, topName: NAMES[top] || top, share };
}

module.exports = { classify, judge, cleanSamples, rgbToHsv };
