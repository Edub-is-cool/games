# Knockout Party

## Overview
A wobbly, physics-based **3D party brawler**. Up to 8 floppy fighters grab, punch, headbutt, lift and throw each other off arenas. The feel is the slapstick chaos of games like *Gang Beasts*.

**Originality rule:** our own game in that genre. Same *kind* of mechanics and the same button layout (the user asked for that), but never Gang Beasts' name, characters, look, arenas or music.

## Decisions (confirmed by the user)
- **3D**, good graphics.
- **Controls: Gang Beasts layout**, with the user's changes (Xbox names; Switch/PlayStation buttons in the same spot do the same thing):
  - Left stick: move
  - **Bottom button (Xbox A / Switch B / ✕)**: tap = jump; **hold while moving = sprint**; **hold while holding on to someone/something = pull yourself up** (swap L / R to climb faster, hand over hand; the free hand only grabs above the other).
  - **Right button (Xbox B / Switch A / ○), hold**: lie down flat (crawl slowly); let go to stand back up.
  - **Y (hold)**: lift what you're holding (players *and* objects) over your head; let go of the arms to throw. With nothing held, raises the arms (reach for ledges).
  - **LB / RB (Switch L / R)**: left / right arm. Tap = punch with that hand, hold = grab.
  - **Left button (Xbox X / Switch X is the top button: see below)**: headbutt · **RT (Switch ZR)**: kick · **left-stick click**: also lie down
  - **LT (Switch ZL), hold**: show everyone's username over their head
  - **Start (Switch +)**: pause and open a small menu
- **Controllers:** USB and Bluetooth both work (once paired, the browser sees them the same). One controller per player; menus work with a controller alone.
- **Controller type (Xbox / PlayStation / Switch):** each player can say which controller they're using. Auto-detected from the controller's name; change it on the lobby card (click the 🎮 line, or press View / Create / Switch −); saved per controller. Gameplay goes by button **position** on every controller, like Gang Beasts: on **Switch** that's **B jump/climb, A sprint, Y headbutt, X lift**. Menus on Switch use A = OK, B = back. Button names in the lobby and on the Controls screen (Xbox / PlayStation / Switch tabs) follow the chosen type.
- **Max 8 fighters per match** (people + bots).
- **Bots fill empty slots** in every mode; **how many is adjustable** in the lobby (0 up to the open slots), plus difficulty (easy / normal / hard).
- **Modes:**
  - **Brawl**: free-for-all, last one standing wins the round. **Rounds to win is adjustable** (1–10, default 3).
  - **Crews**: teams. **4 team slots are always there "just in case"**; teams with nobody on them sit out. Last crew standing wins the round. Rounds to win adjustable.
  - **Horde**: everyone teams up against waves of AI goons, with a boss every 5th wave. Fallen players come back at the next wave.
