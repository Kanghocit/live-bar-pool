# OBS Browser Source — Neon Pool Party

## Target

- Resolution: **1080 × 1920** (portrait 9:16)
- URL (dev): `http://127.0.0.1:5173/` (or the Vite port printed by `npm run dev`)
- URL (`npm run live`): `http://127.0.0.1:3300/`
- URL (Docker/nginx): `http://127.0.0.1:8080/game/`

## Setup

1. Start `game-server` and the game (`npm run dev` or Docker Compose).
2. OBS → Sources → **Browser**.
3. Width `1080`, Height `1920`.
4. URL as above. Check **Shutdown source when not visible** off while live.
5. FPS custom: `60` if available; otherwise leave default.
6. Place the source full-canvas on a 1080×1920 scene (or letterbox inside a horizontal canvas).

## Safe Viewport

In-game HUD draws a dashed Safe Viewport (~6% sides, 10% top, 14% bottom) approximating TikTok UI chrome. Keep gameplay markers inside that region when framing phone overlays.

## Audio

The overlay has no in-game BGM. Play music in OBS and keep the Browser Source muted.

## Note

This Cloud Agent environment cannot run real OBS. Verify portrait framing in Chrome at 1080×1920 (DevTools device mode or the letterboxed stage).
