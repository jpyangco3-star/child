# 🦁 Dream Zoo Adventure

A cooperative party game for **children aged 3–8 and their families**. The TV shows the world, and everyone's phone becomes a big, friendly controller. Every answer, every object found and every kind act adds **Dream Stars** to one shared **Dream Zoo**.

> No competition · No elimination · No ads · No purchases · No accounts · No timers that punish

| TV | Phones |
|---|---|
| ![Lobby](design/screenshots/tv-lobby.png) | ![Phone controllers](design/screenshots/phones.png) |
| ![Color Hunt](design/screenshots/tv-color-hunt.png) | ![Zoo](design/screenshots/tv-zoo.png) |

---

## ✨ Features

- **QR code + 4-letter room code** joining. No app to install. Supports **2–30 players**.
- **Selfie avatars:** each player snaps a selfie when joining, and that face appears on the TV all through the game (lobby, Team Meter, helpers, waiting list, Zoo Time). Anyone can skip and play as their animal buddy.
- **Color Hunt really checks the color:** kids point the phone camera at what they found. The server judges the color from the centre of the picture, and a photo of the object appears on the TV. No camera? A grown-up can press-and-hold to confirm.
- **5 cooperative microgames:** 🎨 Color Hunt · 🐾 Animal Match · 🔢 Counting Safari · 🔷 Shape Explorer · 💛 Kindness Quest
- **Everyone takes part:** each round waits until **every** player has chosen. The TV gently shows who we're still waiting for, wrong taps can try again (with a hint glow), and grown-ups can press ⏭ to move on. Each answer fills the shared **Team Meter**.
- **Every round is celebrated** and always earns at least one star. Wrong taps get a gentle "Let's look again!" and a hint glow.
- **Age bands on each phone** (🐣 3–4 · 🐥 5–6 · 🦅 7–8) set how many choices that phone shows. The room's **challenge level** (Gentle / Growing / Bold) sets number ranges and which shapes appear.
- **Dream Zoo progression:** 28 animals across 5 worlds (Meadow, Jungle, Ocean, Snowy Peaks, Cloud Kingdom), 8 decorations, unlockable animations (dance party, star fireworks, firefly night) and 8 team badges.
- **Replayability:** Dream Journey (all 5 games in random order), Dream of the Day bonus, a daily streak that only ever adds stars, Zoo Time (phones feed, pet and dance with the animals), a Kindness Garden that keeps every kind act, teammate cheers, and large randomized content pools.
- **Full-color animals everywhere:** bundled color artwork, never silhouettes, outlines or faded placeholders.
- **Any screen:** the layout adapts from phones to tablets, laptops and 4K TVs, in portrait or landscape, with crisp graphics on high-resolution screens.
- **Accessibility:** voice narration of every prompt plus captions. Colours always come with a name, a pattern and an example object. Buttons are icon-first with large touch targets (most are 96 px or more). Also included: high contrast, bigger text, calm motion (respects `prefers-reduced-motion`), haptics, `aria-live` announcements and keyboard support.
- **Privacy by design:** first names and selfies are held only in server memory for the room's lifetime and never written to disk. The selfie also stays on the child's own phone for quick rejoining. The zoo save lives on the TV device. No third-party scripts, fonts or trackers (libraries are vendored).

The full game design (mechanic improvements, child-development notes, protocol) is in **[design/DESIGN.md](design/DESIGN.md)**.

---

## 🗂️ Project structure

```
(repo root)
├─ docs/                        # Static frontend → GitHub Pages (served from /docs)
│  ├─ index.html                # Landing: start on TV / join with code
│  ├─ host.html                 # TV display (Phaser world + HUD)
│  ├─ play.html                 # Phone controller
│  ├─ css/                      # common.css · host.css · controller.css
│  ├─ js/
│  │  ├─ config.js              # ← RENDER_URL lives here
│  │  ├─ shared/                # a11y · audio (Web Audio synth) · speech · net · shapes
│  │  ├─ host/                  # world.js (Phaser scene) · store.js (zoo save) · main.js
│  │  └─ controller/main.js
│  └─ vendor/                   # phaser.min.js 3.80.1 · socket.io.min.js 4.8.1
├─ server/                      # Realtime backend → Render
│  ├─ src/                      # index · RoomManager · Room · GameEngine · progression · content · games/
│  └─ test/game.test.js         # end-to-end protocol tests
├─ design/                      # DESIGN.md + screenshots
├─ render.yaml                  # Render Blueprint
└─ README.md
```

