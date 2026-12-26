# Follow-ups: adversarial review of the live 3D game (2026-12-26)

Nothing was changed. Findings already in `docs/audits/2026-12-26-ponytail.md` or `GAME-PLAN.md` §5 are left out unless there is new evidence.

- **Severity:** breaks / hurts / polish. **Size:** S under an hour, M a few hours, L a day or more.
- **Proven** = I ran it. **Read** = clear from the code, not run. **Suspected** = needs a device or a human.
- **OWNER** = needs the owner's decision.
- "Simulated" fights use the real game rules in node with the repo's expected gear for that level. The bot's timing is mine, so read the percentages as rough.
- Paths are inside `mp/src/`.

## Breaks

**1. An old tab overwrites newer progress.** Breaks, S. Proven.
Two tabs share one save slot, and each tab saves its own copy when it is hidden or closed (`game/save.js:134-135`). In the browser: the new tab saved 500 gold, I closed the old tab, and the save went back to 5 gold. iPads collect old tabs, so this can happen by accident. It also undoes a death.
Fix: put a random tab id in the save; if the slot was last written by another tab, stop saving and say so.

**2. The Attack and Charge buttons on the enemy card skip the whole combat system.** Breaks, S. Proven.
In 3D, lock on and press Use: the card shows Attack. That calls the old `attack` verb (`game/verbs.js:37`, `ui/popup.js:290`), which has no stamina cost and no time between blows. In the browser, 14 taps gave 14 hits for 0 stamina. Simulated at 8 taps a second, a level 12 hero beat a dungeon boss in 2.5 to 5.5 s, 30 of 30 with each of 4 weapons. "Charge!" swings by itself every 250 ms: 30 of 30 with an ultra greatsword or greatbow.
Fix: in `verbs.attack` and the auto-attack in `game/turn.js`, do nothing for 3D heroes, and hide those two buttons in 3D.

**3. An iPad in Low Power Mode is stuck on the lowest graphics after about 3 seconds.** Breaks the look, S. The rule is proven; Safari limiting itself to 30 frames a second is known behaviour that I could not test here.
Any frame over 27 ms counts as slow (`render3d/view3d.js:121-124`), and 30 frames a second is 33 ms. With a steady 33 ms I got medium to low after 75 frames; with a steady 17 ms it stayed medium. It never goes back up until reload. Low turns off the real torch and lava lights (`:66`), shadows, bloom, and the red edge that warns of hits and low health (`:484`). So the owner's "more lighting" may simply not appear on his iPad.
Fix: count a frame as slow only above about 40 ms, or judge by the time spent drawing. Try it before judging the dungeon lighting.

## Hurts: the new combat can be skipped

**4. A dungeon boss can be killed from outside its hall, unhurt.** Hurts, M. **OWNER.** Proven (§5 only says "probably").
Simulated from one fixed tile outside the hall, level 5 and 12: spear, 2 tiles out, killed the boss in 35 of 60 tries; bow, 4 tiles out, 22 of 54 (another 6 floors had no clear spot). The boss landed 0 blows in all 114. The rest ran out of time at 400 s. Bosses also never heal, while a hero more than 9 tiles away does, so anyone can chip, walk off and return (`world/dungeon.js:525`, `game/turn.js` heroPhase).
Fix that keeps the door open: blows from outside the hall do nothing, and the boss heals quickly when nobody is in it.

**5. "Switch to the 2.5D view" is an easy mode for bosses.** Hurts, S. **OWNER.** Proven by simulation; the button is read.
It is one tap in the Menu and keeps the same hero and dungeon (`ui/panels.js:277`). The same level 12 boss under 2.5D rules died in 2 to 3.5 s of holding attack, 40 of 40 with each of 3 weapons.
Fix: no switching inside a dungeon. Or apply the boss damage reduction (`SOULS.vsBoss`) in both views.

**6. No heal button on touch.** Hurts, S. Proven.
The pad has Hit, Roll, Use, Lock. Quick heal exists only as Q and on the gamepad (`render3d/control.js`, `render3d/hud3.js:42`). On an iPad you must open Gear, or hold a finger on yourself for a card. In a room the world does not stop meanwhile.
Fix: a fifth button, "Heal", showing the count. The action already exists.

**7. The chest can be robbed without fighting the boss.** Hurts, S. **OWNER.** Proven by simulation.
The chest opens for anyone who steps on it (`world/dungeon.js`, openChest). A naked level 1 hero that just sprints on the last floor, never dodging, reached it 37 times of 60 (17% also got back to the stairs). It also marks the dungeon as cleared.
Fix: the chest stays shut while the boss lives.

