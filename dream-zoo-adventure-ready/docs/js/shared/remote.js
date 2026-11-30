/**
 * TV remote / keyboard navigation ("spatial navigation").
 *
 *  ◀ ▲ ▶ ▼   move to the nearest button in that direction (works on smart-TV remotes,
 *            air-mice, keyboards and game pads that send arrow keys)
 *  OK/Enter  presses the selected button
 *  Back/Esc  closes a pop-up or goes back
 *
 * The selected button always scrolls into the middle of the screen and gets a big,
 * bright highlight so everyone on the sofa can see what is selected.
 */
(function () {
  const FOCUSABLE = 'button:not([disabled]), a[href], input:not([type=hidden]):not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
  const KEY = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down',
    ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down',
    Left: 'left', Up: 'up', Right: 'right', Down: 'down', // old TV browsers
  };
  // Escape, Backspace, BrowserBack, Samsung Tizen (10009), LG webOS (461)
  const isBack = (e) => e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack' || e.keyCode === 10009 || e.keyCode === 461 || (e.key === 'Backspace' && !isTyping(e.target));
  const isTyping = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit'].includes(el.type)));
  const reduced = () => window.DZ && DZ.settings && DZ.settings.reducedMotion;

  let backHandler = null;

  function visible(el) {
    if (el.closest('.hidden')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.pointerEvents !== 'none';
  }

  /** Only move inside the top-most open pop-up, otherwise the whole page. */
  function scope() {
    const open = Array.from(document.querySelectorAll('.overlay:not(.hidden):not(.top), .sheet:not(.hidden)'));
    return open.length ? open[open.length - 1] : document;
  }

  const candidates = () => Array.from(scope().querySelectorAll(FOCUSABLE)).filter(visible);

  function select(el) {
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
  }

  const gap = (a1, a2, b1, b2) => Math.max(0, Math.max(a1, b1) - Math.min(a2, b2)); // 0 when ranges overlap

  /** Find the nearest button in a direction, judged edge-to-edge like a TV's own menus. */
  function nearest(cur, list, dir, strict) {
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best = null;
    let bestScore = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2;
      const by = b.top + b.height / 2;
      let main;
      let cross;
      if (strict) {
        if (dir === 'right') { if (b.left < a.right - 8) continue; main = b.left - a.right; cross = gap(a.top, a.bottom, b.top, b.bottom); }
        else if (dir === 'left') { if (b.right > a.left + 8) continue; main = a.left - b.right; cross = gap(a.top, a.bottom, b.top, b.bottom); }
        else if (dir === 'down') { if (b.top < a.bottom - 8) continue; main = b.top - a.bottom; cross = gap(a.left, a.right, b.left, b.right); }
        else { if (b.bottom > a.top + 8) continue; main = a.top - b.bottom; cross = gap(a.left, a.right, b.left, b.right); }
        cross = cross * 3 + Math.abs(dir === 'left' || dir === 'right' ? by - ay : bx - ax) * 0.15;
      } else {
        if (dir === 'down') { if (by <= ay + 4) continue; main = by - ay; cross = Math.abs(bx - ax); }
        else if (dir === 'up') { if (by >= ay - 4) continue; main = ay - by; cross = Math.abs(bx - ax); }
        else if (dir === 'right') { if (bx <= ax + 4) continue; main = bx - ax; cross = Math.abs(by - ay); }
        else { if (bx >= ax - 4) continue; main = ax - bx; cross = Math.abs(by - ay); }
        cross *= 2;
      }
      const score = Math.max(main, 0) + cross + (b.left + b.top) * 0.001; // ties → reading order
      if (score < bestScore) { bestScore = score; best = el; }
    }
    return best;
  }

  function move(dir) {
    const list = candidates();
    if (!list.length) return;
    const cur = document.activeElement;
    if (!cur || !list.includes(cur)) {
      return select(list.find((el) => el.hasAttribute('data-autofocus')) || list[0]);
    }
    const best = nearest(cur, list, dir, true) || nearest(cur, list, dir, false);
    if (best) select(best);
    else if (dir === 'down' || dir === 'up') {
      // nothing further: still scroll so long screens can be explored
      const box = cur.closest('.overlay-card, .screen, main, body');
      (box || document.scrollingElement).scrollBy({ top: dir === 'down' ? 160 : -160, behavior: reduced() ? 'auto' : 'smooth' });
    }
  }

  document.addEventListener('keydown', (e) => {
    const dir = KEY[e.key] || KEY[e.keyCode];
    const t = e.target;
    if (dir) {
      // let text boxes, sliders and drop-downs use their own arrow keys
      if (isTyping(t) && (dir === 'left' || dir === 'right')) return;
      if (t && t.tagName === 'SELECT') return;
      if (t && t.type === 'range' && (dir === 'left' || dir === 'right')) return;
      e.preventDefault();
      document.documentElement.classList.add('using-remote');
      move(dir);
      return;
    }
    if (e.key === 'Enter' || e.keyCode === 13) {
      document.documentElement.classList.add('using-remote');
      return; // the browser clicks the selected button itself
    }
    if (isBack(e)) {
      if (backHandler && backHandler(e) !== false) e.preventDefault();
      else {
        const close = scope().querySelector('[data-close]:not(.hidden), [data-back]:not(.hidden)');
        if (close && visible(close)) { e.preventDefault(); close.click(); }
      }
    }
  });
  // Mouse / touch users don't need the big highlight.
  ['pointerdown', 'mousemove'].forEach((ev) => document.addEventListener(ev, (e) => {
    if (ev === 'mousemove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; // TV air-mice jitter
    document.documentElement.classList.remove('using-remote');
  }, { passive: true }));

  window.DZ = window.DZ || {};
  window.DZ.remote = {
    /** Select the screen's main button (marked data-autofocus), or the first one. */
    focusFirst(root) {
      setTimeout(() => {
        const r = root || scope();
        const list = Array.from(r.querySelectorAll(FOCUSABLE)).filter(visible);
        const pref = list.find((el) => el.hasAttribute('data-autofocus')) || list[0];
        if (pref && (!document.activeElement || document.activeElement === document.body || !visible(document.activeElement) || !r.contains(document.activeElement))) {
          pref.focus({ preventScroll: true });
        }
      }, 60);
    },
    onBack(fn) { backHandler = fn; },
    select,
  };
})();
