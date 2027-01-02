# Circumference: Game Plan and Project Memory

This is the single source of truth for where the project stands, so nothing is lost between sessions.

> **HARD RULE:** every change to the project is logged in this file, in **§8 Change log** (newest first), in the same commit as the change. Decisions also go into §3, and new known issues into §5. When memory is compacted, read `TODO.md` first (one page), then only the section needed here.

Technical detail per chunk lives in `docs/plans/live-and-multiplayer.md`.

---

## 1. The game

**Circumference: Naked & Uninsured** is a procedurally generated roguelike RPG on a small planet that wraps around. You start with nothing, and everything you use has to be found or dropped. It plays in the browser on phone, tablet and desktop, with no build step.

| Version | Branch | Live URL |
|---|---|---|
| Classic ASCII | `main` | https://gozarcripp.github.io/circumference/ |
| 2.5D (turn-based) | `foreverquest-uncircumferenced` | https://gozarcripp.github.io/circumference/2.5d/ |
| 2.5D live (real-time, solo) | `2.5live` | not published |
| **2.5D live multiplayer** | `multiplayer` | https://gozarcripp.github.io/circumference/mp/ |

`multiplayer` is the main line of development. It contains everything in `2.5live` plus multiplayer and the combat changes. `2.5live` stopped at "live mode" and does not have the combat changes.

To run it locally, start a static server and open the page:

```bash
python3 -m http.server
```

Then open `http://localhost:8000`. To test multiplayer in one browser, add `?net=local` to the URL and open two tabs.

---

## 2. The original brief (as asked)

> 2.5D should have multiplayer, so we can play with a friend and up to 6 others for an 8-player rampage. All enemies spawn with a multiplier based on the number of players. What server do we need, and can it be free?

The answer was: **no server, and free.** One player's browser hosts the game, and the others connect peer to peer over WebRTC. They're introduced via free public relays (Trystero over Nostr), and the game is served by GitHub Pages.

---

## 3. Design decisions (all agreed with the owner)

### Dungeons and bosses (owner decision, 2026-12-26)
- Fewer, bigger rooms with tight corridors between; torches everywhere; own style per type; stairs, ledges and pits; no climbing inside; the boss door doesn't seal.
- A boss needs at least 4 hits to kill a full-health hero, and its big attacks wind up for 1 second. Dying is game over.
- The hall is stored on the boss (`leash`). Vents hurt only in 3D. No deep water in boss halls.

