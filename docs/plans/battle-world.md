# Battle World update: build plan

Planned against `gozarbloode/zen-mccarthy-atmbir` at 35ba0f3 (enemy crossed cards and +30% spawns already merged).
Scope: `mp/` only. `classic/` and the root game are not touched. The owner's dungeon answers are fixed requirements.
Marks: **[checked]** = read in code (file:line), **[measured]** = run in node, **[guess]** = not verified.

Scripts used (not in the repo): `/tmp/claude-0/s/208333127387/scratchpad/work/bal2.mjs` (balance table),
`/tmp/claude-0/s/208333127387/scratchpad/work/sim/` (a patched copy of `mp/src` with the new planet; `measure.mjs`, `spawn.mjs`).

---

## 0. Findings that change the brief

1. **The 183 was the hero's blow, not the boss's.** [checked: screenshot ecb65634] It is gold, next to "+123 XP", and the log shows
   the hero killing a named rare in three blows (37, 54, 183). So the screenshots prove "far too easy". They do not show a boss hit.
2. **The "5 skulls" are probably 2 or 3.** [checked: `ui/hud.js:76-77,189`, `world.js:400`] Danger is `1 + floor(dist/90)`, so 136 from home is 2 and 266 is 3.
   All five ☠ are always drawn; only colour marks the lit ones. [guess] iPad draws ☠ as an emoji and ignores the colour. Fix: append `\uFE0E` to the glyph (package B).
3. **Where the boss two-shot comes from.** [checked: `dungeon.js:199`, `:57`] Pyramid floors add 25 "distance" each and a pyramid has 10 to 15 floors,
   so its top floor fights like +225 to +350 tiles further out. Typed dungeons add 20 a floor (`dungeon.js:427`).
   Bosses also get x1.5 attack, +1, x2.6 for 3D, and the damage roll is 1..atk. At DEF 23 the worst case I can compute is 3 hits plus one add; with less armour it is 2. [measured]
4. **Stamina does not limit rolling.** [checked: `roll.js:12`] A roll costs 12 and regen is 40 a second, so you can roll for ever.
5. **Every blow can be walked away from.** [checked: `monsters.js:230-236`, `control.js:25`, `turn.js:219`] A wind-up is cancelled if the hero is not adjacent; heroes walk 3.5 tiles a second, monsters 2. The roll is never needed.
6. **`mp/` and the root game share one save slot** (`circumference25.save.v1`). [checked: both `config.js:78`] A bigger planet or a hell monster in that slot would corrupt the root game. `mp/` must move to its own key.
7. **No walls stand between biomes today.** [checked: `world.js:99-106`] Biomes are noise blobs. "Taller and wider walls" means new ridges; mountain and desert rock already act as walls.
8. **There is no music system**, only ambient sound beds. [checked: `audio/`] Hell gets a sound bed, not a tune.
9. **`BEAST[b]` must have 25 entries** and several per-biome arrays have exactly five. [checked: list in §2.3]
10. **A checkpoint was never an option:** death ends the run (GAME-PLAN §3). The owner confirmed game over.

---

## 1. Combat balance

### 1.1 Formulas today [checked]
| What | Formula | Where |
|---|---|---|
| Hero HP | 25, +5 a level | `state.js:21`, `combat.js` gainXP |
| Hero blow | `(min + R(max-min+1) + floor(lvl/2))`, crit x1.8 (7%, 25% with tag), 3D: `x 1.8 x move power x 3 if execution` | `combat.js` hitOne |
| Weapon | class min/max `x quality x (1 + gearLvl x 0.12)` | `loot.js:138-143` |
| Armour | `dmg x (1 - DEF/(DEF+15))` | `combat.js` hurt |
| Monster level | `tier x 0.5 + biome x 1.2 + dist/35`; tier = `R(min(23, 2 + dist/12) + 1)` | `monsters.js` mkMon |
| Monster HP / attack | `5 + 2.5 lvl` / `1 + 0.6 lvl`; boss x4 / x1.5; elite x1.7 / x1.25; rare x1.8 / x1.3; dungeon boss x1.2 / +1 | `monsters.js`, `dungeon.js:335-341` |
| Monster blow | `1 + R(atk)`, 3D melee x2.6 | `monsters.js:241`, `combat.js` hurt |
| Wind-up / rest | 2 ticks (500 ms) / 2 ticks; cycle 1.25 s | `turn.js:130` |
| Roll | 433 ms invincible, 700 ms long, 450 ms between rolls | `roll.js`, `turn.js:130` |
| Stamina | 100; roll 12; swing 7 to 26; regen 40/s after 450 ms | `roll.js:12`, `moves.js` |
| Balance (poise) | 38, elite 75, boss 150; stagger 7 ticks; execution x3 | `moves.js:38-39` |
| Passive healing | 1 HP every 5 ticks, always | `turn.js:279` |

### 1.2 Hits to kill, both ways [measured, `bal2.mjs`]
Kit model: a Fine weapon of the local monster level; DEF 0 / 8 / 20 / 30 / 40 at levels 1 / 5 / 10 / 15 / 20 (the owner had 23 at 11-12);
distance 20 / 80 / 200 / 330 / 460. "You" = light blows (seconds of unbroken combo). "It" = its blows to kill you from full: average / worst case.

