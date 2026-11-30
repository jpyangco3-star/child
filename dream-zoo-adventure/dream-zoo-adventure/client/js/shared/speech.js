/**
 * Voice narration so pre-readers can play. Uses the browser's built-in
 * speech synthesis (no network, no data leaves the device).
 */
(function () {
  const synth = window.speechSynthesis;
  let voice = null;

  function pickVoice() {
    if (!synth) return;
    const voices = synth.getVoices();
    const en = voices.filter((v) => /^en/i.test(v.lang));
    // Prefer warm, natural-sounding voices when available.
    voice = en.find((v) => /samantha|karen|moira|tessa|female|google uk english female|aria|jenny|zira/i.test(v.name)) || en.find((v) => /google/i.test(v.name)) || en[0] || voices[0] || null;
  }
  if (synth) {
    pickVoice();
    synth.onvoiceschanged = pickVoice;
  }

  function say(text, { interrupt = true, rate = 0.92, pitch = 1.15, force = false } = {}) {
    if (!synth || (!DZ.settings.voice && !force) || !text) return;
    try {
      if (interrupt) synth.cancel();
      const u = new SpeechSynthesisUtterance(String(text).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
      if (voice) u.voice = voice;
      u.rate = rate;
      u.pitch = pitch;
      u.volume = Math.min(1, DZ.settings.volume + 0.2);
      synth.speak(u);
    } catch { /* speech is best-effort */ }
  }

  function stop() {
    if (synth) synth.cancel();
  }

  window.DZ = window.DZ || {};
  window.DZ.speech = { say, stop, supported: !!synth };
})();
