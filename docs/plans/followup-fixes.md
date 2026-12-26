# Plan: fix the 18 follow-ups (2026-12-26)

From `docs/audits/2026-12-26-followups.md`. The owner asked for the bugs to be fixed, the plan to be ponytail-audited, then "send it". For the items marked OWNER in the report, the suggested rule is used.

| # | Change (paths in `mp/src/`) | Check |
|---|---|---|
| 1 | The newest tab owns the save slot (a small `.tab` key beside it). A tab that lost it stops saving and wiping, and says so once. `game/save.js` | `room.mjs` |
| 2 | `combat.attack` ignores a 3D hero's blow unless it comes from a timed swing; the card's Attack/Charge button is gone in 3D | `fights.mjs` |
| 3 | A frame is slow above 40 ms, not 27 | one number |
| 4 | A boss takes nothing from a hero outside its hall, and mends 2% a tick while the hall is empty | `fights.mjs` |
| 5 | No view switch inside a dungeon | browser |
| 6 | A Heal button with the count | browser, iPad and phone size |
| 7 | The boss's chest stays shut while the boss lives | `fights.mjs` |
| 8 | A nuke takes 25% from bosses, named rares and Formers, who die the normal way with their loot | `fights.mjs` |
| 9 | Poison uses the same boss reduction as bleeding and burning | `fights.mjs` |
| 10 | Only a stagger stops a big wind-up; elites and named rares are never interrupted by ordinary blows | simulated fights |
| 11 | Awake monsters within 10 tiles of a 3D hero step every tick (4 tiles a second: walk 3.5, sprint faster) | simulated kiting |
| 12 | One drink per 4 ticks of game time in 3D, and it slows you while you swallow | `fights.mjs` |
| 13 | The room link keeps `view=3d` | `net.mjs` |
| 14 | A red arc at the screen's edge towards an attacker you cannot see; its sound comes from that side | screenshot |
| 15 | One wide boss bar at the bottom centre | screenshot |
| 16 | One `STILL` flag: no camera kick, shake, sprint zoom or full-screen flash | browser |
| 17 | Shorter view on low | triangle count |
| 18 | Only lava dwellers and flyers step into lava | `fights.mjs` |

## Ponytail audit of this plan

Must change before building (all taken into the table above):
1. **2 was three edits in three callers.** One guard in the shared `attack()` covers the card, Charge, bumping and anything a guest sends.
2. **4 guarded only weapon blows.** Poison, spells and staggers would still leak through the door: guard `damageMon`, the one door for damage, and the blow itself.
3. **12 as a one-second timer fails.** Real time runs on while the Gear screen holds the world. Counting game ticks gives "one drink per opening" for free, without a second rule.
4. **8 done before the ground is swept would burn the boss's own loot.** Sweep first, then hurt the boss.
5. **11 without a limit means nothing can ever be escaped.** Only within 10 tiles, so a sprint breaks the chase.
6. **1 stored inside the save means parsing half a megabyte at every save.** A separate tiny key.

Cut: the other half of 5 (boss numbers in 2.5D), new rock models for 17, new page elements for 14 and 15 (the overlay canvas is there), a settings switch for 16 (the device already has one).

Verdict: build it. The risk is 10 and 11 together: they make every fight harder, so level 1 with bare fists is simulated before and after.