**8. A nuke potion deletes bosses, through walls.** Hurts, S. **OWNER.** Proven.
47 of 47 full-health level 12 bosses were gone, with a wall in between, for 10 damage (`game/potions.js:156`). About 1 potion in 10 is a nuke. The boss drops nothing, so a player who drinks an unknown potion can also lose the legendary.
Fix: bosses take a set share of their health (say 25%) and die through the normal path.

**9. Thrown poison ignores the boss reduction.** Hurts, S. Proven.
Bleeding and burning are reduced against bosses; poison is not (`game/potions.js:272` against `dot()` in `game/monsters.js`). 6 to 7 potions killed a level 12 dungeon boss with no blow struck.
Fix: use the same reduction.

**10. Ordinary fights still do not ask for a roll.** Hurts, M. **OWNER.** Proven by simulation. This is the owner's original complaint ("balls easy").
Any solid blow cancels an ordinary monster's wind-up (`game/combat.js:85`). Standing still and holding Hit, never rolling, levels 5 and 12:
- one monster or one elite: 100% wins with all 6 weapons. Hammer, greatsword and scythe were never hit.
- three at once: scythe 100% (hit 0.4 to 0.6 times). Straight sword 27 to 37%, so that one works as intended.

Fix to try: big wind-ups cannot be cancelled except by a stagger, and elites and named rares shrug off normal blows.

**11. Bows make every open-field fight free.** Hurts, M. **OWNER.** Proven by simulation.
Walking is 3.5 tiles a second, monsters move 2, arrows are endless and reach 6. Packs of three: 12 of 12 won at both levels, never hit, 21 s. Lone bosses: hit 0.3 to 0.4 times in up to 4 minutes, and killed in 2 of 12 (level 5) and 6 of 12 (level 12).
Fix to try: awake monsters close in faster than a walk but slower than a sprint. This also stops people walking past everything.

**12. The world stands still while you heal, alone.** Hurts, S. **OWNER.** Read.
Opening Gear holds the world (`main.js:107`), but Drink still works, with no animation or limit. A boss fight then lasts as many mistakes as you have potions.
Fix: a drink takes about a second in 3D, and one drink per opening of the panel. Do this together with item 6.

## Hurts: rooms and fairness

**13. The room link drops friends into the old 2.5D view.** Hurts, S. Proven.
Opened from `?view=3d`, the share link is `/mp/?room=CODE` with no `view=3d` (`net/net.js:49`). The friend gets the other game, with the easier combat rules of item 5.
Fix: add `&view=3d` when the host is in 3D. One line.

**14. Attackers behind you give almost no warning.** Hurts, M. Warning code read; how it feels is suspected.
The warning is drawn on the monster only. The sound has no left or right, and for jabs it is very quiet (0.07, against 0.16 for big ones; `audio/ambient.js:38`). Two monsters may wind up at once.
Fix: a small red arc at the screen edge pointing at the attacker, and sound panned to its side.

**15. The boss's health bar hides under your own bars.** Hurts, S. Proven by screenshot at iPad size, 3 tiles away.
The bar floats over the boss's head, so up close it sits behind the hero's bars and only the name shows (`render3d/view3d.js:516`).
Fix: a fixed wide bar at the bottom centre, as in Elden Ring.

**16. "Reduce motion" does almost nothing in 3D.** Hurts, S. Read.
It stops only the heat haze and the 2.5D effects (`render3d/post.js:32`, `render/ambience.js:20`). Camera kick, screen shake, sprint zoom and full-screen flashes ignore it.
Fix: one shared flag that zeroes those four. Keep the monster's wind-up flash, because it is information.

## Polish

**17. "Low" graphics is still heavy in hell.** Polish until tried on the iPad, M. Measured.
659,000 triangles a frame on low beside lava, in 58 draw calls. There is no lower setting to fall to.
Fix: shorter view distance and simpler burnt rock on low.

**18. Monsters wade through lava unharmed.** Polish, S. **OWNER.** Proven.
A walker crossed a 3-tile river, 6 ticks in lava, 0 damage. The hero loses 12% of full health every half second, and at least 6, so a level 1 hero dies in about 2 seconds.
Fix: only lava dwellers may enter lava; the rest go round it or burn.

## Checked and fine
- **Level 1 is not too hard.** 60 fresh starts: 3 monsters within 24 tiles on average. Bare fists beat one nearby monster 96 to 97% of the time. Two at once is a real risk: about 1 in 4 is lost.
- Losing and restoring the graphics context (what Safari does to background tabs) recovered cleanly.
- The Hit, Roll, Use and Lock buttons and the bars fit at iPad size, both ways up.

## Counts
18 items: 3 break, 13 hurt, 2 polish. 8 need the owner. 13 are size S, 5 are M.

## Not checked
A real iPad, Safari, sound, a gamepad, real internet lag, and two players (I ran no room test; the audit covers rooms). Climbing and saves from before the update were only read, not played. Accessibility: colours were not measured.
