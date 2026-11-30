/**
 * Phone controller. Deliberately DOM-only (no game engine) so it loads fast on
 * any phone. The TV does the talking; phones speak only when a child taps 🔊,
 * so 30 phones never talk over each other.
 */
(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = DZ.esc;

  const BUDDIES = ['🐶', '🐱', '🐰', '🐻', '🐼', '🐨', '🦊', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐤', '🦄', '🐙', '🐢', '🦋', '🐞', '🐳', '🦒', '🦓'];
  const PROFILE_KEY = 'dz.profile.v1';

  const S = {
    socket: null,
    code: (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4),
    profile: loadProfile(),
    me: null,
    pad: null,
    joined: false,
  };

  function loadProfile() {
    try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { return null; }
  }
  function saveProfile() {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(S.profile)); } catch { /* ignore */ }
  }
  const pidKey = () => 'dz.pid.' + S.code;
  const getPid = () => { try { return localStorage.getItem(pidKey()); } catch { return null; } };
  const setPid = (id) => { try { localStorage.setItem(pidKey(), id); } catch { /* ignore */ } };

  // ---------- camera (selfie = front, Color Hunt = back) ----------
  const cam = {
    stream: null,
    async start(video, facing) {
      this.stop();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-camera');
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 640 } }, audio: false });
      video.srcObject = this.stream;
      await video.play().catch(() => {});
    },
    stop() {
      if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    },
  };

  /** Centre square of the video → canvas (optionally mirrored, for selfies). */
  function grab(video, size, mirror = false) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const side = Math.min(vw, vh);
    if (mirror) { ctx.translate(size, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
    return c;
  }

  /** My face (or buddy) as HTML, used across the phone screens. */
  function meHtml(cls = 'av-me') {
    const ph = S.profile && S.profile.photo;
    return ph ? `<img class="${cls}" src="${ph}" alt="">` : esc(S.me ? S.me.buddy : (S.profile && S.profile.buddy) || '🐾');
  }

  // ---------- view helpers ----------
  function view(id) {
    if (id !== 'v-selfie' && id !== 'v-pad') cam.stop();
    $$('.view').forEach((v) => v.classList.toggle('hidden', v.id !== id));
    const h = $('#' + id + ' h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }

  function message(emoji, title, sub = '', btn = null) {
    $('#msg-emoji').textContent = emoji;
    $('#msg-h').textContent = title;
    $('#msg-sub').textContent = sub;
    const b = $('#msg-btn');
    b.classList.toggle('hidden', !btn);
    if (btn) { b.textContent = btn.label; b.onclick = btn.onClick; }
    view('v-msg');
  }

  function tapFeedback() {
    DZ.audio.unlock();
    DZ.audio.play('tap');
    DZ.vibrate(15);
  }

  function setMe() {
    $('#me').innerHTML = S.me ? `${meHtml()}${esc(S.me.name)}` : '';
  }

  // ---------- wake lock keeps the phone awake while playing ----------
  let wakeLock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); } } catch { /* optional */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.joined) keepAwake(); });

  // ---------- setup flow: code → buddy → name → band → join ----------
  function begin() {
    if (!S.code) { view('v-join'); setTimeout(() => $('#code').focus(), 100); return; }
    if (getPid() && S.profile) return join(); // returning to the same room: straight back in
    if (S.profile) {
      $('#quick-buddy').innerHTML = S.profile.photo ? `<img class="hero-photo" src="${S.profile.photo}" alt="">` : esc(S.profile.buddy);
      $('#quick-h').textContent = `Play as ${S.profile.buddy} ${S.profile.name || 'Friend'}?`;
      view('v-quick');
    } else view('v-buddy');
  }

  $('#join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    tapFeedback();
    const code = $('#code').value.toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length !== 4) { $('#join-err').textContent = 'The code has 4 letters 🙂'; return; }
    S.code = code;
    history.replaceState(null, '', `?room=${code}`);
    begin();
  });

  $('#btn-quick').onclick = () => { tapFeedback(); join(); };
  $('#btn-change').onclick = () => { tapFeedback(); view('v-buddy'); };

  $('#buddies').innerHTML = BUDDIES.map((b) => `<button data-buddy="${b}" aria-label="Buddy ${b}">${b}</button>`).join('');
  $('#buddies').addEventListener('click', (e) => {
    const b = e.target.closest('[data-buddy]');
    if (!b) return;
    tapFeedback();
    S.profile = { ...(S.profile || {}), buddy: b.dataset.buddy };
    $('#name-buddy').textContent = b.dataset.buddy;
    $('#name').value = S.profile.name || '';
    view('v-name');
  });

  $('#name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    tapFeedback();
    S.profile.name = $('#name').value.trim().slice(0, 12);
    $('#name').blur();
    openSelfie();
  });
  $('#btn-skip-name').onclick = () => { tapFeedback(); S.profile.name = ''; openSelfie(); };

  // ---------- selfie ----------
  let pendingSelfie = null;
  async function openSelfie() {
    pendingSelfie = null;
    $('#selfie-buddy').textContent = S.profile.buddy || '';
    $('#selfie-img').classList.add('hidden');
    $('#selfie-video').classList.remove('hidden');
    $('#btn-snap').classList.remove('hidden');
    $('#btn-use').classList.add('hidden');
    $('#btn-retake').classList.add('hidden');
    $('#selfie-msg').textContent = '';
    view('v-selfie');
    try {
      await cam.start($('#selfie-video'), 'user');
    } catch {
      $('#selfie-msg').textContent = "We can't use the camera here, so your animal buddy will play for you! 🐾";
      $('#btn-snap').classList.add('hidden');
    }
  }
  $('#btn-snap').onclick = () => {
    const v = $('#selfie-video');
    if (!v.videoWidth) return;
    tapFeedback();
    DZ.audio.play('pop');
    pendingSelfie = grab(v, 128, true).toDataURL('image/jpeg', 0.72);
    $('#selfie-img').src = pendingSelfie;
    $('#selfie-img').classList.remove('hidden');
    v.classList.add('hidden');
    $('#btn-snap').classList.add('hidden');
    $('#btn-use').classList.remove('hidden');
    $('#btn-retake').classList.remove('hidden');
  };
  $('#btn-retake').onclick = () => { tapFeedback(); openSelfie(); };
  $('#btn-use').onclick = () => { tapFeedback(); S.profile.photo = pendingSelfie; cam.stop(); view('v-band'); };
  $('#btn-skip-selfie').onclick = () => { tapFeedback(); S.profile.photo = null; cam.stop(); view('v-band'); };

  $$('.band').forEach((b) => (b.onclick = () => {
    tapFeedback();
    S.profile.band = b.dataset.band;
    saveProfile();
    join();
  }));

  async function join() {
    if (!S.socket.connected) {
      message('🌙', 'Waking up the zoo…', 'This can take a little while the first time.');
      S.pendingJoin = true;
      return;
    }
    S.pendingJoin = false;
    const res = await S.socket.call('player:join', {
      code: S.code, name: S.profile.name, buddy: S.profile.buddy, band: S.profile.band, playerId: getPid(), photo: S.profile.photo || null,
    });
    if (res.error) {
      if (/couldn't find/i.test(res.error)) {
        S.code = '';
        $('#join-err').textContent = res.error;
        view('v-join');
      } else message('🙈', res.error, '', { label: 'Try again', onClick: join });
      return;
    }
    S.joined = true;
    S.me = res.player;
    setPid(res.player.id);
    setMe();
    keepAwake();
    DZ.audio.play('join');
    DZ.vibrate([30, 40, 30]);
    if (!res.hostOnline) return message('😴', 'The TV is taking a nap…', 'Wait a moment, it will wake up soon.');
    applyState(res.state);
  }

  function applyState(st) {
    if (st.pad) return showPad(st.pad);
    if (st.phase === 'zoo') return view('v-zoo');
    if (st.game && (st.phase === 'intro' || st.phase === 'roundEnd' || st.phase === 'summary')) return waitScreen(`${st.game.emoji} ${st.game.title}`, 'Get ready for the next round!');
    waitScreen('Look at the TV! 📺', 'Waiting for the game to start…');
  }

  function waitScreen(title, sub) {
    $('#wait-buddy').innerHTML = meHtml('hero-photo');
    $('#wait-h').textContent = title;
    $('#wait-sub').textContent = sub;
    view('v-wait');
  }

  // ---------- answer pads ----------
  function showPad(pad) {
    S.pad = pad;
    S.padStep = 0;
    $('#pad-h').textContent = pad.title;
    $('#pad-hint').textContent = '';
    if (pad.alreadyHelped) return view('v-helped');
    renderPad();
    view('v-pad');
    DZ.vibrate(40);
  }

  function choiceButton(c, inner) {
    return `<button class="choice" data-choice="${esc(c.id)}" aria-label="${esc(c.label || c.id)}">${inner}</button>`;
  }

  function dotsHtml(n) {
    return `<span class="dots" aria-hidden="true">${'<i></i>'.repeat(n)}</span>`;
  }

  function renderPad() {
    const p = S.pad;
    const box = $('#pad');
    box.className = 'pad';
    let html = '';
    if (p.kind === 'choice') {
      if (p.choices.length === 2) box.classList.add('two-big');
      html = p.choices.map((c) => choiceButton(c, `<span class="e" aria-hidden="true">${c.emoji}</span><span>${esc(c.label)}</span>`)).join('');
    } else if (p.kind === 'number') {
      if (p.choices.length === 3) box.classList.add('three');
      html = p.choices.map((c) => choiceButton(c, `<span class="n">${esc(c.label)}</span>${dotsHtml(c.dots)}`)).join('');
    } else if (p.kind === 'shape') {
      if (p.choices.length === 2) box.classList.add('two-big');
      html = p.choices.map((c) => choiceButton(c, `<span class="shape">${DZ.shapes.svg(c.shape, c.color, c.label)}</span><span>${esc(c.label)}</span>`)).join('');
    } else if (p.kind === 'found') {
      box.classList.add('one');
      const c = p.color;
      html = `<div class="cam-wrap">
          <video id="hunt-video" playsinline muted autoplay></video>
          <div class="cam-ring" style="border-color:${c.hex}"></div>
          <div class="cam-chip"><i style="background:${c.hex}"></i>${esc(c.name.toUpperCase())} ${c.example}</div>
          <div class="cam-tip">Put the ${esc(c.name.toLowerCase())} thing inside the circle</div>
        </div>
        <button class="btn mint action-btn" data-check>📸 Check my color!</button>
        <div class="manual hidden" id="manual">
          <p>A grown-up can check: is it really ${esc(c.name.toLowerCase())}?</p>
          <button class="btn sun action-btn hold" data-manual>✅ Grown-up: press and hold</button>
        </div>`;
    } else if (p.kind === 'kind') {
      box.classList.add('one');
      if (S.padStep === 0) {
        html = `<div class="kind-emoji" aria-hidden="true">${p.card.emoji}</div>
          <button class="btn sun action-btn" data-step="done">💛 I did it!</button>`;
      } else {
        $('#pad-h').textContent = 'Who did you help?';
        box.className = 'pad';
        html = p.choices.map((c) => `<button class="choice cat" data-extra="${esc(c.id)}" data-send="done" aria-label="${esc(c.label)}"><span class="e" aria-hidden="true">${c.emoji}</span><span>${esc(c.label)}</span></button>`).join('');
      }
    }
    box.innerHTML = html;
    if (p.kind === 'found') startHuntCamera();
    else cam.stop();
  }

  async function startHuntCamera() {
    S.huntFails = 0;
    try {
      await cam.start($('#hunt-video'), 'environment');
    } catch {
      $('.cam-wrap').innerHTML = `<div class="swatch" style="background:${S.pad.color.hex};margin-top:20%">${S.pad.color.example}</div>`;
      $('[data-check]').classList.add('hidden');
      $('#manual').classList.remove('hidden');
      $('#pad-hint').textContent = 'No camera here. Find it, then show a grown-up!';
    }
  }

  function huntSamples(video) {
    const size = 90;
    const ctx = grab(video, size).getContext('2d');
    const box = Math.round(size * 0.4); // the centre circle
    const o = Math.round((size - box) / 2);
    const d = ctx.getImageData(o, o, box, box).data;
    const out = [];
    for (let y = 1; y < box; y += 3) for (let x = 1; x < box; x += 3) {
      const i = (y * box + x) * 4;
      out.push([d[i], d[i + 1], d[i + 2]]);
    }
    return out;
  }

  // Grown-up press-and-hold confirm (fallback when there's no camera or colour is tricky).
  let holdTimer = null;
  $('#pad').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-manual]');
    if (!b) return;
    b.classList.add('holding');
    holdTimer = setTimeout(() => { b.classList.remove('holding'); answer('found', { manual: true }, null); }, 1200);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => $('#pad').addEventListener(ev, () => {
    clearTimeout(holdTimer);
    $$('[data-manual]').forEach((b) => b.classList.remove('holding'));
  }));

  $('#pad').addEventListener('click', async (e) => {
    const check = e.target.closest('[data-check]');
    if (check) {
      const v = $('#hunt-video');
      if (!v || !v.videoWidth) return;
      DZ.audio.play('pop');
      const photo = grab(v, 112).toDataURL('image/jpeg', 0.6);
      return answer('found', { samples: huntSamples(v), photo }, null);
    }
    const step = e.target.closest('[data-step]');
    if (step) {
      tapFeedback();
      DZ.audio.play('correct');
      S.padStep = 1;
      renderPad();
      return;
    }
    const send = e.target.closest('[data-send]');
    if (send) return answer(send.dataset.send, send.dataset.extra, send);
    const btn = e.target.closest('[data-choice]');
    if (btn && !btn.classList.contains('tried')) answer(btn.dataset.choice, undefined, btn);
  });

  let answering = false;
  async function answer(choiceId, extra, btn) {
    if (answering || !S.pad) return;
    answering = true;
    tapFeedback();
    const res = await S.socket.call('player:answer', { roundId: S.pad.roundId, choiceId, extra });
    answering = false;
    if (res.ok) {
      DZ.audio.play('correct');
      DZ.vibrate([40, 60, 40]);
      const cheers = ['Yay! You helped the team!', 'Super! The team got stronger!', 'Wonderful! Thank you, friend!', 'You did it! High five! 🙌'];
      $('#helped-h').textContent = S.pad && S.pad.kind === 'found' ? `Yes! That's ${S.pad.color.name}! 🎉` : cheers[Math.floor(Math.random() * cheers.length)];
      view('v-helped');
    } else if (res.stale) {
      // Round already finished — the celebration screen will arrive.
    } else {
      DZ.audio.play('tryAgain');
      DZ.vibrate(80);
      if (btn) { btn.classList.add('tried', 'wiggle'); btn.setAttribute('aria-disabled', 'true'); }
      $('#pad-hint').textContent = res.hint || "Let's look again!";
      if (S.pad && S.pad.kind === 'found' && ++S.huntFails >= 3) $('#manual').classList.remove('hidden'); // tricky light? a grown-up can help
      if (res.glow) { const g = $(`[data-choice="${CSS.escape(res.glow)}"]`); if (g) g.classList.add('glow'); }
      DZ.speech.say(res.hint || "Let's look again!", { force: true });
    }
  }

  $('#btn-hear').onclick = () => { tapFeedback(); if (S.pad) DZ.speech.say(S.pad.say || S.pad.title, { force: true }); };

  // ---------- cheers & zoo ----------
  const cheer = () => { tapFeedback(); DZ.audio.play('heart'); S.socket.call('player:cheer'); };
  $('#btn-cheer').onclick = cheer;
  $('#btn-cheer2').onclick = cheer;
  $$('.zoo-btn').forEach((b) => (b.onclick = () => {
    tapFeedback();
    b.classList.remove('pop-in'); void b.offsetWidth; b.classList.add('pop-in');
    S.socket.call('zoo:action', { action: b.dataset.action });
  }));

  // ---------- settings sheet ----------
  $('#btn-gear').onclick = () => {
    $$('#sheet [data-set]').forEach((c) => (c.checked = !!DZ.settings[c.dataset.set]));
    $('#btn-leave').classList.toggle('hidden', !S.joined);
    $('#btn-rebuddy').classList.toggle('hidden', !S.joined);
    $('#sheet').classList.remove('hidden');
  };
  $$('#sheet [data-set]').forEach((c) => (c.onchange = () => { DZ.settings[c.dataset.set] = c.checked; DZ.saveSettings(); }));
  $('#btn-sheet-close').onclick = () => $('#sheet').classList.add('hidden');
  $('#btn-rebuddy').onclick = () => { $('#sheet').classList.add('hidden'); view('v-buddy'); };
  $('#btn-leave').onclick = async () => {
    $('#sheet').classList.add('hidden');
    await S.socket.call('player:leave');
    try { localStorage.removeItem(pidKey()); } catch { /* ignore */ }
    S.joined = false; S.me = null; setMe();
    message('👋', 'Bye bye! Thanks for playing!', 'Come back soon.', { label: 'Join again', onClick: () => begin() });
  };

  // ---------- socket ----------
  function wire() {
    const s = S.socket;
    s.on('connect', () => {
      $('#net').textContent = '';
      if (S.joined || S.pendingJoin) join(); // automatic rejoin after a Wi-Fi blip
    });
    s.on('disconnect', () => ($('#net').textContent = '📡 reconnecting…'));
    s.on('connect_error', () => ($('#net').textContent = '🌙 waking up the zoo…'));

    s.on('game:intro', (d) => {
      S.pad = null;
      $('#wait-buddy').textContent = d.emoji;
      $('#wait-h').textContent = d.title;
      $('#wait-sub').textContent = d.howTo;
      view('v-wait');
      DZ.vibrate(30);
    });
    s.on('round:pad', showPad);
    s.on('round:end', (d) => {
      S.pad = null;
      $('#cel-emoji').textContent = d.reveal ? d.reveal.emoji : '🎉';
      $('#cel-h').textContent = d.everyone ? 'Everyone helped! 🎉' : d.meterFull ? 'Team, you did it!' : 'Great trying, team!';
      $('#cel-sub').textContent = d.reveal ? d.reveal.say : '';
      $('#cel-stars').innerHTML = Array.from({ length: d.stars }, (_, i) => `<span style="animation-delay:${i * 0.3}s">⭐</span>`).join('');
      view('v-celebrate');
      DZ.audio.play('star');
    });
    s.on('game:end', (d) => {
      S.pad = null;
      const newAnimals = d.unlocks.animals.length;
      $('#cel-emoji').textContent = newAnimals ? '🎁' : '🏆';
      $('#cel-h').textContent = `+${d.starsEarned} Dream Stars!`;
      $('#cel-sub').textContent = newAnimals ? `${newAnimals} new animal ${newAnimals === 1 ? 'friend' : 'friends'} joined the zoo! Look at the TV!` : 'Amazing teamwork! Look at the TV!';
      $('#cel-stars').innerHTML = '⭐'.repeat(Math.min(5, Math.ceil(d.starsEarned / 4))).split('').map((s) => `<span>${s}</span>`).join('');
      view('v-celebrate');
      DZ.audio.play('fanfare');
      DZ.vibrate([50, 50, 50, 50, 120]);
    });
    s.on('zoo:open', () => { view('v-zoo'); DZ.vibrate(30); });
    s.on('room:lobby', () => { if (S.joined) waitScreen('Look at the TV! 📺', 'Choosing the next adventure…'); });
    s.on('room:hostAway', () => { if (S.joined) message('😴', 'The TV is taking a nap…', 'Wait a moment, it will wake up soon.'); });
    s.on('room:hostBack', () => { if (S.joined) waitScreen('The TV is back! 📺', 'Look at the TV!'); });
    s.on('player:removed', () => {
      S.joined = false; S.me = null; setMe();
      try { localStorage.removeItem(pidKey()); } catch { /* ignore */ }
      message('👋', 'You left the game', 'A grown-up can help you join again.', { label: 'Join again', onClick: () => begin() });
    });
    s.on('room:closed', () => {
      S.joined = false;
      message('🌙', 'The zoo is closed for now', 'Thanks for playing! Start a new game on the TV.', { label: 'Enter a new code', onClick: () => { S.code = ''; view('v-join'); } });
    });
  }

  // ---------- start ----------
  S.socket = DZ.net.connect();
  wire();
  if (S.code) $('#code').value = S.code;
  begin();
  // unlock audio on the first touch anywhere
  document.addEventListener('pointerdown', () => DZ.audio.unlock(), { once: true });
})();