- **Grip runs out:** you can't hold on forever. Grip drains while holding anything (faster while lifting); hands flash red when it's low, then let go; it refills when you let go.
- **No button-mashing escape:** the only way out of someone's grip is to hold on to them and punch/headbutt them until they're knocked out (a knockout makes them let go). Bots do this too.
- **Swimming:** falling in the ocean gives ~4.5 s of swimming (paddle with the stick, reach for the edge, climb out); then you tire and sink. Knocked-out fighters sink right away.
- **Player names default to their color** ("Pink", "Teal"; in Crews the team: "Red", "Red 2") and follow color changes, unless the player types their own name.
- **Headbutt** has a slow animation: lean back to wind up (0.35 s), lunge head-first (hits count for 0.3 s), then a slow straighten-up; ~1.25 s in all with a ~1.5 s cooldown, no punching meanwhile, so it can't be spammed (`hbT`, `HB_*`). It reaches about an arm's length in front of the face. Power comes from your run-up (`headbuttMomentum`): a standing headbutt to the head ≈ 2/3 of a knockout; **sprinting into someone's head, or headbutting while holding them with both hands, is a one-hit KO**. Body hits do less; bosses are tougher.
- **Fighter colors:** players pick their own color **only in Brawl**, and **no two players can have the same color** there. In Crews everyone wears their team color, and in Horde every player is blue.
- **Cosmetics:** clean shapes and lots of looks. Players pick a hat, face and outfit in the lobby. Hats sit above the eyes; shirts and overalls cover the light belly patch; the cape hangs down the back.
- **Bigger maps** (about 1.5× the first version) and **easier bots** (they react slower, punch less often, sometimes hang back; easy bots don't sprint and hit softer).
- **Slower walk animation** with longer steps.
- **Less knockback** on punches, headbutts and kicks (about half the first version).
- **Not every map is open:** ocean maps where you drown, and indoor maps with walls and one hazard (grinder, incinerator).
- Two bots alone used to glitch (shoving into each other and hop-spamming, or lifting each other at once). Now bots stop and face when close, don't stuck-jump next to a fighter, and nobody can lift while being held or lifted.
- **Online play** (built): host a room, share the 5-letter code, friends join from their own computers (several players per computer is fine). Max 8 fighters total, bots fill the rest.
- **Gong** sound every time someone is out.
- **Auto-grab knocked-out fighters:** holding an arm near someone lying knocked out reaches straight for them and snaps your hand on (within ~1 m of the hand), no exact aim needed (`nearestKOPart`). Only works on fighters in front of you (`inFront`, about 70° either side); if they're behind you and you're not walking, holding an arm turns you around to face them first. Walking away never grabs someone behind you.
- **Bots go after anyone on the ground** (`isDown`: knocked out or lying): they prefer them as targets, stand over them and punch/kick down at the body, and grab/throw knocked-out ones. Punches auto-aim down at someone on the floor in front.
- **Landing on someone:** fall more than ~1 m onto another fighter and they're knocked out for 3 s while you land safely (the hit is credited to you; `onStomp`). Fighters dropped in for a Horde wave (anyone within 3 s of spawning, `fallSafeT`) land harmlessly and can't stomp anyone.
- **Fall knockouts:** landing from more than 3× your own height (5.4 m above standing height; was 1.8 m until the user asked for 3×) knocks you out for 2.5 s (`falling`, `peakY`). Landing in water doesn't count; no fall KOs for 3 s after spawning (Horde drops fighters in).
- **Sharks** on both ocean maps (2 at Pier Pressure, 3 at Raft Rumble): they only arrive 30 s into a round or Horde wave (25 s on the boat; before that they wait out of sight deep underwater, then "🦈 Sharks in the water!"; `SHARKS_AT` / `activeAt`), then circle out in the water and go for anyone who's been swimming 1 s or more; a bite takes you out (`makeSharks`). **Hungry sharks:** once a round (or Horde wave) passes 60 s (`FRENZY_AT`), a warning appears and sharks leap out of the water at fighters near the edge; leaps come more often (every 8 s down to 2.5 s per shark) and reach farther onto land (2 m + 1 m per 15 s) the longer it goes on. The match passes the round time to arenas via `ArenaFx.roundTime()`. Their positions are sent to online players (`ArenaInstance.movers`).
- **Knockouts get longer** each time you're knocked out in the same round: 3.6 s, then +1.2 s each time until it passes 10 s, then +1 s per knockout, no cap (`koCount`; resets every round in Brawl/Crews; in Horde it carries across waves and only resets with a new game).
- **Recommendations screen** (title menu): players pick a kind of idea, write it, optionally add a name, and press Send: it opens their email app with a message to **ephraim.wahlstedt@icloud.com** (chosen by the user, visible in the page; `SUGGEST_EMAIL` in `ui.ts`). Copy puts the same text on the clipboard. Typing in text boxes never counts as game input, and lobby redraws keep the text and cursor of a name box being typed in (`keepTyping`); joined online players' names are sent as they type.
- **Easter egg:** a (human) player named "Da (fake) Queen" or "Da (fake) King" (`isRoyalName` in `fighter.ts`; only the letters count: capitals, spaces and brackets are ignored; the lobby card shows "👑 Royal headbutt unlocked") has a super headbutt: every headbutt that lands is a one-hit knockout with huge knockback, a gold burst and a "👑 … used the royal headbutt!" feed message (`Fighter.superHeadbutt`). Bosses included.
- **Grab assist:** holding an arm snaps your hand onto whatever is just in front of it (within ~0.45 m): fighters first, then objects and walls/ledges (`tryGrab` → `projectPoint`). Knocked-out fighters still snap from ~1 m.
- **Punch spam is weak:** a punch thrown within 0.45 s of the previous one does 2 instead of 9 daze (`Arm.spam`). Timed punches and headbutts are the way to knock people out.
- **Bots target human players first, always.** They only fight other bots when no human enemy is left in the round (exception: a bot being held fights back against whoever holds it, so it can get free).
- **Bots do dumb, risky stunts** now and then (charge blindly, goof around at the edge, flail, run laps, chase with no edge safety). Chance per second by difficulty: easy 0.25, normal 0.11, hard 0.04 (`TUNING.dumb`, `Bot.antics`).
- **No single bot dominates:** comeback balance (`Bot.setBoost`, set at each spawn from round wins: ahead = slower and weaker, behind = a little boost) and bots prefer targets who are ahead (`winsOf`). Brawl and Crews only.
- **Bots throw weaker and less accurately** than people (`throwPower` / `throwAim` per difficulty), and sometimes let go too early.

## Build Status
- **Done (milestone 1):** local play for 1–8 (controllers + 2 keyboard layouts) with bots; Brawl, Crews and Horde; active-ragdoll fighters (punch, grab, lift, throw, climb, headbutt, kick, duck, knockouts, mash to break free); 3 arenas with hazards; lobby with adjustable rounds, bots, difficulty, arena and Crews bot teams; cosmetics with 3D previews; name tags on LT; pause menu on Start/+; results screen; graphics quality setting; sound effects; music.
- **Done (milestone 2): online play.** See "Online" below.
- **Next:** play-testing with real controllers and real friends online; tune lag smoothing if needed.
- Ideas after that: more arenas and hazards, more cosmetics, a cosmetics save slot per player, emotes.

## Online (how it works)
- `net.ts`: PeerJS (WebRTC). The host's peer id is `knockout-party-room-<code>`; PeerJS's free public server only introduces players, then data goes peer to peer. `NetHost` / `NetClient`.
- **Host runs everything.** Joined players send packed inputs every frame (`{t:'in', d:[[i, moveX, moveY, bits]...]}`); the match reads them through `Match.netInput` for fighters whose deviceId is `net:<peer>:<i>`.
- The host sends a binary snapshot ~30×/s (`buildSnapshot` in `netview.ts`: every fighter's 6 parts + props) and events from the match via `Match.emit`: `round`, `spawn`, `fx` (particles), `snd`, `shake`, `banner`, `feed`, `hud`, plus `start` / `end` / `lobby` / `lobby-screen`.
- `NetView` (joined players): builds the same arena locally (its moving parts follow the host's clock), draws fighters with `buildVisual`, and blends between snapshots ~90 ms in the past for smooth motion.
- Lobby: the host's lobby shows the room code and online players (🌐). Joined players see an online lobby and change their own color/team, hat, face, outfit and name; the host picks settings and starts. Friends who join mid-match see the current round right away.
- **Chat (online only):** a chat box in online lobbies and matches. Keyboard: Enter or T opens it, Enter sends, Esc cancels. Quick buttons (GG!, Nice one!, Ha ha!, Oops!, Rematch?) and, in matches, the controller D-pad (up GG!, right Nice one!, down Oops!, left Ha ha!). Joined players send to the host, which checks and relays to everyone (`relayChat`): 120-character limit, one message per 0.8 s per player, and a rude-word mask (`cleanChat`).
- **Public games:** the host's lobby has a Public game On/Off setting. On = the host also claims one of 16 well-known peer ids (`knockout-party-public-0..15`, first free one). The Online screen's Find public games tries all 16 at once, asks each for info (`info?` → host name, mode, arena, fighters/8, room code) and lists them with Join buttons (joining uses the room code). Public is off by default (strangers can join and see names).
- If the host leaves, joined players go back to the Online screen with a message. If a joined player leaves, their players are removed from the lobby (mid-match their fighters just stand still).

## Tech Stack
- **Three.js** (WebGL2) for rendering: physical materials, shadows, environment lighting, post-processing (ambient occlusion on high, bloom, SMAA), ink outlines (inverted hull), rounded-box geometry.
- **Rapier** (`@dimforge/rapier3d-compat`, WASM inlined) for physics.
- **Vite + TypeScript**, like `battle/` and `Dragon cave/`.
- Gamepad API for controllers. Web Audio for sound effects; `public/bgm.js` (style `party`) for music.

## Files (`src/`)
- `main.ts`: boot, main loop; drops graphics to medium once if the frame rate stays low. `window.kp` is the UI object, for debugging.
- `input.ts`: gamepads and keyboards → one `FighterInput` + menu edges per device. Keeps taps shorter than a frame. Controller layouts (`FACE`, `BUTTON_NAMES`), saved in localStorage `kp-pad-layouts`.
- `physics.ts`: Rapier world, gravity −20, 60 Hz fixed step. **Collision groups:** bit 0 = world, bit `slot+1` = each fighter (so a fighter's own parts never collide). That's why there's a hard cap of 15 fighters at once (`MAX_FIGHTERS`).
- `fighter.ts`: the active ragdoll. Six bodies (body, head, 2 arms, 2 legs) on spherical joints. A hover spring (ray down) holds standing height, torques keep it upright and turn it, forces swing arms and legs. Grabs are spherical joints from hand to whatever it touches. Daze meter → knockout (limp). Hold the jump button while holding on = climb force; holding Y = carry overhead (measured from the floor).
- `cosmetics.ts`: body plan `P`, `buildVisual()` (egg body, faces, hats, outfits, sneakers) and `previewImage()` for the lobby cards.
- `arenas.ts`: 15 arenas. An arena can set its own `gravity` (default −20); the match applies it to the world and fighters read gravity from the world, so hover, climbing, lifting and fall knockouts all scale. Each has `edgeDist()` = distance to its deadly spot (bots use its slope to stay safe and to carry victims toward danger), and optional `outMsg()` for the kill feed.
  - **Open:** Rooftop Rumble (26×18, drop off every edge), Windy Peak (radius 12.5, fan gusts every 10 s; snowy pine trees on the platform), Vine Swing (jungle: a 10×10 wooden platform hanging from a giant tree by six vines; vines wear out on their own (faster as the round goes on) and lose health when punched, kicked or headbutted (`Fighter.strikePoints()`); weak vines turn brown/red and shake; each snap drops the platform a little and tilts it toward the broken side; when every vine snaps the platform falls and the round is a draw (`ArenaFx.draw()`); online players mirror the host's platform and vines via `movers`), Moon Base (gravity −5.5, about a quarter of normal: jumps go over twice as high and throws fly far; grey cratered disc with a rounded rim (round collider too, so the edge curves away) floating in space with stars, Earth, a lunar lander and a flag; meteor showers every 12 s: three meteors, each shown by a flashing red target before it lands, knock out anyone they hit; meteors are `movers` so online players see them), Lava Island (a rock island in a lava sea, four tiers each ~0.7 m higher: low ground r 11, ring 1 r 7.6 (0.7 m), ring 2 r 5.4 (1.4 m), top r 3.3 (2.1 m); a big smoking volcano with lava streams behind (close in, because the game camera looks down and a far-off peak would be off-screen); every 14 s a lava wave rumbles, warns, and surges over the low ground for ~2 s; every third wave is big and floods ring 1 too; feet in lava = out; the lava level follows the match clock so online players see the same waves; bots head uphill when a wave is coming).
  - **Rush Hour** (open, ours, the user asked for a map like Gang Beasts' trucks level): fight on the roofs of two trucks (SNACK EXPRESS and BOUNCY MOVERS) speeding down a highway. The trucks really stay put; the road texture, street lights, trees, billboards and oncoming cars on a far road scroll by from the match clock. The trucks drift together and apart (gap ~0.9–2.3 m, jumpable) and creep ahead of each other; they're kinematic, and fighters standing on any kinematic body move along with it (`fighter.ts`, ground velocity added to the walk target). Trailer roofs at 3 m, cab roofs at 2 m. Every 9 s (down to 4 s) a horn + "Low sign ahead: lie down!" warning, then an overhead sign gantry rushes over: anyone standing on a trailer gets knocked out 2.5 s and thrown backward; lying flat or standing on a cab roof is safe. Bots lie down for it (`ArenaInstance.duckNow`; dumber bots sometimes forget). Fall onto the road and you're swept away (out after 0.6 s). Trucks and the gantry are `movers` for online players.
  - **Ocean (swim, then drown):** Shark Bait (a boat with a 13 × 6.5 m deck plus a bow, a climbable cabin, mast and crates; sharks arrive at 25 s and get hungry at 35 s and every shark that lands on it damages it; it also takes on water after 30 s, so it slowly sinks until everyone is swimming), Pier Pressure (pier, T-head, jetty, moored boat) and Raft Rumble (6 bobbing kinematic rafts). `makeOcean()` = waving water; fighters float and paddle for `SWIM_TIME` (4.5 s), then sink below `killY`; props float. `Fighter.swimming` stays true until standing on something again.
  - **Indoor (walls all round, one hazard):** The Recycler (three grinder pits with spiked rollers; floor built around the holes by `floorWithHoles`. Falling in isn't instantly out: the rollers are solid, ~0.9 m below the floor, and drag you to the middle and down while a ⚙️ chew meter over your head empties (3.2 s, twice as fast if knocked out; it refills once you're off the rollers). Grab the pit wall/edge and climb or jump out before it runs out; only a full meter grinds you. Bots climb out (`climbOut`). Props get chewed, then spat back out.) Furnace Room (a huge 9×5.5 incinerator pit in the floor; two covers hinged on its outer edges sit just below floor level and swing down into the fire: closed 3.5 s, warning 1.5 s, open 6 s), Conveyor Works (28×18 factory: the belt carries everything into a pit of acid; crushing press over the belt), and Last Stop (underground island platform with a track on each side; trains come through with a warning lamp + horn, each faster than the last (20 m/s +3 per pass, max 45); a train hit knocks you out for 3 s and throws you (up, toward the platform, and along the track: farther for faster trains) but isn't out by itself: you're only out if you end up past the end of the station, in a tunnel (no walls there); train colliders are sensors so a train hits once instead of shoving you down the line; bots climb back up and won't follow anyone down; `climbOut`), The Big Ring (a 10×10 boxing ring raised 0.6 m in an arena with a bouncing crowd; the ropes are only for show; land outside the ring and a 3-2-1 countdown badge (`Fighter.setBadge`) appears over your head: jump back in or you're counted out; bots jump back in and won't follow anyone out; `floorY`), and Hot Dog Drop (the whole floor is six big trapdoors in a 3 × 2 grid; fighter-sized hot dogs (scaled 3×, 2.4 kg) drop from the ceiling onto random sections from a pool of 16; a section drops open for 2.5 s once three hot dogs' worth of weight sits on it; a glowing outline on each door goes green → yellow → red as it fills; fighters' weight doesn't count; bots treat heavier doors as more dangerous). `room()` builds tall back/side walls and a low front wall with an invisible tall collider so the camera can see in.
- `ai.ts`: bots (tuning per difficulty in `TUNING`). `pathTo()` checks the straight line to the target: bots sprint-jump gaps up to ~2 m (Raft Rumble) and route through the arena center when a gap is too wide (never indoors). Bots: chase, punch, grab knocked-out fighters, carry them to the edge and throw; avoid edges; mash free when grabbed.
- `game.ts`: `Match`: rounds/waves, spawning, eliminations (below `killY`), HUD, banner, kill feed, camera framing.
- `ui.ts`: title, lobby, controls, settings, online (host/join, online lobby, joined-player menu), pause, results.
- `net.ts`, `netview.ts`: online play (see Online).
- `render.ts`: renderer, sky, lights, post-processing, camera, particles, material helpers.

## Keyboard layouts
- **WASD player:** WASD move · Space jump/climb · Left Shift sprint · Q / E (or left / right mouse) arms · R lift · F headbutt · C kick · Left Ctrl duck · Tab names · Esc pause. In the lobby: Space hat, F face, R outfit.
- **Arrows player:** arrows move · / jump · Right Shift sprint · , / . arms · P lift · L headbutt · K kick · Right Ctrl duck · ' names · Backspace pause.

## Development
- `npm install && npm run dev` (Vite dev server).
- `npm run build` → `dist/` (committed, like the other Vite games; the landing page links to `Knockout Party/dist/index.html`).
- Bundle is ~5 MB (1.9 MB gzipped), mostly Rapier's inlined WASM.

## Conventions (from the portfolio root CLAUDE.md)
- Self-contained in this folder. Music via `public/bgm.js` with `data-style="party"`.
- Add to the root `index.html` landing page and the root `CLAUDE.md` table.

## Research sources (2026-12-05)
- Controls: https://dexerto.com/guides/gang-beasts-control-guide-for-xbox-ps4-pc-1725828, https://progameguides.com/gang-beasts/gang-beasts-controls-for-pc-xbox-playstation
- Modes, stages, reviews: https://en.wikipedia.org/wiki/Gang_Beasts, https://pcgamer.com/gang-beasts-review
- Browser examples: https://www.crazygames.com/game/ragdoll-overdrive-jpt, https://itch.io/c/3450846/physics-fighting
