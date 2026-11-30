/**
 * Accessibility + device settings shared by TV and phone.
 * Persisted per device. Honours prefers-reduced-motion by default.
 */
(function () {
  const KEY = 'dz.settings.v1';
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const defaults = { voice: true, sfx: true, music: true, volume: 0.7, reducedMotion: prefersReduced, highContrast: false, bigText: false, haptics: true };

  function load() {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...defaults }; }
  }
  const settings = load();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode: keep in memory */ }
    apply();
  }

  function apply() {
    const root = document.documentElement;
    root.classList.toggle('reduced-motion', !!settings.reducedMotion);
    root.classList.toggle('high-contrast', !!settings.highContrast);
    root.classList.toggle('big-text', !!settings.bigText);
  }

  /** Screen-reader announcement through a polite live region. */
  function announce(text) {
    let el = document.getElementById('sr-live');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sr-live';
      el.className = 'sr-only';
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = '';
    setTimeout(() => (el.textContent = text), 30);
  }

  function vibrate(pattern) {
    if (settings.haptics && navigator.vibrate) try { navigator.vibrate(pattern); } catch { /* ignore */ }
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  document.addEventListener('DOMContentLoaded', apply);
  window.DZ = window.DZ || {};
  window.DZ.settings = settings;
  window.DZ.saveSettings = save;
  window.DZ.announce = announce;
  window.DZ.vibrate = vibrate;
  window.DZ.esc = escapeHtml;
})();
