# To-do: read this first

Short running memory, so no session has to re-read everything. Keep it under a page. Tick items in the same commit as the work, then clear ticked ones once they are in `GAME-PLAN.md` §8. Details of anything finished: `GAME-PLAN.md` §8 or `git log`.

## Now
- **Live on `main`:** `9275f13` (round scenery, floating touch controls, huntable wildlife). Undo: `git revert -m 1 9275f13`.
- **Work branch:** `gozarbloode/zen-mccarthy-atmbir`. Agents work on local `wip/*` branches that get merged into it.
- **Publishing the "battle world" update to `main`:** approved by the owner 2026-12-26, once every test passes.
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
- [ ] Dungeons: build them up physically, more lighting (answers below)
- [x] Black lines along the small steps in the ground (3D): give the step sides the ground's colour
- [ ] Tell the owner: old saves keep the hero but lose their map (the planet changes size)
- [ ] Test all of it, then before/after pictures for the owner
- [ ] Publish to `main`
- [ ] After publishing: an adversarial agent writes a list of follow-ups, plus a ponytail ultra audit of the whole game (report only)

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
