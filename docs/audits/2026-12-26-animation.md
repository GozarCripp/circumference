# Animation audit of the 3D view, 2026-12-26

**Summary**
1. Every hero action, creature, world object and effect in `mp/?view=3d` was listed from the code; the doubtful ones were run and measured frame by frame.
2. The base is good: poses blend into each other, and rolls, climbing, water, lava, wind and blood all move well.
3. The biggest weakness in fights is legs and contact: the hero moonwalks when circling an enemy, and leaping monsters hurt you before they arrive.
4. The biggest gap elsewhere is actions with no movement at all: resting, making camp, picking up, opening the chest, throwing, playing dead. Arrows and enemy shots are never drawn.
5. Many things change in a single frame: doors, spikes, felled trees, floor changes, panels, and the sun, which ticks four times a second.

**How to read it.** *Seen* = watched in a picture or measured frame by frame in the running game. *Read* = found in the code only.
Size: **S** = about one short session, **M** = a few, **L** = a project of its own. Each group starts with what players meet most often.
Files are in `mp/src/render3d/` unless a folder is given. Line numbers are as of this commit.
Left out because they are being rebuilt now: vent fire, torch, brazier and campfire flames, and the lock-on / auto-target camera.

## Missing animation
1. Standing idle is almost a statue: joints move about 1 degree. `hero3d.js:192-196`. Good: visible breathing, shifting weight, small looks around. **S**. Seen
2. The hero has no proper reaction to being hit: a quarter-second nod of about 15 degrees, the same from every side, however big the blow. `hero3d.js:238`. Good: flinch away from the attacker, and a stumble or knockdown for big blows. **M**. Seen
3. Bows and crossbows shoot nothing: no arrow, no string pulled, no reload. `hero3d.js:225`, `view3d.js:75-84`. Good: a drawn string and an arrow or bolt that flies and sticks. **M**. Seen (bow pose), read (arrow)
4. The staff and fire cresset use the bow pose and send nothing out on an ordinary attack. `game/moves.js:25`, `hero3d.js:225`. Good: a thrust or sweep of their own and a visible bolt. **M**. Read
5. Monsters that attack from afar just lurch on the spot; nothing crosses the gap. `view3d.js:86`, `game/monsters.js:312-317`. Good: a shot you can see and roll through. **M**. Read
6. Picking things up has no hero movement, and the item vanishes in one frame under a few sparkles. `render/fx.js:222`, `game/loot.js:201`. Good: a quick reach, with the item flying to the hand. **S**. Seen
7. Drinking has no bottle: an empty fist goes up beside the head. `hero3d.js:214`. Good: a bottle in the potion's colour, at the mouth. **S**. Seen
8. Resting has no pose: the hero stands, then flexes after 5 seconds. `game/turn.js:374-376`, `hero3d.js:204`. Good: sit by the fire, get up again when done. **M**. Seen
9. Making camp has no action: a finished campfire appears. `game/turn.js:488-505`, `world3d.js:235`. Good: kneel, stack, strike a spark. **M**. Seen (hero), read (fire)
10. Talking has no movement on either side: people never turn, nod or gesture, and are one flat picture that always faces the camera. `view3d.js:254-259`. Good: they turn to you, with small talk and greeting moves. **M**. Read
11. Stunned, spellbound and rooted monsters look normal once the first second of sparkles is over, though the effect goes on. `render/fx.js:351-364`. Good: a sway, vines or stars that last as long as the effect. **M**. Read
12. The treasure chest never opens: gold bursts out above the hero, but the lid stays shut, even when looted. `props3d.js:101`, `render/fx.js:367`. Good: the hero kneels, the lid swings up, and it stays open. **M**. Seen (hero), read (chest)
13. Throwing a poison bottle has no arm movement. `control.js:62`. Good: an overarm throw timed with the bottle leaving. **S**. Seen
14. "Playing dead" leaves the hero on their feet: the arms go up as for any spell, then down. `control.js:61`. Good: drop to the ground, lie still, get up when it ends. **S**. Seen
15. A monster noticing you has no moment of its own: it only turns and comes. `view3d.js:233-242`, `game/monsters.js:228`. Good: a start, hop or roar when it wakes. **S**. Read
16. Bosses make no entrance: a health bar appears. `view3d.js:439-440`. Good: rise, roar, bar sliding in. **M**. Read
17. The dungeon's way out opens in one frame, and is then a still slab of light. `dungeon3d.js:156-160`, `world/dungeon.js:655`. Good: light spilling through a growing crack, then a slow shimmer. **M**. Read
18. There is no real weather: no rain, storms or snowfall that comes and goes, only drifting specks that never change. `view3d.js:179-197`. Good: spells of rain, snow, sand and ash that build up and clear. **L**. Read
19. Fishing does not exist as an action, so there is nothing to animate. `game/turn.js:427-435`. Only needed if you want fishing. **L**. Read

