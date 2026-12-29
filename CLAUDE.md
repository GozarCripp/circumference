# Circumference: working rules

## HARD RULE: log every change in `GAME-PLAN.md`
- Every change to the project (code, workflow, design decision, settings the owner changed) gets a line in `GAME-PLAN.md` §8 **Change log** (newest first), **in the same commit** as the change.
- New decisions also go in §3, new known issues and to-dos in §5, and shipped work in §4.
- **Read `TODO.md` first** (one page: what's live, in progress and next) at the start of a session and after memory is compacted. Open `GAME-PLAN.md` only for the section you need; use `git log` and GitHub for past work instead of re-reading code.
- **Keep `TODO.md` current:** add every new request to it before starting, tick it in the commit that does it, and push, so GitHub always holds the latest state.

## Orientation
- **Everything lives on `main`** (2026-12-02): `/` = 3D (turn-based, `?view=2.5d` for 2.5D), `mp/` = live multiplayer 2.5D (published at https://gozarcripp.github.io/circumference/mp/), `classic/` = ASCII. `mp/?view=3d` = the new real-time 3D test view (`docs/3D.md`). Only `main` deploys.
- **Exception, the handheld port** (`handheld/`, `?look=psx`): it lives on `gozarbloode/gifted-franklin-ncih2v` and **never goes to `main`** (owner, 2026-12-29).
- **Run locally:** `python3 -m http.server`, then open `http://localhost:8000`. For multiplayer in one browser, add `?net=local` and use two tabs.
- **Owner preferences:**
  - Ask clarifying questions when something is unclear.
  - Keep responses short to save usage limits.
  - Get the owner's OK before pushing to `main` or `foreverquest-uncircumferenced`.
