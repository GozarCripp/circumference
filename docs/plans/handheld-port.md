# Circumference on the R36 Ultra X handheld (plan, draft 3, 2026-12-29)

Status: adversarial review done (verdict: go with changes; fixes folded in). The owner decides next. No game code yet. Nothing here goes to `main`.
Labels: **[V]** verified here (source or file:line), **[R]** reported by others, **[A]** assumed.

## Update after the owner's photos (this section wins where it differs from the text below)
**Now known about the unit [V, owner's photos]:** EmuELEC 4.7 with EmulationStation; system `R36ULTRATK-X-ES-TF-R-20260810`; GPU Mali-G31; 4 cores; shader support GLSL ES 3.20; front-end version `UDT-ES4.7`. ArkOS4Clone lists "UDT[R36Ultra,R36UltraX]" [V, 10], so it probably knows this family. "TF" in the name hints that it starts from the card [A]. The exact chip, RAM, system libraries and internal storage are still unknown.

**Owner's decisions:** a native build is fine even if it takes long. ASCII and 2.5D get ports too; 3D comes last. **Solo only:** no multiplayer code goes on the handheld.

**New direction (not yet reviewed): native drawing, shared rules.**
- Build for the console's own Linux, **not as a PSP ROM.** A PSP ROM would run inside an emulator, within a PSP's limits, on hardware that can do more directly.
- Keep one set of rules. `mp/src/{core,data,game,world}` is about 7,700 lines, and only `core/state.js` and `game/save.js` mention the browser [V, grep]. Run that JavaScript in a small engine without a browser. Write only drawing, sound, pad and menus natively. This avoids the 38k-line fork that sank route C.
- The browser (route A) drops to an optional quick test.

**Order:** 1. ASCII (`classic/`, 372 lines): proves launch, screen, pad, sound and saves. 2. 2.5D: proves the shared rules run fast enough. 3. 3D: new low-triangle models and its own triangle budget, measured on the unit.

**New gate 2:** a native test program that opens the screen, reads the pad, plays a sound, runs the shared rules and times them, then draws more and more triangles until it drops under 30 fps. That number sets the 3D budget. **Kill for shared rules:** a game tick takes over 8 ms on the unit; then decide on a full native rewrite.

**Gate 0 script:** `docs/handheld/circ-info.sh`.

## Verdict (draft 2, before the photos)
- **Do not start porting.** Run three cheap gates first. The main risk is whether any web engine starts on this unit. That can be tested before any game work.
- **"Plenty of room" is not supported by the numbers.** On Low, the 3D view draws about 273,000 triangles a frame at 768x576 [V, measured]. A PSP game is native code drawing some tens of thousands at 480x272 [A]. That is several times the triangles and 3.4 times the pixels, through a browser. Low also lags on the owner's phone (TODO N21) [R].
- **My estimate:** 3D on this device is unlikely; 2.5D is a coin flip. The live site on a phone or the iPad already works as a demo.
- **Recommendation:** route A below (a kiosk browser started from a port entry), 2.5D first, behind kill-gates. If a gate fails, fall back to the iPad, or a phone with touch in 2.5D, and put a video of the game on the R36.

## 1. What "ROM" means here
- The device runs Linux [R]. A "port" is a folder plus a start script in the Ports menu (PortMaster style). It launches like any other game. **This serves the demo.**
- A real PSP ROM means rewriting the game in C for a 333 MHz, 32 MB machine [A], then running it through an emulator. Slower, a full fork, no use to the web game. Rejected.

## 2. Routes
| Route | Feasible here | Reused | Main risk | Effort |
|---|---|---|---|---|
| **A. Kiosk browser** (WPE WebKit `cog`, draws straight to the screen, no desktop) | Unknown. `cog` has a DRM/KMS mode needing GLES2 [R, 1]. A WebGL bug is reported on WPE with Mali's driver [R, 2] | Everything | A build that starts on an unknown OS; speed; 1 GB RAM | M |
| B. JS runtime (`node` + `@kmamal/sdl` + `@kmamal/gl` + `@napi-rs/canvas`) | Linux arm64 builds exist [V, 3]. Officially X11/Wayland only; GLES backend is "beta" [V, 4]. `3d-core-raub` lists Linux ARM64 and GLES3 [V, 5] | Logic, renderers | No DOM: `mp/src/ui/` and the CSS redone, a second UI that drifts | L |
| C. Rewrite or engine (Godot, LÖVE) | Godot runtimes exist in PortMaster [R, 6]. Best speed | Nothing | A fork of about 38k lines; already rejected in `APP-STORE-PLAN.md:9` | XL |
| D. PSP homebrew ROM | See section 1 | Nothing | Everything | XL+ |
| E. No port: phone, iPad, Android handheld, or video | Works today on the iPad [R]. An Android handheld runs the site in Chrome [A] | Everything | Less console charm; video is not playable | XS to S |

**Pick A.** It is the only port route that keeps one copy of the game. B is second choice, only if A is slow because of the browser and not the GPU.

## 3. What to demo
- **Version:** `mp/`, solo, offline. It makes no outside requests in solo: fonts are embedded (`mp/index.html:13`), three.js is vendored, sound is synthesised (`mp/src/audio/sfx.js:12`) [V].
- **View:** 2.5D by default (about 590 canvas calls a frame, 15 MB heap [V, measured]). 3D only if it passes gate 2.
- **First five minutes:** title, wake in the Onboarding Glade, walk, first fight, first loot, open Gear and equip. **Cut:** co-op and room links, graphics menu, 3D unless it passes.
- **Screen:** the layout fits 1024x768 with no errors [V, container screenshot]. Text is 13 to 16 px (`mp/styles/ui.css`), about 1.3 mm tall on a 4.5 inch panel [A]: too small. Run at double scale (512x384 layout). The HUD fits at that size in 2.5D, 3D and Gear; the zone name is cut short and the log text runs under its button [V, reviewer].
- **Pad:** the game's own pad code is 3D only and needs a "standard" pad (`mp/src/render3d/control.js:429`) [V]. Panels answer only to pointer and Escape (`mp/src/input/input.js:249-252`, `mp/src/ui/dom.js:42`) [V]. Smallest fix: the start script maps the pad to the existing keys (`input.js:268-296`, `docs/3D.md:8`) and one stick to a pointer, with the device's `gptokeyb` tool [R]. `cog` ignores pointers in this mode by default and may not show a cursor [R], so expect to need focus navigation in the shared panel code.
- **Saves and reset:** saves are in `localStorage` (`mp/src/game/save.js:1`) [V]. The start script wipes the browser's data on each launch unless a `keep-save` file is present. Reset between people: quit and relaunch.
- **Battery:** about 13 Wh; at an assumed 3 to 5 W, 2.5 to 4 hours [A]. Measured in gate 2.

## 4. Phases and kill-gates
**Gate 0. Identify the unit, no risk (owner's hands; agent writes the script). Size: XS.**
1. Power off. On a computer, save a full image of each card (read only). Put the originals in a drawer. Write the image to a spare card and use only the spare. **A card image may not hold the whole system:** some related clones also have internal storage [R, reviewer].
2. Boot the spare. Note the OS name and version, and whether a Ports menu exists.
3. Run one read-only `info.sh` from the ports folder. It writes a text file: chip (`/proc/cpuinfo`, device-tree model), OS (`/etc/os-release`), RAM (`free -m`), glibc, GL (`libmali*`, `libEGL*`, `/dev/dri`), SDL2, Wi-Fi, `gptokeyb`, and every storage device, internal included (`lsblk`).
- **Never write to internal storage.** On related clones that can brick the unit [R, reviewer].
- **Kill:** not 64-bit ARM Linux with script ports, or under 600 MB RAM free at idle. Fall back to E.
- **Optional, only after the report:** ArkOS4Clone names an "R36UltraX" 768p model and is reported to boot from the card alone [R, 10]. If the unit's own device file matches, and the owner says yes, boot it from another spare card and use it as a known base for gate 2. No match, no boot. The original cards and internal storage stay untouched.

**Gate 1. Desk checks (agent, in the container, on a `wip/` branch). Size: S.**
- N21 on the owner's phone. **Kill for 3D:** if the phone cannot hold 30 fps on Low, the handheld will not either. Continue with 2.5D only.
- Run the game in WebKit at double scale; list what breaks. Measure script time per frame with the CPU throttled. Container fps is software drawing and **not evidence** for the device.

**Gate 2a. Does a browser start at all? Size: S.** `cog` alone, showing a static page, then a small canvas and WebGL2 page that also shows pad, pointer and sound working. **Kill:** no picture after three attempts. Fall back to E. Nobody has reported `cog` running on this chip, as far as we found.

**Gate 2b. The game itself (only after 2a). Size: S. No game changes.**
The bundle: `cog`, its libraries, the unchanged game and a start script that logs fps, memory and battery. Pass marks:
- First picture within 30 s of launch.
- 2.5D at double scale: median 30 fps and worst-1% 20 fps over 5 minutes of walking and one fight.
- 3D Low: median 30 fps at double scale (512x384 layout, which Low draws at 384x288). Otherwise 3D is cut.
- Free memory stays above 150 MB; no crash in 20 minutes.
- Sound plays; pad presses arrive.
- Battery falls 12% or less in 20 minutes.
- **2.5D between 20 and 30 fps:** one tuning pass, then stop if it still misses.
- **Kill:** 2.5D under 20 fps. Fall back to E. Try B only if the log shows the GPU idle and the browser busy.

**Phase 3. The port (only after gate 2). Size: M.** Start script, pad map, double scale, reset, a kiosk URL flag in shared code that hides co-op and web-only buttons. No second copy: one script copies `mp/` and `vendor/` from the repo.

**Phase 4. Rehearsal (owner). Size: XS.** Three strangers, five minutes each, Wi-Fi off, reset between them. **Pass:** two of three reach first loot without help and ask to keep playing.

## 5. Risks
- Clones vary; the unit may match no listing [R].
- A browser bundle built off-device may not load against the unit's graphics driver [A]. Most likely failure.
- The fallback needs a connection (the site has no offline mode), and making the repo private (TODO N19) may take the site down. Rehearse on a hotspot and settle N19 first.
- Pad play is 3D only today, so a phone with a clip-on pad would force the view that lags. Use touch.
- A slow demo could hurt the pitch more than no handheld demo.
- Only our own game goes on the card. The bundled emulator games are not copied, shared or shown.

## 6. Questions for the owner (default in brackets)
1. Do you have a computer with a card reader? [Needed for gate 0. Without one, stop at E.]
2. Is 2.5D on the handheld an acceptable face for the vision, with 3D shown on the phone? [Yes.]
3. Solo only on the handheld? [Yes.]
4. If the R36 fails, buy an Android handheld? [No: iPad or phone first.]
5. May small pad and kiosk options go into the shared game code on the work branch? [Yes, behind a flag.]

## Sources
1. cog DRM/KMS platform: https://igalia.github.io/cog/platform-drm.html (search summary; host blocked here)
2. WebKit bug, WebGL on WPE with the Mali driver: https://bugs.webkit.org/show_bug.cgi?id=288600 (search summary)
3. npm registry, fetched: `@kmamal/sdl` 0.11.13, `@kmamal/gl` 9.1.0, `@napi-rs/canvas` 1.2.1; `@kmamal/sdl-linux-arm64`, `@kmamal/gl-linux-arm64`, `@napi-rs/canvas-linux-arm64-gnu` exist
4. https://github.com/kmamal/node-sdl and https://github.com/kmamal/headless-gl (READMEs fetched)
5. https://github.com/node-3d/3d-core-raub (README via npm)
6. PortMaster runtimes: https://jantrueno.github.io/PortMaster-Wiki/installation/runtimes ; Westonpack: https://github.com/binarycounter/Westonpack (search summaries)
7. https://github.com/southoz/dArkOSRE-R36 (README fetched: "R36 Ultra - Working in the latest Beta"; board "GR36S-MB V1.4 R36 Ultra" in beta testing)
8. Device specs and stock OS: https://handhelds.wiki/R36Ultra , https://gnargnarhead.github.io/blogs/r36-ultra-first-look.html (search summaries). https://handhelds.wiki/R36_Ultra_X and https://r36h.com/models/r36-ultra/ were blocked here and not read.
9. Measurements: Playwright Chromium in the container, 1024x768, `mp/?view=3d`, eight seconds walking from a fresh start. Low: 28 draw calls, 273k triangles, 45 MB heap (the reviewer's walks averaged 384k, by another route and count). Medium: 39 draw calls, 598k triangles. 2.5D: 586 canvas calls, 15 MB heap.
10. ArkOS4Clone: https://github.com/lcdyk0517/arkos4clone (wiki Home lists "R36UltraX | 768P"; Changelog has a joystick fix; both fetched)
11. Not verified by anyone here: the unit's chip, OS, driver, RAM and Wi-Fi; that `cog` runs on it; `gptokeyb` on its OS; PSP triangle budgets; battery draw.