**Today, straight sword**
| Lvl | Mob | Elite | Dungeon boss | Pyramid top boss |
|---|---|---|---|---|
| 1 | you 1 (0.3 s), it 6.4 / 5 | you 2, it 4.8 / 4 | you 20 (8 s), it 1.1 / **1** | you 27, it 0.7 / **1** |
| 5 | you 1 (0.4 s), it 10.6 / 7 | you 2, it 8.8 / 6 | you 13 (5 s), it 2.7 / **2** | you 16, it 2.0 / **2** |
| 10 | you 2 (0.5 s), it 12.6 / 7 | you 2, it 10.5 / 6 | you 10 (4 s), it 5.2 / 3 | you 11, it 4.2 / 3 |
| 15 | you 2 (0.5 s), it 16.9 / 10 | you 3, it 13.7 / 8 | you 9 (3.5 s), it 7.6 / 4 | you 9, it 6.4 / 4 |
| 20 | you 2 (0.5 s), it 21.2 / 12 | you 3, it 16.9 / 9 | you 8 (3 s), it 10.3 / 6 | you 8, it 9.1 / 5 |

Scythe today: every mob dies in 1 blow at every level, bosses in 5 to 9 blows (2.4 to 5 s). Ultra greatsword: bosses in 2 to 4 blows.

**Proposed, straight sword**
| Lvl | Mob | Elite | Dungeon boss | Pyramid top boss |
|---|---|---|---|---|
| 1 | you 2 (0.8 s), it 4.2 / 4 | you 4, it 2.8 / 3 | you 113 (47 s), it 3.3 / 4 | you 122, it 3.3 / 4 |
| 5 | you 3 (1.0 s), it 4.5 / 4 | you 5, it 3.6 / 4 | you 73 (30 s), it 3.3 / 4 | you 72, it 3.3 / 4 |
| 10 | you 3 (1.1 s), it 3.9 / 4 | you 5, it 3.2 / 3 | you 54 (22 s), it 4.0 / 4 | you 49, it 3.8 / 4 |
| 15 | you 3 (1.2 s), it 4.6 / 5 | you 5, it 3.7 / 4 | you 49 (20 s), it 5.1 / 4 | you 42, it 5.1 / 4 |
| 20 | you 3 (1.2 s), it 5.3 / 5 | you 5, it 4.2 / 4 | you 45 (19 s), it 6.5 / 4 | you 38, it 6.7 / 4 |

Proposed scythe: mobs 2 blows, elites 3, bosses 21 to 38 blows (12 to 21 s of pure attack). Ultra greatsword: mobs 1, bosses 9 to 20 blows (7 to 17 s).
A real boss fight is about twice the pure-attack time once you dodge. Boss averages of 3.3 are the cap: three capped blows take 90%, the fourth kills.

### 1.3 Targets
- Mob at your level: one combo kills it if nothing interrupts; it kills you in 4 to 5 mistakes.
- Elite: two combos or a stagger and execution; 3 to 4 mistakes.
- **Boss: never fewer than 4 hits from full health, at any level or armour** (owner). Guaranteed by a cap, not by tuning.
- **Big attacks wind up for 1 second**, one constant (owner).
- The player must use roll, spacing and stamina.

### 1.4 Exact changes (all inside 3D-only code paths)
New pure module **`mp/src/game/souls.js`** (no imports from the game; `test/souls.mjs` checks it). `SOULS` moves here; `turn.js` re-exports it.
```js
export const SOULS = { iframes: 433, rollGap: 450,
  strike: .75, vsBoss: .4,          // hero damage scale; extra scale against bosses
  blow: 3.0, bossBlow: 1.2,         // monster melee scale
  spread: .15,                      // a blow is atk x (1 +/- spread), no more 1..atk
  armour: 40,                       // 3D heroes: dmg x (1 - DEF/(DEF+40)); 2.5D keeps 15
  cap: .45, bossCap: .30,           // most of max HP one telegraphed blow may take
  big: 4,                           // ticks: the 1 second wind-up of every big attack
  gang: 2,                          // monsters that may wind up on one hero at once
  execBoss: 2 };                    // execution multiplier on bosses (others stay 3)
export const PATTERNS = {           // [name, windup, reach, power, recover, flags]
  chase:  [['jab', 2, 1, 1, 2], ['jab', 2, 1, 1, 2], ['lunge', 'big', 2, 1.4, 4]],
  slow:   [['slam', 'big', 1, 1.8, 5, 'all']],
  flit:   [['peck', 2, 1, .7, 1]],
  sneak:  [['stab', 3, 1, 1, 3]],
  boss:   [['jab', 2, 1, 1, 1], ['jab', 2, 1, 1, 2], ['heavy', 'big', 2, 1.8, 5, 'all']],
};                                  // poison, burn, swim, root, zap use chase's first move
export const moveOf = (m) => ...    // next move from m.pi (pattern index)
export const blowDamage = (atk, move, boss, rnd) => ...
export const taken = (d, def, max, boss) => Math.min(Math.ceil(max * (boss ? SOULS.bossCap : SOULS.cap)), Math.max(1, Math.round(d * (1 - def / (def + SOULS.armour)))));
```
- **`monsters.js` think(), 3D branch** [`:229-236`]: replace the fixed wind-up with `moveOf(m)`. Start a move when the hero is within the move's reach
  (2 for lunge and heavy), unless `SOULS.gang` others are already winding up on that hero. When it lands: reach 2 moves step the monster next to the hero if a tile is free,
  then hit if within reach; `'all'` hits every 3D hero next to it. So a step back no longer saves you from a big attack: you roll through it or get more than 2 tiles away.
  The rest after a big attack (4 to 5 ticks, 1 to 1.25 s) is the opening. `slow` monsters stop skipping alternate ticks while a move is under way.
  `emit('windup', { mon, ticks, big })` so the view can pace the glow.
