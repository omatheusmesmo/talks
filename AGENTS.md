# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this is

A static site of reveal.js slide decks, published on GitHub Pages. There is **no build step, no
package manager, no test suite, and no dependencies to install**. Every file is served exactly as it
sits in the repo. Do not add a bundler, a `package.json`, or a framework unless explicitly asked.

## Commands

```bash
python3 -m http.server 8000        # serve the site locally at http://localhost:8000
```

There are no lint or test commands. The verification loop for this repo is **visual**: render a
slide headless and look at it.

```bash
# screenshot one slide (reveal uses #/<zero-based-index> for slide navigation)
chromium --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --window-size=1400,840 --virtual-time-budget=6000 \
  --screenshot=/tmp/slide.png "http://localhost:8000/o-poder-do-foco/#/5"
```

Always screenshot after changing `assets/deck.css` or slide markup. Layout bugs in this codebase
(content overflowing the slide box, decorative frames colliding with text) are invisible when
reading the CSS and obvious in a render.

## Architecture

### The theme is the contract

`assets/deck.css` owns all visual design. A deck's `index.html` is **pure composition**: it declares
`<section>` elements and applies predefined classes. Never write per-deck CSS inside a deck file. If
a talk needs a new layout, add a reusable class to `deck.css` so every future deck inherits it.

The theme follows the omatheusmesmo identity (Torra palette, Recursive as the only family; the
source of truth is `DESIGN.md` in the brand repo). Colour carries meaning, so keep the roles:

- **Crema** `#ecc58a`: the one highlight per slide (`em`, the `.answer` word, the `.now` step, the
  `.url`, the progress bar). Nothing decorative is crema; the one exception is the faint full-bleed
  glow behind `.question` and `.bonus`, the scene change.
- **Mint** `#8fd6bd`: the prompt, so the `❯` before each `.kicker` and the list dashes.
- **Line** `#463f52` and **Panel** `#26212c`: rules, card frames and keycaps.
- **Dim** `#a79db4`: supporting text, numbers and labels.
- Recursive has no italic axis, so emphasis is colour, never a faux italic. Headings use `MONO 0,
  CASL 0.9` at weight 900; labels and code use `MONO 1`.

The class vocabulary a deck composes from:

| Class | Applies to | Purpose |
| --- | --- | --- |
| `.kicker` | div, first child of a section | the pane title: a mono `❯ LABEL` set into the top border of the slide frame |
| `.cover` | section | oversized `h1`, enables the `.byline` block; add `.wide` when the title has a long word, such as an API name, or `.long` when it has more than six words |
| `.person` | div | speaker slide: `.avatar` (with nested `img` + `.handle`) and a `ul` of credentials |
| `.answer` | section | one huge word in `h1` plus a `.sub` thesis line |
| `.question` | section | the turning-point question, with a giant `.mark-q` glyph |
| `.qa` | section | numbered `ol` of questions for the Q&A session |
| `.duo` | div | two-column comparison, each column a `.col` with `h3` + `ul` |
| `.takeaways` | div | three-card grid, each card a `.card` with `.num` + `h3` + `p` |
| `.stats` | div | three-figure proof, each `.stat` with a big `.figure` + `.label`; date the data in the `.sub` below |
| `.code` | pre | code or terminal output, alone or inside a `.duo` column: `b` stands out, `b.now` is the crema highlight, `i` is the mint prompt |
| `.qr` | section | closing take-home: `.qr-layout` with text and `.url` on the left, `.qr-code` with the SVG on the right |
| `.shot` | section | screenshot slide: `.shot-layout` with text on the left and a `.screen` on the right, holding one `img` per theme (`data-mode="dark"` and `data-mode="light"`); `.shot.wide` puts the title on top and gives a wide capture the whole slide |
| `.qr.pair` | section | closing with two destinations: a `.qr-pair` with two `.card`, each an SVG code, an `h3` and a `.url` |
| `.bonus` | section | closing slide, uses `.steps` for the mono pipeline chips |
| `.lab` | div | two columns for the live machine: text and controls on the left, a `.crt` screen on the right; `.wide` gives the room to the left column. See "The live machine" |
| `.keys` / `.bytes` / `.plugs` / `.bits` + `.meanings` / `.registers` / `.listing` / `.moments` / `canvas.plot` / `.live-count` | inside a `.lab` or alone | the controls and displays of the live machine |
| `.sub` / `.lede` | p | muted supporting line / larger emphasis line |
| `.fragment.fade-up` | any | reveal-on-click, custom easing defined in `deck.css` |
| `<em>` | inline | paints a span in crema, the one highlight per slide, used inside every `h1` / `h2` |

### Slide geometry

Every deck calls `Reveal.initialize` with `width: 1280, height: 720`, so all sizing in `deck.css`
is in that fixed coordinate space, not viewport units. Reveal scales the whole thing to fit.
Sections carry `box-sizing: border-box` with `padding: 40px 92px 64px`, and `section::before` draws the TUI pane frame inset from the slide edges (the `.deck-footer` is the tmux-style status bar below it); removing that box-sizing makes every
slide overflow horizontally.

Keep the `Reveal.initialize` config identical across decks so slide numbering, transitions, and the
notes plugin behave the same everywhere.

### The live machine

