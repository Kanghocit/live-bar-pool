# Neon Pool Party

Portrait (9:16) TikTok Live party scene — **Babylon.js** game + **Node** game-server + **React** dashboard + TikFinity adapter.

## Quick start

```bash
cd neon-pool-party
cp .env.example .env
npm install
npm test
npm run dev
```

- Game: Vite (5173, or the next free port)
- Dashboard: Vite (5174, or the next free port)
- Game server: `http://127.0.0.1:3300`
- Optional TikFinity adapter: `ws://127.0.0.1:21213/`

### Go live (one process)

`npm run live` builds everything and starts only `game-server` on port 3300. It serves the game at `/` (OBS Browser Source 1080×1920), the dashboard at `/dashboard/`, and runs the TikFinity bridge internally.

### Chat syntax

| Area / action | Viewer types |
| --- | --- |
| Bar floor | `hey`, `hello`, `!bar`, `!san`, `lên sàn` |
| Pool | `bơi` / `boi`, `!ho`, `!swim`, `xuống hồ` |
| Lounger | `nằm nghỉ`, `!nam`, `tắm nắng`, `!rest` |
| Water slide | `slide`, `!slide`, `trượt` |
| Diving | `dive`, `!dive`, `nhảy cầu` |
| Take DJ booth | `dj` / `!dj` / `lên dj` (needs session gifts ≥ `djThreshold`) |
| Leave DJ booth | `nghỉ dj`, `xuống dj`, `!nghi` |

Action keywords run the move and **do not** show a speech bubble. Ordinary chat still bubbles over that viewer's head.

Each viewer has one character. Gifts stack per person: below `giftThreshold` they cheer; reaching it fires the two-gun Money Gun. Wings / titles follow the session diamond ladder. Four loungers: a gifted viewer can bump the lowest-gift occupant.

### Test from the dashboard

Dashboard → **Điều khiển** → Test Lab. Type `hey` / `bơi` / `nằm nghỉ` / `slide` / `dive` / `dj`, send gifts, or free chat.

```bash
curl -X POST http://127.0.0.1:3300/api/mock \
  -H 'content-type: application/json' \
  -d '{"type":"chat","nickname":"Ada","comment":"hey"}'
```

## Workspace layout

```
apps/game                 Vite + TS + Babylon.js (1080×1920 letterbox)
apps/dashboard            React + Ant Design (Control / Mapping / Money Gun)
services/game-server      Express + ws event engine
services/tiktok-adapter   TikFinity WS → game-server
packages/shared/contracts Shared InboundEvent / GameCommand / MoneyGunConfig
apps/game/public/characters  Meme sprite frames + manifest.json
infrastructure/docker     Compose + Dockerfiles + nginx
docs/                     OBS + perf notes
```

## OBS

See [docs/OBS.md](docs/OBS.md). Browser Source 1080×1920 → game URL.

## License

MIT for project code. Character sprites come from the live-bar project; check their source licence before public use.
