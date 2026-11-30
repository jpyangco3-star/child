/**
 * TV / host controller: socket protocol + DOM HUD screens.
 * Visuals in the world behind the HUD are delegated to DZ.world (Phaser).
 */
(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = DZ.esc;

  const S = {
    socket: null, code: null, hostToken: null, catalog: null, zoo: null, players: [], games: [],
    dailyGame: null, dailyClaimed: false, streakBonus: 0, nextGoal: null, settings: { difficulty: 1 },
    game: null, round: null, lastSay: '', lastMode: null, lastGameId: null, timers: [], photos: {},
  };

  const GAME_THEME = { colorHunt: 'meadow', animalMatch: 'jungle', countingSafari: 'ocean', shapeExplorer: 'snow', kindnessQuest: 'sky' };
  const PATTERN = { dots: '●', stripes: '▬', stars: '★', leaves: '❦', waves: '〰', hearts: '♥', flowers: '✿', checks: '▦', clouds: '☁', moons: '☾' };

  // ---------- screen helpers ----------
  const SCREENS = ['scr-start', 'scr-connect', 'scr-lobby', 'scr-picker', 'scr-game', 'scr-zoo'];
  const OVERLAYS = ['ov-intro', 'ov-round', 'ov-summary', 'ov-garden', 'ov-badges', 'ov-settings'];
  function show(id) {
    SCREENS.forEach((s) => $('#' + s).classList.toggle('hidden', s !== id));
    S.screen = id;
    DZ.remote.focusFirst($('#' + id)); // TV remote: the main button is selected and ready for OK
  }
  function overlay(id) {
    OVERLAYS.forEach((o) => $('#' + o).classList.toggle('hidden', o !== id));
    if (id && id !== 'ov-intro' && id !== 'ov-round') DZ.remote.focusFirst($('#' + id));
  }
  const closeOverlays = () => overlay(null);

  function say(text, { caption = true } = {}) {
    S.lastSay = text;
    if (caption) $('#caption').textContent = text;
    DZ.speech.say(text);
    DZ.announce(text);
  }

  function toast(msg, ms = 3000) {
    const t = document.createElement('div');
    t.className = 'toast pop-in';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  function later(ms, fn) { const t = setTimeout(fn, ms); S.timers.push(t); return t; }
  function clearLater() { S.timers.forEach(clearTimeout); S.timers = []; }

  const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const animal = (id) => S.catalog.animals.find((a) => a.id === id);
  const connectedPlayers = () => S.players.filter((p) => p.connected);
  /** A player's face: their selfie if they took one, otherwise their animal buddy. */
  const av = (p, cls = '') => (S.photos[p.id]
    ? `<img class="av ${cls}" src="${S.photos[p.id]}" alt="">`
    : `<span class="b" aria-hidden="true">${esc(p.buddy)}</span>`);
  function setPhoto(id, photo) {
    if (photo) S.photos[id] = photo; else delete S.photos[id];
    DZ.world.addPhoto(id, photo);
  }

  // ---------- boot ----------
  // ---------- start: sound + narrator ----------
  // Browsers only allow sound after the first press, so: try to start straight away
  // (works on many TVs and browsers that allow autoplay); otherwise ANY press —
  // the remote's OK, a key, a click or a tap — opens the zoo with sound on.
  let booted = false;
  const startOnAnyPress = (e) => {
    if (booted || $('#scr-start').classList.contains('hidden')) return;
    if (e.type === 'keydown' && ['F', 'f'].includes(e.key)) return;
    boot();
  };
  ['keydown', 'pointerdown'].forEach((ev) => document.addEventListener(ev, startOnAnyPress));
  $('#btn-start').addEventListener('click', boot);
  (async function tryAutoStart() {
    const ctx = DZ.audio.unlock();
    await new Promise((r) => setTimeout(r, 250));
    if (ctx && ctx.state === 'running') boot();
    else $('#btn-start').focus({ preventScroll: true });
  })();
  // If the TV went to sleep and paused audio, the next press wakes the sound back up.
  ['keydown', 'pointerdown'].forEach((ev) => document.addEventListener(ev, () => { if (booted) { DZ.audio.unlock(); if (DZ.settings.music) DZ.audio.startMusic(); } }));

  async function boot() {
    if (booted) return;
    booted = true;
    DZ.audio.unlock();
    DZ.audio.play('join');
    DZ.audio.startMusic();
    show('scr-connect');
    DZ.speech.say('Hello, friends! Welcome to the Dream Zoo!');
    await DZ.world.init('stage');
    DZ.net.wake();
    const slow = setTimeout(() => {
      $('#connect-msg').textContent = 'Almost there… the zoo server is waking up from a nap. Free servers sleep when nobody is playing.';
    }, 6000);
    S.socket = DZ.net.connect({ onStatus });
    wireSocket();
    S.socket.on('connect', () => { clearTimeout(slow); openRoom(); });
  }

  function onStatus(s) {
    const badge = $('#net-badge');
    if (s === 'online') badge.classList.add('hidden');
    else if (S.code) { badge.textContent = s === 'offline' ? 'Connection lost… trying again' : 'Reconnecting…'; badge.classList.remove('hidden'); }
  }

  async function openRoom() {
    const saved = DZ.store.loadHost();
    let res = null;
    if (saved && saved.code) res = await S.socket.call('host:resume', saved);
    if (!res || res.error) {
      res = await S.socket.call('host:create', {
        zoo: DZ.store.loadZoo(),
        joinBase: new URL('play.html', location.href).href,
        today: DZ.store.today(),
      });
    }
    if (res.error) {
      $('#connect-title').textContent = 'Hmm, the zoo gate is stuck';
      $('#connect-msg').textContent = res.error;
      return;
    }
    applyRoom(res);
  }

  function applyRoom(res) {
    Object.assign(S, {
      code: res.code, hostToken: res.hostToken, catalog: res.catalog, zoo: res.zoo, players: res.players,
      games: res.games, dailyGame: res.dailyGame, dailyClaimed: res.dailyClaimed, streakBonus: res.streakBonus,
      nextGoal: res.nextGoal, settings: res.settings,
    });
    DZ.store.saveHost({ code: S.code, hostToken: S.hostToken });
    DZ.store.saveZoo(S.zoo);
    DZ.world.setCatalog(S.catalog);
    (res.players || []).forEach((p) => setPhoto(p.id, p.photo));
    $('#qr').src = res.qr;
    const u = new URL(res.joinUrl);
    $('#join-host').textContent = u.host + u.pathname;
    $('#room-code').textContent = S.code;
    $('#room-code').setAttribute('aria-label', 'Room code ' + S.code.split('').join(' '));
    renderPlayers();
    renderGamePicker();

    const cur = res.current;
    if (cur && cur.round) {
      S.game = cur.intro;
      onRoundStart(cur.round);
      updateMeter(cur.round.helped, cur.round.goal, cur.round.total);
    } else if (cur && cur.intro) {
      onIntro(cur.intro);
    } else if (res.phase === 'zoo') {
      openZoo();
    } else {
      renderLobby(true);
    }
  }

  // ---------- lobby ----------
  function renderLobby(greet = false) {
    clearLater();
    closeOverlays();
    show('scr-lobby');
    DZ.world.clearStage();
    DZ.world.setView({ mode: 'lobby', zoo: S.zoo, theme: 'meadow' });
    renderPath();
    renderPlayers();
    $('#caption').textContent = '';
    if (greet) say('Scan the code with a phone to join the team!', { caption: false });
  }

  function renderPath() {
    const z = S.zoo;
    $('#star-total').textContent = z.stars;
    const g = S.nextGoal;
    if (g) {
      const pct = Math.max(3, Math.min(100, ((z.stars - g.from) / (g.at - g.from)) * 100));
      $('#path-fill').style.width = pct + '%';
      $('#path-next').textContent = animal(g.animal).emoji;
      const left = g.at - z.stars;
      $('#path-text').textContent = `${left} more ${left === 1 ? 'star' : 'stars'} to meet a new animal friend! One step at a time 👣`;
    } else {
      $('#path-fill').style.width = '100%';
      $('#path-next').textContent = '🏆';
      $('#path-text').textContent = 'You welcomed every animal! Keep dreaming and growing your garden 🌷';
    }
    const st = z.streak;
    let streak = '';
    if (st.count > 1) streak = `🌳 Dream Streak: day ${st.count}`;
    else if (st.count === 1) streak = z.stats.games > 0 ? '🌱 Welcome back, dreamers!' : '🌱 Your Dream Streak starts today!';
    if (S.streakBonus > 0) streak += ` · +${S.streakBonus} bonus after your next game`;
    $('#streak').textContent = streak;
  }

  function renderPlayers() {
    const list = $('#players');
    list.innerHTML = S.players
      .map((p) => `<li class="${p.connected ? '' : 'off'}">${av(p)}${esc(p.name)}</li>`)
      .join('');
    const n = connectedPlayers().length;
    $('#player-count').textContent = n === 1 ? '1 friend here' : `${n} friends here`;
    const need = $('#need-players');
    ['#btn-journey', '#btn-pick', '#btn-zoo'].forEach((b) => ($(b).disabled = n === 0));
    if (n === 0) { need.textContent = '📱 Waiting for friends to join…'; need.classList.remove('hidden'); }
    else if (n === 1) { need.textContent = 'Invite the whole family! (You can also start now.)'; need.classList.remove('hidden'); }
    else need.classList.add('hidden');
    $('#manage-players').innerHTML = S.players
      .map((p) => `<li><button data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">${av(p, 'sm')} ${esc(p.name)} ✖</button></li>`)
      .join('') || '<li class="hint">No players yet.</li>';
  }

  function renderGamePicker() {
    $('#game-grid').innerHTML = S.games
      .map((g) => `<button class="game-card" data-game="${g.id}">
          ${g.id === S.dailyGame ? '<span class="tag">🌞 Dream of the Day</span>' : ''}
          <span class="e" aria-hidden="true">${g.emoji}</span><b>${esc(g.title)}</b>
        </button>`)
      .join('');
  }

  async function start(mode, gameId) {
    DZ.audio.play('tap');
    S.lastMode = mode;
    S.lastGameId = gameId || null;
    const res = await S.socket.call('host:start', { mode, gameId });
    if (res && res.error) { toast(res.error); say(res.error, { caption: false }); }
  }

  // ---------- game flow ----------
  function onIntro(d) {
    clearLater();
    S.game = d;
    show('scr-game');
    DZ.world.clearStage();
    DZ.world.setView({ mode: 'game', zoo: S.zoo, theme: GAME_THEME[d.gameId] || 'meadow' });
    $('#game-title').textContent = d.title;
    $('#game-emoji').textContent = d.emoji;
    $('#prompt').innerHTML = '';
    $('#gallery').innerHTML = '';
    $('#caption').textContent = '';
    renderDots(0, 4);
    updateMeter(0, 1, 0);
    $('#intro-emoji').textContent = d.emoji;
    $('#intro-title').textContent = d.title;
    $('#intro-how').textContent = d.howTo;
    $('#intro-journey').textContent = d.journey ? `🚀 Dream Journey · game ${d.journey.index + 1} of ${d.journey.total}` : '';
    $('#intro-daily').classList.toggle('hidden', !(d.isDreamOfTheDay && !S.dailyClaimed));
    overlay('ov-intro');
    DZ.audio.play('whoosh');
    say(`${d.title}! ${d.howTo}`, { caption: false });
  }

  function renderDots(index, total) {
    $('#round-dots').innerHTML = Array.from({ length: total }, (_, i) =>
      `<i class="${i < index ? 'done' : i === index ? 'now' : ''}" aria-label="Round ${i + 1}${i < index ? ' done' : ''}">${i < index ? '⭐' : ''}</i>`).join('');
  }

  function onRoundStart(d) {
    clearLater();
    closeOverlays();
    show('scr-game');
    S.round = { ...d, helped: d.helped || 0 };
    if (S.game) { $('#game-title').textContent = S.game.title; $('#game-emoji').textContent = S.game.emoji; }
    renderDots(d.index, d.rounds);
    updateMeter(0, d.goal, d.total);
    $('#meter-buddies').innerHTML = '';
    $('#gallery').innerHTML = '';
    $('#finish-line').classList.toggle('hidden', !d.meterFull);
    $('#ov-round').classList.remove('top');
    renderPrompt(d.prompt);
    renderWaiting(d.waitingFor || []);
    DZ.audio.play('whoosh');
    say(d.say);
  }

  function renderPrompt(p) {
    const box = $('#prompt');
    DZ.world.clearStage();
    if (p.type === 'color') {
      const c = p.color;
      const pat = (PATTERN[c.pattern] || '●').repeat(60);
      const border = c.id === 'white' ? 'border-color:#d9d2f2' : '';
      box.innerHTML = `<div class="big-card">
        <div class="color-blob" style="background:${c.hex};${border}" role="img" aria-label="${esc(c.name)}, with a ${esc(c.pattern)} pattern">
          <span class="pat" aria-hidden="true" style="color:${c.id === 'white' || c.id === 'yellow' ? 'rgba(59,42,107,.35)' : ''}">${pat}</span>
          <span class="ex" aria-hidden="true">${c.example}</span>
        </div>
        <div class="title">Find something <span style="color:${c.id === 'white' ? 'var(--ink)' : c.hex};-webkit-text-stroke:${c.id === 'white' || c.id === 'yellow' ? '1.5px #3b2a6b' : '0'}">${esc(c.name.toUpperCase())}</span>!</div>
        <div class="sub">${esc(c.name)}, like ${esc(c.exampleName)} ${c.example}</div></div>`;
    } else if (p.type === 'animal') {
      const q = { sound: 'Who says…', food: 'Who likes to eat…', home: 'Who lives in…' }[p.variant];
      box.innerHTML = `<div class="big-card"><div class="sub">${q}</div>
        <div class="clue-emoji" aria-hidden="true">${p.clue.emoji}</div>
        <div class="clue-text">${esc(p.clue.text)}</div></div>`;
    } else if (p.type === 'count') {
      box.innerHTML = '';
      DZ.world.counting(p.n, p.emoji);
    } else if (p.type === 'shape') {
      box.innerHTML = `<div class="big-card"><div class="clue-emoji" aria-hidden="true">${p.object}</div>
        <div class="clue-text">What shape is ${esc(p.objectName)}?</div></div>`;
    } else if (p.type === 'kindness') {
      box.innerHTML = `<div class="big-card kind-card"><div class="sub">💛 Kindness Card</div>
        <div class="clue-emoji" aria-hidden="true">${p.card.emoji}</div>
        <div class="clue-text">${esc(p.card.text)}</div>
        <div class="sub">Do it together, then tap <b>I did it!</b></div></div>`;
    }
  }

  /** Show (kindly) who the team is still waiting for, and give a soft teacher nudge if it takes a while. */
  function renderWaiting(list) {
    const box = $('#waiting');
    clearTimeout(S.nudgeTimer);
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = list.length <= 6
      ? `<span class="lbl">Waiting for</span>${list.map((p) => `<span class="w">${av(p, 'sm')}${esc(p.name)}</span>`).join('')}`
      : `<span class="lbl">Waiting for ${list.length} friends… take your time!</span>`;
    if (list.length <= 3 && S.round) {
      const names = list.map((p) => p.name).join(' and ');
      S.nudgeTimer = later(20000, () => DZ.speech.say(`Take your time, ${names}. We are all waiting for you!`, { interrupt: false }));
    }
  }

  function updateMeter(helped, goal, total) {
    const pct = Math.min(100, (helped / Math.max(1, goal)) * 100);
    const fill = $('#meter-fill');
    fill.style.width = pct + '%';
    fill.classList.toggle('full', helped >= goal && helped > 0);
    $('#meter-text').textContent = helped >= total && total > 0 ? `Everyone helped! (${helped})` : `${helped} / ${goal} helpers`;
  }

  function meterPoint() {
    const r = $('.meter').getBoundingClientRect();
    const fr = $('#meter-fill').getBoundingClientRect();
    return { x: Math.max(r.left + 30, fr.right - 20), y: r.top + r.height / 2 };
  }

  function onProgress(d) {
    if (!S.round || d.roundId !== S.round.roundId) return;
    S.round.helped = d.helped;
    updateMeter(d.helped, d.goal, d.total);
    if (d.waitingFor) renderWaiting(d.waitingFor);
    const chip = document.createElement('span');
    chip.innerHTML = av(d.helper, 'sm');
    $('#meter-buddies').appendChild(chip);
    DZ.world.helper(d.helper.buddy, d.extra && d.extra.show && !/^\d+$/.test(d.extra.show) ? d.extra.show : '', meterPoint(), d.helper.id);
    DZ.audio.play('correct');
    if (d.extra && (S.round.gameId === 'colorHunt' || S.round.gameId === 'kindnessQuest')) {
      const g = document.createElement('div');
      g.className = 'chip';
      const what = S.round.gameId === 'kindnessQuest' ? `helped ${esc(d.extra.label)}` : `found ${esc(d.extra.label.toLowerCase())}`;
      const found = d.extra.photo ? `<img class="found" src="${d.extra.photo}" alt="What ${esc(d.helper.name)} found">` : `<span class="f" aria-hidden="true">${esc(d.extra.flower || d.extra.show)}</span>`;
      g.innerHTML = `${av(d.helper)}${esc(d.helper.name)} ${what} ${found}`;
      $('#gallery').appendChild(g);
    }
    DZ.announce(`${d.helper.name} helped the team!`);
  }

  function onMeterFull() {
    $('#finish-line').classList.remove('hidden');
    DZ.audio.play('meterFull');
    const p = meterPoint();
    DZ.world.burst(p.x, p.y, ['⭐', '🌟', '✨', '🎉'], 16, 48);
    DZ.speech.say("The Team Meter is full! Let's wait for all our friends.", { interrupt: false });
  }

  function onRoundEnd(d) {
    if (!S.round) return;
    renderWaiting([]);
    $('#finish-line').classList.add('hidden');
    const isCount = S.round.prompt.type === 'count';
    const title = d.everyone ? 'Everyone helped! 🎉' : d.meterFull ? 'Team, you did it! 🎉' : 'Great trying, team! 💛';
    const praise = d.everyone
      ? pickOne(['Wow, everyone helped! I am so proud of you.', 'Everybody helped! What a wonderful team.', 'Every single friend helped. Give yourselves a big clap!'])
      : d.meterFull
        ? pickOne(['Great job, team! You did it together.', 'Hooray! Look what we did together.', 'Well done, friends! That was super teamwork.'])
        : pickOne(['Good trying, everyone. Let\'s keep going together.', 'Nice try, friends. Every step counts!', 'That was a tricky one. You are doing great!']);
    $('#round-title').textContent = title;
    $('#round-reveal-text').textContent = d.reveal ? d.reveal.say : '';
    let rev = d.reveal ? d.reveal.emoji : '⭐';
    if (d.reveal && d.reveal.shape) rev += `<span class="shape">${DZ.shapes.svg(d.reveal.shape, d.reveal.color)}</span>`;
    $('#reveal').innerHTML = isCount ? '' : rev;
    $('#round-stars').innerHTML = '';
    $('#ov-round').classList.toggle('top', isCount);
    overlay('ov-round');
    if (isCount) DZ.world.countReveal();
    for (let i = 0; i < d.stars; i++) {
      later(500 + i * 400, () => {
        const s = document.createElement('span');
        s.textContent = '⭐';
        $('#round-stars').appendChild(s);
        DZ.audio.play('star');
      });
    }
    $('#round-stars').setAttribute('aria-label', `${d.stars} Dream ${d.stars === 1 ? 'star' : 'stars'}`);
    if (d.meterFull) DZ.world.confetti(d.everyone ? 80 : 50);
    renderDots(S.round.index + 1, S.round.rounds);
    say(`${praise} ${d.reveal ? d.reveal.say : ''}`);
  }

  function onGameEnd(d) {
    clearLater();
    S.zoo = d.zoo;
    S.nextGoal = d.nextGoal;
    S.streakBonus = 0;
    if (d.gameId === S.dailyGame) S.dailyClaimed = true;
    DZ.store.saveZoo(S.zoo);
    DZ.world.clearStage();
    $('#ov-round').classList.remove('top');

    const done = d.journey && d.journey.done;
    $('#sum-title').textContent = done ? '🚀 Dream Journey complete!' : 'Amazing teamwork! 🎉';
    $('#sum-breakdown').innerHTML = d.breakdown.map((b) => `<li><span>${b.emoji} ${esc(b.label)}</span><span>+${b.stars} ⭐</span></li>`).join('');
    $('#sum-stars').textContent = d.starsEarned;
    $('#unlocks').innerHTML = '';
    const g = d.nextGoal;
    $('#sum-next').textContent = g ? `Only ${g.at - S.zoo.stars} more stars until the next animal friend!` : '';
    $('#sum-buttons').classList.toggle('hidden', !!d.nextInMs);
    $('#btn-again').textContent = S.lastMode === 'journey' ? '🔁 New Journey' : '🔁 Play again';
    overlay('ov-summary');
    DZ.audio.play('fanfare');
    DZ.world.confetti(90);
    say(`Amazing teamwork! You earned ${d.starsEarned} Dream Stars!`);

    // Unlock ceremony, one friend at a time.
    const items = [
      ...d.unlocks.animals.map((id) => { const a = animal(id); return { e: a.emoji, k: 'New animal friend', t: a.name, say: `Welcome to the zoo, ${a.name}! ${a.sound}` }; }),
      ...d.unlocks.decorations.map((id) => { const x = S.catalog.decorations.find((q) => q.id === id); return { e: x.emoji, k: 'New decoration', t: x.name, say: `Look! A ${x.name} for our zoo!` }; }),
      ...d.unlocks.badges.map((id) => { const x = S.catalog.badges.find((q) => q.id === id); return { e: x.emoji, k: 'Team badge', t: x.name, say: `You earned the ${x.name} badge!` }; }),
    ].slice(0, 6);
    items.forEach((it, i) => later(2600 + i * 2500, () => {
      const el = document.createElement('div');
      el.className = 'unlock';
      el.innerHTML = `<span class="k">${esc(it.k)}</span><span class="e bob" aria-hidden="true">${it.e}</span><b>${esc(it.t)}</b>`;
      $('#unlocks').appendChild(el);
      DZ.audio.play('unlock');
      DZ.world.confetti(30);
      say(it.say, { caption: false });
    }));

    if (d.nextInMs) {
      let left = Math.round(d.nextInMs / 1000);
      const tick = () => { $('#sum-countdown').textContent = `Next adventure in ${left}…`; left -= 1; if (left >= 0) later(1000, tick); };
      tick();
    } else {
      $('#sum-countdown').textContent = '';
      later(400, () => $('#btn-again').focus({ preventScroll: true }));
    }
  }

  // ---------- zoo ----------
  function openZoo() {
    clearLater();
    closeOverlays();
    show('scr-zoo');
    DZ.world.clearStage();
    DZ.world.setView({ mode: 'zoo', zoo: S.zoo, theme: 'meadow' });
    const z = S.zoo;
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    $('#zoo-stats').innerHTML = `<span>🐾 ${n(z.unlocked.length, 'animal', 'animals')}</span><span>⭐ ${n(z.stars, 'star', 'stars')}</span><span>🌷 ${n(z.garden.length, 'flower', 'flowers')}</span><span>🏅 ${n(z.badges.length, 'badge', 'badges')}</span>`;
    say('Welcome to our Dream Zoo! Use your phones to feed, pet and dance with the animals!');
  }

  function openGarden() {
    const g = S.zoo.garden;
    $('#garden-count').textContent = g.length
      ? `${g.length} kind ${g.length === 1 ? 'act' : 'acts'} so far. Every flower is a kind thing your family did! 💛`
      : 'Play Kindness Quest to plant your very first flower!';
    $('#garden').innerHTML = g.map((f, i) => `<li title="${esc(f.act)}" style="animation-delay:${Math.min(i, 40) * 30}ms"><span aria-label="${esc(f.act)}">${esc(f.flower)}</span></li>`).join('');
    overlay('ov-garden');
    DZ.speech.say(g.length ? `Look at your Kindness Garden! ${g.length} flowers of kindness!` : 'Your Kindness Garden is waiting for its first flower!');
  }

  function openBadges() {
    $('#badges').innerHTML = S.catalog.badges.map((b) => {
      const got = S.zoo.badges.includes(b.id);
      return `<li class="${got ? '' : 'locked'}"><span class="e" aria-hidden="true">${got ? b.emoji : '🔒'}</span>${esc(b.name)}<br><small>${esc(b.how)}</small></li>`;
    }).join('');
    overlay('ov-badges');
  }

  // ---------- settings ----------
  function openSettings() {
    $$('input[name=difficulty]').forEach((r) => (r.checked = Number(r.value) === S.settings.difficulty));
    $$('[data-set]').forEach((c) => (c.checked = !!DZ.settings[c.dataset.set]));
    $('#volume').value = DZ.settings.volume;
    renderVoices();
    $('#save-code').value = DZ.store.toCode(S.zoo);
    renderPlayers();
    overlay('ov-settings');
  }

  const VOICE_SAMPLE = "Hello, friends! I'm your Dream Zoo teacher. Are you ready to play together? Let's go!";

  function renderVoices() {
    const sel = $('#voice-select');
    const list = DZ.speech.list();
    const current = DZ.speech.current();
    sel.innerHTML = list.length
      ? list.map((v) => `<option value="${esc(v.name)}" ${current && current.name === v.name ? 'selected' : ''}>${esc(v.label)}</option>`).join('')
      : '<option value="">No voices found on this device</option>';
    $('#voice-tip').textContent = DZ.speech.bestIsNatural()
      ? 'Voices marked ★ sound the most like a real person.'
      : 'Tip: for the most natural teacher voice, open the TV page in Microsoft Edge (free "Natural" voices), or use a Mac/iPad with an Enhanced voice installed.';
  }

  function twoTap(btn, label, action) {
    if (btn.dataset.armed) { action(); return; }
    btn.dataset.armed = '1';
    const old = btn.textContent;
    btn.textContent = label;
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = old; }, 4000);
  }

  // ---------- socket wiring ----------
  function wireSocket() {
    const s = S.socket;
    s.on('room:players', (players) => {
      const before = connectedPlayers().length;
      S.players = players;
      renderPlayers();
      // First friend joined: the big Dream Journey button is now ready — select it for the remote.
      if (before === 0 && connectedPlayers().length > 0 && S.screen === 'scr-lobby') $('#btn-journey').focus({ preventScroll: true });
    });
    s.on('player:arrived', (p) => {
      setPhoto(p.id, p.photo);
      renderPlayers();
      DZ.audio.play('join');
      DZ.world.arrival(p.buddy, p.id);
      if (!$('#scr-lobby').classList.contains('hidden') && connectedPlayers().length <= 10) DZ.speech.say(`Hello, ${p.name}!`, { interrupt: false });
      DZ.announce(`${p.name} joined the team`);
    });
    s.on('player:cheer', (p) => { DZ.world.cheer(p.buddy, p.id); DZ.audio.play('heart'); });
    s.on('game:intro', onIntro);
    s.on('round:start', onRoundStart);
    s.on('round:progress', onProgress);
    s.on('round:meterFull', onMeterFull);
    s.on('round:waiting', (d) => {
      if (!S.round || d.roundId !== S.round.roundId) return;
      renderWaiting(d.waitingFor);
      if (S.round.goal) updateMeter(S.round.helped, S.round.goal, d.total);
    });
    s.on('round:end', onRoundEnd);
    s.on('game:end', onGameEnd);
    s.on('zoo:open', openZoo);
    s.on('zoo:action', (d) => { DZ.world.zooAction(d.action, d.buddy, d.id); DZ.audio.play(d.action === 'dance' ? 'correct' : 'pop'); });
    s.on('room:lobby', (d) => { if (d && d.zoo) S.zoo = d.zoo; if (d && 'nextGoal' in d) S.nextGoal = d.nextGoal; renderLobby(); });
    s.on('room:settings', (st) => { S.settings = st; });
  }

  // ---------- UI events ----------
  $('#btn-journey').onclick = () => start('journey');
  $('#btn-pick').onclick = () => { DZ.audio.play('tap'); show('scr-picker'); DZ.speech.say('Which game shall we play?'); };
  $('#btn-zoo').onclick = () => start('zoo');
  $('#btn-garden').onclick = openGarden;
  $('#btn-zoo-garden').onclick = openGarden;
  $('#btn-badges').onclick = openBadges;
  $('#btn-settings').onclick = openSettings;
  $('#game-grid').addEventListener('click', (e) => { const b = e.target.closest('[data-game]'); if (b) start('single', b.dataset.game); });
  $$('[data-back]').forEach((b) => (b.onclick = () => renderLobby()));
  $$('[data-close]').forEach((b) => (b.onclick = () => { DZ.audio.play('tap'); closeOverlays(); DZ.remote.focusFirst($('#' + S.screen)); }));
  $('#btn-repeat').onclick = () => DZ.speech.say(S.lastSay);
  $('#btn-skip').onclick = () => S.socket.call('host:skip');
  $('#btn-home').onclick = () => S.socket.call('host:home');
  $('#btn-zoo-back').onclick = () => S.socket.call('host:home');
  $('#btn-sum-home').onclick = () => S.socket.call('host:home');
  $('#btn-sum-zoo').onclick = () => start('zoo');
  $('#btn-again').onclick = () => start(S.lastMode === 'journey' ? 'journey' : 'single', S.lastGameId || (S.game && S.game.gameId));

  $$('input[name=difficulty]').forEach((r) => (r.onchange = () => S.socket.call('host:settings', { difficulty: Number(r.value) })));
  $$('[data-set]').forEach((c) => (c.onchange = () => {
    DZ.settings[c.dataset.set] = c.checked;
    DZ.saveSettings();
    if (c.dataset.set === 'music') (c.checked ? DZ.audio.startMusic() : DZ.audio.stopMusic());
    if (c.dataset.set === 'reducedMotion' && DZ.world.scene) DZ.world.setView({});
  }));
  $('#voice-select').onchange = (e) => {
    DZ.settings.voiceName = e.target.value;
    DZ.saveSettings();
    DZ.speech.say(VOICE_SAMPLE, { force: true });
  };
  $('#btn-voice-test').onclick = () => DZ.speech.say(VOICE_SAMPLE, { force: true });
  $('#volume').oninput = (e) => { DZ.audio.setVolume(Number(e.target.value)); DZ.saveSettings(); };
  $('#btn-copy').onclick = async () => {
    const ta = $('#save-code');
    try { await navigator.clipboard.writeText(ta.value); toast('Zoo code copied! 📋'); } catch { ta.select(); toast('Select and copy the code'); }
  };
  $('#btn-load').onclick = (e) => {
    const zoo = DZ.store.fromCode($('#save-code').value);
    if (!zoo) { toast('That code does not look like a Dream Zoo code.'); return; }
    twoTap(e.currentTarget, 'Tap again to load', () => { DZ.store.saveZoo(zoo); DZ.store.clearHost(); location.reload(); });
  };
  $('#btn-reset').onclick = (e) => twoTap(e.currentTarget, 'Tap again: start fresh?', () => { DZ.store.clearZoo(); DZ.store.clearHost(); location.reload(); });
  $('#manage-players').addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (b) twoTap(b, 'Tap again to remove', () => S.socket.call('host:remove', { playerId: b.dataset.remove }));
  });
  $('#btn-fullscreen').onclick = toggleFullscreen;

  function toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  }
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea')) return;
    if (e.key === 'f' || e.key === 'F') toggleFullscreen();
  });
  // Remote "Back" button: close a pop-up, or step back one screen. Never quits a game by accident.
  DZ.remote.onBack(() => {
    const open = ['ov-garden', 'ov-badges', 'ov-settings'].find((o) => !$('#' + o).classList.contains('hidden'));
    if (open) { closeOverlays(); DZ.remote.focusFirst($('#' + S.screen)); return true; }
    if (S.screen === 'scr-picker') { renderLobby(); return true; }
    if (S.screen === 'scr-zoo') { S.socket.call('host:home'); return true; }
    return true; // swallow Back during games / lobby so the browser doesn't leave the page
  });
})();