## Snaps or pops
20. The sun, moon and shadows jump 4 times a second (half a degree each) instead of gliding. `sky3d.js:114-120`, `view3d.js:158-164`. Good: smooth time between ticks. **S**. Seen
21. Gear, Journal, Menu, talk and Beasts panels appear and vanish in one frame. `ui/dom.js:47-51`. Good: a short fade and slide, as the small pop-up already has. **S**. Read
22. Monster health bars drop at once. `view3d.js:418`, `446-448`. Good: the bar slides, with a pale trail showing what was just lost. **S**. Read
23. When a monster strikes, it jumps out of its crouch in one frame (a fifth of a tile, and 81% to 97% of its height). The same when you spoil a wind-up: 65% to 93%. `view3d.js:273-287`. Good: uncoil from where it is. **S**. Seen
24. New dungeon floor and walls appear whole, often 1 to 5 tiles away, up to 29 tiles in one step. `world3d.js:213`. Good: fade up out of the dark. **M**. Seen
25. Dungeon entrances, stairs, the way out and "Gate" cut to the next place in a single frame. `view3d.js:73`, `control.js:53`. Good: a short fade, with the hero walking in and out. **S**. Seen
26. Death covers itself: the "You died" panel lands on top in the first instant, hiding the hero's fall and the slow purple fade. `ui/panels.js:416-438`. Good: watch the fall for 2 seconds, then the words, then the button. **S**. Seen
27. Trees and bushes change shape or appear at a fixed distance as you walk, and grass renews its far edge every 4 tiles. `world3d.js:232`, `281`, `294-297`. Good: grow or fade in at the edge. **M**. Read
28. Grazing animals flick their heads up and down in one frame (about 0.2 tile); falling asleep folds the legs in one frame. `life3d.js:127-130`. Good: lower and lift the head over half a second. **S**. Seen (head), read (sleep)
29. A chopped tree becomes a stump at once, with falling leaves; rocks, cactus and walls do the same. `world3d.js:280`, `render/fx.js:238`. Good: creak, tip over, land with a thud; rocks crack apart. **M**. Seen (tree)
30. Doors swing from shut to open in one frame when you take the key. `props3d.js:107-108`, `world/dungeon.js:498-507`. Good: the lock drops and the door swings. **M**. Read
31. Floor spikes are fully up in one frame, and stay up for good. `props3d.js:110-111`, `world/dungeon.js:489-496`. Good: the plate clicks, the spikes shoot up, quiver and sink. **S**. Read
32. All the birds vanish in one frame at dusk, and butterflies turn into bats at the same moment. `life3d.js:140`, `156-165`. Good: birds fly off, butterflies settle, bats come out. **S**. Seen (birds), read (bats)
33. Monsters out of sight disappear at once, though they do fade in. `view3d.js:262`. Good: fade out too. **S**. Read
34. Bog mist, the haze distance and the colour of drifting specks switch in one frame at some borders. `view3d.js:168-169`, `195-196`. Good: ease over a second or two, as the hell sky already does. **S**. Read
35. Climbing puts the weapon on the hero's back in one frame (it jumps 0.9 tile), and back in the hand the same way. `hero3d.js:234-235`. Good: reach over the shoulder and stow it. **S**. Seen
36. New gear is simply on. `hero3d.js:150-173`. Good: a small glint or tug when the panel closes. **S**. Read
37. Animals grow out of nothing in open view 11 to 19 tiles away, and prey vanishes the moment a hunter catches it. `life3d.js:51-60`, `98`, `128`. Good: walk in from cover; a pounce, then a carcass. **M**. Read

## Choppy movement
38. Moonwalking: facing an enemy, the hero runs forwards on the spot while sliding sideways or backwards. This is every fight. `hero3d.js:190-195`, `view3d.js:318`. Good: side steps and back steps. **M**. Seen
39. Leaping monsters hurt you before they arrive: a boss's blow landed while it was still drawn 3 tiles away, and it slid in over the next half second. `view3d.js:222-230`, `game/monsters.js:321-324`. Good: it leaps during the wind-up and lands as the blow does. **M**. Seen
40. Sprinting is the walk played twice as fast: same lean, and legs that swing less (49 degrees against 68) because they cannot keep up. `hero3d.js:190-195`. Good: a relaxed walk, and a sprint with long strides and a forward lean. **M**. Seen
41. Every weapon strike is at top speed in its first frame (45 to 87 degrees at once), with the whole body starting together. Fast weapons look like two still poses. `hero3d.js:217-227`, `239-243`. Good: hips, then shoulder, then hand, speeding up into the hit and following through. **L**. Seen
42. Chopping and mining: the wood is hit 4 times a second but the hero swings only twice, so half the chips fly with no blow. `control.js:63`, `game/turn.js:462`. Good: one full swing for each hit, chips at contact. **S**. Seen
43. Monsters slide between tiles at one flat speed, starting and stopping dead, all with the same little bounce. `view3d.js:222-230`, `265`. Good: speed up and slow down, with a gait by kind (stalk, lumber, slither, scuttle). **M**. Seen
44. People who stroll do it one tile at a time, and jump up or down at each step in the ground. `view3d.js:256-257`. Good: smooth height and a real walk. **S**. Read
45. Butterflies and bats jump in height at tile edges and to a new place when you leave them behind. `life3d.js:161-165`. Good: smooth height, and drift out of sight first. **S**. Read

