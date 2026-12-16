# Summit (app)

A browser app and installable PWA for the Summit advanced-learners program (grades 6–12, Kentucky & Tennessee). Vanilla HTML/CSS/JS, no build step, no dependencies.

## Where the content comes from
`content/` is **generated**. Don't edit it here. The source of truth is the program folder (`~/School Program`). After changing program files, run:

```
python3 ~/"School Program"/tools/sync_to_app.py
```

That command does three things:
- copies the public docs (README, program, curriculum, rubrics, state-alignment, templates)
- writes `content/index.json`
- bumps `CONTENT_VERSION` in `sw.js` so installed apps refresh

It never copies `CLAUDE.md`, `PROGRESS.md` or `tools/`. **The site is public**, so personal details stay out of the app and content.

## Files
| File | What it does |
|---|---|
| `index.html` | App shell: top bar, nav (it becomes a bottom tab bar on phones), `#app` mount |
| `app.js` | Hash router, Markdown renderer, views, progress |
| `style.css` | Dark theme that matches the games landing page |
| `sw.js` | Service worker: precaches the shell plus every doc from `content/index.json`, then serves stale-while-revalidate. Scope is `/summit/` only |
| `manifest.webmanifest` | PWA manifest |
| `icons/` | PNG icons, generated with PIL (a mountain with a flag) |
| `questions.js` | Level Check question bank (`window.SUMMIT_LEVELS`). The first choice in each `c` array is the correct one; the app shuffles them |
| `bgm.js` | Shared music script, `lofi` style, off by default |

### Views in `app.js`
- **Today:** current unit and next lesson, the weekly checklist with a streak, and deadlines filtered by grade and state
- **Units:** all unit plans grouped by grade
- **Library:** every other doc
- **Search**
- **Me:** grade, state, backup and restore, reset

## Progress
Progress is saved in `localStorage` under keys starting `summit:` (`settings`, `checks`, `weeks`, `current`, `levels`, `seen`). Nothing is sent to a server.
- A unit's lesson checklist comes from the table under the heading that contains "learning sequence".
- Each lesson's check is keyed `<doc path>#<row index>`.
- Reordering rows in a unit file moves the checkmarks onto different lessons.

## Deadlines
`DEADLINES` in `app.js` is a hand-kept list of public programs, taken from the state-alignment docs. Update it when those docs change.

## Shipping changes
- Shell changes (`app.js`, `style.css`, `index.html`) reach installed apps on their second load (stale-while-revalidate).
- To force an update sooner, bump `SHELL_VERSION` in `sw.js`.

## Level Check (placement test)
Routes: `#/level` (hub), `#/level/<math|ela|science>` (test), `#/level/<subject>/result`.
- **Ladder rule:** start one level below the student's grade. Pass a level with **4 of 5** to move up. The first failed level is the student's level. If they fail the very first level, step down one level at a time until they pass one.
- **Saved results:** `summit:levels`. The result picks a unit (`unitFor`) and, for math, a pathway (`pathwayFor`: years ahead = level number − grade). These match `program/03-acceleration-pathways.md`.
- **Question pools:** 25 per level (400 total; reading = 5 passages of 5). `drawSet` in `app.js` gives 5 per level, unseen ones first, and restarts the cycle when the pool runs out. Reading levels draw a whole passage set (main passage or `more`). What's been seen is saved in `summit:seen` by position, so add new questions at the END of a pool.
- **Answer key:** put the correct choice first (the app shuffles), and make sure no distractor is also correct. Have new questions solved independently without the key before shipping.
- **Not an official placement:** the UI says so.
