/**
 * Teacher-voice narration so pre-readers can play.
 *
 * Uses the browser's built-in speech (free, offline, no data leaves the device),
 * but works hard to sound like a warm teacher instead of a robot:
 *  1. Picks the most natural voice available (Edge "Online (Natural)" neural voices,
 *     Apple Premium/Enhanced voices, Google voices), never the novelty/robotic ones.
 *  2. Teacher pacing: a little slower, natural pitch (high pitch is what sounds "AI").
 *  3. Speaks sentence by sentence with short breaths in between, like a person reading aloud.
 *  4. Grown-ups can choose and test the voice in ⚙️ Settings; the choice is remembered.
 */
(function () {
  const synth = window.speechSynthesis;
  let voices = [];
  let queue = [];
  let speaking = false;
  let gapTimer = null;

  // Higher score = more natural. Patterns are matched against "name lang".
  const RANKS = [
    [/(Ava|Emma|Jenny|Aria|Michelle|Sonia|Libby|Maisie|Natasha|Clara|Neerja).*Online.*Natural/i, 100],
    [/Online.*Natural/i, 92],
    [/(Ava|Zoe|Samantha|Allison|Susan|Serena|Karen|Moira|Tessa|Fiona|Evan|Nicky).*(Premium|Enhanced)/i, 90],
    [/(Premium|Enhanced|Neural|Natural)/i, 85],
    [/Google UK English Female/i, 80],
    [/Google US English/i, 76],
    [/\b(Samantha|Karen|Moira|Tessa|Ava|Zoe|Allison|Serena|Fiona|Nicky)\b/i, 66],
    [/Google/i, 55],
    [/Microsoft (Zira|Hazel|Susan|Catherine|Heera)/i, 42],
  ];
  // Novelty and very old voices that sound robotic.
  const AVOID = /(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Grandma|Grandpa|Rocko|Shelley|Flo|Eddy|Reed|Sandy|espeak)/i;

  function score(v) {
    if (!/^en/i.test(v.lang)) return -1;
    if (AVOID.test(v.name)) return 0;
    const key = `${v.name} ${v.lang}`;
    let s = 20;
    for (const [re, pts] of RANKS) if (re.test(key)) { s = pts; break; }
    if (/en[-_](US|GB|AU|PH|IE|NZ|CA)/i.test(v.lang)) s += 2;
    return s;
  }

  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices().filter((v) => score(v) > 0).sort((a, b) => score(b) - score(a));
  }
  if (synth) {
    loadVoices();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices);
    else synth.onvoiceschanged = loadVoices;
  }

  function currentVoice() {
    if (!voices.length) loadVoices();
    const chosen = DZ.settings.voiceName && voices.find((v) => v.name === DZ.settings.voiceName);
    return chosen || voices[0] || null;
  }

  /** Teacher prosody per voice family: neural voices already sound natural, so leave them be. */
  function prosody(v) {
    const n = v ? v.name : '';
    const slower = DZ.settings.voiceSlow ? 0.9 : 1;
    if (/Natural|Neural|Premium|Enhanced/i.test(n)) return { rate: 0.95 * slower, pitch: 1.0 };
    if (/Google/i.test(n)) return { rate: 0.9 * slower, pitch: 1.03 };
    return { rate: 0.88 * slower, pitch: 1.0 };
  }

  /** Make written prompts read naturally aloud. */
  function shape(text) {
    return String(text)
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '') // emoji
      .replace(/\b([A-Z]{2,})\b/g, (w) => w.charAt(0) + w.slice(1).toLowerCase()) // "BLUE" → "Blue", not B-L-U-E
      .replace(/["“”]/g, '')
      .replace(/…/g, '...')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Split into short sentences so it breathes like a person (also avoids Chrome's long-utterance cut-off). */
  function sentences(text) {
    return (text.match(/[^.!?]+[.!?]*/g) || [text]).map((s) => s.trim()).filter(Boolean);
  }

  function next() {
    if (!queue.length) { speaking = false; return; }
    speaking = true;
    const { text, voice, p } = queue.shift();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    u.rate = p.rate;
    u.pitch = p.pitch;
    u.volume = Math.min(1, (DZ.settings.volume ?? 0.7) + 0.25);
    const breath = /[!?]$/.test(text) ? 260 : 180;
    u.onend = () => { gapTimer = setTimeout(next, breath); };
    u.onerror = () => { gapTimer = setTimeout(next, 50); };
    synth.speak(u);
  }

  function say(text, { interrupt = true, force = false } = {}) {
    if (!synth || (!DZ.settings.voice && !force) || !text) return;
    try {
      const clean = shape(text);
      if (!clean) return;
      if (interrupt) stop();
      const voice = currentVoice();
      const p = prosody(voice);
      sentences(clean).forEach((s) => queue.push({ text: s, voice, p }));
      if (!speaking) next();
    } catch { /* speech is best-effort */ }
  }

  function stop() {
    queue = [];
    clearTimeout(gapTimer);
    speaking = false;
    if (synth) synth.cancel();
  }

  /** For the settings picker: best voices first, with a friendly label. */
  function list() {
    if (!voices.length) loadVoices();
    return voices.slice(0, 25).map((v) => ({
      name: v.name,
      label: `${v.name.replace(/^Microsoft /, '').replace(/ - English.*$/, '')} (${v.lang})${score(v) >= 85 ? ' ★ natural' : ''}`,
    }));
  }

  function bestIsNatural() {
    const v = currentVoice();
    return !!v && score(v) >= 85;
  }

  window.DZ = window.DZ || {};
  window.DZ.speech = { say, stop, list, bestIsNatural, current: () => currentVoice(), supported: !!synth };
})();
