/**
 * Where is the game server?
 *  - Served by the Node server itself (local dev / LAN play): same origin, nothing to change.
 *  - Served from GitHub Pages: set RENDER_URL to your Render service URL.
 */
(function () {
  const RENDER_URL = 'https://dream-zoo-adventure-server.onrender.com'; // ← change after deploying to Render
  const onStaticHost = /github\.io$/.test(location.hostname) || location.protocol === 'file:';
  window.DZ_CONFIG = {
    SERVER_URL: onStaticHost ? RENDER_URL : location.origin,
    VERSION: '1.0.0',
  };
})();
