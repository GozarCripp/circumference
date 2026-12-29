# Circumference on the R36 Ultra X (plan, draft 4, 2026-12-29)

Attacked twice by Fable and Opus 5.6; their fixes are in. Drafts 1 to 3 (browser route, first reviews) are in `git log`.
Labels: **[V]** verified, **[R]** reported by others, **[A]** assumed or judgement.

## Verdict
**Go, with changes.** A native program for the console's own Linux, running the live game's rules. GBA and PSX are the art style, not the file format. Solo only.

## The unit
- EmuELEC 4.7, system `R36ULTRATK-X-ES-TF-R-20260810`, Mali-G31, 4 cores, GLSL ES 3.20, one slot with a 128 GB microSD [V, owner].
- RK3326, 1 GB RAM, 4.5 inch 1024x768 [R]. ArkOS4Clone ships `rk3326-r36ultrax-linux.dtb` [V], strong evidence for the chip.
- Stock EmuELEC 4.7 source: 64-bit, glibc 2.36, SDL2 2.28.5 straight to the screen [V]. This vendor's build may differ.

## How it is built
- **Host:** a small C program (SDL2, OpenGL ES) with QuickJS inside. Built here for 64- and 32-bit ARM; the real rules ran and drew a map in an emulator [V]. Mali, real screen, pad, sound and speed are untested.
- **Shared rules:** `mp/src/{core,data,game,world}`, 7,681 lines, need only stand-ins for storage and the timer [V].
- **Scene code stays in JS** and hands the C layer a flat list of things to draw.
- **Not shared yet:** menus 1,988 lines, 2.5D drawing 2,168, art 3,974, sound 417, 3D view 4,888. Stamina, rolls, targeting and swing timing sit in the 3D view (`mp/src/render3d/control.js:188-244`), so that file must be split before 3D.
- **Bake tool:** exports the browser-drawn sprites and sounds to files the console can load.
- **Rejected:** Node (needs a newer Linux kernel and libraries), Godot and LÖVE (rules rewritten), real GBA/PSX ROMs (rules rewritten; the explored map alone is larger than a GBA's memory).

## Look (all numbers are proposals until measured on the unit)
**2.5D, GBA style:** 256x192 drawn four times larger, 16-colour sprites, existing 32x16 tiles and 32x40 creatures, 8x8 pixel font, long names on two lines.

**3D, PSX style:** 512x384 doubled (or 256x192 times four); 64x64 textures, 16 colours, no smoothing; dither; corner snapping; light texture warp on characters and props only, with a switch; hard fog at 16 to 20 tiles; light per corner; no shadow maps.

| Triangles | Budget |
|---|---|
| Hero, no armour (41,885; now 983, done) | about 1,000 |
| Weapon (done) | 130 to 340 |
| Boss | 600 to 1,000 |
| Cutout | 2 to 4 |
| Tree / prop | 40 to 80 / 12 to 60 |
| Ground | 6,000 to 8,000 |
| Whole frame (273,000 to 384,000 today) | 25,000 at most |

**Enemies:** there are 165, each with one side-view picture.
- **Cutouts:** ordinary enemies, rares, sharks, NPCs, as cardboard standees on a stand. Fits the corporate satire. No paper-flip turns or sticker borders: too close to an existing game.
- **Low-poly:** hero, weapons, props, wildlife and the six biome bosses. The demo needs one boss.
- **Readable fights:** a mark on the ground where a blow will land, one wind-up and one hit picture per body type, a blob shadow, a darker back.

## Demo slice (five minutes, jungle)
Title, wake, two fights that teach "roll on the flash", loot that shows on the hero, a three-room torch-lit dungeon, one low-poly boss, a joke on death or victory, instant reset. About 8 enemies, 1 boss, 3 weapons, 2 armour sets, 1 NPC. Cut: other biomes, climbing, fishing, weather, most spells, journal, missions, saves.

## Order and gates
0. **Card and facts (owner).** Original card in an SD adapter switched to LOCK, cloned to a new 256 GB card with two readers. Use only the clone; keep the original. Then run `handheld/circ-info.sh` from the Ports menu. Stock 4.7 lists scripts from `roms/ports_scripts`, not `roms/ports` [V]. **Never write to internal storage or flash firmware.** Stop if the clone does not start.
1. **Test program.** Screen, pad, sound, save, shared rules; sweeps resolution, see-through layers and triangles; logs frame times and button delay. **Pass:** 30 fps at a chosen resolution with no regular frame over 100 ms. **Miss:** tune first, then consider rewriting only the slow parts.
2. **Letter view of the live rules,** the ASCII port. `classic/` has its own separate rules, so porting it proves nothing for the rest.
3. **2.5D slice** with pad menus and large text.
4. **3D slice.** Meanwhile, build the PSX look as an option in the web 3D view: the owner judges it on the iPad, and it is the fallback demo. It may also help N21.
5. **Rehearsal.** 20 minutes on battery, then three strangers. **Pass:** two of three reach first loot without help and want to keep playing.

**Stalls to fix early** (server timings in QuickJS; the console may be 6 to 12 times slower [A]): autosave about 43 ms, nearly all in `rleBits` (`mp/src/core/util.js:39`), 0.1 ms with a rewrite that matched on one map; walking into new land 17 to 112 ms, to be spread over frames. A normal tick is 1 to 2.3 ms, four times a second. Both fixes help the web game too.

## Needed to succeed
**Owner:** the cloned card and `circ-info.txt`; the decisions below; drawings for the 8 demo enemies, or an OK to use today's pictures; which boss; feel of the pad; the three strangers.
**Agents:** test program, bake tool, save and land fixes, pad menus, `control.js` split, low-triangle settings for `docs/blender` hero and weapons, one boss model.

## Decided (owner, 2026-12-29)
Yes to all: PSX look in the web view first; cutouts plus low-poly bosses; ASCII as a letter view of the live game; the demo slice above. **All of it stays off `main`.**

## Sources
EmuELEC 4.7 ports list: https://github.com/EmuELEC/EmuELEC/blob/v4.7/packages/sx05re/emuelec-emulationstation/config/es_systems.cfg ; ArkOS4Clone: https://github.com/lcdyk0517/arkos4clone ; Node needs: https://github.com/nodejs/node/blob/v22.x/BUILDING.md ; Godot runtimes: https://github.com/PortsMaster/PortMaster-New/tree/main/runtimes
