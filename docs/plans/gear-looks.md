# Plan: worn armour looks like its material (Fable, 2026-12-26; trimmed by the main session)

**Cause:** `genGear` sets `col` to the quality colour and `dress()` in `render3d/hero3d.js` tints the armour with it. The icons (`MAT_BODY`, `TELL` in `art/hero.js`) are right. Weapons are fine: all 25 types have their own model.

**Approach:** keep the two sculpted shells, add a look per material (shader settings) and small rigid trims parented to bones, made in code. No Blender, no change to saves, net or `.bin`.

| Material | Colour, surface | Helm | Cuirass | Gauntlets | Greaves |
|---|---|---|---|---|---|
| Leather | `#aa8866` matt, gold studs | hood buckle | cross-strap, stud row | laced cuffs | knee patch, buckle |
| Iron | `#bbbbbb` mirror metal, grime | nasal bar, rivet band | rivets, gorget | knuckle studs | knee cop with spike |
| Bone | `#eeeedd` chalky | skull jaw with teeth, two horns | rib cage, spine knobs | finger-bone splints | kneecap skulls |
| Dog | `#cc9966` furry | dog-head hood: floppy ears, snout, hanging tongue | a dog head on each shoulder, collar with tag | puppy-head mitts | paw toes, a wagging tail behind each calf |
| Bureaucrat | `#9999aa` flat grey, red accent | bowler brim, red tape band | lapels, red tie, pocket pens | cuffs, rubber stamp | pinstripe creases, clipped ID |
| Ghost | `#ccddff` 55% see-through, soft rim | dark eye holes, drifting wisp | ragged sheet hem | trailing wisps | fading tatters |
| Obsidian | `#2b1b4a` black glass, purple rim, lava cracks | jagged shard crown | shard pauldrons, glowing crack | blade fins | shard knees |
| Diamond | `#5decf5` icy, faceted, sparkle | crystal crest | big chest gem, crystal shoulders | crystal knuckles | prism knees |
| Space-Age | `#e6edf5` gloss white, blue glow | visor strip, antenna | chest light, back-pack nub | wrist screen | boot thruster rings |

Quality shows only as one small gem stud in the quality colour (Legendary glows).

**Parts** (three builders, no shared files)
- A: `data/gearlook.js` (`LOOKS[slug] = { col, tell, metal, rough, glow, alpha, facet }`, used by the icons too), shader and `dress()` in `hero3d.js`, `test/gearlook.mjs`, line-up page.
- B: `render3d/trims-hard.js`: iron, obsidian, diamond, space-age, leather. C: `render3d/trims-odd.js`: dog, bone, ghost, bureaucrat.
- Contract: each file exports `TRIMS = { slug: { head, body, arms, legs } }`; each slot is a function returning `[{ bone, geo, col, glow?, wag? }]`, geometry in that bone's own space, cached by A.

**Rules:** helm: nothing below the neck joint at the back, crests at most 0.12 tall. Cuirass: front and shoulders only (the back is for the cape and slung weapon). Gauntlets: outer forearm, at most 0.05 proud. Greaves: shin front and outer knee, tails behind the calf. At most 600 triangles a slot and 10 extra draw calls a hero.

**Cut from the draft:** Formers as full 3D figures (not asked for).