> The frontend folder is named `docs/` on purpose: GitHub Pages can publish it directly
> ("Deploy from a branch → /docs"), so no workflow files or hidden files are needed.

---

## 🚀 Run it locally (2 minutes)

```bash
cd server
npm install
npm start            # → http://localhost:3000
```

Open `http://localhost:3000` on your computer and click **Start the Zoo**. The server also serves the client during local development.

**Play with real phones on your Wi-Fi:** find your computer's LAN IP (for example `192.168.1.20`) and open `http://192.168.1.20:3000/host.html` on the TV/computer. The QR code will then point phones to the same address.

**Run the tests:**

```bash
cd server && npm test
```

The tests drive a TV and several phones through every microgame and a full Dream Journey. They also check that correct answers never reach the phones.

---

## 🌍 Deploy (Render + GitHub Pages)

### 1. Upload to GitHub

Upload the **contents** of this package so that `docs/`, `server/`, `design/`, `render.yaml` and `README.md` sit at the top of the repo (not inside another folder).

### 2. Frontend on GitHub Pages

**Settings → Pages → Build and deployment**
- Source: **Deploy from a branch**
- Branch: **main** · Folder: **/docs** → Save

After a minute the game is live at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

### 3. Backend on Render

1. Render dashboard → **New → Blueprint** → select the repo (it reads `render.yaml`) → **Apply**.
2. When it is live, open `https://<your-service>.onrender.com/health` — you should see `{"ok":true,…}`.

<details><summary>Manual setup instead of a Blueprint</summary>

New → Web Service → your repo · Root Directory `server` · Build `npm ci --omit=dev` · Start `npm start` · Health check `/health` · Env: `SERVE_CLIENT=false`, `NODE_VERSION=20`
</details>

### 4. Connect them

`docs/js/config.js` already points to `https://dream-zoo-adventure-server.onrender.com` — the address Render gives when the service name is free. **If your Render URL is different**, edit that one line on GitHub (pencil icon) and commit.

Optional hardening: set `CLIENT_ORIGIN` on Render to `https://YOUR-USERNAME.github.io` so only your site can connect.

### Environment variables (server)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Set automatically by Render |
| `CLIENT_ORIGIN` | `*` | Allowed CORS origins, comma-separated |
| `SERVE_CLIENT` | `true` | Serve `../docs` statically (local dev) |
| `MAX_PLAYERS` | `30` | Players per room |
| `MAX_ROOMS` | `500` | Concurrent rooms |
| `ROOM_IDLE_MINUTES` | `30` | Idle room cleanup |
| `ROUNDS_PER_GAME` | `4` | Rounds in each microgame |
| `RATE_PER_SEC` | `8` | Socket events per second per device |
| `ROUND_SAFETY_MINUTES` | `5` | Safety limit if a phone is forgotten mid-round (`0` = wait forever) |
| `TIME_SCALE` | `1` | Speeds up all timers (tests) |

> **Render's free tier sleeps when idle**, and the first visit can take up to a minute to wake it. The landing page pings `/health` early, and the TV shows a friendly "waking up the animals" screen. For family game nights, a paid instance or an uptime ping keeps it awake.

---

## 🎮 How to play

1. **TV:** open the site → **Start the Zoo** → **Open the Dream Zoo**. Sound and voice need that first tap.
2. **Phones:** scan the QR code, pick an animal buddy, type a name (optional) and choose an explorer level.
3. Choose **🚀 Dream Journey**, **🎮 Pick a Game** or **🦁 Visit the Zoo**.
4. Look at the TV, help on your phone, and celebrate together!

**TV remote:** use ◀ ▲ ▶ ▼ to move. The selected button gets a big pink glow and the screen scrolls to keep it in view. Press **OK** to choose and **Back** to close a pop-up or go back. When the page opens, press OK once to switch on the sound and the narrator; many TVs even start the sound by themselves.

