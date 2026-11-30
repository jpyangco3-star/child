/**
 * Tiny synthesized sound kit (Web Audio) — no audio files, instant loading,
 * soft and friendly timbres (sine/triangle only, no harsh buzzers).
 */
(function () {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let musicTimer = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = DZ.settings.volume;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.18;
      musicGain.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, { at = 0, dur = 0.18, type = 'sine', vol = 0.3, slide = 0, dest } = {}) {
    if (!ensure()) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(dest || master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G4: 392, A4: 440, C4: 261.63, E4: 329.63 };

  const sfx = {
    tap: () => tone(660, { dur: 0.08, type: 'triangle', vol: 0.2 }),
    pop: () => tone(500, { dur: 0.12, slide: 500, vol: 0.25 }),
    join: () => [N.C5, N.E5, N.G5].forEach((f, i) => tone(f, { at: i * 0.08, type: 'triangle' })),
    correct: () => [N.E5, N.G5, N.C6].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.22, type: 'triangle', vol: 0.28 })),
    tryAgain: () => { tone(N.A4, { dur: 0.16, vol: 0.18 }); tone(N.G4, { at: 0.14, dur: 0.22, vol: 0.16 }); },
    star: () => [N.C6, N.E6].forEach((f, i) => tone(f, { at: i * 0.07, dur: 0.3, vol: 0.18 })),
    whoosh: () => tone(300, { dur: 0.35, slide: 900, type: 'triangle', vol: 0.12 }),
    meterFull: () => [N.C5, N.E5, N.G5, N.C6, N.G5, N.C6].forEach((f, i) => tone(f, { at: i * 0.08, dur: 0.2, type: 'triangle', vol: 0.25 })),
    fanfare: () => [[N.C5, 0], [N.E5, 0.15], [N.G5, 0.3], [N.C6, 0.45], [N.G5, 0.62], [N.C6, 0.75]].forEach(([f, at]) => tone(f, { at, dur: 0.3, type: 'triangle', vol: 0.3 })),
    unlock: () => [N.G4, N.C5, N.E5, N.G5, N.C6, N.E6].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.4, vol: 0.22 })),
    heart: () => tone(880, { dur: 0.25, slide: 300, vol: 0.15 }),
  };

  function play(name) {
    if (!DZ.settings.sfx || !sfx[name]) return;
    try { sfx[name](); } catch { /* audio is a nice-to-have */ }
  }

  // Gentle pentatonic lullaby loop.
  const melody = [N.C5, N.E5, N.G5, N.E5, N.A5, N.G5, N.E5, N.D5, N.C5, N.D5, N.E5, N.G5, N.E5, N.D5, N.C5, null];
  const bass = [N.C4, N.C4, N.A4 / 2, N.A4 / 2, N.G4 / 2, N.G4 / 2, N.C4, N.C4];
  function startMusic() {
    if (!DZ.settings.music || musicTimer || !ensure()) return;
    let step = 0;
    musicTimer = setInterval(() => {
      const f = melody[step % melody.length];
      if (f) tone(f, { dur: 0.45, type: 'sine', vol: 0.5, dest: musicGain });
      if (step % 2 === 0) tone(bass[(step / 2) % bass.length], { dur: 0.8, type: 'triangle', vol: 0.35, dest: musicGain });
      step++;
    }, 420);
  }
  function stopMusic() {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  function setVolume(v) {
    DZ.settings.volume = v;
    if (master) master.gain.value = v;
  }

  window.DZ = window.DZ || {};
  window.DZ.audio = { unlock: ensure, play, startMusic, stopMusic, setVolume };
})();
