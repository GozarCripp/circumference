# To-do: read this first

Short running memory, so no session has to re-read everything. Keep it under a page. Tick items in the same commit as the work, then clear ticked ones once they are in `GAME-PLAN.md` §8. Details of anything finished: `GAME-PLAN.md` §8 or `git log`.

## Now
- **Live on `main`:** `f3105ff` (static touch buttons, free running, published 2026-12-26). Undo: `git revert -m 1 f3105ff`. Before that: `125431a` (coloured-pencil sky).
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
- [x] After publishing: an adversarial agent writes a list of follow-ups, plus a ponytail ultra audit of the whole game (report only)

## Owner's iPad notes, 2026-12-26 morning (Fable plans, Opus builds, in parallel)
- [x] N1. Dungeons: rooms joined by short halls of 2 to 3 squares. No mazes, no long winding corridors, nothing so tight Plan: `docs/plans/dungeon-rooms.md`
- [x] N2. Dungeon ceiling higher or invisible, so you can look down
- [x] N3. After the boss dies, something in its room takes you outside
- [x] N4. Armour on the hero looks like what it is (the diamond helm was green: it showed the quality colour, not the material); real dogs on the dog armour. Plan: `docs/plans/gear-looks.md`
- [x] N5. Dungeon entrances outside a little grander (small, "I like it just fine")
- [x] N6. Touch buttons covered the Gear panel: hidden while a panel is open
- [x] N7. Ordinary monsters hit about a quarter softer
- [x] N8. Coloured-pencil sky for 3D: hatched dawn, day, dusk and night over paper, clouds drifting on their own, same day/night timing. Mock-up: `docs/plans/pencil-sky.html`, code: `render3d/sky3d.js`
- [x] N9. Touch: Hit and Roll bigger, all buttons static, only the movement stick floats
- [x] N10. Walking and running cost no stamina
- [x] N11. Auto-target: the game faces the closest or most dangerous enemy, bosses as you walk in; the player attacks and rolls. Smoother tracking (live)
- [x] N12. Real fire: coal traps that smoulder, flare and die down, embers and smoke; the same fire on torches, braziers and campfires (live)
- [x] N13. Animation audit: `docs/audits/2026-12-26-animation.md`, 61 findings
- [x] N15. All 61 animation items (owner: "swarm all 61"): done, merged and tested together and live on `main` with the owner's OK (2026-12-26)
- [x] N16. Close the known gaps before the owner play-tests: friends' spells and bottles seen in the air, a friend walking into a dungeon, rain under treetops, a sound for boss roars. Live on `main`, waiting for the owner's play test
- [ ] N17. The game as an app on the owner's iPad, outside the browser (owner's clarified goal, 2026-12-26; the public App Store is on hold, its draft stays in `docs/APP-STORE-PLAN.md`)
- [x] N18. Co-op: a room's host only gives way to another host in the first 20 s after opening or waking
- [x] N20. Natural shorelines (curved edge, sloping bank, wet strip, soft foam), no slower on Low than today; before and after pictures
- [x] N21. (first step: a third fewer triangles on Low; needs the owner's phone to confirm) Low graphics still lags in the browser on phones (owner, 2026-12-29): find what costs the most and cut it
- [ ] N22. Side quest (owner, 2026-12-29): solo Circumference on the owner's "R36 Ultra X", to demo in person. Plan, draft 4: `docs/plans/handheld-port.md`. ASCII, then 2.5D (GBA look), then 3D (PSX look)
  - [x] Fable and Opus 5.6 both attack the plan and list what we need
  - [x] Owner's decisions: yes to all four, but **never on `main`**
  - [x] PSX look, first pass (`?view=3d&look=psx`); console test program (`handheld/`, `sh handheld/build.sh`); autosave stall
  - [ ] Owner: clone the card (guide them step by step on Windows), run `circ-info.sh` then `circ-test.sh`, send `circ-info.txt` and `circ-test.txt`
  - [x] Low-poly hero (983 triangles unarmoured) and weapons: `node handheld/shrink.mjs`. Owner likes the PSX look; paper is only the style, no story reason
  - [x] Low-poly trees, plants, rocks, pillars and wildlife: 9,000 to 30,000 triangles in view across the six biomes (one spot each; goal 25,000). Owner: the PSX look plays well on the iPad (2026-12-31)
  - [x] Painted horizon in place of the white fog (owner's idea, after Need for Speed and Dark Souls): each direction shows the real next biome, larger as you near it
  - [x] Each planet has its own skyline (from its seed), and real dungeons stand on the horizon under their light, so you can walk to what you see
  - [x] Every boss is a low-poly model that walks, swings and falls: all 79 other dungeon bosses, the 6 biome rulers (Pharaoh included) and the 10 named rares (jaguar and mosquito included)
  - [ ] A layer of flat trees and rocks between the land and the horizon; birds, smoke and lightning far off
  - [ ] One boss (waiting on the owner: Old Deductible the jaguar, or Kevin the mosquito); the console renderer must skip what is behind the camera, or it draws three to four times as much; spread out land generation; bake tool for sprites and sound
  - [x] Private iPad copy of the PSX look: https://claude.ai/artifact/YMjwVMytJo9PhFjaUZSgLq (owner only; `python3 handheld/ipad.py` stages an update)
  - [ ] The demo boss is the jungle one. After the demo: port the **whole** game, everything low-poly or paper cutout (owner, 2026-12-29)
- [ ] N19. Privacy: repo to private (owner, in GitHub settings; may take the live site down on a free plan, then it needs another home). First names out of the files, `TODO.md` no longer on the site: done
- [x] N14. Touch buttons, from the owner's red marks: Roll as big as Hit and further left, Use bigger in the gap between them, no Lock button (live)

## Done 2026-12-26 (details in `GAME-PLAN.md` §8)
- [x] All 18 ponytail audit findings (`docs/audits/2026-12-26-ponytail.md`)
- [x] All 18 adversarial follow-ups, F1 to F18 (`docs/audits/2026-12-26-followups.md`, plan `docs/plans/followup-fixes.md`)
- [ ] Owner decides: a scythe still clears three ordinary monsters in about a second, because they die in two or three blows. Tougher monsters, or leave it?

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
