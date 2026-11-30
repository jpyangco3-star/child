/**
 * Full-colour animal art everywhere.
 *
 * System emoji differ by device, and some TV browsers draw them as black-and-white
 * outlines. So every animal and buddy is drawn from bundled full-colour artwork
 * (Twemoji, CC-BY 4.0) in docs/assets/animals/. This script swaps animal emoji in
 * the page for those pictures automatically, including anything added later.
 */
(function () {
  const ANIMALS = ["🐄", "🦆", "🐑", "🐖", "🐴", "🐔", "🐒", "🐘", "🦁", "🦜", "🦒", "🐸", "🐬", "🐳", "🐙", "🐢", "🐡", "🦀", "🐧", "🐻", "🦉", "🦊", "🦌", "🦄", "🦋", "🐝", "🦢", "🐉", "🐶", "🐱", "🐰", "🐼", "🐨", "🐯", "🐮", "🐷", "🐵", "🐤", "🐞", "🦓", "🐾"];
  const BASE = 'assets/animals/';
  const code = (ch) => Array.from(ch).filter((c) => c.codePointAt(0) !== 0xfe0f).map((c) => c.codePointAt(0).toString(16)).join('-');
  const set = new Set(ANIMALS);
  // longest first so multi-codepoint emoji win
  const re = new RegExp(ANIMALS.slice().sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'TITLE', 'NOSCRIPT', 'svg']);

  const url = (ch) => BASE + code(ch) + '.svg';
  const has = (ch) => set.has(ch);

  function img(ch, cls = 'emo') {
    const i = document.createElement('img');
    i.className = cls;
    i.src = url(ch);
    i.alt = ch;
    i.draggable = false;
    i.setAttribute('aria-hidden', 'true');
    i.onerror = () => i.replaceWith(document.createTextNode(ch)); // never lose the animal
    return i;
  }

  function paintText(node) {
    const text = node.nodeValue;
    re.lastIndex = 0;
    if (!text || !re.test(text)) return;
    re.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      frag.appendChild(img(m[0]));
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }

  function paint(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (root.parentNode && !SKIP.has(root.parentNode.nodeName)) paintText(root); return; }
    if (root.nodeType !== 1 || SKIP.has(root.nodeName) || root.closest && root.closest('[data-no-emoji-art]')) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentNode && !SKIP.has(n.parentNode.nodeName) && !(n.parentNode.closest && n.parentNode.closest('[data-no-emoji-art]')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(paintText);
  }

  function start() {
    paint(document.body);
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'characterData') paint(m.target);
        else m.addedNodes.forEach((n) => paint(n));
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  window.DZ = window.DZ || {};
  window.DZ.emoji = { list: ANIMALS, has, url, code, paint };
})();
