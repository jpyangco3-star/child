# Dream Zoo Adventure — Game Design & Architecture

> A cooperative, screen-sharing family game for children aged 3–8.
> The TV is the world. Every phone is a friendly paw that helps.

---

## 1. Vision

**One-line pitch:** Families team up to build a shared Dream Zoo, one small step at a time — every answer, every found object, every kind act adds a Dream Star.

**Design pillars (mapped to the core values)**

| Value | How it shows up in play |
|---|---|
| **Hope** | There is no "game over". Every round ends with a celebration. The *Dream Path* always shows the next animal waiting just a few stars away. |
| **Kindness** | Kindness Quest is a full microgame; Kindness acts are logged in a *Kindness Garden* that blooms on the TV. Players can send "cheers" (hearts) to teammates from their phones. |
| **Teamwork** | One shared **Team Meter** per round. Stars are only ever earned by the team. Individual phones never show scores. |
| **Consistency** | *Daily Dream Streak*: playing on different days waters the Dream Tree and grants a small streak bonus (never a penalty for missing days). |
| **One step at a time** | Progression is a visible path of small, close goals (an unlock every ~10–15 stars) rather than big distant ones. |
| **Family bonding** | Real-world microgames (Color Hunt, Kindness Quest) get kids moving around the room with grown-ups; "Big Helper" mode lets adults assist without taking over. |

**Hard rules:** no competition, no leaderboards, no elimination, no violence, no ads, no purchases, no timers that punish, no personal data (names are first-name/nickname only and live only in server memory).

---

## 2. Player Experience & User Flows

### 2.1 Roles

- **TV (Host)** — laptop/desktop/smart-TV browser. Shows the world, the prompt, the Team Meter, celebrations and the zoo. Owns the saved zoo (localStorage on that device).
- **Players (Controllers)** — 2–30 phones/tablets. Big picture buttons, voice prompts, haptics. No reading required.

### 2.2 Flows

```
TV:     Landing ─► "Start on this TV" ─► Lobby (QR + room code + zoo preview)
                                          │
                       ┌──────────────────┼──────────────────┐
                       ▼                  ▼                  ▼
                 Dream Journey      Pick a Game         Visit the Zoo
                 (5 games in a     (any microgame)     (animals wander;
                  row + finale)          │              phones can feed,
                       │                 │              pet, dance)
                       └──────► Round loop ◄─┘
                                  │
                         Round celebration (always)
                                  │
                        Game summary: stars earned
                                  │
                      Unlock ceremony (if any) ─► Lobby

Phone:  Scan QR ─► play.html?room=ABCD ─► Pick animal buddy (avatar)
        ─► Type/skip name ─► Pick age band (🐣 / 🐥 / 🦅)
        ─► Waiting screen ("Look at the TV!") ─► Controller per game
        ─► Feedback (gentle, never "wrong") ─► Waiting ─► …
```

### 2.3 Screens

**TV:** Landing · Lobby/QR · Game Picker · Microgame stage (shared renderer, 5 game layouts) · Round celebration · Game summary · Unlock ceremony · Zoo view (worlds/habitats) · Settings (voice, music, reduced motion, high contrast, captions, difficulty) · Reconnecting overlay.

**Phone:** Join (code entry if not from QR) · Buddy picker · Name · Age band · Waiting/"Look at the TV" · Choice pad (2–6 big buttons) · "I found it!" / "I did it!" big action · Category picker (what did you find?) · Feedback · Zoo Time pad (feed / pet / dance / cheer) · Disconnected/rejoin.

---

## 3. The Five Microgames (with mechanic improvements)

Every microgame uses the same cooperative loop:

1. **Prompt** appears on TV — picture + voice + caption.
2. Phones show **age-tailored choices** (fewer, bigger choices for younger kids).
3. Each player's first correct contribution fills the shared **Team Meter**.
4. A "not quite" answer shows a gentle wiggle + hint glow and **the child may try again** (no penalty).
5. Round ends when **the Team Meter is full** (≈60% of players, min 1) **or** everyone has helped **or** the soft "patience timer" expires. All three endings are celebrated.
6. Stars: `1 per round + 1 bonus if meter full + 1 if everyone helped`.

### 3.1 Color Hunt 🎨 (real world)
- **Original weakness:** honor-system button presses are boring and invisible; color names alone exclude non-readers and color-blind players.
- **Improved:** TV shows a big color blob **plus a pattern and a sample object** ("RED like an 🍎") and says it aloud. Child finds something, taps **"I found it!"**, then picks *what* they found (🧸 toy, 🍎 food, 👕 clothes, 🌿 nature, 🏠 other). The TV shows each buddy holding that icon — the room becomes a show-and-tell. Grown-ups are prompted "Grown-ups: give a high-five!" building family bonding.

