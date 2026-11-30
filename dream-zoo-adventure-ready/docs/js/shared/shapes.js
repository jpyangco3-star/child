/**
 * Shape icons as inline SVG (crisp at any size, coloured AND outlined so they
 * never depend on colour alone).
 */
(function () {
  const paths = {
    circle: '<circle cx="50" cy="50" r="40"/>',
    square: '<rect x="12" y="12" width="76" height="76" rx="6"/>',
    triangle: '<polygon points="50,8 92,88 8,88" stroke-linejoin="round"/>',
    star: '<polygon stroke-linejoin="round" points="50,6 62,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 38,38"/>',
    heart: '<path d="M50 88 C20 66 6 50 6 32 C6 18 17 8 30 8 C40 8 46 14 50 22 C54 14 60 8 70 8 C83 8 94 18 94 32 C94 50 80 66 50 88Z"/>',
    rectangle: '<rect x="6" y="24" width="88" height="52" rx="6"/>',
    diamond: '<polygon points="50,4 92,50 50,96 8,50" stroke-linejoin="round"/>',
    oval: '<ellipse cx="50" cy="50" rx="44" ry="30"/>',
  };

  function svg(shape, color = '#8b5cf6', label = shape) {
    const body = paths[shape] || paths.circle;
    return `<svg class="shape-svg" viewBox="0 0 100 100" role="img" aria-label="${label}"><g fill="${color}" stroke="#3b2a6b" stroke-width="5">${body}</g></svg>`;
  }

  window.DZ = window.DZ || {};
  window.DZ.shapes = { svg };
})();
