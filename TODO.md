# To-do: read this first

Short running memory, so no session has to re-read everything. Keep it under a page. Tick items in the same commit as the work, then clear ticked ones once they are in `GAME-PLAN.md` §8. Details of anything finished: `GAME-PLAN.md` §8 or `git log`.

## Now
- **Live on `main`:** `9275f13` (round scenery, floating touch controls, huntable wildlife). Undo: `git revert -m 1 9275f13`.
- **Work branch:** `gozarbloode/zen-mccarthy-atmbir`. Agents work on local `wip/*` branches that get merged into it.
- **Publishing the overnight update to `main`:** asked 2026-12-26, **no answer yet, so don't.**
- Owner tests on an iPad in Safari, the morning of 2026-12-26 (their time).

## The "battle world" update (owner's request, 2026-12-25 evening)
How: Fable plans, Opus 5.6 agents build.

- [ ] Plan (Fable): balance numbers, work packages. Will be saved as `docs/plans/battle-world.md`
- [x] Enemies in 3D: a second picture at right angles through each one, so they show from every side
- [x] Random mob spawns +30%
- [ ] Balance: ordinary play is far too easy, then a dungeon boss kills in two hits (seen: 183 damage dealt with 80 HP at level 12). Souls-like rhythm: clear wind-up, roll or step away, opening to punish. Targets: mobs punish 3 to 5 mistakes, bosses kill in 3 to 4 hits, never two from full health at the right level
- [ ] Scythe: blade at a right angle, psycho-skeleton look, evil
- [ ] Hellscape biome: rivers of glowing red lava, lots of burnt rock, existing effects (glow, haze, embers)
- [ ] 20 new lava dwellers: original satire of retired Arizona boomers (HOA, golf carts, timeshares), dry comic voice, no real people
- [ ] Climbing: hold to climb, no attacking while climbing, 3 hits knock you off, fall damage
- [ ] Walls between biomes taller and wider; climbing shortcuts treacherous; mountain-crest enemies and birds
- [ ] Planet grows in proportion to the added biome (many more biomes later); check old saves
- [ ] Dungeons: build them up physically, more lighting (interview below)
- [ ] Test all of it, then before/after pictures for the owner

## Dungeon interview (asked 2026-12-26, not answered; use the default until it is)
| Question | Default |
|---|---|
| Build | Huge halls with some tight corridors |
| Light | Pools of torchlight with dark between them |
| Look | Each dungeon type has its own style |
| Height | Stairs, ledges and pits |
| Traps | Visible, timed so you can roll through |
| Boss room | Big arena, door seals behind you |
| After dying to a boss | Restart at a checkpoint near the boss |
| Boss moves | Fewer attacks, easy to learn |
| Favourite dungeon or boss to borrow from | (ask) |

## Waiting on the owner
- Drawings for the monsters (until then they are pictures with black outlines).

## Later
- Wildlife loot; wildlife shared between players; parry; bladed grass; jiggle physics or Jolt. More in `GAME-PLAN.md` §5 and §6.