### 3.2 Animal Match 🐾
- Three variants rotate: **Sound** ("Who says *Moo*?" — spoken), **Food** ("Who eats 🍌?"), **Home** ("Who lives in the 🌊?").
- 🐣 band: 2 choices, 🐥: 3 choices, 🦅: 4 choices. Wrong taps show a friendly "Hmm, let's look again!" and the correct choice gently pulses after a second try (scaffolding).

### 3.3 Counting Safari 🔢
- TV animals hop in **one at a time** with a count-along voice (optional "count with me" pacing for the youngest).
- Number range by room difficulty: Gentle 1–5, Growing 1–8, Bold 1–12.
- Phone buttons show **numeral + dots**, so pre-numerate children can match dot patterns.

### 3.4 Shape Explorer 🔷
- TV shows a real object made of a shape (🍕 slice → triangle, 🕰️ clock → circle, 🎁 box → square, ⭐ → star). Older bands add hearts/rectangles/diamonds.
- Phone buttons are large outlined shapes in distinct colours + pattern.

### 3.5 Kindness Quest 💛 (real world)
- **Original weakness:** "confirm completion" alone gives no meaning or social loop.
- **Improved:** A Kindness Card (e.g., "Give someone a gentle hug", "Say *thank you* to someone", "Help tidy one toy") is read aloud. Players do it and tap **"I did it!"**. Then the phone offers **"Who did you help?"** (family member icons) and a **Thank-you heart** button lets the receiver say thanks too. Each act plants a flower in the *Kindness Garden*. Kindness rounds always give stars — no right/wrong.

---

## 4. Progression: The Dream Zoo

- **Dream Stars** (team currency, never spent — only accumulated, so nothing is ever "lost").
- **Dream Path:** each animal unlocks at a star threshold; thresholds grow gently (+10, +12, +14 …) so the next goal is always near.
- **Worlds** (each with habitats & animals): 🌼 Sunny Meadow → 🌴 Jungle Grove → 🌊 Ocean Cove → ❄️ Snowy Peaks → ☁️ Cloud Kingdom (dream world with unicorn, dragon-friend, phoenix).
- **Decorations** at milestones: fountain, rainbow arch, balloon arch, lanterns, carousel.
- **Animations unlock**: dancing animals (5 animals), fireworks of stars (10), night mode with fireflies (15).
- Saved locally on the TV device (`localStorage`), synced to server for the room lifetime, exportable as a short **Zoo Save Code** to move to another TV.

## 5. Replayability Features

1. **Dream Journey mode** — a 5-game playlist in random order with a finale parade of the team's animals.
2. **Large randomized content pools** (colors, animals × 3 variants, counts, 9 shapes, 30+ kindness cards).
3. **Adaptive difficulty** — per-phone age bands plus room difficulty (Gentle/Growing/Bold).
4. **Dream of the Day** — a daily featured game grants +2 bonus stars (seeded by date).
5. **Daily Dream Streak** — gentle, positive-only streak bonuses.
6. **Zoo Time** — a free-play activity: phones feed/pet/dance with zoo animals; animals react on TV.
7. **Sticker book / badges** — team badges such as *Rainbow Finders*, *Kindness Crew*, *Super Counters*.
8. **Kindness Garden** — a persistent visual memory of every kind act the family completed.
9. **Teammate cheers** — sending hearts to other players lights them up on TV.

## 6. Accessibility & Child-Development Notes

- **Non-readers:** every prompt is voiced (Web Speech API), captioned, and illustrated; buttons are icon-first.
- **Motor skills (age 3):** large touch targets (answer buttons 120 px+, buddy tiles scale with the screen), no drag, no double-tap, no time pressure; generous debounce.
- **Colour vision:** colours always paired with names, patterns and example objects; shapes have unique colours **and** outlines.
- **Settings:** voice on/off, music/SFX volume, reduced motion (also honours `prefers-reduced-motion`), high contrast, captions size, haptics.
- **Screen readers:** `aria-live` announcements on TV and phone, semantic buttons with labels.
- **Emotional safety:** language is always encouraging ("Let's look again!"), never "Wrong". Celebrations are inclusive ("Team, you did it!"), never naming the "fastest".
- **Session length:** rounds are 20–40 s; a full Journey is ~8–10 minutes — suitable for young attention spans.

