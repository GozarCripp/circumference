# To-do: read this first

Short running memory, so no session has to re-read everything. Keep it under a page. Tick items in the same commit as the work, then clear ticked ones once they are in `GAME-PLAN.md` §8. Details of anything finished: `GAME-PLAN.md` §8 or `git log`.

## Now
- **Live on `main`:** `2a7a7bd` (the "battle world" update, published 2026-12-26). Undo: `git revert -m 1 2a7a7bd`.
- **Work branch:** `gozarbloode/zen-mccarthy-atmbir`. Agents work on local `wip/*` branches that get merged into it.
- Owner tests on an iPad in Safari, the morning of 2026-12-26 (their time).

## The "battle world" update (owner's request, 2026-12-25 evening)
How: Fable plans, Opus 5.6 agents build.

- [x] Plan (Fable): `docs/plans/battle-world.md`. Phase 1 = W world, B balance, S scythe and lights. Phase 2 = H hell, C climbing, D dungeons. Phase 3 = integrate, test, publish
- [x] Enemies in 3D: a second picture at right angles through each one, so they show from every side
- [x] Random mob spawns +30%
- [x] Balance: ordinary play is far too easy, then a dungeon boss kills in two hits (seen: 183 damage dealt with 80 HP at level 12). Souls-like rhythm: clear wind-up, roll or step away, opening to punish. Targets: mobs punish 3 to 5 mistakes, bosses need at least 4 hits to kill, with 1 second wind-ups
- [x] Scythe: blade at a right angle, psycho-skeleton look, evil
- [x] Hellscape biome: rivers of glowing red lava, lots of burnt rock, existing effects (glow, haze, embers)
- [x] 20 new lava dwellers: original satire of retired Arizona boomers (HOA, golf carts, timeshares), dry comic voice, no real people
- [x] Climbing: hold to climb, no attacking while climbing, 3 hits knock you off, fall damage
- [x] Walls between biomes taller and wider; climbing shortcuts treacherous; mountain-crest enemies and birds
- [x] Planet grows in proportion to the added biome (many more biomes later); check old saves
- [x] Dungeons: build them up physically, more lighting (answers below)
- [x] Black lines along the small steps in the ground (3D): give the step sides the ground's colour
- [x] Tell the owner: old saves keep the hero but lose their map (the planet changes size)
- [x] Test all of it, then before/after pictures for the owner
- [x] Publish to `main`
- [ ] After publishing: an adversarial agent writes a list of follow-ups, plus a ponytail ultra audit of the whole game (report only)

## Audit fixes (found 2026-12-26, all 18 findings fixed on the branch, not published; full report `docs/audits/2026-12-26-ponytail.md`)
- [x] 1. A collapsing dungeon freezes the room when the host leaves a friend inside
- [x] 2. Dying as host in a room deletes your separate solo life (a host now keeps the older solo save)
- [x] 3. One bad value in a save erases the whole hero: keep a copy before wiping
- [x] 4. A host whose iPad sleeps splits the room into two worlds
- [x] 5. Loot can land inside walls (24% of drops from strong monsters in dungeons)
- [x] 6. Gate spell deletes monsters, gear and quest givers near other players
- [x] 7. Host accepts any step a guest sends
- [x] 8. Poison and dungeon twists only work around the host
- [x] 9. Old room copies fill the storage, then saving stops silently
- [x] 10. The publish step doesn't run the live game's tests; no test covers rooms

## Follow-ups from the adversarial review (2026-12-26, not started; full report `docs/audits/2026-12-26-followups.md`)
- [ ] F1. An old tab overwrites newer progress
- [ ] F2. The enemy card's Attack and Charge buttons skip stamina and timing in 3D
- [ ] F3. An iPad in Low Power Mode drops to low graphics in 3 s and stays there
- [ ] F6. No heal button on touch
- [ ] F9. Thrown poison ignores the boss reduction
- [ ] F13. The room link drops friends into the 2.5D view
- [ ] F14-F16. Weak warning from behind; boss bar hidden under yours; "Reduce motion" does little in 3D
- [ ] Owner decides: F4 boss killed from outside its hall; F5 2.5D as easy mode; F7 chest without the boss; F8 nuke potion deletes bosses; F10 ordinary fights need no roll; F11 bows are free wins; F12 healing while the world waits; F18 monsters safe in lava
- [ ] F17. Low graphics is still heavy in hell (try it on the iPad)

## Dungeons: the owner's answers (2026-12-26)
- **Build:** tight, low corridors are fine, but there are too many tiny rooms: fewer, bigger rooms.
- **Light:** torches in every dungeon, the lighter ones too. Pools of torchlight with dark between.
- **Look:** each dungeon type has its own style.
- **Height:** stairs, ledges and pits. **No climbable walls in dungeons;** climbing is only between biomes.
- **Traps:** visible, timed so you can roll through.
- **Boss room:** big arena, but the door does **not** seal (until the balance is right).
- **Bosses:** never kill in fewer than 4 hits. Big attacks wind up for 1 second so the roll can be timed (a starting value). Keep the normal attacks they have, few and easy to learn; the fight must make you use the mechanics.
- **Dying to a boss:** game over, "You died", as now.
- **Feel:** Skyrim and Elden Ring dungeons. Writing: take cues from Tolkien and good D&D dungeon masters (place, history, dread), our own words.

## Waiting on the owner
- Drawings for the monsters (until then they are pictures with black outlines).

## Later
- Wildlife loot; wildlife shared between players; parry; bladed grass; jiggle physics or Jolt. More in `GAME-PLAN.md` §5 and §6.
