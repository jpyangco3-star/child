/**
 * Socket.IO connection helper with promise-based calls and connection status.
 */
(function () {
  function connect({ onStatus } = {}) {
    const socket = io(window.DZ_CONFIG.SERVER_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 800,
      reconnectionDelayMax: 4000,
      timeout: 20000,
    });
    const status = (s) => onStatus && onStatus(s);
    socket.on('connect', () => status('online'));
    socket.on('disconnect', () => status('offline'));
    socket.io.on('reconnect_attempt', () => status('reconnecting'));
    socket.on('connect_error', () => status('waking'));

    /** emit with acknowledgement → Promise (with timeout). */
    socket.call = (event, data = {}, timeoutMs = 10000) =>
      new Promise((resolve) => {
        let done = false;
        const t = setTimeout(() => { if (!done) { done = true; resolve({ error: 'No answer from the zoo. Is the internet okay?' }); } }, timeoutMs);
        socket.emit(event, data, (res) => { if (!done) { done = true; clearTimeout(t); resolve(res || {}); } });
      });
    return socket;
  }

  /** Render's free tier sleeps; ping /health so the first visit wakes it up early. */
  function wake() {
    return fetch(window.DZ_CONFIG.SERVER_URL + '/health', { cache: 'no-store' }).then((r) => r.ok).catch(() => false);
  }

  window.DZ = window.DZ || {};
  window.DZ.net = { connect, wake };
})();
