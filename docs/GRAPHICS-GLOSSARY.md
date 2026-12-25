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
| Hit-stop | The game freezes for a blink on a big hit | Not yet |
| Parallax | Far layers move slower than near ones | Not yet |
| Normal mapping | Fake bumps that react to light | Not yet |
| Reflections | Water mirrors what stands beside it | Not yet |
| Palette swap | Same sprite, new colours | Not yet: could tint elites and Formers |
