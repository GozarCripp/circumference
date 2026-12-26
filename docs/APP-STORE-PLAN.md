# App Store plan (draft 1, 2026-12-26)

Status: DRAFT. Two planners agreed on the route; adversarial review next. Nothing is built before the owner approves.

## Goal
On the Apple App Store by 2027-01-03. Fallback: on the owner's iPad by TestFlight on that date.

## Decision
- Put the game that exists (`mp/` + `vendor/`) inside a native iOS shell with Capacitor. All files ship in the app, nothing is loaded from the web.
- No engine change. Jolt is a physics engine, not a game engine; Godot (which can use it) means a rewrite of about 22,000 dense lines, 200 to 400 agent-hours (guess). Later, Jolt's free JavaScript build can add tumbling bodies and debris to the game as it is.
- Version 1.0 is solo, opens straight in 3D, landscape. Co-op stays on the website and comes to the app later.

## Why co-op waits
- Proven by a test: a forged message can take over a room and overwrite the host's world (`net.js:222-244`).
- It relies on about 30 volunteer servers and has no relay of its own, so some networks fail; players' IP addresses are visible to each other; two releases can join each other.

## Work
1. Empty shell, built and signed on a hosted Mac, on TestFlight. First, because it is the likeliest thing to fail.
2. Bundle `mp/` + `vendor/`; open the 3D view.
3. Saves mirrored to a file (`save.js:150`), restored before `loadGame` (`main.js:92`).
4. Hide co-op (`panels.js:278`, `net.js:103`); remove web leftovers (`panels.js:274, 282, 285`, `save.js:35, 153`).
5. Sound after calls and interruptions (`sfx.js:43, 287`). "Paused, tap to continue" (`main.js:108`).
6. Three touch hints on the first run. Friendly error message with "copy report" (`main.js:42-49`).
7. Privacy policy (in the listing and in the app), credits with licences (Three.js, Trystero if shipped, fonts), support page.
8. Icon, launch screen, screenshots (iPhone 6.3-inch, iPad 13-inch), description, age rating answers, review notes.
9. Slower drawing when the device is hot or in Low Power Mode.

## Owner by hand (all possible on an iPad)
Enrol (99 USD a year, photo ID, two-factor), accept agreements, make the App Store Connect API key and paste it into GitHub's secrets page (never into chat or the repo), declare EU trader status, play-test, press Submit.

## Days
| Day | Owner | Agent |
|---|---|---|
| Dec 26 | Approve the plan, start enrolment | Unsigned shell build |
| Dec 27 | Finish enrolment | Work 2 to 6 |
| Dec 28 | API key into GitHub, trader status | Signed build to TestFlight |
| Dec 29 | Play-test on the iPad | Device fixes |
| Dec 30 | Approve the listing, press Submit | Screenshots, review notes |
| Dec 31 to Jan 3 | Answer Apple | Fix and resubmit |

## Odds (one planner's estimate)
TestFlight by Jan 3: 85%. Submitted: 75%. Live: 35%.

## Known risks
Enrolment time; first signing without a Mac; guideline 4.2 ("repackaged website"); heat and memory on real devices; holiday review times.