---

## 7. Technical Architecture

### 7.1 Overview

```
 ┌───────────────────────────┐         HTTPS (static)        ┌──────────────────────┐
 │ GitHub Pages (client/)    │ ─────────────────────────────►│ TV browser  host.html│
 │  index.html host.html     │                               │  Phaser 3 + DOM HUD  │
 │  play.html  css/ js/      │ ─────────────────────────────►│ Phone   play.html    │
 └───────────────────────────┘                               └─────────┬────────────┘
                                                                       │ WebSocket
                                                                       ▼ (Socket.IO)
                                                    ┌───────────────────────────────────┐
                                                    │ Render (server/)  Node + Express  │
                                                    │  RoomManager ─ Room ─ GameEngine  │
                                                    │  microgames/*  zoo progression     │
                                                    │  QR generation  /health            │
                                                    └───────────────────────────────────┘
```

- **Server-authoritative**: the server generates rounds, holds correct answers (never sent to phones), validates answers, computes stars and unlocks. Clients are thin views.
- **Single source of content truth**: catalog (animals, worlds, decorations) is sent to the TV on room creation.
- **Stateless hosting friendly**: no database. Rooms live in memory; the zoo persists on the TV device and is re-sent on room creation. Ideal for Render free tier.

### 7.2 Folder structure

```
dream-zoo-adventure/
├─ client/                     # → GitHub Pages
│  ├─ index.html               # Landing (start on TV / join with code)
│  ├─ host.html                # TV display
│  ├─ play.html                # Phone controller
│  ├─ css/ common.css host.css controller.css
│  └─ js/
│     ├─ config.js             # SERVER_URL
│     ├─ shared/ audio.js speech.js a11y.js net.js
│     ├─ host/ main.js hud.js scenes.js zooScene.js gameScene.js
│     └─ controller/ main.js views.js
├─ server/                     # → Render
│  ├─ package.json
│  └─ src/
│     ├─ index.js              # Express + Socket.IO bootstrap
│     ├─ config.js
│     ├─ RoomManager.js        # create / find / cleanup rooms
│     ├─ Room.js               # players, host, phases
│     ├─ GameEngine.js         # round loop, team meter, stars
│     ├─ progression.js        # catalog + unlock logic
│     ├─ content.js            # colors, animals, shapes, kindness cards
│     ├─ util.js
│     └─ games/ colorHunt.js animalMatch.js countingSafari.js
│               shapeExplorer.js kindnessQuest.js index.js
├─ docs/DESIGN.md
├─ .github/workflows/pages.yml
├─ render.yaml
└─ README.md
```

### 7.3 Socket.IO protocol

| Direction | Event | Payload |
|---|---|---|
| TV → S | `host:create` | `{ zoo, joinBase, settings }` |
| S → TV | `room:created` | `{ code, hostToken, joinUrl, qr, catalog, zoo }` |
| TV → S | `host:resume` | `{ code, hostToken }` |
| P → S | `player:join` | `{ code, name, buddy, band, playerId? }` |
| S → P | `player:welcome` | `{ playerId, name, buddy, band }` |
| S → TV | `room:players` | `[{ id, name, buddy, band, connected }]` |
| TV → S | `host:start` | `{ mode: 'journey' \| 'single' \| 'zoo', gameId? }` |
| S → all | `game:intro` | `{ gameId, title, index, total }` |
| S → TV | `round:start` | `{ roundId, prompt, goal, total, timeLimit }` |
| S → P | `round:pad` | `{ roundId, kind, prompt, choices }` (tailored per band) |
| P → S | `player:answer` | `{ roundId, choiceId, extra? }` |
| S → P | `answer:result` | `{ ok, hint? }` |
| S → TV | `round:progress` | `{ helped, goal, total, lastHelper, extra }` |
| S → all | `round:end` | `{ stars, reason, meterFull, everyone }` |
| S → all | `game:end` | `{ starsEarned, zoo, unlocks, badges }` |
| P → S | `player:cheer` / `zoo:action` | `{ to? }` / `{ action }` |
| TV → S | `host:skip` / `host:home` / `host:settings` | — |

Reconnection: phones store `playerId` in `sessionStorage`; the server keeps a disconnected player slot for 2 minutes. The TV stores `hostToken` and can resume the room after a refresh.

Safety: room codes use 4 letters from a no-vowel alphabet (no accidental words), names are sanitised and capped at 12 chars with a small blocklist, per-socket rate limiting, max 30 players, idle rooms are reaped after 30 minutes.
