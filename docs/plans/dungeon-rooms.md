# Plan: dungeons of rooms, open ceiling, boss portal

Nothing was changed or run; the numbers below are untested.

## 1. Layout: one carver for all five layouts
File: `mp/src/world/dungeon.js`.

**Delete** `link`, `setArena`, `carveMaze`, `carveHall`, `carveCaves`, `floorSize` (about 130 lines). **Rewrite** `carveRooms(s, top)` as `carve(t, i, n, top)` returning `{ u, a, s }`: a grid of cells, one room per cell.

Algorithm:
1. Grid is 3x3, or 2x2 when the room target N is 4 or less. The `hall` layout uses 3 columns x 2 rows.
2. Each column width and row height is `7 + R(5)` (7 to 11). On the top floor the arena takes a random corner cell, and its column and row are `ARENA` (13).
3. The wall band between neighbouring columns or rows is `2 + R(2)` thick. This is the hall length, so halls are always 2 to 3 long and straight.
4. `s = 2 + max(total width, total height)`, at most 43 (was 45).
5. Pick rooms by random growth. Start at the arena (or any cell), add one neighbour, then repeatedly add a random unkept neighbour of any kept non-arena cell until N rooms. Unkept cells stay rock. The arena gets exactly one edge.
6. Loops: join each remaining pair of kept neighbours (never the arena) with chance 1/3.
7. Dig each room to fill its cell. Each edge is a hall `2 + R(2)` wide, at least 2 tiles from the room corners.
8. `columns()` as now (rooms 11x9 or more; arena inset 3).

Per layout:

| Layout | N rooms | Flavour |
|---|---|---|
| `up` (and pyramid) | `max(4, 7 - i)` | none |
| `down` | `min(7, 4 + i)` | none |
| `maze` | 7 | all rooms 7x7, no loops |
| `caves` | `4 + min(i, 2)` | halls 3 wide; three tiles of each room corner filled back in |
| `hall` | 4 | the non-arena row merged into one great hall (dig its bands), three side rooms |

Other changes in this file:
- **`rooms()`**: a room tile is one inside an open **4x4** (was 3x3). Otherwise a 3-wide hall counts as room and every room merges into one. Old floors only change look.
- **`genTyped`**:
  - take `s` from the carver;
  - monsters: `per` = 65 for the pyramid, 150 for the rest (4 to 6 a floor);
  - `flooded`: `deep` only on room tiles;
  - `trapped`: traps only on room tiles, so a hall is never a forced hit.
- Unchanged, checked against the new shape: stairs, locks and key, vents, torches, spawn spots (`reach >= 4`, not in the arena), boss leash (the arena cell), icy, dark, cursed, toll, hoard, swarm, collapse (regenerates with the new carver).
- Dungeon walls have no `climb` flag, so there is still no climbing.

## 2. Ceiling: make it invisible (recommended)
A higher ceiling still clamps the camera and still costs one instance per floor tile. With no ceiling the camera rises freely and the scene draws up to about 1,200 fewer instances. Dungeon fog and sky are already black, so walls fade into dark.

- `mp/src/render3d/dungeon3d.js`:
  - `floor()`: delete the `lid` put, the ceiling ribs and the cave stalactites;
  - delete `lid`, `roofAt`, `GRAND`, `GRAND_AREA` (rooms 3.4 high, halls 2.05);
  - drop the `false` argument on the `over` and `door` stones so lintels dissolve in front of the hero.
- `mp/src/render3d/view3d.js` `cam()`: remove the `roofAt` clamp and its import. Keep `squeeze`, which old floors still need.
- `mp/src/render3d/mats.js`: the `LAND > 1` keep-rule in `SEE` is then dead. Delete it if nothing else passes `see = false`.

## 3. Boss portal
- **Terrain** (`mp/src/data/terrain.js`): `portal: t('portal', 'O', '#b98cff', 0, 'way out', 'prop', { ground: 'auto', glow: 4 })`, and add it to `SPECIAL_STEP` so auto-walk never crosses it.
- **Placing** (`dungeon.js`, new `wayOut(f)`, called from `onTurn` for each hero on the last floor):
  - return if `f.pt` (an unsaved flag) or if any monster has a `leash`;
  - if the map has no `portal`, put one on the first plain floor tile at distance 2 from `f.up` (then 1, then 3);
  - emit `terrain`, say one line, set `f.pt`.
- **Why per turn**: it covers any cause of death, any killer, co-op and old saves, with no new saved field. The palette save already stores any key.
- **Stepping**: `dungeonStep` gets `else if (tk === 'portal') gotoFloor(-1)`. It runs per hero, as the stairs do. The tile stays, the chest is untouched, the door never seals.
- **Small edits**: `slide` and `swarmSpawn` skip lists; `featureNote`.
- **3D** (`mp/src/render3d/world3d.js` `build()`): `if (d.key === 'portal') { beam(x, y, top, d.color, 3); continue; }`. This reuses the entrance beam: no new mesh, light or shader.
- **2.5D**: glyph and glow fallbacks draw it; no code.

## 4. Old saves
- Saved floors stay as they are. Unvisited floors generate new.
- The portal appears on old boss floors on the first turn.
- A boss saved without a `leash` counts as dead. The chest already behaves that way.

## 5. Entrance (optional, last)
`world3d.js` `entrance()`: scale the parts by 1.5, raise the beam from 9 to 14, and add two brazier models with emitters either side.

## 6. Tests
In `test/dungeon.mjs`, replace the `WAS` block. For every type, floor and round:
1. Every open tile is 4-way reachable from `f.down`.
2. Narrowest passage: every open tile lies in an open 2x2.
3. Longest corridor: each passage component (open and not `room`) fits in 3x3.
4. Each room has at least 40 tiles; 3 to 8 rooms per floor.
5. No `deep` or `trap` on a passage tile.
6. Portal:
   - none while the boss lives;
   - remove the boss and emit `turn`: exactly one, inside the leash, reachable;
   - `dungeonStep` on it leaves the dungeon, with `f.looted` and `D.cl` unset;
   - a hand-made old floor (chest, no leashed monster) gets one beside the chest.

In `test/room.mjs`: two heroes; one leaves by the portal, the other is still inside and the tile remains; then the second leaves.

Keep the existing outer wall, torch, vent, arena and leash asserts. Run `hell`, `mobs`, `fights` and `climb` too. Camera and frame cost are checked by hand on the iPad (`renderStats().calls` no higher than before).

## Order of work
1. New tests, failing.
2. `rooms()` 4x4, then the carver and deletions.
3. The `genTyped` edits.
4. Portal.
5. Ceiling and camera.
6. Entrance.

## Owner's decisions (my defaults)
- **Ceiling**: invisible, not higher.
- **Old mazes in saves**: kept. Wiping them would bring bosses and chests back.
- **Maze dungeons**: become seven small rooms. The 14 names stay.
- **Entrance**: 1.5 times bigger.

## Not checked
- The minimap and the 2.5D glyph fallback for the new tile.
- Whether `terrain` events reach joiners. I assumed they do, as for traps and keys.
