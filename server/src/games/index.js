'use strict';
const games = [
  require('./colorHunt'),
  require('./animalMatch'),
  require('./countingSafari'),
  require('./shapeExplorer'),
  require('./kindnessQuest'),
];
const byId = Object.fromEntries(games.map((g) => [g.id, g]));
const summary = games.map(({ id, title, emoji, kind, howTo }) => ({ id, title, emoji, kind, howTo }));
module.exports = { games, byId, ids: games.map((g) => g.id), summary };
