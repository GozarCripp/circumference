# Graphics glossary: the word, what it means, where it is in the game

Look up more words in the [Edinburgh Online Graphics Dictionary](https://homepages.inf.ed.ac.uk/rbf/GRDICT/grdict.htm)
or Wikipedia's [Glossary of computer graphics](https://en.wikipedia.org/wiki/Glossary_of_computer_graphics).
"In" means it is in `mp/` now.

| Term | Plain meaning | In the game |
|---|---|---|
| Occlusion | One thing hiding another | In: trees and walls hide you, then you show through faintly |
| Ambient occlusion | Corners and edges get less light, so they look darker | In: ground beside walls, trees and ledges (`lighting.js` `shadeAt`) |
| Caustics | The wobbling net of light that water makes | In: all water (`ambience.js` `drawCaustics`) |
| Emissive | A thing that gives off its own light | In: fireflies, elites, bosses, campfires, lanterns (`emissives`) |
| Bloom | Bright things bleed a soft halo | In: every light, stronger at night |
| God rays (light shafts) | Visible beams of sunlight | In: jungle and castle ruins, strongest at dawn and dusk |
| Cast shadow | The shadow something throws | In: follows the sun through the day; clouds drift over too |
| Particle effects | Many tiny moving bits: sparks, snow, dust | In: weather per biome, hit sparks, kill bursts |
| Additive blending | Overlapping lights add up and get brighter | In: slashes, sparks, bloom |
| Screen shake | The camera jolts on impact | In |
| Loot beam | A light column over good loot | In: Legendary orange, Masterwork blue, scrolls violet |
| Ambient life | Animals that are only there to make it feel alive | In: 15 kinds, by biome and time of day; ground animals flee, birds take off |
| Powerscaling | Enemies grow with you or with distance | In: distance, how well you are doing, and elites |
| Elite | A normal enemy, powered up | In: purple aura, 1.7x health, 1.25x damage, always drops real loot |
| Rush / horde | A sudden wave of enemies | In: three waves, every 5 to 10 minutes (`game/rush.js`) |
| Hatching | Shading with many thin parallel strokes: more strokes, darker tone | In: the 3D sky and its clouds |
| Hit-stop | The game freezes for a blink on a big hit | In: 3D view, 55 ms per hit, 110 on a crit |
| Parallax | Far layers move slower than near ones | Not yet |
| Normal mapping | Fake bumps that react to light | 3D view: as bump mapping, below |
| Reflections | Water mirrors what stands beside it | Part: 3D water reflects the sky's colour and the sun, not objects |
| Palette swap | Same sprite, new colours | Not yet: could tint elites and Formers |

# The 3D view's words (`mp/?view=3d`, code in `mp/src/render3d/`)

## Light and picture
| Term | Plain meaning | In the 3D view |
|---|---|---|
| Shadow map | The scene drawn from the sun's side to find what it cannot see | In: high and medium graphics |
| Fresnel | Surfaces reflect more at a glancing angle | In: far water mirrors the sky, near water is clear |
| Specular / sun glint | The hard bright spot on shiny things | In: water, puddles, steel |
| Refraction | Things look bent through water or glass | In: water bends the bed and banks beneath it |
| Absorption | Water swallows colour with depth, red first, so deep is blue | In: all water; bog water swallows everything |
| Screen-space reflections (SSR) | Mirrors built from what is already on screen | In: water mirrors trees and banks (high and medium) |
| Cel shading (toon) | Light falls in flat steps, like a cartoon or manga | Was the hero, until the Dark Souls look |
| Physically based shading (PBR) | Each surface has a roughness; light behaves as it would in life | In: hero, armour, weapons |
| Texture splatting | A small map says which ground is where, and the edges blend by height: grass creeps between stones | In: all ground (`land.js`) |
| Bump mapping | Fake dents: the light is told the flat surface is not flat | In: ground and walls |
| Wetness | Low ground holds water: darker, and it mirrors the sky | In: puddles on mud, flagstone and dirt |
| Weathering | Grime at the foot, streaks where rain runs, moss where it is damp | In: every wall |
| SSAO (screen-space ambient occlusion) | Contact shadows guessed from depth: grass, feet and corners sit in the world | Tried, removed: on a real iPad it drew ghost boxes round things |
| Anti-aliasing (FXAA) | Smooths stair-stepped edges after the picture is drawn | In: high and medium |
| Ink outline (inverted hull) | A slightly fatter black copy seen from inside draws the edge line | Tried, removed: owner prefers no black lines |
| Rim light | A bright edge around a figure | In: the hero |
| Tone mapping | Squeezing very bright light into what a screen can show | In: `post.js` |
| Color grading | A final colour mood over the whole picture | In: cool shadows, warm lights |
| Vignette | Darker corners | In |
| Height fog / mist | Fog that hugs the ground | In: dawn, swamp, night |
| Volumetric fog | Fog that light beams really shine through | Not yet |
| Depth of field | Only one distance is sharp | Not yet |
| PBR | Materials described by real roughness and metalness | Not yet: would fight the pixel look |
| Global illumination | Light bouncing off one thing onto the next | Not yet: heavy for phones |
| Shader | A tiny program the graphics card runs per point or per pixel | In: `mats.js` |
| Post-processing | Effects applied to the finished picture | In: bloom, grading, vignette |

## Shapes and plants
| Term | Plain meaning | In the 3D view |
|---|---|---|
| Voxel | A 3D pixel | In: animals |
| Bevel | A slanted face that makes an edge catch light | In: every blade |
| Fuller | The groove down a sword (not a "blood groove": it saves weight) | In: swords |
| Billboard | A flat picture that turns to face you | In: monsters, townsfolk, items |
| Crossed cards | Two flat pictures in an X, so a plant looks solid | In: grass and flowers only; everything else is a real model |
| Lobed profile (extruded cross-section) | A tube whose outline is a flower shape, giving a cactus its ribs and a pillar its flutes | In: cacti, pillars |
| Entasis | The slight swelling of a pillar's middle, so it looks strong, not pinched | In: pillars |
| LOD (level of detail) | A simpler model when far away, so more fits on screen | In: trees |
| Bladed grass (geometry grass) | Every blade is its own little shape | Not yet: ours are pixel tufts |
| Fractal tree | Each branch is a smaller copy of the tree | In: all trees (`trees3d.js`) |
| L-system | A rule-writing method that grows fractal trees and ferns | Close cousin: ours is one branching function that calls itself |
| Procedural generation | Rules make the content, not a person | In: the whole planet |
| GPU instancing | Drawing thousands of copies in one go | In: land, grass, animals |
| LOD (level of detail) | Far things use simpler shapes | In: far trees lose their twigs |
| Voxel remesh | Blender melts overlapping shapes into one skin | In: how the hero's muscles were made |
| Rigging | Putting a skeleton of joints inside a model | In: 16 joints per hero |
| Skinning (weights) | How much each bone pulls each point of the skin | In: elbows, knees and capes bend smoothly |
| Decimate | Throwing away polygons nobody will miss | In: the hero sculpt |
| Pop-in | Things suddenly appearing in the distance | Hidden by fog and fade-ins |
| Wind sway | Plants lean with the wind, tips most | In: gusts roll across the grass |
| Interactive foliage | Plants react to being walked through | In: grass lies down under the hero |
| Screen-door dithering | Fading a thing by punching a checker of holes | In: trees that block the camera |

## Movement and combat
| Term | Plain meaning | In the 3D view |
|---|---|---|
| I-frames | Moments when nothing can hit you | In: 13 frames (433 ms) per roll |
| Recovery frames | The helpless moment after a move | In: 8 frames, 16 in heavy gear |
| Equip load | Heavier gear, clumsier roll | In: light, medium, heavy |
| Stamina management | Rolls, swings and sprinting share one bar | In |
| Telegraph / wind-up | The enemy's warning before a blow | In: crouches and burns red for half a second |
| Input buffering | A button pressed slightly early still counts | In: 300 ms |
| Coyote time | You can still jump just after leaving a ledge | Not needed: no jumping |
| Animation blending | One pose melts into the next | In: every joint eases to its target |
| Animation canceling | Cutting one move short with another | In: late swing into a roll |
| Lock-on | Camera and hero stay on one target | In |
| Camera lag | The camera trails a touch behind you | In: 70 ms |
| Camera collision | The camera pulls in rather than enter a wall | In |
| Inverse kinematics (IK) | Feet and hands bend to touch the real ground or object | Not yet |
| Poise / stagger | Hidden balance that hits wear down until the target reels | In: monsters only; they glow gold |
| Execution (critical, visceral) | A huge blow on a helpless enemy | In: 3x damage on a staggered monster, and gives stamina back |
| Moveset | The set of attacks a weapon has | In: every weapon class (`game/moves.js`) |
| Combo / combo finisher | Hits that chain; the last one is the big one | In: keep clicking |
| Charged attack | Hold to load a heavier blow | In: hold attack; full at 0.75 s |
| Gap closer / lunge | An attack that carries you forward | In: most blows step in, thrusts the most |
| Knockback | The target is shoved away | In: heavy blunt blows |
| Weapon trail | A ribbon of light behind the blade | In: follows the real blade |
| Gibbing / dismemberment | Bodies come apart | In: blades cut monsters in two; Menu > Blood turns it off |
| Decal | A mark left on the world, like a blood splat | In: small flat pieces that fade after 24 s |
| Parry / riposte | Perfectly timed block, then a big counter | Not yet |

## Physics
| Term | Plain meaning | In the 3D view |
|---|---|---|
| Physics engine | Code for falling, bouncing, stacking | Not yet: only simple wall sliding |
| Jolt Physics | A real, free physics engine used in big games | Not yet |
| Jiggle physics (secondary motion) | Soft parts and loose gear wobble after you move | Part: the cape and scarf stream and lag behind |
| Ragdoll | A body goes limp and falls by physics | Not yet: monsters topple by animation |
| Cloth simulation | Capes and flags that really flutter | Not yet |

## Living world and sound
| Term | Plain meaning | In the 3D view |
|---|---|---|
| Boids / flocking | Three small rules that make a flock look alive | In: birds |
| Herding | Animals stay together and panic together | In: deer, goats, gazelles, boar |
| Predator and prey | Some hunt, some run | In: jaguar, croc, fox, wolf, jackal |
| State machine | An animal is in one mode at a time and switches | In: graze, walk, sleep, stalk, chase, eat, flee |
| Day/night routine | Who is awake depends on the hour | In |
| Ecosystem simulation | Hunting and breeding change the numbers over time | Not yet: new animals simply arrive |
| Layered ambient sound | Several background sounds fading in and out | In: wind, water, crickets, cave, danger |
| Adaptive music | Music that follows the action | Not yet: only a low danger pulse |
| Landmark | Something tall and odd to walk toward | In: light beams over dungeons, pyramids |

## Keeping it smooth
| Term | Plain meaning | In the 3D view |
|---|---|---|
| Frame pacing | Every frame takes the same time; uneven ones feel choppy | In: the land rebuilds in small slices |
| Interpolation | Filling in the steps between two positions | In: monsters and other players |
| Client-side prediction | Your screen moves you at once, the host confirms later | In: multiplayer guests |
| Host-authoritative | One computer has the final say | In |
| Draw call | One order to the graphics card; fewer is faster | In: about 110 on high |

## The camera
| Term | Plain meaning | In the 3D view |
|---|---|---|
| Chase camera / auto-follow | The camera swings round behind you as you turn | In: Menu > Camera follow (`follow.js`) |
| Recentre | One button puts the camera at your back | In: Lock with nobody near |