Grown-up controls on the TV: 🔊 repeat the prompt · ⏭ next round · 🏠 home · ⚙️ settings (challenge level, sound, comfort options, zoo save code, remove a player). Press **F** for full screen.

### Screens & flows

| TV | Phone |
|---|---|
| Start (unlock audio) → Waking up → Lobby (QR, code, players, Dream Path) | Code entry (when not scanned) → Quick rejoin |
| Game Picker · Intro card · Game HUD (prompt, Team Meter, sun timer, captions) | Buddy picker → Name → Explorer level |
| Round celebration (reveal + stars) · Game summary + unlock ceremony | Look at the TV · Answer pad (choices / numbers + dots / shapes) |
| Zoo (habitats, decorations, animations) · Kindness Garden · Badges | Two-step real-world pads ("I found it!" → what? / "I did it!" → who?) |
| Settings · Reconnecting badge | Helped! · Celebration · Zoo Time pad · TV napping · Settings sheet |

---

## 🏗️ Architecture in brief

- **Server-authoritative:** the server creates every round, keeps the answer, validates taps and awards stars. Phones receive only the buttons to draw.
- **No database:** rooms live in memory. The zoo is saved in the TV's `localStorage` and re-sent (then sanitized) when a room opens. This keeps hosting free and avoids storing children's data.
- **Resilient:** phones auto-rejoin with a stored player ID. A refreshed TV resumes the same room. If the TV drops out, the game pauses for 20 s before returning to the lobby.
- **Safety:** room codes use no vowels (so no accidental words), names are sanitized and filtered, events are rate-limited, payload size is capped, and idle rooms are cleaned up.

See [design/DESIGN.md](design/DESIGN.md#73-socketio-protocol) for the full event table.

---

## 🛠️ Troubleshooting

| Symptom | Fix |
|---|---|
| TV stuck on "Waking up the animals" | Render is cold-starting; wait up to a minute. Check `/health`. |
| Phones can't connect from GitHub Pages | `RENDER_URL` in `docs/js/config.js` must match your Render URL exactly (and `CLIENT_ORIGIN`, if you changed it from `*`). |
| QR opens `localhost` on the phone | Open the TV page via your LAN IP, not `localhost`. |
| Camera doesn't open | The camera only works on the **https** site (GitHub Pages), not on a plain-http LAN address. Allow camera access when the phone asks. |
| No voice | Some browsers need the first tap (the "Open the Dream Zoo" button). Check ⚙️ → Voice. Voice quality depends on the device. |
| Emoji look different | Art uses system emoji, so the style varies slightly by device. |

---

## 🔮 Future enhancements

1. **Real art & audio pass:** illustrated animal sprites with idle/happy animations, recorded animal sounds and a narrator voice (with localisation).
2. **Languages:** Filipino/Cebuano/Spanish packs. Content is already separated in `server/src/content.js`.
3. **Optional camera assist for Color Hunt:** sample the centre pixel colour on-device to give a playful "that's very blue!" response, with no image upload.
4. **Cloud zoo sync (opt-in):** family code + Redis/Postgres so the zoo follows the family across devices. Also Redis adapter for horizontal Socket.IO scaling.
5. **More microgames:** Letter Lagoon (phonics), Pattern Parade, Weather Dress-Up, Feelings Faces (emotional literacy), Music Echo.
6. **Story chapters:** each world gets a short story arc, with the animals' "dreams" completed by the team.
7. **Parent dashboard:** a weekly summary of skills practised and kind acts. Shown on-device only.
8. **Classroom mode:** teacher-paced rounds, larger rooms and a printable kindness certificate.
9. **PWA/offline TV mode:** install on smart TVs and cache assets.
10. **Live moderation tools:** host-approved names, and reconnect codes for siblings sharing one phone.

---

## 📄 License & credits

Code: MIT. Made with 💛 for families.

Animal artwork in `docs/assets/animals/` is from **[Twemoji](https://github.com/jdecked/twemoji)** by Twitter, Inc. and other contributors, licensed under **[CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. It's bundled so every animal shows in full color on every device, including TV browsers whose built-in emoji are black and white.
