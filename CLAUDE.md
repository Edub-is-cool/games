# Games Portfolio

## Overview
A collection of browser-playable games, published via a static landing page.

## Projects

| Directory      | Game               | Stack                        |
|----------------|--------------------|------------------------------|
| `battle/`      | Battle of the Ages | Phaser 3, TypeScript, Vite   |
| `dark-tunnels/`| Dark Tunnels       | Godot 4 (GL Compatibility)   |
| `FARKLE/`      | Farkle             | Vanilla HTML/CSS/JS          |
| `Dragon cave/` | Dragon Cave        | Phaser 3, TypeScript, Vite   |
| `emoji-battle/`| Emoji Battle       | Vanilla HTML/CSS/JS + Canvas |
| `ore-bit/`     | Ore-bit            | Vanilla HTML/CSS/JS + Canvas |
| `drum-pro/`    | Drum Pro           | Vanilla HTML/CSS/JS + Web Audio |
| `trim-forge/`  | Trim Forge         | Vanilla HTML/CSS/JS + Canvas |
| `pixel-life/`  | Pixel Life         | Vanilla HTML/CSS/JS + Canvas |
| `Knockout Party/` | Knockout Party  | Three.js, Rapier, TypeScript, Vite |
| `summit/`      | Summit (learning app, PWA) | Vanilla HTML/CSS/JS + service worker |

## Structure
```
Games/
├── index.html          # Landing page that links to each game
├── battle/             # Phaser 3 RTS — run `npm run dev` or `npm run build`
├── dark-tunnels/       # Godot project — web export in dark-tunnels-web.zip
├── FARKLE/             # Static site — open index.html directly
├── Dragon cave/        # Phaser 3 dungeon crawler — run `npm run dev` or `npm run build`
├── emoji-battle/       # Static site — open index.html directly
├── ore-bit/            # Static site — open index.html directly
├── drum-pro/           # Static site — open index.html directly
├── trim-forge/         # Minecraft armor trim previewer — open index.html directly
├── pixel-life/         # God simulator — open index.html directly
├── Knockout Party/     # 3D physics party brawler — run `npm run dev` or `npm run build`
├── summit/             # Learning app + PWA — content is generated from ~/School Program (see summit/CLAUDE.md)
└── CLAUDE.md
```

## Development

- **Battle**: `cd battle && npm install && npm run dev`
- **FARKLE**: Open `FARKLE/index.html` in a browser (no build step)
- **Dark Tunnels**: Open in Godot 4.x editor, or use the web export zip
- **Dragon Cave**: `cd "Dragon cave" && npm install && npm run dev`
- **Emoji Battle**: Open `emoji-battle/index.html` in a browser (no build step)
- **Ore-bit**: Open `ore-bit/index.html` in a browser (no build step)
- **Drum Pro**: Open `drum-pro/index.html` in a browser (no build step)
- **Trim Forge**: Open `trim-forge/index.html` in a browser (no build step)
- **Pixel Life**: Open `pixel-life/index.html` in a browser (no build step)
- **Knockout Party**: `cd "Knockout Party" && npm install && npm run dev`
- **Summit**: serve the repo (`python3 -m http.server`) and open `/summit/`. A service worker needs http, not file://. Refresh content with `python3 ~/"School Program"/tools/sync_to_app.py`

## Conventions
- Each game is self-contained in its own directory with its own CLAUDE.md
- The root `index.html` is a static landing page — no build tools, no dependencies
- Keep the landing page lightweight and purely static HTML/CSS
- **Music:** every game and the landing page has background music made live with Web Audio (`bgm.js`, one copy per game so each stays self-contained; Pixel Life uses its own `music.js`). Each page loads it with `<script src="bgm.js" data-style="...">`; styles: arcade (landing), march (Battle), cave (Dark Tunnels), tavern (Farkle), quest (Dragon Cave), bouncy (Emoji Battle), space (Ore-bit), lofi (Drum Pro, off by default), calm (Trim Forge), lofi (Summit, off by default), hoppy (The Jumping Cup), party (Knockout Party). `data-pos` (tl/tr/bl/br) places the 🎵 toggle. Vite games keep it in `public/` and need a rebuild; Dark Tunnels adds it through `html/head_include` in `export_presets.cfg`.
