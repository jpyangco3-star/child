'use strict';
const { shuffle, sample } = require('../util');

/** How many buttons a phone shows, by age band. Little explorers get fewer, bigger buttons. */
function choiceCount(band, { little = 2, middle = 3, big = 4 } = {}) {
  return band === 'little' ? little : band === 'big' ? big : middle;
}

/** correct item + (n-1) distractors from pool, shuffled. */
function buildChoices(correct, pool, n, toChoice) {
  const distractors = sample(pool, Math.max(0, n - 1));
  return shuffle([correct, ...distractors]).map(toChoice);
}

module.exports = { choiceCount, buildChoices };
