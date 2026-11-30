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

  // ---------- view helpers ----------
  function view(id) {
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
    $('#me').textContent = S.me ? `${S.me.buddy} ${S.me.name}` : '';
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
      $('#quick-buddy').textContent = S.profile.buddy;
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
    view('v-band');
  });
  $('#btn-skip-name').onclick = () => { tapFeedback(); S.profile.name = ''; view('v-band'); };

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
      code: S.code, name: S.profile.name, buddy: S.profile.buddy, band: S.profile.band, playerId: getPid(),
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
    $('#wait-buddy').textContent = S.me ? S.me.buddy : '🐾';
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
      if (S.padStep === 0) {
        const c = p.color;
        html = `<div class="swatch" style="background:${c.hex};${c.id === 'white' ? 'border-color:#d9d2f2' : ''}" role="img" aria-label="${esc(c.name)}">${c.example}</div>
          <button class="btn mint action-btn" data-step="found">🙋 I found it!</button>`;
      } else {
        $('#pad-h').textContent = 'What did you find?';
        box.className = 'pad';
        html = p.choices.map((c) => `<button class="choice cat" data-extra="${esc(c.id)}" data-send="found" aria-label="${esc(c.label)}"><span class="e" aria-hidden="true">${c.emoji}</span><span>${esc(c.label)}</span></button>`).join('');
      }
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
  }

  $('#pad').addEventListener('click', async (e) => {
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
      $('#helped-h').textContent = cheers[Math.floor(Math.random() * cheers.length)];
      view('v-helped');
    } else if (res.stale) {
      // Round already finished — the celebration screen will arrive.
    } else {
      DZ.audio.play('tryAgain');
      DZ.vibrate(80);
      if (btn) { btn.classList.add('tried', 'wiggle'); btn.setAttribute('aria-disabled', 'true'); }
      $('#pad-hint').textContent = res.hint || "Let's look again!";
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
