# Circumference: Naked & Uninsured

A turn-based, procedurally generated roguelike on a small planet that wraps around. Every version lives on `main`; the in-game Menu switches between them.

**Play:** https://gozarcripp.github.io/circumference/ (3D) · [2.5D](https://gozarcripp.github.io/circumference/?view=2.5d) · [Multiplayer, live](https://gozarcripp.github.io/circumference/mp/) · [Classic ASCII](https://gozarcripp.github.io/circumference/classic/)

| Path | Version |
|---|---|
| `/` (`src/`) | 3D, turn-based; `?view=2.5d` for the isometric view |
| `mp/` | Live real-time 2.5D with online rooms (see `CLAUDE.md`, `GAME-PLAN.md`) |
| `classic/` | The original single-file ASCII game |

`node test/check.js` checks Classic's world generation (CI runs it before every deploy).

## 3D (first-person) — work in progress

The default game renders the world in first-person 3D with Three.js (vendored in `vendor/`). Add `?view=2.5d` to the URL for the isometric view; it is also the automatic fallback when WebGL is unavailable.

Keys: hold W/S or ↑/↓ to glide forward/back, A/D or ←/→ to turn, Q/E to strafe; walking into a monster attacks it. Space waits. Drag to look around, tap to inspect, double-tap to walk there.

## Run locally

    python3 -m http.server

Then open http://localhost:8000. Browsers block modules opened straight from a file, so use a server.

Feedback and bug reports are welcome in Issues.