- **Ranged (`zap`)** [`:226`]: for 3D heroes a 2-tick aim before the shot (same `windup` event). Rolls already dodge it.
- **`combat.js` hurt()**: 3D melee uses `blowDamage` then `taken` (cap and armour curve). hitOne(): `x SOULS.strike`, `x SOULS.vsBoss` on bosses, execution `x SOULS.execBoss` on bosses.
- **`dungeon.js:199, :427, :438, :660`**: floor difficulty becomes `D.d + 60 x i / max(1, n-1)`: the top floor is always +60, whatever the number of floors. (Shared with 2.5D; it makes deep floors fairer there too.)
- **`roll.js` STAMINA**: roll 12 -> 16, regen 40 -> 34. I-frames stay (Elden Ring's count). `test/roll.mjs` does not pin these. [checked]
- **`turn.js:279`**: for a 3D hero, no passive healing while an awake monster is within 9 tiles.
- **`view3d.js` wind-up reaction** [`creatures()`, `a.k === 'wind'`]: ramp over `ticks x 250` ms instead of 480; `big` adds a larger crouch and a brighter, slower pulse. `audio/ambient.js:37`: a lower, longer sound for `big`.
- **`ui/hud.js:189, :449`**: `'☠\uFE0E'`.
- Not changed: weapon tables, monster HP and attack formulas, elites, rares, the director, loot.

### 1.5 2.5D
Nothing changes for 2.5D heroes: every number above sits behind `seat.souls`. In a mixed room the same monster is fair to both.
2.5D does get the floor-difficulty fix, hell, ridges and climbing (by bumping, §3).

### 1.6 Not settled by numbers
- Whether 4 to 5 mistakes feels right needs the owner's hands. Every knob is one constant in `souls.js`.
- The +30% spawns are covered by `gang: 2`, not by lowering damage. Rushes of 14 will still be hard. [guess]

---

## 2. Hell biome ("heelscape")

### 2.1 Generation [measured on a patched copy, 6 seeds, WS 960]
`world.js` biomeCalc, after the mountain test and before the desert test:
```js
if (d > 140 && fbm(x, y, 120, 44) + Math.min(.06, (d - 140) / 3000) > .66) return 5;
```
Mountain term divisor 1400 -> 2200 (keeps mountains near their old share on the bigger planet).
Shares: hell 12.5 to 21.8% (mean 16.4%), mountains 18 to 27%, desert 13 to 20%, jungle 12 to 23%, swamp 8 to 14%, ruins 15 to 18%.
Hell never starts closer than 140 tiles from home. It is the hardest biome by formula (`biome x 1.2` gives +6 levels; desert has +4.8).

Terrain inside hell (`genIdx`, measured: lava 1.3 to 2.2% of the planet, burnt rock 2.2 to 3.4%):
```js
const rv = Math.abs(fbm(x, y, 40, 95) - .5);
if (rv < .016 || fbm(x, y, 11, 96) > .7) return fbm(x, y, 5, 97) > .66 ? K.crust : K.lava;   // rivers and lakes, with cooled crossings
if (fbm(x, y, 9, 8) > .6) return K.basalt;
if (h2(x, y, 4) < .025) return K.btree;
return fbm(x, y, 6, 3) > .6 ? K.crust : K.ash;
```

### 2.2 New terrain keys (`data/terrain.js`)
| Key | Kind | Colour | Notes |
|---|---|---|---|
| `ash` | ground | `#3a3234` | base ground, `BIOME_GROUND[5]` |
| `crust` | ground | `#2a2226` | cooled lava: the safe crossings |
| `lava` | liquid | `#ff5a1a` | `glow: 2, hot: 1`; not `deep` (deep would spawn sharks, `monsters.js:128`) |
| `basalt` | solid | `#221c20` | burnt rock, `h: 5, tall: 1, climb: 1` |
| `btree` | prop | `#1c1618` | burnt tree, blocks, `ground: 'ash'` |
| `ddoor5` | prop | `#ff5a1a` | dungeon entrance, `dd: 1`, added to `DOOR_KEYS` and `SPECIAL_STEP` |
| `hwall` / `hfloor` | solid / ground | `#3a2a2c` / `#4a3a38` | hell dungeon interiors |
| `crag` | solid | `#6a5f58` | ridge rock (§3), `h: 7, tall: 1, climb: 1` |
Also `climb: 1` on `rock` and `srock`.

### 2.3 Every place a biome reaches [checked]
| Place | Change |
|---|---|
| `core/config.js:16-18` | `WS`, `BIOMES` + 'Hellscape', `BIOME_KEYS` + 'hell', `BESTIARY_TOTAL` 130 -> 155, new `SAVE_KEY` |
| `world/world.js` | biomeCalc, genIdx, `biome()` clamp `<= 4` -> `<= 5` (`:114`), **zone cache key `(cy*64+cx)*5 + b` -> `*8`** (`:393`, collides otherwise), danger divisor 90 -> `WS * .117` |
| `data/terrain.js` | keys above, `BIOME_GROUND`, `DOOR_KEYS`, `SPECIAL_STEP` |
| `data/flavor.js:37-50` | `ZONE_ADJ.hell`, `ZONE_NOUN.hell`, 10 each |
| `data/bestiary.js` | `KEYS` + 'hell', `BEAST[5]` (20 records), `CREST` (5), optional `line`, `hp`, `atk` on a record |
| `game/monsters.js` mkMon | rosters shorter than 25 (below); `hp *= rec.hp || 1`, same for `atk` |
| `data/dungeons.js:278` | `DUNGEONS_BY_BIOME` for 0..5; 5 hell types |
| `world/dungeon.js:46` | `ROUGH[5] = 'hfloor'` |
| `render3d/world3d.js` | `ENTRANCES.ddoor5`, `DOORWAY.ddoor5`, lava material, `GRASSY` none for ash |
| `render3d/land.js` | texel(): add `ash` to the sand branch, `crust` and `basalt`/`crag`/`hwall` to the cracked-stone branches; `MOSS` none |
| `render3d/view3d.js:262` | `MOTES[5]` embers; `:277` fireflies only `b < 3` (already right); light tint in hell |
| `render3d/life3d.js:54, :141` | fall back safely today; add a `HOME[5]` list of one or two (lizard, scarab) and a `BIRD[5]` colour |
| `render/ambience.js:97-104, :204-214` | `WILD.day[5]`, `WILD.night[5]`, `FLOCK[5]`; **`WEATHER[5]` is the dungeon row**: insert hell at 5, move dungeons to 6, fix both `WEATHER[5]` uses |
| `audio/ambient.js:46-47` | **`[...][b]` gives `undefined` for b = 5, which sets a NaN gain**: add sixth values; add a low rumble and crackle bed |
| `art/tiles.js`, `art/props.js` | 2.5D falls back to a flat block and a post [checked `tiles.js:664`, `props.js:580`]. Add simple builders for `lava` (4 frames), `ash`, `basalt`, `crag`, `btree` |
| `ui/panels.js:160` | bestiary already loops `BEAST` |
| Quests, NPCs | biome is optional there; no change needed. No new quest-givers (not asked) |

**mkMon with a 20-strong roster:** `const L = BEAST[b], rec = L[boss ? L.length - 1 : Math.min(L.length - 2, Math.floor(t * (L.length - 1) / 24))]`. `m.t` stays the rolled tier, so levels do not change. Same lookup for rares.

### 2.4 Lava
- **Damage** (`turn.js` heroPhase, beside the campfire rule `:302`): standing on `hot` terrain burns every 2 ticks for `max(6, 12% of max HP)`, armour ignored, kind `'burn'`.
  Two obsidian pieces make you immune (existing rule, `combat.js` hurt). A 3-tile river costs about 24% walking and about 12% if you roll across. Crust is safe. Monsters are not burned.
- **Glow:** its own unlit material in `world3d.js` meshFor (`key === 'lava'`): two scrolling noise layers, dark crust plates over orange-white, colour above 1 so the existing bloom lights it. Not on the water layer (no refraction pass).
- **Light:** ground and rock next to lava get an orange instance tint at build time (free). Up to 2 of the 4 pooled point lights sit on the nearest lava (§6, package S).
- **Heat haze:** one uniform in the final pass of `post.js`: `v.x += haze * .0016 * sin(v.y * 90. + t * 3.)`, `haze` = lava tiles within 5 (counted in `audio/ambient.js:45` already, reuse the loop).
- **Embers:** the existing drifting motes, `MOTES[5] = [0xff7a2a, .2, .5, 5]` (rising).
- **Burnt rock:** `basalt` columns, climbable; `btree` uses the dead-tree meshes with a dark instance colour (`world3d.js` tree(): `dead = key !== 'tree'`).

### 2.5 The 20 lava dwellers (`BEAST[5]`, ids `hell-00` .. `hell-19`)
Original satire of a type: retired desert-suburb boomers. No real person. `line` shows in the inspect card and the bestiary.
| # | Name | ai | arch | acc | hp / atk | Line |
|---|---|---|---|---|---|---|
| 0 | Snowbird Who Stayed for the Summer | flit | bird | hat | .8 / .9 | "It was a dry heat until it wasn't." |
| 1 | Golf Cart With a Flag and Opinions | flit | object | hat | .9 / 1 | "Street legal in one county. Not this one." |
| 2 | HOA Compliance Imp | zap | imp | clipboard | .8 / 1 | "Approved lava colours are in Appendix C. Yours is not in Appendix C." |
| 3 | Pool Guy Who Only Does Magma Now | burn | biped | staff, bottle | 1 / 1 | "The pH is fine. People complain about the temperature." |
| 4 | Retiree Reading the Thermostat Aloud | chase | biped | glasses | 1 / 1 | "One-sixteen. Yesterday was one-fifteen. He will tell you about yesterday." |
| 5 | Cinder Block Wall, Self-Appointed | slow | object | | 1.4 / 1.1 | "It went up without a permit and has outlasted three boards." |
| 6 | Scorpion in a Sun Visor | poison | bug | hat | 1 / 1 | "Dinner is at four. It has always been at four." |
| 7 | Reverse Mortgage Salamander | sneak | reptile | briefcase, tie | .9 / 1.2 | "You keep the house. It keeps everything the house was." |
| 8 | Timeshare Closer, Hour Six | root | biped | clipboard, tie | 1.2 / 1.1 | "The presentation was ninety minutes. That was some time ago." |
| 9 | Lava Lifeguard, Whistle Only | zap | biped | mic | 1 / 1 | "No running. No diving. No surviving." |
| 10 | Pickleball Elemental | flit | elemental | | .9 / 1.1 | "It explains the kitchen rule while it kills you." |
| 11 | Neighbourhood Watch Gargoyle | zap | brute | glasses, phone | 1.2 / 1 | "It has written down your plate. You do not have a plate." |
| 12 | Man Whose Truck Has Hauled Nothing | chase | brute | hat | 1.3 / 1.1 | "Lifted nine inches, for the groceries." |
| 13 | Obsidian Lawn Flamingo, Load-Bearing | root | bird | | 1.3 / 1.2 | "Decorative, per the bylaws. Hostile, per the flamingo." |
| 14 | Grandfathered-In Fire Elemental | burn | elemental | fire | 1.1 / 1.1 | "Its paperwork predates the rules, the county and the crust." |
| 15 | Xeriscape Consultant, All Gravel | chase | biped | clipboard | 1 / 1.1 | "Gravel tolerates drought. So, eventually, will you." |
| 16 | Dune Buggy Uncle Who Knows a Shortcut | flit | brute | glasses | 1.1 / 1.2 | "The shortcut is through you." |
| 17 | Asphalt Wyrm of the Cul-de-Sac | sneak | serpent | | 1.2 / 1.2 | "The limit is fifteen. It enforces the limit." |
| 18 | Past Chair, Architectural Review Committee | slow | knight | clipboard, shield | 1.5 / 1.2 | "Your request to continue living was received and denied." |
| 19 | Dale, President-for-Life of Ember Ridge Estates (A 55+ Active Lava Community) | boss | brute | crown, clipboard | 1 / 1 | "Motion to end you. Seconded by himself. Carried." |
Art needs nothing: `art/creatures.js` draws from `arch` and `acc`. [checked `:1106-1114`]

### 2.6 Hell dungeon types (5, `hwall` / `hfloor`)
| id | Name | layout | twist | Boss |
|---|---|---|---|---|
| `ember-clubhouse` | Ember Ridge Clubhouse (Members Only) | hall | null | The Membership Chair, Who Remembers You |
| `model-home` | The Model Home | maze | trapped | The Stager, Who Lives in None of the Rooms |
| `presentation-centre` | The Timeshare Presentation Centre | down | toll | The Closer, Hour Nine |
| `storage-units` | Storage Units, Climate Uncontrolled | down | hoard | The Late Fee |
| `eighteenth-hole` | The Eighteenth Hole | caves | collapse | The Starter, Who Has You Down for Never |
Entry lines get the owner's requested tone: place, history, dread, in our own words. Example: "Somebody laid these stones to keep something in. The fairway was added later."

---

## 3. Climbing and ridges

### 3.1 Rules
- **What can be climbed:** terrain with `climb: 1`: `crag`, `basalt`, `rock`, `srock`. Never walls, trees or pyramids. **Never inside a dungeon:** `climbable(x, y)` returns false when `G.dg` (owner).
- **Tile rules do not change for anyone else:** `blocks()` stays true on these tiles. Monsters, pathfinding, auto-walk, tap-to-walk, line of sight and `escapes()` all still see a wall.
- **Climbing (3D):** push into the rock for 350 ms and the hero takes hold. No new button. While holding: one tile every 600 ms in the stick's direction; **Hit is off; Roll lets go**.
- **Stamina (3D, on the device, as all stamina is):** 7 a second while holding plus 6 a tile, no regen on the rock. At 0 you fall. A 7-tile ridge costs about 70 of 100.
- **Three hits knock you off:** any physical hit while climbing counts. The third drops you.
- **Fall:** you land on the tile where the climb began. Damage ignores armour: 10% / 20% / 32% of max HP by depth into the rock (1 / 2 / 3+ tiles from walkable ground). Letting go costs one level less (free at depth 1).
- **Seeing:** on the rock you see over other climbable tiles (`los` with an `over` flag in calcVis).
- **2.5D:** bumping a climbable tile three ticks in a row moves you onto it (one line in `turn.step`). Same three-hit and fall rules, no stamina. So no hero is ever sealed in by rock.

### 3.2 Ridges between biomes (`world.js` `ridgeAt`, generated before the biome's own terrain)
- Biome groups: lowlands (jungle, swamp, ruins), mountains, desert, hell. A tile is `crag` if a tile within 3 in the four directions belongs to another group. Bands are about 6 wide.
- Height rises to the middle: `heightAt` for crag = `7 + 4 x depth` (3D: about 2.6, 3.6, 4.6 units; castle walls are 1.9). Taller and wider.
- **Passes:** no ridge where `abs(fbm(x, y, 34, 71) - .5) < .03`. Also none within 40 tiles of home, on any jungle trail (`trail()`), within 5 tiles of a dungeon door (pyramid: its radius + 3), or in water.
- The swamp is a thin band between jungle and ruins, so those three share a group and get no ridges between them.

### 3.3 Nobody trapped [measured]
| Check | Today (768) | New (960, ridges, hell) |
|---|---|---|
| Walkable land reachable from home on foot | 99.8% | 99.0 to 99.5% |
| ... with swimming | 99.9% | 99.4 to 99.65% |
| ... with climbing | n/a | 99.97 to 99.99% |
| Dungeon doors reachable | 185 of 186 | on foot or swimming 285 to 300 of about 295; **with climbing all of them** |
| 1,500 worlds: can walk 90 tiles from home without climbing | n/a | 1,500 of 1,500 |
- Spawns, respawns, teleports and joins already require `escapes()`, which still treats rock as a wall, so nobody is placed in a pocket.
- A fall returns you to where you started the climb, which you walked to.
- The remaining 0.02% is pockets behind trees and walls, as today.
- New test `test/climb.mjs` pins all of this (§6).

### 3.4 Crest enemies (`CREST` in `bestiary.js`, ids `crest-0..4`, spawned by `spawnAround` on climbable tiles: 1 in 3 chunks that contain any)
| Name | ai | arch | Where it goes | Line |
|---|---|---|---|---|
| Condor Circling Your Life Insurance | flit | bird | anywhere (`fly`) | "It is not waiting for you to fall. It is waiting for the paperwork." |
| Rock Pigeon With a Rock | zap | bird | anywhere (`fly`) | "One rock. It has had years to choose it." |
| Mountain Goat on Someone Else's Ledge | chase | beast | rock only (`crest`) | "It was here first, and second, and it will be here after." |
| Ledge Hermit Who Was Here First | zap | biped | rock only (`crest`) | "He came up to be alone. You are making that difficult." |
| Free Solo Skeleton, Unroped and Unbothered | chase | skeleton | rock only (`crest`) | "It fell once. It found the experience clarifying." |
`world.mfree`: `m.crest` needs a climbable tile (as sharks need deep water); `m.fly` may use either. `zap` from the rock ignores line of sight within 4.
They must not be given `b: -1`: that draws a shark (`creatures.js:1150`). [checked]

### 3.5 How it fits
- **Sim** (`game/climb.js`, new): `seat.cl = { hits, bx, by, depth }`. Verbs `climb(x, y, a)` and `letgo()` in `verbs.js` (`drop` is taken). The host limits climbing to one tile per 550 ms.
  The module listens to `hurt` on the bus to count hits, so `combat.js` is not edited. `turn.strike` and `turn.roll` return false while `seat.cl` is set (one line each).
- **Multiplayer:** all on the host. `seat.pose.c` (depth, 0 = not climbing) rides the pose that is already sent (`net.js:409`).
- **Camera:** unchanged code. The hero's height already follows the tile top (`view3d.js` heroes(), `standY`), and the camera already pulls in behind cover (`coverAt`). Add a 15 degree downward pitch bias while climbing so the wall does not fill the screen.
- **Touch:** nothing to find. Push the stick at the rock to climb; Roll to let go; Hit is dimmed (`padsDim`-style class on that one button). A "Climbing 2/3" chip shows hits taken.
- **Hero pose** (`hero3d.js`): arms up, body against the rock, alternate reach per tile.
- **Mining:** a pickaxe still breaks `rock` (existing). `crag` and `basalt` cannot be mined [decision: keeps ridges intact].

---

## 4. Planet growth

- **Size: `WS` 768 -> 960.** `WS` must divide by 32 (chunks), 48 (dungeon sites), 64 (zones) and 16 (spawn chunks) [checked `world.js:53, :121`, `config.js:20`, `monsters.js:25`], so sizes come in steps of 192.
  One more biome is 6/5 of the area, which is 841 across: not allowed. 960 is the next size: 1.56 times the area. The five old biomes keep about their old ground (+31%) and hell takes about a sixth.
  Later biomes: 1152 holds 8 or 9, 1344 holds 12.
- **What follows the size by itself:** wrapping (`util.js:13-17`), noise tiling (`world.js:38`), chunk and site grids, curvature (`mats.js:6`), the far-side line (`turn.js:267`), teleports, the minimap, quests. [checked]
- **What needs a hand:** `render/ambience.js:255` has a literal 768; the danger divisor; the mountain divisor; `seen`/`vis` arrays grow from 0.59 MB to 0.92 MB each, per hero.
- **Further out is harder:** the far side is now 679 tiles away, not 543, so monsters there are about 4 levels higher. Hell lives out there. [decision: keep]
- **Every existing planet changes shape,** because the noise tiles over `WS`. An old save's map, camp, chopped trees and dungeons no longer fit.

**Saves** (`game/save.js`, `core/config.js`):
1. `mp/` gets its own slot: `SAVE_KEY = 'circumference.mp.save.v2'`. The root game keeps the old one, untouched.
2. Snapshots carry `ws: WS`.
3. On load: if the new slot is empty and the old slot holds a save, or a snapshot's `ws` differs, **migrate**: keep the hero (level, HP, gear, bag, spells, gold, potions, bestiary, finished quests),
   drop the map, monsters, items, camp, changed terrain, dungeons and active quests, put the hero at home, and say so in the log:
   "The planet has grown. You wake up at home with your belongings and no idea where anything is." The old slot is read, never written.
4. Rooms: stored room memory goes through the same migration (Formers of the old planet are lost, with their loot). Say so in the change log.
5. A guest on a cached old build would get a 960 world: `net.js` (`:424`) refuses a snapshot whose `ws` differs and says "This room runs a newer version. Reload the page."

---

## 5. Scythe

- `docs/blender/weapons.py:106-107`: today a war scythe, deliberately straight. Replace `W['Scythe']`.
- Shape: a long snath with a slight S-bend (`arc`), a short side grip, and the blade as a `plate` set **at 90 degrees to the shaft at the top**, sweeping along +x
  (the same forward direction as the halberd's axe plate, `:105`, so the edge leads in the sideways swings of its moveset).
- Evil: blackened iron with a pale honed edge, a notched and barbed spine, a hooked tip, a ring of vertebrae (`ball`, `disc` in BONE) under the blade, a rag strip, a small skull at the heel. Vertex colours only; the bin has no glow channel. [checked: helpers in `kit.py`]
- Build: `/tmp/claude-0/s/208333127387/scratchpad/bv/bin/python docs/blender/weapons.py` rewrites `mp/assets/weapons.bin` and `docs/blender/weapons.blend`.
- Checks: `node test/moves.mjs` (needs a model for every class); a rendered picture from the script for the owner; the other 24 weapons byte-identical in the bin (compare part sizes before and after).

---

## 6. Dungeons (owner's answers)

| Requirement | Change | Where |
|---|---|---|
| Fewer, bigger rooms; tight low corridors stay | `carveRooms`: fewer rooms, minimum room 7x7, one great room per floor of at least 11x9; corridors stay 1 wide | `dungeon.js:156` |
| Boss arena, door does not seal | top floor: the last room becomes an arena of at least 13x13 with pillars near the corners; boss in the middle, chest behind it; nothing locks | `dungeon.js` genPyramidFloor, genTyped |
| Boss leash | the boss does not leave the arena (`f.arena` rectangle; skip moves out of it), so stepping out is a real breather | `monsters.js` think move loop |
| Torches in every type, pools of light | new terrain `sconce` (prop on a wall tile's face is not possible in the tile rules, so: a floor-standing torch `torch`, non-blocking, `glow: 4`), placed by hash against walls at least 6 apart, at every door and corridor mouth, 4 braziers in the arena | `terrain.js`, `dungeon.js`, `props3d.js` |
| Dark between | dungeon hemisphere light 1.7 -> 0.9; hero torch 4.6 -> 3.2; floor and wall tiles near a torch get a warm instance tint at build time; the 4 pooled lights sit on the nearest torches | `view3d.js:236`, `world3d.js` build(), `lights3d.js` |
| Taller rooms, real architecture | room walls 1.9 -> 3.4, corridor walls stay 1.9 (low corridors); plinth and cornice boxes on walls beside floor; an arch over every corridor mouth and door; buttress every fourth wall tile | `world3d.js` solidTop, build() |
| Own style per type | by wall key: temple (stepped cornice, moss), timber (posts and beams), castle (crenellated top), cave (no trim, rough height), tomb (battered walls, gold band), hell (black with a glowing seam) | `world3d.js` |
| Stairs, ledges, pits | visual only this round: a raised dais (+0.3) under the boss and chest with steps, sunken corridors (-0.15), the way down drawn as a pit (exists). Real ledges need height in the dungeon rules: **follow-up, say so** | `world3d.js` |
| No climbing in dungeons | `climbable()` false when `G.dg` | `world.js` |
| Traps visible and timed | the hidden-tile trap stays for the `trapped` twist; add `vent` terrain to the big rooms: a floor grate that fires every 12 ticks, glows for the 4 ticks before (1 s), burns for 1 tick (15% max HP, `'burn'`). A roll or good timing gets through | `dungeon.js` onTurn, `terrain.js`, `world3d.js` |
| Boss rules | §1: cap 30% per blow, 1 s wind-up on the heavy, three known moves | `souls.js` |
| Game over on death | no change | |
| Tone | entry and floor lines for the new hell types and the arena line rewritten with place, history and dread; existing 75 types keep their lines | `dungeons.js` |
2.5D: new tiles draw through the fallbacks; `torch` adds to `lighting.js` through its `glow` field (existing rule, `terrain.js:20`). [checked]

---

## 7. Work packages

At most 3 agents at once, each in its own worktree branched from the integrated head. "Owns" = only that package edits the file in that phase. "Hunk" = a named function in a shared file.

### Phase 1 (parallel, about 100 minutes)
**W. World: bigger planet, hell ground, ridges, saves.** The largest; start first.
- Owns: `core/config.js`, `world/world.js`, `data/terrain.js`, `data/flavor.js` (zone names), `game/save.js`, `net/net.js` (ws check), `render/ambience.js:255`, new `test/world.mjs`.
- Hunk: `dungeon.js:46` (ROUGH).
- Delivers every terrain key of §2.2 and §6 (`torch`, `vent` included, so later packages do not edit `terrain.js`), `ridgeAt`, `climbable(x, y)`, `los(..., over)`, `mfree` with `crest` and `fly`, the save migration.
- Accept: `node test/spawn.mjs` passes at 960; `test/world.mjs`: over 20 seeds hell is 10 to 24% of the planet and never within 140 of home; every dungeon door reachable with climbing;
  1,500 starts walk 90 tiles without climbing; a v1 snapshot without `ws` loads with the hero's level and gear and an empty map; no two zones share a cache key.

**B. Balance.**
- Owns: new `game/souls.js`, `game/moves.js`, `render3d/roll.js`, `game/combat.js`, `ui/hud.js` (skull glyph), new `test/souls.mjs`.
- Hunks: `monsters.js` think(); `turn.js` SOULS line and the regen lines in heroPhase; `dungeon.js` the four floor-difficulty lines; `view3d.js` the `wind` branch in creatures(); `audio/ambient.js:37`.
- Accept: `test/souls.mjs`: for levels 1 to 20, DEF 0 to 60, every boss tier and distance to 700, no boss blow takes more than 30% of max HP (so never fewer than 4 hits);
  mobs at the expected kit kill in 3.5 to 6 average blows and die to 2 to 4 light sword blows; every `'big'` move winds up `SOULS.big` ticks; `test/moves.mjs`, `test/roll.mjs`, `test/mobs.mjs` still pass.

**S. Scythe and the light pool.** Small; finishes early.
- Owns: `docs/blender/weapons.py`, `mp/assets/weapons.bin`, `docs/blender/weapons.blend`, new `render3d/lights3d.js`.
- Hunk: `view3d.js` init() (one call) and render() (one call).
- `lights3d.js` interface: `initLights(scene, on)`, `clearEmitters()`, `emit(x, y, z, kind)` with kinds `lava | torch | brazier`, `updateLights(cx, cy, now)`: four `PointLight`s, no shadows, always in the scene, moved to the four nearest emitters, eased, intensity 0 when spare. Off on the low setting.
- Accept: `test/moves.mjs`; picture of the scythe; `renderStats().calls` unchanged with no emitters.

**Merge order:** S, W, B. Then integrate: all tests, one headless look. About 20 minutes.

### Phase 2 (parallel, about 110 minutes)
**H. Hell content and looks.**
- Owns: `data/bestiary.js`, `data/dungeons.js`, `render3d/land.js`, `render3d/post.js`, `render3d/life3d.js`, `render/ambience.js`, `audio/ambient.js`, `art/tiles.js`, `art/props.js`, `ui/popup.js` (the `line`), new `test/hell.mjs`.
- Hunks: `monsters.js` mkMon; `turn.js` lava burn in heroPhase; `world3d.js` meshFor (lava), ENTRANCES, tree(), the liquid branch of build() (tint and `emit`); `view3d.js` MOTES and the overworld branch of updateLight.
- Also adds the `CREST` records to `bestiary.js` (data only; C uses them).
- Accept: `test/hell.mjs`: 20 hell records, one boss, unique ids and names, every `arch` and `acc` valid, every record has a `line`; `mkMon` in hell at 10 distances never throws and returns hell ids; lava burns a hero and not one in two obsidian pieces; audio gains are finite for b = 0..5.

**C. Climbing.**
- Owns: new `game/climb.js`, `game/verbs.js`, `render3d/control.js`, `render3d/hud3.js`, `render3d/hero3d.js`, new `test/climb.mjs`.
- Hunks: `turn.js` step() (one line), strike() and roll() (one line each); `monsters.js` spawnAround (crest spawns) and the zap line; `view3d.js` heroes() (pass the pose) and cam() (pitch bias).
- Accept: `test/climb.mjs`: a hero climbs onto rock and back; a strike while climbing is refused; the third hit drops the hero on the start tile with the table's damage;
  a fall never kills from full health; climbing is refused in a dungeon; a 2.5D hero gets on in three bumps; crest monsters never leave rock and ordinary ones never enter it.

**D. Dungeons.**
- Owns: `world/dungeon.js`, `render3d/props3d.js`, new `test/dungeon.mjs`.
- Hunks: `world3d.js` solidTop, stairs(), the solid and prop branches of build(); `view3d.js` the dungeon branch of updateLight; `monsters.js` the move loop (leash).
- Accept: `test/dungeon.mjs`: over 300 floors of every layout the stairs connect (as `test/check.js` does for classic); mean room count falls and mean room area rises against today's generator;
  every top floor has an arena of at least 13x13 with the boss inside and no locked tile on its edge; every floor has at least one torch per 60 floor tiles; a vent fires only after 4 glowing ticks; `test/props.mjs` passes.

**Merge order:** H, C, D. Conflicts to expect: `world3d.js` build() (H liquid branch, D solid branch), `view3d.js` updateLight (H overworld, D dungeon), `monsters.js` (three different functions).

### Phase 3: integration (about 60 minutes, plus 45 spare)
- All tests: `spawn, world, souls, moves, roll, mobs, follow, props, rush, hell, climb, dungeon`, and `node test/check.js`.
- One browser run only (headless, `?view=3d&net=local`): start, a mob fight, a climb and a fall, lava, a dungeon with torches, a boss wind-up; then `mp/` in 2.5D on the same save. Before and after pictures for the owner.
- The integrator writes GAME-PLAN §3 (decisions: balance targets, climbing rules, planet size, save migration), §4, §5 (known issues below), §8, ticks `TODO.md`, updates `docs/3D.md`, saves this plan as `docs/plans/battle-world.md`.
- Wall time: 100 + 20 + 110 + 60 + 45 = about 5 h 35 min.

### Frame-cost limits (iPad runs the medium setting; it steps down after 75 frames slower than 27 ms)
Measure with `circ` debug `renderStats()` in the headless run, same spot before and after.
| Package | Limit |
|---|---|
| All | outside hell and dungeons: draw calls +2 at most, `ms` +5% at most |
| S | 4 point lights, no shadows, never more; none on low. Expect about +5 to 8% fragment cost on lit surfaces [guess, cannot be measured without a GPU] |
| H | in hell: +8 draw calls at most (one per new terrain key, doubled by the shadow pass); lava is one unlit instanced mesh; haze is one line in an existing pass; embers reuse the 420 motes; no new render target |
| C | no new meshes; pose only |
| D | trim boxes: at most 2 per wall tile beside floor, in the existing instanced wall meshes (0 new draw calls); torches one instanced mesh; `ms` in a dungeon +15% at most; triangles +15,000 at most |
If a limit is missed: drop trim on medium first, then the pooled lights (the baked tints stay).

---

## 8. Risks and things to tell the owner
1. **Old saves lose their map** (hero kept). Room memory loses old Formers. Unavoidable with a bigger planet.
2. **Balance is computed, not played.** Constants are in one file. The cap guarantees the boss rule; the rest is a first setting.
3. **Point lights on the iPad are unmeasured.** Fallback is the baked tint alone.
4. **Dungeon ledges and pits are visual only this round.** Real height needs dungeon rules for it.
5. **Ridges change travel:** about 0.5% of land is now reachable only by climbing or swimming. Passes exist, but some routes get longer.
6. **Lava does not hurt monsters,** so they will stand in it and wait. Intended ("lava dwellers"), but it may read as unfair.
7. **Existing bug, not fixed here:** about 1 dungeon door in 185 sits in a sealed pocket today. [measured] Climbing happens to fix it.
8. **Three packages touch `view3d.js`, `world3d.js` and `monsters.js` in phase 2.** Hunks are disjoint by function; the integrator should still expect hand merges.
9. **Guests on a cached old build** are refused with a reload message rather than given a broken world.
10. Not planned, because not asked: new quest-givers or quests for hell, hell rares, a parry, sealing boss doors, checkpoints.
