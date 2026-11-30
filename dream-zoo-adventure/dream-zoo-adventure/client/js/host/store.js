/**
 * Zoo persistence on the TV device. The zoo belongs to the family screen,
 * so no accounts or database are needed. Save codes move a zoo between screens.
 */
(function () {
  const ZOO_KEY = 'dz.zoo.v1';
  const HOST_KEY = 'dz.host.v1';

  const store = {
    loadZoo() {
      try { return JSON.parse(localStorage.getItem(ZOO_KEY) || 'null'); } catch { return null; }
    },
    saveZoo(zoo) {
      try { localStorage.setItem(ZOO_KEY, JSON.stringify(zoo)); } catch { /* storage full/private */ }
    },
    clearZoo() {
      try { localStorage.removeItem(ZOO_KEY); } catch { /* ignore */ }
    },
    /** Host session lets a refreshed TV resume the same room (same tab only). */
    loadHost() {
      try { return JSON.parse(sessionStorage.getItem(HOST_KEY) || 'null'); } catch { return null; }
    },
    saveHost(data) {
      try { sessionStorage.setItem(HOST_KEY, JSON.stringify(data)); } catch { /* ignore */ }
    },
    clearHost() {
      try { sessionStorage.removeItem(HOST_KEY); } catch { /* ignore */ }
    },
    toCode(zoo) {
      const json = JSON.stringify(zoo);
      return 'DZ1:' + btoa(unescape(encodeURIComponent(json)));
    },
    fromCode(code) {
      const s = String(code || '').trim();
      if (!s.startsWith('DZ1:')) return null;
      try { return JSON.parse(decodeURIComponent(escape(atob(s.slice(4))))); } catch { return null; }
    },
    today() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
  };

  window.DZ = window.DZ || {};
  window.DZ.store = store;
})();