## Unfinished (works but basic)
46. Turning on the spot spins the whole body with still feet. `control.js:387`. Good: small steps, with the head turning first. **S**. Read
47. Starting and stopping are only blends; no push-off, skid, dust or footprints. `control.js:382-385`. Good: a lean into the start, a braking step after a sprint, puffs of dust. **S**. Seen
48. All 25 weapon types share 8 swing shapes, so a hammer and a longsword differ mostly in timing. `hero3d.js:220-227`. Good: a signature move per weapon family. **L**. Read
49. The whip is a stiff stick. `hero3d.js:168`. Good: a lash that curls and cracks. **M**. Read
50. All spells share one quick arms-up, even healing and speed. `control.js:61`, `hero3d.js:215`. Good: a different gesture to hurl, heal, bind and flee. **M**. Seen
51. Spells, potions, sparks and level-up are flat squares drawn over the picture: they do not shrink with distance, show through walls and cast no light. `render/fx.js:528-545`. Good: real particles in the world, as the blood already is. **L**. Read
52. Nearly every monster dies in one of three ways, bosses included, in half a second to a second. `view3d.js:293-305`. Good: a long, special fall for bosses. **M**. Read
53. Staggered monsters rock like a toy, then straighten up in one frame. `view3d.js:280-282`. Good: reel, drop to a knee, struggle up. **S**. Seen
54. Flying and swimming monsters move like walkers: birds bounce along, and sharks have no swim or wake. `view3d.js:263-267`. Good: flapping and gliding; a fin that cuts the water. **M**. Read
55. Wading is walking on water: the feet stay on the surface. `world3d.js:166`. Good: sink to the shin, slow, high steps, ripples and splashes. **M**. Seen
56. Swimming has one pose: keeping still in the water means lying flat with arms out, and attacking makes the hero stand up in deep water. `hero3d.js:232`. Good: tread water when still, a real stroke, a swimming attack. **M**. Seen
57. Co-op: a friend's backstep shows as a full roll, and their drinking, casting, chopping, charging and being hit do not show at all. `view3d.js:329-333`. Good: friends move as you do. **M**. Read
58. Dropped items appear at full size and only bob. `view3d.js:247-253`. Good: pop out of the monster, bounce and settle. **S**. Read
59. The beams over dungeon entrances are still boxes of light. `world3d.js:157-161`. Good: a slow shimmer with rising motes. **S**. Read
60. The hero's fall in death is one quick flop onto the back, always the same. `hero3d.js:206`. Good: knees first, then down, by direction of the blow. **M**. Read
61. The aiming dot appears and jumps between enemies, and prompts like "Keep pushing to climb" pop in. `view3d.js:394-395`, `hud3.js:105-107`. Good: quick fade, and the dot sliding over. **S**. Read

## Checked and fine
- **Hero:** walk (steady), roll (smooth full turn, tied to the safe time), backstep, holding and releasing a charged blow, blade trail, grabbing hold, climbing up, over, across and down, losing grip, falling and landing, pose after 5 idle seconds, cape and swinging armour pieces.
- **Weapons:** all 25 combos and charged moves were played through. None is missing and none jumps from pose to pose at the end; the shared weaknesses are 41 and 48.
- **Monsters:** idle breathing, turning to face you, fade-in, the red wind-up glow and flash, knock-back when hit, cut-in-two and crushed deaths.
- **Wildlife:** running, hopping, herds bolting, hunters stalking, flocks in flight, leaping fish, dead animals toppling and shrinking away.
- **World:** trees, bushes and reeds in the wind, grass bending underfoot, water, foam and reflections, flowing lava, heat shimmer, clouds, day and night colours, fireflies, embers. Rocks and stairs are still, as they should be.
- **Effects:** blood and stains, bloody blades, hit freeze, camera kick and shake, damage numbers, hurt and low-health red edges, level-up ring and words, "Great enemy felled", the off-screen attack warning, healing sparkles, teleport, the big explosion.
- **Interface:** your health, magic and stamina bars, place-name banner, title fade, small pop-up, minimap growing, touch stick, loading cat.

## Could not check
- Real smoothness on the iPad: there is no graphics card here, so frame rate, stutter while the land rebuilds and touch feel need your eyes.
- A gamepad, and a real two-player room (the co-op findings are from the code).
- Each of the many monsters one by one: they share the same few motions, which were checked on two (an ordinary one and a boss).
- A whole boss fight, a whole dungeon and a whole day from start to end; the parts were checked separately.
- "Reduce motion" on the device: the code respects it for shakes and flashes, but it was not switched on.