`assets/live-machine.js` runs a real NES emulator inside the slides: Java classes compiled to WebAssembly
(`assets/selfmat-nes/machine.js` and `machine.js.wasm`) playing a game made for the talk (`piu.nes`). Load it with
a classic script after `Reveal.initialize`. There is one machine: every slide that uses it starts with a fresh
cartridge, and the script does nothing in speaker view or over `file://`, where the still picture stays.

| Attribute | Where | Effect |
| --- | --- | --- |
| `data-machine` | section | turns the machine on: `play`, `step` (CPU), `beam` (screen), `trace` (one press of A) or `bits` (no game) |
| `data-pace` | section | starting speed: instructions per second in `step`, seconds per frame in `beam` |
| `data-screen` | canvas in `.crt` | the picture; `data-screen="beam"` darkens what was not drawn yet |
| `data-memory` / `data-wave` | canvas `.plot` | the 2 KB of memory (click to change a byte) / the sound |
| `data-byte`, `data-ram`, `data-step` | li in `.bytes` | minus and plus for a byte of the game (symbols of `piu.asm`) or of memory (hex) |
| `data-plug` | button in `.plugs` | unplugs `picture`, `sound`, `clock` or `pad` |
| `data-action` | button | `reset`, `step`, `pace`, `goto`, `sound`, `follow`, `measure`, `crash` |
| `data-register`, `data-listing`, `data-variable`, `data-cycles`, `data-beam`, `data-moment`, `data-speed`, `data-poked` | any | live values |

Clicking the screen plays (arrows and space); Esc, a click outside or a slide change gives the keyboard back to
reveal. PageUp and PageDown always reach reveal, so the clicker works.

The outputs are committed, so the site still has no build step. To change the game or the Java side, edit
`um-computador-dentro-do-java/machine/` and run its `build.sh`, which explains what it needs.

### The full-bleed accent tint

`.question` and `.bonus` sections deliberately have **no background of their own**. The crema glow is
painted by `.reveal-viewport::before` and switched on with
`:has(section.present.question)` / `:has(section.present.bonus)`. A background set on the section
itself only fills the 1280x720 slide box and shows visible edges against the viewport.

### Bilingual decks

Each talk folder holds the same deck twice: `index.html` (Portuguese, served at `/<slug>/`) and
`en.html` (English, at `/<slug>/en.html`). They must stay structurally identical, same sections in
the same order, differing only in text. The `.lang` block in `.deck-footer` cross-links them, with
the current language as `<b>` and the other as `<a>`.

When editing slide content, **change both files in the same pass**. A change landing in only one
language is the most likely regression in this repo.

### The talk index

The home page is bilingual: `index.html` (PT) and `en.html` (EN) are thin pages that call
`renderTalks("pt")` / `renderTalks("en")`. The `TALKS` array and the renderer live in
`assets/talks.js`, loaded with a classic `<script src>`, not fetched from a JSON file. That is
deliberate: a classic script keeps the index working over `file://` with no server, and a single
registry means a talk is never listed in one language and forgotten in the other.

Each entry needs `slug`, `date`, `title`, `summary`, `speakers`, and optionally `tag`. `title`,
`summary` and `speakers` accept either a plain string or `{ pt, en }`; use `{ pt, en }` for anything
that differs between languages. The renderer builds `/<slug>/` and `/<slug>/en.html` links from the
slug, so the folder name and slug must match. The PT index links each title to the PT deck and the EN
index links it to the EN deck.

### Adding a talk

1. `cp -r demo my-new-talk`
2. Edit both `index.html` and `en.html` inside it.
3. Prepend an entry to the `TALKS` array in `assets/talks.js`, with `title` and `summary` in both
   languages.
4. Update the `og:` tags in the `<head>` of both files. Networks do not run JavaScript, so these tags are
   written by hand in each page, and their pictures live in `assets/share/`.

`demo/` is the canonical template and doubles as the POC that navigation works. Keep it in sync with
the class vocabulary: when you add a layout to `deck.css`, demonstrate it in `demo/`.

### Deployment

GitHub Pages serves `main` at `/ (root)`. `.nojekyll` disables Jekyll processing. A push republishes;
there is no workflow file and none is needed.

## Content conventions

- **No em dashes or en dashes** anywhere in prose, in any language. Use commas, colons, parentheses,
  or restructure the sentence. This applies to slide copy, the README, and commit messages.
- Portuguese decks keep technical terms in English (pull request, review, meetup, CFP).
- Every slide carries an `<aside class="notes">` with speaker guidance and timing. Preserve and
  update these when editing a slide; they are part of the deliverable, not scaffolding.
- Slides are deliberately sparse. Resist adding bullet points to a slide that has one line on it.

## Light and dark

Every page loads `assets/theme.js` in `<head>`, right after the `theme-color` meta, so the theme is
set before the first paint. It follows the system until the viewer picks one; the choice is saved
in `localStorage` (`om-theme`). The switch is a `[data-theme-toggle]` button: in the index status
bar next to PT/EN, and in each deck footer after the language. In a deck, the T key toggles too.

Light mode only swaps tokens under `:root[data-theme="light"]` in `deck.css` and `site.css`:
Paper ground, Crema Print (#8a5a12) as the one highlight, darker mint and lilac that pass AA on
paper. Never hardcode a colour in a slide or rule; use the tokens so both themes keep working.
A new deck copied from `demo/` already has the script and the button.

## External dependencies

Decks load reveal.js 5.1.0 from jsDelivr. The only typeface, Recursive, is self-hosted in `assets/fonts/`. Speaker photos are local in
`assets/`. See the README for how to vendor reveal.js when presenting offline.