- **Closing the loopholes (2026-12-26, the reviewer's suggested rules, accepted by the owner):** the hall door stays open, but a boss only takes damage from heroes inside its hall and heals 2% a tick while nobody is; its chest opens when it is dead; a nuke takes a quarter of a boss, named rare or Former; awake monsters move 4 tiles a second near a 3D hero (walk 3.5, sprint 5.6).

### Planet size (2026-12-26)
- `WS` must be a multiple of 192 (chunks, dungeon sites, zones). 960 holds six biomes; 1152 holds 8 or 9; 1344 about 12. Changing it resets every map, so batch new biomes.

### Climbing (2026-12-26)
- Only between biomes. A fall lands on the nearest open ground, so nobody can be stuck.

### 3D look and touch (owner decision, 2026-12-25)
- **Stylised and round:** scenery is real, plump 3D models; no black outlines, no crossed pictures.
- **Touch controls float:** they come to wherever the thumbs land.

### Versions (owner decision, 2026-11-19)
- **`/mp/` (the `multiplayer` branch) is the evolution of the 2.5D game.** Until the game goes 3D, every change is aimed at it.
- **The classic ASCII version (`main`) is finished:** "classic is perfect". Don't change it.

### Real-time
- **Turns are out: the game is live.** The world advances on a clock of 4 ticks per second (`TIMING.tick = 250` ms). One tick equals one classic turn, so every "N turns" duration in the data is unchanged.
- **Player actions.** A player acts at most once per tick, and a held direction key repeats one step per tick.
- **Pausing (solo only).** **P** pauses, and the game pauses itself when the tab is hidden. Menus (Gear, Journal, Menu) also hold the world. A multiplayer room never pauses.

### Players and rooms
- **Room size:** 1–8 players on one shared planet. Everyone can go anywhere independently, including different dungeons and floors.
- **Joining:** by share link (`.../mp/?room=CODE`) or by typing the room code. No accounts or installs.
- **Host leaves:** hosting passes automatically to the next player in join order. A loading screen shows a pixel cat hanging from a rope with the line **"hang in there!"**
- **No PvP.** Players can't damage each other, and they can walk through each other but not through monsters.
- **No trading.** Dropped items stay on the ground until anyone picks them up.
- **Death ends your run.** You can start again ("Be born again" or rejoin with the code), but always as a new character, naked and uninsured.

### Enemy scaling
- **Multiplier:** spawn counts are multiplied by `1 + 2·(n−1)/7`, where n is the number of living players. That's 1× alone and 3× with eight (two players gives about 1.3×). On top of that, all random spawns are ×1.3 (`SPAWN`), so 1.3× alone and 3.9× with eight. Fractions are rounded up or down at random.
- **Exempt from the multiplier:** bosses and NPCs (and also named rares and Formers).
- **Crowding:** at most one monster per tile. No more than 50% of a room's walkable space may be filled with monsters. Outdoors, a "room" is the 32×32 area around a spot; in dungeons it's a room-sized 9×9 window.

### Disconnects and Former selves
- **Dropped connection:** you get 5 minutes. Your character collapses where it stands and nobody can touch it. If you rejoin in time from the same browser, you carry on.
- **After 5 minutes** the body gets up as a **Former**, a hostile exact copy of you carrying all your loot, all of which drops when it's killed.
- **Who it hunts.** A Former hunts the nearest player until a newer player arrives (someone joining, or someone respawning). Then it switches to the newest. It reaches them anywhere, even in a dungeon, however far away they are.
- **Your own Former.** If you respawn while your Former is alive, it immediately comes after you, because you're the newest.
- **Several Formers** can hunt at once ("double dangerous").
- **Warning messages escalate as it approaches.** For example: "You feel your skin crawl." → "An old friend is approaching." → "Someone is calling your name..." (with more variants in `game/formers.js`).

### When everyone leaves
- **The room remembers.** When the room is reopened with the same code, everyone's Formers are there, and the new arrival is hunted first.

### Loot (owner decision, 2026-11-19)
- **Hunt-heavy and rich, but nothing that saves you.**
- **Ordinary monsters:** 15% drop gear or a scroll, 1 in 8 drop something small (gold, sometimes a potion), and the rest drop nothing.
- **Named rares:** always real loot, plus something small.
- **Biome and pyramid/dungeon bosses:** a guaranteed **Legendary**, plus something small.
- **Formers** are slow but relentless, because they carry better loot. Unseen, they travel 25% slower. **Once they see you, they move and fight at half speed.**
- **Spawn clearing:** a Former on a respawn point gets thrown to the far side of the planet ("Your former experienced diameter.").
- **The hang-in-there cat is the global loading screen.** Transitions load their destination page behind it.

### Reloading (2026-11-19)
- **Reload within 5 minutes:** you pick up your own hero again.
- **Room empty for more than 5 minutes:** everyone who was in it comes back as a Former.

### Elites and rushes (2026-12-25, on trial)
- **Elites:** ordinary species with a purple aura: 1.7x health, 1.25x damage, 2.5x XP, always real loot plus something small. None within 30 tiles of home, then 3% rising to 12% with distance, +1% per extra hero.
- **Rushes:** outdoors, every 5 to 10 minutes, a warning and then three waves (3, 4, 5 monsters alone; up to 14 with company). Only aimed at a hero of level 3+ with 60% health, 24+ tiles from home, with no boss or Former near. Beating it gives each hero nearby one real drop plus something small. Tunable in `RUSH`.

### Combat feel (added after the first playtest: monsters were too quick to tap)
1. **Tap to fight.** A quick tap on a monster makes your hero chase it and keep attacking until it dies or you tap somewhere else.
2. **Easier taps.** Tapping an empty tile next to a visible monster counts as tapping the monster. Item taps stay exact.
3. **Press and hold** opens the info card for a monster or anything else. That's where you throw poison and cast targeted spells.
4. **Players outpace monsters.** Monsters move every other tick (fliers stay quick), but attack every tick once they're next to you.
5. **Idle hit-back.** A player standing still who gets hit swings back automatically (not while feigning death).
- **Potions are unchanged.** Nukes, teleports and heals are drunk from Gear or by tapping your own hero.

---

### The 3D update (owner decision, 2026-12-25)
- **3D goes real-time, no turns**, on the `mp/` engine, so one build covers solo and co-op. Over-the-shoulder camera, dodge roll, stamina.
- **2.5D and ASCII stay as they are.** The older turn-based 3D game at `/` stays until the owner has tried the new one.
- **The hero is a sculpted figure in a worn, realistic Dark Souls style** (2026-12-25: "more darksouls less handsome squidward", replacing the JoJo-style cel shading), made in Blender, and shows equipped gear. Monsters stay pixel cut-outs: **the owner is drawing them**, so leave them alone until then.
- **Weapons follow real historical types, and combat is brutal** (2026-12-25): combos, charged blows, stagger, executions, blood. Menu > Blood switches the gore off for family play.
- **The camera keeps itself behind the hero** (2026-12-25: "we need a way to turn easier"). Menu > Camera follow switches it off.
- **It ships as a test view first** (`mp/?view=3d`, also in the Menu); plain `mp/` still opens 2.5D.

## 4. What has been built (`multiplayer` branch)

| Chunk | What | Status |
|---|---|---|
| Plan | Branches, plan doc | done |
| Live | `core/clock.js`, `turn.worldTick`, held keys, auto-actions on the clock, solo pause | done |
| MP 1 | `game/players.js` context switch (many heroes in one world), shared overworld and floors, per-hero view, monsters target the nearest hero | done |
| MP 2 | `net/` rooms: bundled Trystero transport plus `?net=local`; host-authoritative views; 5 s snapshots; host handover; 5-minute collapse and reconnect; respawn; Play together panel; name tags | done |
| Pages | Workflow publishes `/mp/`; unique artifact name per run attempt | done (see issues) |
| Combat | Tap to fight, near-miss taps, press and hold to inspect, half-speed movement, idle hit-back | done |
| Living world | `render/ambience.js`, lighting upgrades, combat effects, elites, `game/rush.js` | on trial |
| MP 3 | Spawn multiplier and crowding cap, Formers, room memory | done |

### Architecture in one paragraph
The folder layout is unchanged: `core/ data/ game/ world/ render/ ui/ input/ audio/` plus the event bus, and multiplayer adds `net/`. The classic single-hero code reads `G.P`, `G.mons` and so on. `players.withPlayer(P, fn)` swaps those fields to any hero's view, so the old code runs for every hero. Every player action goes through `game/verbs.js`, which runs it locally or sends it to the host. On clients, `bus.setMirror(true)` silences the game-logic listeners (registered with `onSim`), so only the host simulates.

### Files added
- **Core:** `core/clock.js`
- **Game:** `game/players.js`, `game/verbs.js`, `game/formers.js`
- **Network:** `net/net.js`, `net/transport.js`, `net/codec.js`, `net/vendor/trystero.min.js`
- **UI:** `ui/hang.js`
- **Docs:** `docs/plans/live-and-multiplayer.md`, `GAME-PLAN.md` (this file, at the repository root), `CLAUDE.md`

---
| 3D view | `mp/?view=3d`: free movement, shoulder camera, roll, lock-on, shadows, bloom, wildlife, ambient sound (`docs/3D.md`) | test version |

## 5. Known limitations and to-dos

**Open tasks live in `TODO.md`.** This section keeps known issues.

- **3D view, not yet tried on:** a real graphics card, a real phone, a real gamepad or a real internet room. Combat balance is a first guess.
- **3D wildlife is per screen**, like the 2.5D critters: two players see different animals, and a kill shows only on your own screen. No loot from it yet.
- **3D monsters are still pictures with the black outline drawn in**, until the owner's drawings replace them.
- **Balance leftovers:** a low-level boss's jab and heavy both hit the 30% cap, so they hurt the same; Firebolt isn't reduced against bosses; poison can finish a hero after three hits; on a laggy connection there is about 200 ms to react to the flash.
- **Hell leftovers:** mountain and desert rock are still square blocks beside the round ridges; items and monsters can land in lava; frame rate beside big lava lakes is untested on an iPad (first cuts: haze, then the finer lava layer).
- **Climbing leftovers:** a few ridges are wider than one stamina bar (find a pass); no tap-to-climb in 2.5D; no climbing sounds; hold time (`GRAB`) and stamina cost (`DRAIN`, both in `climb3d.js`) untested by hand.
- **Rooms after the audit fixes:** checked with the local test connection, not over the real internet or with real iPads asleep. If the host and the next in line leave together, up to a minute is lost. A device keeps only its newest room.
- **Dungeon leftovers:** pits and ledges are only for looks; the boss can probably be shot from outside its hall; the boss-hall line repeats after a reload; low graphics draws about 3x the old triangles in dungeons, untested on an iPad.
- **3D ideas next:** monsters from the owner's drawings, bladed grass, jiggle physics or Jolt, parry, poise for the hero.
- **Handover rolls back** up to 5 s, because the new host restores the last snapshot.
- **Room memory** restores the first returning player's own copy, not the newest copy among all returners.
- **Quests and bestiary** belong to the room. A remote player's events are captured for their own screen, so **kills by non-host players may not count toward quests**. Worth fixing.
- **Solo saves are off inside a room.** A client who leaves a room gets a fresh solo life.
- **Monster half speed also applies in solo**, which is a balance change for the single-player game.
- **Former look.** Formers are drawn as their player's hero with a red name tag, without a colour tint. A tint would make them easier to spot.
- **Name tags** can be overlapped by trees.
- **`docs/ARCHITECTURE.md`** is referenced in code comments but doesn't exist yet.
- **Networking limits.** Players on strict networks may fail to connect, because there's only public STUN and no TURN relay yet. A free TURN service (for example Cloudflare) could be added to `net/transport.js` (`rtcConfig`).

- **Effects quality** drops by itself on slow devices (wildlife and weather halve, then stop) and stays down until reload. The "reduce motion" system setting turns them off. Not yet tried on a real phone.
- **The new surfaces cost more** (measured without a graphics card: high +18%, medium +45%, low +40% per frame). Quality drops by itself when slow. Not yet tried on a real phone or graphics card.
- **Rush state isn't saved:** after a reload or host handover the timer restarts and stragglers are ordinary monsters.
- **The new look is only in `mp/`,** not in 3D or `?view=2.5d`.

- **Possible second walk-lock cause on the old 2.5D build.** The owner saw a similar lock before `/mp/` existed. Watch for it on `/mp/` now that the `P.mp` clash is fixed.
- **The map going black when zoomed out.** Probably the same `P.mp` clash, since sight wasn't being updated. Recheck after the fix.

## 6. Ideas parked
- A "ponytail" plugin pass over the codebase. The plugin isn't in the catalog, so its purpose is unknown; ask the owner what it does before running it.

## 7. Testing notes
- **Approach:** Playwright scripts drive the game through `window.circ` (the debug handle) and the `?net=local` transport, with several tabs in one browser context.
- **Covered:** solo soak; held keys; two heroes; dungeon split; join/move/attack; host handover with three tabs; disconnect, reconnect and respawn; tap-to-fight for host and client; monster pace; Former life cycle; room reopen.
- **Not testable in the dev sandbox:** real WebRTC over the internet. It's confirmed working by the owner's playtest.

---

## 8. Change log (newest first)

Format: `YYYY-MM-DD · branch · what changed (and why)`.

- 2027-01-02 · `main` · Published slippery ice in 3D, indoors and out (owner's OK).
- 2027-01-01 · `gozarbloode/modest-archimedes-0vsqln` · **Ice is slippery in 3D, no longer a teleport** (owner's recording). Cause: every tile crossed ran the 2.5D rule, which slides up to 12 tiles at once, and the 3D view jumped after it. In 3D the hero now speeds up, turns and stops slowly on all ice, in dungeons and out in the snow (owner's choice) (`ICE` in `render3d/control.js`), and a roll carries on into a glide. 2.5D keeps the old slide.
- 2027-01-01 · `main` · Published attack on Shift, the key menu, movable touch buttons and softer monsters near the start (owner's OK).
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Attack on Shift, sprint on E, and every key can be changed** (Menu, Keys; a taken key swaps). **Touch buttons can be moved and resized** (Menu), upright and sideways apart. **Ordinary monsters within 70 tiles of the start have 30% less health**, back to full by 100 tiles; bosses unchanged (owner).
- 2026-12-31 · `main` · Published the swamp doors, calmer dungeon sand, longer holding spells, swamp torches, and dungeons drawn whole without pillars (owner's OK, to test).
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Dungeons are drawn whole** (owner: enemies stood against black): a 3D floor is built once when you come in, not tile by tile as it is discovered; only the minimap still fills in. **No more pillars** in any room; old saves lose theirs. Every room is seen as far as a boss's hall was.
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Holding spells last in 3D** (owner; they were counted in turns of a quarter second): root and Paperwork hold 2 s, 1.25 s on a boss; Mesmerize 6 s (boss 1.25 s); Feign Death 5 s. 2.5D is as it was. **Swamp dungeons have more light** (owner): torches hang closer, and four braziers stand in the boss's hall.
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Swamp stair doors** (owner): a toad over the door drooling dull green slime, frogs, a salamander on each post, green-grey bronze. **Sand in desert dungeons** is greyer and darker, so it no longer glares beside a torch; the desert outside is as it was.
- 2026-12-31 · `main` · Published the themed stair doors, the softer glow, the green minimap marks, High graphics on tablets, and no more locked doors or keys (owner's OK).
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Themed stair doors, sculpted like the hero** (owner): a jaguar in feathers (jungle), two zweihanders and a great helm (castle), rough old stonework under a rockslide (mountains), Horus, Ramses, a sphinx and the Eye of Ra (desert), heads on spikes at a members-only club (hell). Their glow is 30% lower. **No more locked doors and keys**: 8 dungeons lost that twist and got a new line of text; old saves get plain floor there.
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Doors between dungeon floors stand out** (owner): a heavy frame of pale stone round the stairs, white light that spills over the floor, a bright green mark on the minimap (2.5D too). Tablets start on High graphics (owner: the iPad runs it comfortably); phones stay on Medium.
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · Published the batch: mobs that surround you, shadow caching, steady pace, baked torchlight (owner's OK). The torchlight was turned down to a faint glow on low graphics first: it doubled the brightness of a room there, the washed-out look the owner had just asked to be rid of.
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Mobs surround you instead of queueing** (owner): a flow field (`game/monsters.js` `flowFor`) leads them round each other and round walls, in 2.5D too; at most 5 stand round a 3D hero, and nobody is led into a boss's fight. **Lighter to run** (owner): the land's shadows are kept between frames, tall things are drawn first, the picture softens a little to hold 60 frames a second or else keeps a steady 30, and 120 Hz screens are no longer driven at 120. **Baked torchlight**: every torch in a dungeon lights its surroundings, on low graphics too. A forest frame measured 23% faster on Medium and about 12% on Low, before any softening.
- 2026-12-30 · `gozarbloode/zen-mccarthy-atmbir` · **Rolled back: eye adaptation and the light through barred windows** (owner: rooms and dungeons were washed out with bloom, and the changing brightness was a mistake). The light of dungeons is again what it was on 2026-12-28; everything else of that update stays.
- 2026-12-29 · `gozarbloode/zen-mccarthy-atmbir` · **Fracture, light cookies, eye adaptation** (owner; looks only). Rock, walls, pillars and bony, stony or wooden monsters break into real shards; barred windows light dungeon halls and the sun falls in spots under trees; eyes take a moment to get used to daylight or the dark. **Fix, co-op:** a guest whose line dropped for 4 seconds was given up by the host and never told, so they stood frozen until they reloaded; now they knock again and get their hero back.
- 2026-12-29 · `gozarbloode/zen-mccarthy-atmbir` · **Smear frames and occlusion culling** (owner; looks only, no rule changed). Fast weapons, the start of a roll and a monster's lunge smear for an instant. Land behind the camera, or hidden by cliffs and walls, is no longer drawn (`cull3d.js`): 20 to 40% fewer triangles, and not one pixel differs in 75 compared frames.
- 2026-12-29 · `main` · Published the four new effects and the trunk fix (owner's OK).
- 2026-12-29 · `gozarbloode/zen-mccarthy-atmbir` · **Four new effects** (owner; looks only, no rule changed): cloud shadows, impostors for far trees, bushes, reeds and cacti (`cards3d.js`), light through leaves and grass, footprints in snow, sand, ash and mud (`prints3d.js`). A forest view draws about 44% fewer triangles on Low and 29% fewer on Medium. Fixed: tree trunks were built inside out, so they were lit from the wrong side (`test/trees.mjs` guards it).
- 2026-12-29 · `gozarbloode/zen-mccarthy-atmbir` · Going private is on hold (owner). No second repo was made.
- 2026-12-29 · `gozarbloode/zen-mccarthy-atmbir` · **Boss halls and seeing enemies** (owner). Halls are 21 x 21 (were 13 x 13) with no columns; braziers all round; the chest stands further back. The whole hall is in sight from anywhere in it and from its doorway, in dark dungeons too (`bossHall()` in `world.js`), so the boss never vanishes and the lock holds. In 3D everything on ground that is drawn is drawn too (`drawn()`): before, enemies past 9 tiles (7 at night) or behind a tree were hidden, and sneaks until 2 tiles. A lock no longer drops when something passes between. Rush waves start 13 to 17 tiles away (was 7 to 11), Formers 11 to 17 (was 6 to 12). Monsters still notice you at the old distance.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Natural shorelines, lighter phones** (looks only, no rule changed): tiles at the water's edge are bent patches of bank with water over them (`world3d.js` `bank`, `mats.js` `SHOREP`): curved line, sloping bed, wet strip, foam that rolls in. Low graphics gets painted swirls of light in its water. Medium and Low draw simpler ferns, reeds, pillars and rock.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Privacy and co-op**: first names out of the files, `TODO.md` kept off the site, a host only gives way to another host just after opening or waking (`net.js` `mayYield`, tested). App Store on hold; the goal is an app on the owner's iPad (TODO N17 to N19).
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **App Store plan, draft 1** (`docs/APP-STORE-PLAN.md`): a native shell around the game, solo first, no engine change. Co-op safety hole noted (TODO N18).
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **New goal: App Store by 2027-01-03** (owner); a planning council started, nothing built yet (TODO N17).
- 2026-12-26 · `main` · **Published: the known gaps closed** (owner: "of course send it").
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **The known gaps closed** (owner: "Fix up those other unknown gaps"): friends' spells and bottles are seen in the air; a friend walks into and out of dungeons and stairs, or goes in a flash by magic (`view3d.js`: `portal`, `goOut`, `theirMagic`); rain and snow stay out from under treetops but for drips (`weather3d.js`: `leaves`); bosses roar aloud (`audio/ambient.js`: `roar`).
- 2026-12-26 · `main` · **Published: all 61 animation upgrades** (owner: "Yes publish"). Undo: revert the merge commit on `main`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Co-op friends and doorways** (audit 57, rest of 25): friends now show backstep, drink, throw, each spell's gesture, chop, charge, camp, sit and flinches (`game/pose.js`: a few optional numbers, checked on arrival, old versions still work together); chests open for the whole floor; the hero walks in and out of doorways and stairs (`render3d/passage.js`) without holding the controls. New `test/pose.mjs`. All 61 audit items done.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **People and plants** (audit 10, 27): people turn to you like paper, greet, nod and gesture while you talk, look about when alone, shy from monsters (`render3d/people3d.js`, `test/people.mjs`; the art is unchanged); trees and bushes dissolve in and out instead of popping; grass tapers away at its edge, planted 3 tiles further out so there is no less of it.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Weapon families and gestures** (audit 4, 48-50): every melee family has its own combo and charged blow (`render3d/blows.js`), two hands on long shafts, slams throw dust; the whip curls and cracks; staff thrusts and cresset sweeps with a bolt; a gesture per spell; the hero kneels at the chest. Damage, reach and timing (`game/moves.js`) untouched. New `test/blows.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Fishing** (audit 19, owner's OK): Use beside water casts, the float dips after 2.5-7 s, Use or Hit in time reels in; fish heal a little, junk, a few coins, rarely a potion or basic gear, always worth less than a kill. Moving, a hit or a monster nearby ends it. The host decides (`game/fish.js`, `render3d/rod3d.js`, `test/fishing.mjs`). 3D only.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Monsters move and shoot** (audit 3, 5, 11, 15, 16, 22, 23, 33, 39, 43, 52-54): a leaping monster arrives as its blow lands (it hurt you from 3 tiles away before); gaits by kind; arrows, bolts and monsters' shots cross the gap; health bars slide with a trail; staggers, notices, boss entrance and a long boss fall; stun, sleep and roots stay visible. `render3d/monmotion.js`, `shots3d.js`, `test/monmotion.mjs`. Damage and timing untouched.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Real weather** (audit 18): rain, thunderstorm, snow, sandstorm, swamp fog and falling ash by biome (`render3d/weather3d.js`), about a quarter of the time, building up and clearing over 20 s; picked from turn, biome and seed, so co-op agrees without a message. Looks and sound only: sight and rules unchanged. New `test/weather.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Spells and sparks in 3D** (audit 51): bursts, bolts, clouds, healing, level-up, teleport and the big explosion are particles in the world now (`render3d/sparks3d.js`, one draw call): walls hide them, they shrink with distance and borrow the moving lights. Steel throws sparks off armour and stone. New `test/sparks.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **The world moves** (audit 12, 17, 20, 24, 28-32, 34, 37, 44, 45, 58, 59): chest lids, doors, spikes, the way out, falling trees and cracking rocks, all through one new list of moving parts (`render3d/parts3d.js`); the sun and shadows glide; dungeon floor fades up out of the dark; heads, birds, bats, drops and strollers move properly. New `test/parts.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **The hero's body** (audit 1, 2, 7-9, 13, 14, 35, 38, 40-42, 46, 47, 55, 56, 60): side and back steps instead of moonwalking; blows wind through hips, shoulder and hand; its own sprint; flinches by direction and size; a living idle; a swing for every chop; bottle, throw, playing dead, sitting by the fire, making camp, stowing the weapon, wading, treading water, a fall by the direction of the blow. Pure maths in `render3d/motion.js`, `test/motion.mjs`. Rules and timing untouched.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Interface animation** (audit 6, 21, 25, 26, 36, 61): you watch the hero fall, then the words, then the button (hammering Hit cannot press it); new places come up out of the dark; panels fade and slide but give control back at once; the aiming dot fades and slides; picked-up things hop to the hero; new gear glints. New `test/panels.mjs`.
- 2026-12-26 · `main` · **Published** auto-target, the new touch buttons and the real fire (owner's OK).
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Animation audit** (owner asked for every asset and action): `docs/audits/2026-12-26-animation.md`, 61 findings by group and size.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Real fire** (owner: the trap fire "just flickers at its full form"). New `render3d/fire3d.js` draws every flame in one go: noise rising through a tapering shape, coloured by heat, pulsing at about 1.5/sqrt(width) a second as real fires do. Traps are coal beds: they smoulder, gas or grease flares up now and then, the coals glow as a warning, the blast rises and dies away with smoke. Also torches, braziers, campfires (which now light the ground). Flames at the lens fade. When a trap burns you is unchanged. New `test/fire.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Touch buttons from the owner's drawing:** Roll as big as Hit and well to its left, Use bigger in the gap above, no Lock button (auto-target does it; right click, Tab and gamepad keep it).
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Auto-target in 3D** (owner: "the game kind of handles the rest for you"). `render3d/target.js` scores awake enemies by distance and recent damage to you, bosses first; `control.js` turns hero and camera to them. Lock switches enemy or lets go; looking round by hand pauses the camera; sprinting away shakes ordinary monsters off; a blow from just out of reach carries you in. The camera follows a smoothed place instead of the monster's tile steps. Menu: Auto-target. New `test/target.mjs`.
- 2026-12-26 · `main` · **Published** the static touch buttons, and **running costs no stamina in 3D** (owner: "running/walking can't cost stamina"). Stamina refills while you run, and you can sprint on empty. Rolls, swings and climbing still cost it.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Touch buttons stay put; Hit and Roll are bigger** (owner: "I need my roll button to not be replaced by attack"). A tap on the right no longer slides the group so that Hit lands under the thumb (reverses the floating buttons asked for earlier). Hit 82 to 96 px, Roll 68 to 84. The movement stick still floats.
- 2026-12-26 · `main` · **Published** · **Coloured-pencil sky in 3D** (owner: "send it"). New `render3d/sky3d.js` (moved out of `view3d.js`): hatched strokes over paper for dawn, day, dusk, night and hell, a drawn sun, moon, star and clouds that still drift on their own. Same day/night clock. Haze at the horizon leans to the paper's colour; sunbeams (`post.js`) now fade away from the sun, because bright paper washed out the view.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · Mock-up of a coloured-pencil sky (`docs/plans/pencil-sky.html`), from the owner's two reference pictures. Nothing in the game changed.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Published** (owner's OK) · **Ordinary monsters hit about a quarter softer in 3D** (owner: "common mobs are wiping the floor with me now"). `game/souls.js`: `blow` 2.6 to 2, and one blow takes at most 35% of full health (was 45%). Bosses unchanged; elites are softer too.
- 2026-12-26 · `main` · **Published** as `f5a0d5a` the armour looks, roomier dungeons, boss portal, open ceiling and grander entrances (owner: "Publish to main"). Owner also decided the red cape stays as it is.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Dungeons without a ceiling** (owner: "ceiling is invisible or higher so I can look down better"). Camera rises over the walls and near walls open up; a cut wall is dark inside on every graphics setting. The portal is a lit archway. Entrances outside are bigger, with two fire bowls.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Roomier dungeons** (owner: "too many maze hallways, need rooms with 2-3 squares of hall separating them"). One carver replaces four: 4-7 rooms of at least 7x7, straight halls 2-3 long and 2-3 wide. A dead boss opens a `portal` tile by the chest that leads outside. Guests now get tile changes on their floor (locks, traps, portal). Floors already visited in a save keep their old layout.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Armour looks like what it is** (owner: "Diamond helmet is green right now? No dogs on the dog armor?"). The 3D hero showed the quality colour; now each of the 9 materials has its own colour, surface and pieces (`data/gearlook.js`, `render3d/trims-hard.js`, `trims-odd.js`), shared with the icons. Quality is one small gem. Line-up of every set: `mp/lineup.html`. New test `test/gearlook.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **The 18 adversarial follow-ups fixed** (owner: "make a plan, ponytail audit the fix plan, then send it"; plan `docs/plans/followup-fixes.md`, new test `test/fights.mjs`). Saves: the newest tab owns the save. Fights in 3D: damage only comes from timed swings, big wind-ups need a roll or a stagger, elites and named rares shrug off ordinary blows, awake monsters come faster than a walk, one potion a second. Bosses: safe from outside their hall and mend when it is empty, chest shut while they live, nuke takes a quarter, poison reduced, no view switch inside a dungeon. Screen: Heal button, wide boss bar, red arc and sideways sound for attackers out of sight, "Reduce motion" honoured, touch buttons hidden behind panels. Low graphics sees 32 tiles instead of 44 (43% fewer triangles in hell) and a steady 30 fps no longer counts as slow. Room links keep the 3D view. Walkers stay out of lava.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **All 18 ponytail audit findings fixed** (owner's OK; not published yet). Rooms: a host whose device slept rejoins as a guest, collapsing dungeons no longer freeze a room, steps from guests are checked, Gate leaves others' surroundings alone, poison/folk/dungeon twists work around every hero, only fingerprints of rejoin keys are shared, only the host can replace a guest's world, the big snapshot goes to the next host every 5 s and to the rest once a minute. Saves: a death in a room keeps the solo life, a damaged save is kept as `<slot>.bad`, a full browser is reported, old room copies are cleared. Also: no loot in walls, cursed dungeons really refuse resting, no dungeon redraw while standing still, dead code and the page's double wrapper removed, tests run before every publish. New: `node test/room.mjs`, `node test/net.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Adversarial review** (owner's request, report only): 18 follow-ups in `docs/audits/2026-12-26-followups.md`, listed in `TODO.md`. Nothing fixed yet.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Ponytail ultra audit** (owner's request, report only): 18 findings in `docs/audits/2026-12-26-ponytail.md`, the top ones listed in `TODO.md`. Nothing fixed yet.
- 2026-12-26 · `main` · **Published the "battle world" update** with the owner's OK (undo: `git revert -m 1` of the merge commit). Browser-tested together: touch, keys, co-op, 2.5D, climbing, old save, boss fight, three dungeon types from door to boss loot. Medium graphics costs about 16% more per frame than before (measured without a graphics card).
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Dungeons built up** (owner's interview): fewer, bigger rooms joined by low passages; a hall of at least 13x13 on every last floor that the boss keeps to, its door open; torches everywhere with dark between; fire vents that glow 1 s before they burn and can be rolled through; six 3D styles (temple, timber, castle, cave, tomb, hell) with ceilings, arches, columns and stairs; new floor and boss-hall lines. New: `render3d/dungeon3d.js`, `node test/dungeon.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **No more black lines along small steps in the ground (3D):** a step's side now has the same ground as its top and takes light like a slope.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Climbing** (owner's request): push into the rock between biomes to climb it, hand over hand, on stamina. No attacking up there. Three hits knock you off; the fall costs 10 to 32% of health by depth; Roll lets go. Never in dungeons. Condors, pigeons, goats, a hermit and a skeleton live on the ridges. In 2.5D, walk into rock for three ticks. The scythe's slash trail follows its blade. New: `game/climb.js`, `render3d/climb3d.js`, `node test/climb.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **The Hellscape** (owner's request): glowing lava rivers with drifting crust, burnt rock in rounded columns, smoky red sky, embers, heat haze, a rumble. 20 lava dwellers (retired desert boomers) with a line each, five hell dungeons, the ember gate. Test: `node test/hell.mjs`.
  - Lava burns 12% of max HP twice a second, armour or not; crust is safe; two obsidian pieces make you immune.
  - Ridges are natural rounded rock with peaks and saddles (`render3d/rocks3d.js`), not brick. The 2.5D view has its own hell art.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **3D combat balance: a souls-like rhythm** (owner: "balls easy, then two shotted"). Monsters fight in readable patterns; every big attack winds up for 1 second and flashes 350 ms before it lands: roll on the flash, then punish the opening. All numbers in `game/souls.js`, checked by `node test/souls.mjs`.
  - A boss blow never takes more than 30% of max health (at least 4 hits to kill, 2.5D too). Mobs die to 2 to 4 blows and kill in about 4 mistakes; at most 2 wind up on you at once; ranged ones aim first.
  - No healing in a 3D fight, rolls cost more stamina, top dungeon floors are always +60 difficulty. Everyone near sees a wind-up in co-op.
  - Simulated boss fights: standing still always loses, rolling on the flash always wins (58 to 86 s). Not yet felt on a real iPad.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Bigger planet, hell ground, ridges, new save slot.** 768 to 960 tiles across (1.56 times the area). Sixth biome, the Hellscape: ash, cooled crust, lava rivers and lakes, burnt rock; about a sixth of the planet (8 to 29% by seed), never within 140 tiles of home. Tall rock ridges between biome groups, cut by passes. Test: `node test/world.mjs`.
  - `mp/` has its own save slot (`circumference.mp.save.v2`). An old save brings its hero home with level, gear, gold, bestiary and finished quests; the old map, camp, dungeons and active quests are gone. The old slot is only read, never written.
  - Rooms kept from the old planet lose their Formers and their loot. Rooms refuse a player on a different version. A full room no longer erases your solo life.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **A proper evil scythe, and a pool of real lights** (owner: "right angle, psycho skeleton scythe"). Black barbed crescent at 90 degrees, coming out of a horned skull with ember eyes, spine down the shaft; at rest it arches over the hero's head. `render3d/lights3d.js`: four moving lights for torches, braziers and lava, off on low graphics; used by the hell and dungeon work. Test: `node test/lights.mjs`.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Build plan for the "battle world" update** saved in `docs/plans/battle-world.md` (balance table, hell biome, climbing, planet 768 to 960, scythe, dungeons, work packages).
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Dungeon interview answered** (see §3 and `TODO.md`); the owner approved publishing the update once every test passes.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **Enemies have body, and 30% more of them** (owner's request). In 3D each monster is two crossed pictures in one mesh that turn with its heading, so it shows from every side; NPCs and items still face the camera. Random spawns ×1.3 (`SPAWN` in `game/formers.js`), dungeon floors, sharks and swarm dungeons included; random boss odds thinned to match, rushes unchanged. Test: `node test/mobs.mjs`. Known: from some diagonals two heads show.
- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **`TODO.md`: a one-page running memory** (owner: "running memory that doesn't require tokens", "use the GitHub as a reference too"). Holds what's live, the "battle world" update list and the dungeon interview; `CLAUDE.md` now says to read it first and keep it pushed.
- 2026-12-25 · `gozarbloode/zen-mccarthy-atmbir` · **Round, stylised scenery, floating touch controls, huntable wildlife** (owner, from an iPad: "bizarre aberrations", "thin black outlines", "wildlife can't be attacked and is choppy", "cactus are still the intersected art style", "rounder... more stylized", "controls need to float and pop up wherever I click"). Published to `main` with the owner's OK (undo: `git revert -m 1` of the merge commit).
  - Removed: contact shadows (SSAO), which drew ghost boxes round things; the hero's and weapons' black outline shells. See-through dither now only affects what stands between the camera and the hero. Puddles are smaller and fainter.
  - `render3d/props3d.js` (new): real models for cactus, pillar, bush, reed, stump, chest, doors, key, traps, campfire. No scenery is made of crossed pictures now, except grass and flowers. Trees have smooth trunks and round puffs for crowns. Test: `node test/props.mjs`.
  - Touch: the stick appears under the left thumb and follows it (push past the ring = sprint); drag the right side to look; Hit, Roll, Use and Lock gather where you touch, clear of the map and menu. Both thumbs work at once. A tap on bare ground no longer opens a card; hold to inspect.
  - Wildlife: rounded bodies, smooth turning at any frame rate, walks round things. Any swing or shot hits it when no monster is in reach: 1 to 3 blows, blood, no reward.
- 2026-12-25 · `gozarbloode/zen-mccarthy-atmbir` · **Chase camera, a Dark Souls hero, and slick surfaces in the 3D view** (owner: "keep cam attached to back", "more darksouls less handsome squidward", "refractive surfaces and texture splatting, make it slick"). Published to `main` with the owner's OK (undo: `git revert -m 1` of the merge commit).
  - Camera: swings behind you as you turn, left/right arrows turn it, Lock with nobody near recentres it, Menu > Camera follow (`render3d/follow.js`, `test/follow.mjs`).
  - Hero: new face, lean build, linen shirt, breeches and wraps, muted colours, realistic skin, cloth and steel instead of cel shading. Weapons rebuilt with the same muted leather and brass.
  - World: texture splatting, bumps, moss, grime and puddles (`render3d/land.js`); water that refracts, darkens with depth and mirrors the shore; contact shadows, sun shafts and edge smoothing (`post.js`). The dungeon torch is a little dimmer.

- 2026-12-26 · `gozarbloode/zen-mccarthy-atmbir` · **No more sealed starts, and a phone layout for the 3D view** (owner's bug report with a screenshot). Published to `main` with the owner's OK (undo: `git revert -m 1` of the merge commit).
  - About 1 world in 43 sealed the hero in with trees. Now every start has a clearing and four paths out, jungles have trails, and spawns, respawns and teleports must pass `escapes()` (`world/world.js`, `test/spawn.mjs`, 1,500 worlds). A boxed-in save is freed when it loads.
  - Owner's rule: **you can walk through your campfire, but it burns 5 HP a second**, armour or not (two obsidian pieces still make you fireproof).
  - Phones and tablets are detected automatically (`phone` in `render3d/hud3.js`): camera further back, thumb controls in the bottom corners, menu between them, map and health clear. Desktop is unchanged.
- 2026-12-25 · `gozarbloode/zen-mccarthy-atmbir` · **Historical weapons and a brutal combat loop in the 3D view** (owner: "more historically accurate and fun to use, a lot more brutal"). Published to `main` with the owner's OK (undo: `git revert -m 1` of the merge commit).
  - 25 weapons forged in Blender, each with its own combo and hold-to-charge blow; stagger, executions, knockback, lunges (`game/moves.js`, `test/moves.mjs`).
  - Blood, bloody blades, monsters cut in two or flattened, real blade trails, heavier sounds; Menu > Blood on/off.
  - Locked on up close, the camera views the fight from an angle so the hero no longer hides the monster. A stutter no longer swallows button presses.
  - In 3D, "slow" weapons no longer give enemies an extra turn: the long swing is the price. 2.5D rules are unchanged.
- 2026-12-25 · `gozarbloode/zen-mccarthy-atmbir`, then `main` · **Fractal trees and a Blender-sculpted hero in the 3D view**; published with the owner's OK as the test view `mp/?view=3d`.
  - Trees: real branching geometry, simpler far away and on phones. Hero: muscles, hair, scarf, cape, hood or plate by gear; cel shading and ink outlines; elbows and knees; an idle pose.
- 2026-12-25 · `gozarbloode/zen-mccarthy-atmbir` · **New real-time 3D view, `mp/?view=3d`** (owner: "ditch the turn based in 3d", "choppy movement is a killer"). Test version; plain `mp/` still opens 2.5D.
  - Movement: free gliding instead of tile steps, over-the-shoulder camera, sprint, stamina, dodge roll with Elden Ring's frame counts, lock-on, input buffering. Keyboard and mouse, touch, gamepad.
  - Combat: monsters telegraph their blows for 3D heroes only (`SOULS` in `game/turn.js`; verbs `walk`, `strike`, `roll`, `souls`).
  - Picture: shadow maps, bloom, color grading, mist, Fresnel water, swaying grass, voxel heroes and weapons. Three graphics levels that step down by themselves.
  - Life: herds, hunters, sleepers and flocks; layered ambient sound.
  - Also: `mp/src/render/renderer.js` is now a switch, the 2.5D renderer moved to `renderer2d.js`; How to play no longer says "turn-based"; glossary grew from 20 to about 80 terms; `test/roll.mjs`.
- 2026-12-25 · settings · **`main` can publish again.** The owner added `main` to the `github-pages` environment's deployment branches (GitHub had refused every `main` deploy since 2026-12-02). The living world update is live.
- 2026-12-25 · main · **Living world, new lighting, elites and rushes in `mp/`** (owner: "dark souls 2 meets elden ring meets dead cells, vibrant with life"). **Trial:** it is one merge commit, so `git revert -m 1 <merge>` removes all of it.
  - Light: caustics on water, ambient occlusion, sun and cloud shadows, light shafts, bloom, emissive lights, lanterns on every hero.
  - Life: 15 kinds of small animals by biome and time of day, flocks overhead, weather per biome (`render/ambience.js`). Each screen has its own; nothing is synced.
  - Combat: slash arcs, hot sparks, light flying from kills to you, loot beams, "GREAT ENEMY FELLED" for everyone near a boss kill.
  - Elites and rushes (`game/rush.js`); rules in §3. Terms explained in `docs/GRAPHICS-GLOSSARY.md`.
- 2026-12-02 · main · **All versions merged onto `main`.** `/` = 3D (from `3d`, turn-based), `?view=2.5d` = 2.5D, `mp/` = this live multiplayer game (copied as-is, not code-merged, so 3D stays turn-based), `classic/` = ASCII with audit fixes. Menus link the versions; old `/2.5d/` and `/3d/` links redirect. Only `main` deploys now (fixes the missing-`/mp/` issue). Restored the 3D `FP` key map (Z/C sidestep), whose removal made every non-movement key throw in 3D.
- 2026-11-25 · multiplayer · **Formers act at half speed once they see you.** When in range (same layer, within 24 tiles), they move and attack every other tick. Unseen travel still takes 25% longer than before. This replaces "a fifth slower, full-speed fights".
- 2026-11-19 · multiplayer · **Loot corrected to the owner's numbers.** Ordinary monsters: 15% real loot (gear or a scroll), 1 in 8 a small drop (gold, sometimes a potion), the rest nothing. Rares: real loot plus something small. **Biome and dungeon bosses always drop a Legendary** (`genGear(lvl, 'legendary')`). Measured: 16% real, 12.8% small, 71% nothing; 5 of 5 boss kills dropped Legendaries.
- 2026-11-19 · multiplayer · **The cat is the global loading screen.** It shows at boot and on room transitions. Leave room and Join room now load the destination page behind the cat (`net.goTo`, `exitRoom`, `goToRoom`), which also fixes being unable to move after leaving a room.
- 2026-11-19 · multiplayer · **Formers are a fifth slower:** they rest 1 tick in 5 when not adjacent, and their unseen travel takes 25% longer.
- 2026-11-19 · multiplayer · **Spawn clearing.** A Former within 3 tiles of a hero's (re)spawn point is thrown to the opposite side of the planet, with the log line "Your former experienced diameter." (`formers.clearSpawn`).
- 2026-11-19 · multiplayer · **Richer loot** (owner: hunt-heavy, Dark Souls / Borderlands feel, nothing that saves you). Ordinary monsters drop real loot (gear or a scroll) 30% of the time, a small drop (gold, or a potion 30% of the time) most of the rest, and nothing 1 time in 8. Bosses and rares get real loot plus something small. Tunable in `DROPS` in `game/loot.js`. Measured over 2,000 kills: 12.7% nothing, 25% gear, 5% scroll, 40% gold, 17% potion.
- 2026-11-19 · multiplayer · **Fixed: the host couldn't respawn.** The host's death lived only in `G.over`, so `respawn()` saw a living hero and did nothing, leaving a dead hero that couldn't move. Added `players.sync()`, now used by `respawn`, `records` and `roomPlayers`.
- 2026-11-19 · multiplayer · **Reloading resumes.** A room whose last snapshot is under 5 minutes old resumes: your hero (same browser key) is yours again, and others stay collapsed for the rest of their 5 minutes. Rooms older than that still reopen with everyone as Formers.
- 2026-11-19 · multiplayer · **Fixed the walk-lock bug** ("Something went wrong with your plans" after learning a first spell). The hidden multiplayer record on each hero was called `P.mp`, the same name the game uses for Motivation Points. Learning a first spell sets MP to its maximum, which overwrote the record and broke walking, sight (the black map) and hosting. The record is now `P.seat` and `seatOf()`. The owner says a similar lock also happened on the old 2.5D build, which may be a separate cause still to confirm.
- 2026-11-19 · multiplayer · Decision: `/mp/` is the evolution of 2.5D and all work targets it until 3D; classic stays frozen. Bug reported and under investigation: after tapping to walk, a message appears and walking stops working. Not a status effect.
- 2026-11-19 · multiplayer · Moved the plan to the repository root as `GAME-PLAN.md`, added this change log and the hard rule, and added `CLAUDE.md` so every session follows it.
- 2026-11-19 · multiplayer · Added `docs/GAME-PLAN.md`, the project memory.
- 2026-11-19 · multiplayer · **Chunk 3:**
  - The spawn multiplier (1×–3×) and the 50% crowding cap.
  - Formers: exact copies carrying all their loot, with hunting, warning messages, and a 5 s head start (15 s when a room reopens).
  - Room memory, so a reopened room raises everyone who left as Formers.
  - Formers aren't prefixed with "the" in messages and stay out of the bestiary.
- 2026-11-19 · multiplayer · **Combat feel** (after the first playtest found monsters too fast to tap): tap to fight, near-miss taps, press and hold to inspect, monsters move at half speed but attack at full rate, and idle heroes hit back.
- 2026-11-18 · multiplayer · Pages: unique artifact name per run attempt, after re-runs failed with "Multiple artifacts named github-pages". The owner also added deployment branch rules for `multiplayer` and `foreverquest-uncircumferenced` in the `github-pages` environment.
- 2026-11-18 · multiplayer · Pages workflow publishes the `multiplayer` branch at `/mp/`. Pushing the same change to `main` and `foreverquest-uncircumferenced` was blocked by the session's safety check, and is still pending.
- 2026-11-18 · multiplayer · **MP chunk 2:**
  - Online rooms: bundled Trystero over WebRTC, plus `?net=local` for testing.
  - The host runs the world, and clients mirror it.
  - Host handover behind the "hang in there!" cat screen.
  - The 5-minute collapse and reconnect, and respawning.
  - The Play together panel and name tags.
- 2026-11-18 · multiplayer · **MP chunk 1:** many heroes in one world (the `players.withPlayer` context switch), shared layers, and monsters targeting the nearest hero.
- 2026-11-18 · 2.5live · **Live mode:** a 250 ms world clock replaces turn-waiting, held keys move continuously, auto-actions run on the clock, solo pause, and the autosave throttle rescaled.
- 2026-11-18 · 2.5live · Wrote the plan (`docs/plans/live-and-multiplayer.md`) and recorded the decisions on the 5-minute collapse, outdoor "rooms" being 32×32, and Formers being exact copies.
