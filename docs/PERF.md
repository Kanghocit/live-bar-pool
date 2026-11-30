# Performance notes

## Budgets (MVP)

| Item | Target |
| --- | --- |
| Characters | 5–10 concurrent |
| Money Gun particles | `MoneyGunConfig.particleLimit` (default 200) |
| Frame rate | Prefer 60 FPS, floor 30 under load |
| Canvas | 1080×1920 logical; GPU scales via devicePixelRatio |

## Practices shipped

- Particle systems dispose after splash / Money Gun fire ends.
- Spawn manager hard-caps agents; ambient characters recycle when VIPs join.
- Primitive meshes + shared-ish materials (per-character materials are fine at ≤10).
- No shadow generators in MVP (major GPU saver).

## 2-hour stability test (operator checklist)

1. Start server + game + dashboard.
2. Every 2–5 minutes inject mock Money Gun / slide / dive from Dashboard → Điều khiển → Test Lab.
3. Watch `GET /health` and the Control page (clients, queue, log).
4. Confirm no unbounded growth in `data/event-logs.json` (capped ~500 entries).
5. After 2h: still ≥30 FPS, WS reconnects after killing/restarting server, queue drains.

## Tuning knobs

- Lower `particleLimit` if GPU-bound.
- Lower `spawnCap` / ambient count in game `SpawnManager`.
- Raise Money Gun `cooldown` to reduce peak particle bursts.
