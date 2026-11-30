/**
 * The living world behind the TV interface, rendered with Phaser 3.
 * Owns: sky/hills/ground, wandering zoo animals, decorations, counting stage,
 * and all celebratory effects (confetti, stars, hearts, helpers flying to the meter).
 *
 * The DOM HUD (main.js) calls into this through window.DZ.world.
 */
(function () {
  const rm = () => DZ.settings.reducedMotion;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');

  class WorldScene extends Phaser.Scene {
    constructor() {
      super('world');
      this.view = { mode: 'lobby', zoo: null };
      this.catalog = null;
      this.animals = [];
      this.stageItems = [];
    }

    create() {
      this.bg = this.add.graphics().setDepth(0);
      this.sun = this.add.text(0, 0, '🌞', { fontSize: '90px', padding: { top: 12 } }).setOrigin(0.5).setDepth(1);
      this.clouds = [];
      for (let i = 0; i < 5; i++) {
        this.clouds.push(this.add.text(0, 0, '☁️', { fontSize: `${rand(60, 110)}px`, padding: { top: 12 } }).setOrigin(0.5).setAlpha(0.95).setDepth(1));
      }
      this.decoLayer = this.add.container(0, 0).setDepth(3);
      this.zooLayer = this.add.container(0, 0).setDepth(4);
      this.stageLayer = this.add.container(0, 0).setDepth(6);
      this.fxLayer = this.add.container(0, 0).setDepth(9);

      this.scale.on('resize', () => this.rebuild());
      this.rebuild();
      if (!rm()) this.tweens.add({ targets: this.sun, angle: 360, duration: 60000, repeat: -1 });
      this.ready = true;
      api.scene = this;
      if (api._resolve) api._resolve();
    }

    get W() { return this.scale.width; }
    get H() { return this.scale.height; }

    theme() {
      const worlds = (this.catalog && this.catalog.worlds) || [];
      const id = this.view.theme || 'meadow';
      return worlds.find((w) => w.id === id) || { sky: 0x9be7ff, ground: 0x8fdc6a };
    }

    drawBackground() {
      const { W, H } = this;
      const t = this.theme();
      const night = this.view.mode === 'zoo' && this.hasAnimation('night');
      const top = night ? 0x2a2560 : t.sky;
      const bottom = night ? 0x6b5fb5 : 0xfff6fb;
      const g = this.bg;
      g.clear();
      g.fillGradientStyle(top, top, bottom, bottom, 1);
      g.fillRect(0, 0, W, H);
      // rolling hills
      g.fillStyle(Phaser.Display.Color.IntegerToColor(t.ground).darken(8).color, 1);
      g.fillEllipse(W * 0.2, H * 0.72, W * 0.7, H * 0.38);
      g.fillEllipse(W * 0.85, H * 0.74, W * 0.6, H * 0.34);
      g.fillStyle(t.ground, 1);
      g.fillRect(0, H * 0.74, W, H * 0.26);
      // a soft path
      g.fillStyle(0xfff1c9, 0.8);
      g.fillRoundedRect(-20, H * 0.9, W + 40, H * 0.04, 20);

      this.sun.setPosition(W * 0.9, H * 0.14).setFontSize(Math.round(H * 0.11)).setText(night ? '🌙' : '🌞');
      this.clouds.forEach((c, i) => {
        this.tweens.killTweensOf(c);
        c.setPosition(rand(0, W), H * (0.08 + 0.07 * (i % 3)));
        if (!rm()) {
          this.tweens.add({ targets: c, x: { from: -150, to: W + 150 }, duration: rand(50000, 90000), repeat: -1, delay: -rand(0, 40000) });
        }
      });
    }

    hasAnimation(id) {
      const a = this.catalog && this.catalog.animations.find((x) => x.id === id);
      const count = this.view.zoo ? this.view.zoo.unlocked.length : 0;
      return a ? count >= a.animals : false;
    }

    // ---------- zoo animals ----------
    clearZoo() {
      this.animals.forEach((a) => { this.tweens.killTweensOf(a); a.destroy(); });
      this.animals = [];
      this.zooLayer.removeAll(true);
      this.decoLayer.removeAll(true);
      (this.fireflies || []).forEach((f) => f.destroy());
      this.fireflies = [];
    }

    makeAnimal(info, x, y, size, bounds) {
      const t = this.add.text(x, y, info.emoji, { fontSize: `${size}px`, padding: { top: Math.round(size * 0.2) } }).setOrigin(0.5, 1);
      t.info = info;
      t.bounds = bounds;
      this.zooLayer.add(t);
      this.animals.push(t);
      if (!rm()) this.wander(t);
      return t;
    }

    wander(t) {
      if (!t.active) return;
      const b = t.bounds;
      const tx = rand(b.x0, b.x1);
      const ty = rand(b.y0, b.y1);
      const dist = Phaser.Math.Distance.Between(t.x, t.y, tx, ty);
      t.setScale(tx > t.x ? -1 : 1, 1); // emoji face left; flip when walking right
      this.tweens.add({
        targets: t, x: tx, y: ty, duration: Math.max(1200, dist * 18), ease: 'Sine.easeInOut', delay: rand(400, 3000),
        onUpdate: () => t.setDepth(t.y),
        onComplete: () => this.wander(t),
      });
      this.tweens.add({ targets: t, angle: { from: -4, to: 4 }, duration: 260, yoyo: true, repeat: 3 });
    }

    /** mode: 'lobby' (a few animals stroll by), 'zoo' (full habitats), 'game' (calm background). */
    setView(view) {
      Object.assign(this.view, view);
      if (this.ready) this.rebuild();
    }

    rebuild() {
      this.drawBackground();
      this.clearZoo();
      const zoo = this.view.zoo;
      if (!zoo || !this.catalog) return;
      const { W, H } = this;
      const animalsById = Object.fromEntries(this.catalog.animals.map((a) => [a.id, a]));
      const unlocked = zoo.unlocked.map((id) => animalsById[id]).filter(Boolean);

      if (this.view.mode === 'zoo') {
        const worlds = this.catalog.worlds.filter((w) => unlocked.some((a) => a.world === w.id));
        const sw = W / Math.max(1, worlds.length);
        worlds.forEach((w, i) => {
          const x0 = i * sw;
          const g = this.add.graphics();
          g.fillStyle(w.ground, 0.85);
          g.fillRoundedRect(x0 + 14, H * 0.56, sw - 28, H * 0.4, 40);
          g.lineStyle(6, 0xffffff, 0.9);
          g.strokeRoundedRect(x0 + 14, H * 0.56, sw - 28, H * 0.4, 40);
          this.zooLayer.add(g);
          const sign = this.add.text(x0 + sw / 2, H * 0.53, `${w.emoji} ${w.name}`, {
            fontFamily: 'Fredoka, ui-rounded, system-ui, sans-serif', fontSize: `${Math.round(H * 0.032)}px`, color: '#3b2a6b',
            backgroundColor: '#ffffffdd', padding: { x: 14, y: 6 },
          }).setOrigin(0.5);
          this.zooLayer.add(sign);
          const mine = unlocked.filter((a) => a.world === w.id);
          const size = Math.round(Math.min(H * 0.1, sw / 3.2));
          const bounds = { x0: x0 + 50, x1: x0 + sw - 50, y0: H * 0.66, y1: H * 0.93 };
          mine.forEach((a) => this.makeAnimal(a, rand(bounds.x0, bounds.x1), rand(bounds.y0, bounds.y1), size, bounds));
        });
        this.placeDecorations(zoo, H * 0.47);
        if (this.hasAnimation('night')) this.addFireflies();
      } else {
        const strollers = Phaser.Utils.Array.Shuffle(unlocked.slice()).slice(0, this.view.mode === 'game' ? 5 : 10);
        const size = Math.round(H * (this.view.mode === 'game' ? 0.07 : 0.085));
        const bounds = { x0: 40, x1: W - 40, y0: H * 0.86, y1: H * 0.97 };
        strollers.forEach((a) => this.makeAnimal(a, rand(bounds.x0, bounds.x1), rand(bounds.y0, bounds.y1), size, bounds));
        if (this.view.mode === 'lobby') this.placeDecorations(zoo, H * 0.73);
      }
    }

    placeDecorations(zoo, y) {
      const decos = this.catalog.decorations.filter((d) => zoo.decorations.includes(d.id));
      const { W, H } = this;
      decos.forEach((d, i) => {
        const x = (W / (decos.length + 1)) * (i + 1);
        const t = this.add.text(x, y, d.emoji, { fontSize: `${Math.round(H * 0.07)}px`, padding: { top: 10 } }).setOrigin(0.5, 1);
        this.decoLayer.add(t);
        if (!rm()) this.tweens.add({ targets: t, scale: { from: 1, to: 1.06 }, duration: 1400, yoyo: true, repeat: -1, delay: i * 200 });
      });
    }

    addFireflies() {
      const { W, H } = this;
      for (let i = 0; i < 24; i++) {
        const f = this.add.circle(rand(0, W), rand(H * 0.2, H * 0.7), rand(3, 6), 0xfff59d).setDepth(5);
        this.fireflies.push(f);
        if (!rm()) this.tweens.add({ targets: f, alpha: { from: 0.1, to: 1 }, x: f.x + rand(-60, 60), y: f.y + rand(-40, 40), duration: rand(1500, 3000), yoyo: true, repeat: -1 });
      }
    }

    // ---------- effects ----------
    emojiAt(x, y, e, size = 60, depth = 20) {
      const t = this.add.text(x, y, e, { fontSize: `${size}px`, padding: { top: Math.round(size * 0.2) } }).setOrigin(0.5).setDepth(depth);
      this.fxLayer.add(t);
      return t;
    }

    burst(x, y, emojis = ['⭐', '✨', '💛'], count = 10, size = 44) {
      for (let i = 0; i < count; i++) {
        const t = this.emojiAt(x, y, pick(emojis), size);
        const a = rand(0, Math.PI * 2);
        const d = rand(80, 220);
        this.tweens.add({
          targets: t, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: rand(0.6, 1.4), angle: rand(-90, 90),
          duration: rm() ? 300 : rand(700, 1200), ease: 'Cubic.easeOut', onComplete: () => t.destroy(),
        });
      }
    }

    confetti(amount = 60) {
      const { W, H } = this;
      const bits = ['🎉', '⭐', '🌟', '💛', '🎈', '🌈', '✨', '💖'];
      for (let i = 0; i < (rm() ? 12 : amount); i++) {
        const t = this.emojiAt(rand(0, W), -60, pick(bits), rand(30, 56));
        this.tweens.add({ targets: t, y: H + 80, x: t.x + rand(-120, 120), angle: rand(-360, 360), duration: rand(1800, 3400), delay: rand(0, 900), onComplete: () => t.destroy() });
      }
    }

    floatUp(x, y, e, size = 56) {
      const t = this.emojiAt(x, y, e, size);
      this.tweens.add({ targets: t, y: y - 220, alpha: 0, duration: rm() ? 400 : 1800, ease: 'Sine.easeOut', onComplete: () => t.destroy() });
    }

    /** A helper's buddy (plus what they found) flies up into the Team Meter. */
    helper(buddy, show, target) {
      const { W, H } = this;
      const x = rand(W * 0.15, W * 0.85);
      const t = this.emojiAt(x, H + 40, show ? `${buddy}${show}` : buddy, Math.round(H * 0.07));
      const tx = target ? target.x : W / 2;
      const ty = target ? target.y : H * 0.15;
      this.tweens.add({
        targets: t, y: H * 0.55, duration: rm() ? 150 : 600, ease: 'Back.easeOut',
        onComplete: () => this.tweens.add({
          targets: t, x: tx, y: ty, scale: 0.4, duration: rm() ? 150 : 700, ease: 'Cubic.easeIn', delay: rm() ? 0 : 300,
          onComplete: () => { this.burst(tx, ty, ['⭐', '✨'], 6, 30); t.destroy(); },
        }),
      });
    }

    arrival(buddy) {
      const { W, H } = this;
      const x = rand(W * 0.1, W * 0.9);
      const t = this.emojiAt(x, H + 40, buddy, Math.round(H * 0.09));
      this.tweens.add({ targets: t, y: H * 0.8, duration: 500, ease: 'Back.easeOut', yoyo: true, hold: 900, onComplete: () => t.destroy() });
      this.burst(x, H * 0.8, ['👋', '✨', '💛'], 6, 34);
    }

    cheer(buddy) {
      const { W, H } = this;
      const x = rand(W * 0.1, W * 0.9);
      this.floatUp(x, H * 0.9, '💖', Math.round(H * 0.07));
      this.floatUp(x + 40, H * 0.92, buddy, Math.round(H * 0.05));
    }

    // ---------- zoo time interactions ----------
    zooAction(action, buddy) {
      if (!this.animals.length) return;
      const a = pick(this.animals);
      const { H } = this;
      if (action === 'feed') {
        const food = this.emojiAt(this.W / 2, H + 40, a.info.food || '🍎', Math.round(H * 0.06));
        this.tweens.add({ targets: food, x: a.x, y: a.y - 40, duration: 700, ease: 'Sine.easeOut', onComplete: () => { food.destroy(); this.hop(a); this.floatUp(a.x, a.y - 60, '😋'); } });
      } else if (action === 'pet') {
        this.hop(a);
        for (let i = 0; i < 3; i++) this.time.delayedCall(i * 180, () => this.floatUp(a.x + rand(-30, 30), a.y - 60, '💕', 40));
      } else if (action === 'dance') {
        this.animals.forEach((x, i) => this.time.delayedCall(i * 60, () => this.hop(x, true)));
        this.floatUp(this.W / 2, H * 0.5, '🎶', 70);
      } else {
        this.burst(rand(this.W * 0.2, this.W * 0.8), H * 0.35, ['⭐', '🎆', '🎇', '✨'], this.hasAnimation('fireworks') ? 18 : 8, 48);
      }
      this.floatUp(rand(this.W * 0.1, this.W * 0.9), H * 0.95, buddy, 40);
    }

    hop(t, spin = false) {
      if (!t.active) return;
      const y = t.y;
      this.tweens.add({ targets: t, y: y - 50, duration: 220, yoyo: true, repeat: spin ? 1 : 0, ease: 'Quad.easeOut' });
      if (spin && !rm()) this.tweens.add({ targets: t, angle: 360, duration: 800, onComplete: () => t.setAngle(0) });
    }

    // ---------- counting stage ----------
    clearStage() {
      this.stageItems.forEach((s) => { this.tweens.killTweensOf(s); s.destroy(); });
      this.stageItems = [];
      this.stageLayer.removeAll(true);
    }

    counting(n, emoji) {
      this.clearStage();
      const { W, H } = this;
      const perRow = n <= 6 ? n : Math.ceil(n / 2);
      const rows = Math.ceil(n / perRow);
      const size = Math.round(Math.min(H * (rows > 1 ? 0.13 : 0.17), (W * 0.8) / perRow / 1.1));
      const gap = size * 1.15;
      const startX = W / 2 - ((perRow - 1) * gap) / 2;
      const startY = H * 0.5 - ((rows - 1) * gap) / 2 + size * 0.4;
      this.countSpots = [];
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / perRow);
        const c = i % perRow;
        const tx = startX + c * gap;
        const ty = startY + r * gap;
        this.countSpots.push({ x: tx, y: ty, size });
        const t = this.add.text(-size, ty, emoji, { fontSize: `${size}px`, padding: { top: Math.round(size * 0.2) } }).setOrigin(0.5);
        this.stageLayer.add(t);
        this.stageItems.push(t);
        const delay = i * (rm() ? 150 : 750);
        if (rm()) { t.setPosition(tx, ty); continue; }
        this.tweens.add({ targets: t, x: tx, duration: 650, delay, ease: 'Sine.easeOut', onStart: () => DZ.audio.play('pop') });
        this.tweens.add({ targets: t, y: ty - 70, duration: 325, delay, yoyo: true, ease: 'Quad.easeOut' });
      }
    }

    countReveal() {
      (this.countSpots || []).forEach((s, i) => {
        this.time.delayedCall(i * 350, () => {
          const label = this.add.text(s.x, s.y - s.size * 0.75, String(i + 1), {
            fontFamily: 'Fredoka, ui-rounded, system-ui, sans-serif', fontSize: `${Math.round(s.size * 0.45)}px`, color: '#ffffff',
            backgroundColor: '#ff5d8f', padding: { x: 12, y: 2 }, fontStyle: 'bold',
          }).setOrigin(0.5).setScale(0);
          this.stageLayer.add(label);
          this.stageItems.push(label);
          this.tweens.add({ targets: label, scale: 1, duration: 250, ease: 'Back.easeOut' });
          DZ.audio.play('tap');
        });
      });
    }
  }

  const api = {
    game: null,
    scene: null,
    init(parentId) {
      return new Promise((resolve) => {
        api.game = new Phaser.Game({
          type: Phaser.AUTO,
          parent: parentId,
          backgroundColor: '#9be7ff',
          scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
          scene: [WorldScene],
          render: { antialias: true },
          banner: false,
          audio: { noAudio: true },
        });
        api._resolve = resolve;
      });
    },
    // Safe wrappers (no-ops until Phaser is ready).
    call(fn, ...args) { if (api.scene && api.scene.ready) return api.scene[fn](...args); return undefined; },
    setCatalog(c) { if (api.scene) api.scene.catalog = c; },
    setView(v) { api.call('setView', v); },
    counting: (n, e) => api.call('counting', n, e),
    countReveal: () => api.call('countReveal'),
    clearStage: () => api.call('clearStage'),
    confetti: (n) => api.call('confetti', n),
    burst: (...a) => api.call('burst', ...a),
    helper: (b, s, t) => api.call('helper', b, s, t),
    arrival: (b) => api.call('arrival', b),
    cheer: (b) => api.call('cheer', b),
    zooAction: (a, b) => api.call('zooAction', a, b),
    hex,
  };

  window.DZ = window.DZ || {};
  window.DZ.world = api;
})();
