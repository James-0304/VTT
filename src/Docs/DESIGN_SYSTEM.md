# QuestBoard: Design System

Stack target: Angular + SCSS + Bootstrap 5.3 (themed through Sass variables, not overridden with `!important`).

> **Palette note:** you gave `#BC6FF`, which is 5 hex digits and not a valid colour. This document assumes **`#BC6FFF`**. If you meant something else, change one token (`--qb-violet`).

---

## 1. Direction

**Vice City after dark.** The interface is a night-time boulevard: a deep navy sky, signs that are either lit or off, and one low sunset on the horizon. Colour is information, not wallpaper.

### What we are avoiding (and the replacement)

| Common generated-UI habit | QuestBoard rule |
|---|---|
| Purple-to-pink gradient on everything | Gradients exist in **one** place: the Horizon band. Buttons, text, and cards are flat colour. |
| Glowing everything / glassmorphism | **Glow means live.** Only things that are active right now glow: a live session, the focused control, the active scene. If everything glows, nothing is live. |
| Identical rounded cards, soft grey shadow | Quests are **notice tickets** with notched edges. Panels use a 1 px line, not a shadow. Raised elements use a hard offset shadow. |
| Tracked-out ALL-CAPS labels above every heading | Sentence case everywhere. No eyebrow labels. |
| One word of a headline recoloured | Headlines are one colour. |
| `→` on every link and button | Buttons name the action: "Apply to campaign". |
| Emoji as icons, dice and sword clip-art | One consistent line icon set (Lucide), 1.75 px stroke, plus real dice faces drawn as SVG. |
| Fade-and-slide-up on every section | One orchestrated entrance on the landing page, plus motion that answers an action (a die tumbling, a quest changing column). |

### The memorable thing

The **Quest Board** page. Its header is a lit sign: outlined display type in cyan with a single flamingo accent line. It is the only place the sign glow appears on a static page. Everything else stays quiet so that this and the live indicator carry meaning.

---

## 2. Colour

### 2.1 Core palette (from the brief)

| Token | Name | Hex | Role |
|---|---|---|---|
| `--qb-night` | Night | `#080F2B` | Page background |
| `--qb-flamingo` | Flamingo | `#FF5CAB` | Primary action, selection, the player's own things |
| `--qb-cyan` | Neon cyan | `#00F0FF` | Live state, links, out-of-character, information |
| `--qb-violet` | Ultraviolet | `#BC6FFF` | Game Master authority: GM badge, GM tools, scenes |
| `--qb-amber` | Sunset amber | `#FFB86B` | Rewards, XP, warnings, active quests |

### 2.2 Neutrals (derived from Night so they never look grey)

| Token | Hex | Use |
|---|---|---|
| `--qb-surface-1` | `#0E1738` | Panels, sidebar, top bar |
| `--qb-surface-2` | `#162049` | Raised panels, inputs, popovers |
| `--qb-surface-3` | `#1F2B5E` | Hover, selected rows |
| `--qb-line` | `#2A3566` | 1 px borders and dividers |
| `--qb-text` | `#F2EEFF` | Primary text |
| `--qb-text-muted` | `#A8B0D6` | Secondary text |
| `--qb-text-faint` | `#7C85B3` | Placeholders, disabled (not for essential text) |

### 2.3 Status colours

The palette has no green or red. Two functional colours are added so that success and failure are never confused with the brand pink.

| Token | Hex | Use |
|---|---|---|
| `--qb-success` | `#3DFFA2` | Completed, confirmed, saved |
| `--qb-danger` | `#FF4B4B` | Failed, destructive, errors (hotter and redder than flamingo) |

**Quest status mapping** (always colour + icon + text label, never colour alone):

| Status | Colour | Icon |
|---|---|---|
| Draft | `text-muted` | `file-pen` |
| Available | cyan | `scroll` |
| Active | amber | `swords` |
| Completed | success | `circle-check` |
| Failed | danger | `circle-x` |
| Expired | `text-faint` | `hourglass` |

**Chat channels:** in-character = flamingo name tag on a `surface-2` bubble, set in the body typeface at larger size. Out-of-character = cyan name tag, smaller, muted bubble. GM narration = violet left rule.

### 2.4 Contrast (approximate, against Night `#080F2B`; verify final values with a checker)

| Colour | Ratio | Passes |
|---|---|---|
| Text `#F2EEFF` | ~16:1 | AAA |
| Muted `#A8B0D6` | ~8.8:1 | AAA |
| Flamingo | ~6.6:1 | AA text, AAA large |
| Cyan | ~13:1 | AAA |
| Violet | ~6.2:1 | AA |
| Amber | ~11:1 | AAA |

- Text on a flamingo, cyan, violet, or amber **fill** is Night, never white.
- On `surface-2`, recheck violet and flamingo for small text; use `text` colour for body copy and keep brand colours for fills, icons, and large text.

### 2.5 The Horizon (the only gradient)

```scss
$horizon: linear-gradient(180deg, #080F2B 0%, #3A1B6B 38%, #BC6FFF 58%, #FF5CAB 76%, #FFB86B 100%);
```

Used on: landing hero background and the 404 page. A striped sun (horizontal bars that thin toward the bottom) sits on it. Never behind data, forms, or the game room.

---

## 3. Typography

| Role | Family | Weights | Where |
|---|---|---|---|
| Display | **Unbounded** | 600, 800 | Page titles, campaign titles, the Quest Board sign |
| Text | **Instrument Sans** | 400, 500, 600 | All body, forms, tables, chat |
| Numerals | **Spline Sans Mono** | 500, 700 | Dice results, roll formulas, stat blocks only |

Load with `font-display: swap`; self-host via `@fontsource` so Vercel does not depend on a third-party CDN.

Fallbacks: `'Unbounded', 'Arial Black', sans-serif` · `'Instrument Sans', system-ui, sans-serif` · `'Spline Sans Mono', ui-monospace, monospace`.

### Type scale (1.25 ratio, 16 px base)

| Token | Size / line height | Family | Use |
|---|---|---|---|
| `display-xl` | 48 / 52, `-0.02em` | Display 800 | Landing hero, Quest Board sign |
| `h1` | 36 / 42 | Display 600 | Page title |
| `h2` | 28 / 34 | Display 600 | Section |
| `h3` | 22 / 28 | Text 600 | Panel title |
| `body-lg` | 18 / 28 | Text 400 | In-character chat, scene narration |
| `body` | 16 / 24 | Text 400 | Default |
| `small` | 14 / 20 | Text 400 | Meta, OOC chat |
| `caption` | 12 / 16 | Text 500 | Timestamps only |

Rules:
- Line length 45 to 75 characters for narration and descriptions (`max-width: 68ch`).
- Display type is wide: keep titles short; wrap, never shrink below 28 px on mobile.
- Left-aligned everywhere. Centre only the landing hero and empty states.
- Sentence case. No uppercase transform anywhere.
- Scene narration uses `body-lg` with 1.6 line height so it reads like a story, not a form.

---

## 4. Space, shape, elevation

**Spacing:** 4 px base. Tokens: 4, 8, 12, 16, 24, 32, 48, 64.

**Shape (deliberately different by role):**

| Element | Radius | Why |
|---|---|---|
| Buttons, inputs, chips | 6 px | Tight, tool-like |
| Panels | 10 px | Containers |
| Quest ticket | 0 with notched corners | A pinned notice |
| Avatars | Circle | People |
| Dice tray | 14 px | Tactile object |

**Quest ticket notch:** corner cut-outs made with a CSS mask, not images.

```scss
.quest-ticket {
  --notch: 12px;
  background: var(--qb-surface-2);
  mask: radial-gradient(circle var(--notch) at 0 0, #0000 98%, #000) top left,
        radial-gradient(circle var(--notch) at 100% 0, #0000 98%, #000) top right,
        radial-gradient(circle var(--notch) at 0 100%, #0000 98%, #000) bottom left,
        radial-gradient(circle var(--notch) at 100% 100%, #0000 98%, #000) bottom right;
  mask-size: 51% 51%;
  mask-repeat: no-repeat;
}
```

**Elevation:** no blurred drop shadows.

| Level | Treatment |
|---|---|
| Flat panel | `1px solid var(--qb-line)` |
| Raised (menus, popovers) | border + `4px 4px 0 #04081A` hard offset |
| Live / focused | border in cyan + `0 0 0 3px rgb(0 240 255 / .35)`; the **live** glow is the only blur |

---

## 5. Tokens in code

```scss
// styles/_tokens.scss
:root {
  --qb-night: #080F2B;
  --qb-surface-1: #0E1738;
  --qb-surface-2: #162049;
  --qb-surface-3: #1F2B5E;
  --qb-line: #2A3566;

  --qb-flamingo: #FF5CAB;
  --qb-cyan: #00F0FF;
  --qb-violet: #BC6FFF;
  --qb-amber: #FFB86B;
  --qb-success: #3DFFA2;
  --qb-danger: #FF4B4B;

  --qb-text: #F2EEFF;
  --qb-text-muted: #A8B0D6;
  --qb-text-faint: #7C85B3;

  --qb-font-display: 'Unbounded', 'Arial Black', sans-serif;
  --qb-font-text: 'Instrument Sans', system-ui, sans-serif;
  --qb-font-num: 'Spline Sans Mono', ui-monospace, monospace;

  --qb-radius-control: 6px;
  --qb-radius-panel: 10px;
  --qb-glow-live: 0 0 0 1px var(--qb-cyan), 0 0 16px rgb(0 240 255 / .45);
}
```

### Bootstrap theming (override before importing Bootstrap)

```scss
// styles/_bootstrap-theme.scss
$body-bg: #080F2B;
$body-color: #F2EEFF;
$primary: #FF5CAB;
$secondary: #1F2B5E;
$info: #00F0FF;
$warning: #FFB86B;
$success: #3DFFA2;
$danger: #FF4B4B;
$light: #F2EEFF;
$dark: #0E1738;

$font-family-sans-serif: 'Instrument Sans', system-ui, sans-serif;
$headings-font-family: 'Unbounded', 'Arial Black', sans-serif;
$headings-font-weight: 600;
$headings-color: #F2EEFF;

$border-color: #2A3566;
$border-radius: 6px;
$border-radius-lg: 10px;
$card-bg: #0E1738;
$card-border-color: #2A3566;
$input-bg: #162049;
$input-color: #F2EEFF;
$input-border-color: #2A3566;
$input-focus-border-color: #00F0FF;
$input-focus-box-shadow: 0 0 0 3px rgb(0 240 255 / .35);
$input-placeholder-color: #7C85B3;
$btn-color: #080F2B;          // text on filled buttons is Night
$link-color: #00F0FF;
$link-hover-color: #F2EEFF;
$modal-content-bg: #162049;
$dropdown-bg: #162049;
$enable-shadows: false;
$enable-gradients: false;

@import 'bootstrap/scss/bootstrap';
```

Rules for using Bootstrap here:
- Use the grid, utilities, modal, dropdown, offcanvas, toast, and form controls.
- **Do not** ship the default Bootstrap card look. Wrap content in the QuestBoard `Panel` and `QuestTicket` components.
- Do not use the stock `btn-outline-*` variants; use the button set in section 6.

---

## 6. Components

### Buttons

| Variant | Look | Use |
|---|---|---|
| Primary | Flamingo fill, Night text | One per view: Apply, Publish, Save |
| Secondary | `surface-3` fill, text colour | Cancel, Back |
| GM action | Violet fill, Night text | GM-only commits: Publish scene, Start session |
| Quiet | No fill, text colour, underline on hover | Tertiary |
| Danger | Danger fill, Night text | Delete, Remove player. Always confirmed in a modal |

Height 40 px (48 px on touch layouts). Pressed state moves 1 px down. Hover raises brightness 8%; no scale animation. Disabled uses `text-faint` on `surface-2` with `aria-disabled`, and the tooltip explains why.

### Form fields
`surface-2` fill, 1 px `line` border, label above in `small` weight 600, helper text below in muted, error text below in danger with an icon. Focus ring is the cyan ring from the tokens. Validation happens on blur and on submit, and error messages say what to change ("Password needs at least 10 characters").

### Panel
`surface-1`, 1 px line, 10 px radius, 24 px padding, title in `h3`. No shadow.

### Quest ticket (Quest Board)
Notched ticket with: title (`h3`), status chip, difficulty as filled pips (not stars), reward chips in amber (XP, gold, item), objective progress as a segmented bar with one segment per objective, and assigned avatars. Segment colour follows status. Clicking opens a side panel with the full quest and objectives. The board is four columns by status on desktop and tabs on mobile.

### Status chip
Pill, 24 px tall, tinted background at 16% of the status colour, 1 px border in the status colour, icon + label.

### Character sheet
Two-column on desktop: identity and portrait on the left; attributes as a stat block in `Spline Sans Mono`; skills, inventory, and background in tabs. A GM review banner (violet rule) appears at the top when status is pending, revision requested, or rejected.

### Dice tray
A dock at the bottom of the game room: die faces d4, d6, d8, d10, d12, d20, d100 drawn as SVG outlines, a formula field, and a roll button. Results render large in mono. A natural 20 and a natural 1 get a text label ("Natural 20"), not only colour. Public rolls show in the log for everyone; GM-only rolls carry a violet "GM only" tag and never reach player clients.

### Chat
Two tabs with distinct styles (see 2.3). Messages from the same author within 2 minutes group together. System lines ("Mara joined", "Scene changed to The Docks") are plain muted text centred in the log. Timestamps appear on hover and focus. Chat log is `role="log"` with `aria-live="polite"`.

### Live indicator
A cyan dot with the **live glow** and the word "Live" next to a session. This is the sign glow's only recurring use, so it reads as "something is happening now".

### Navigation
- **Player app:** top bar with logo, Discover, My campaigns, Characters, Schedule, notifications bell, avatar menu.
- **GM app:** collapsible left sidebar (Dashboard, Campaigns, Quests, Story, Players, Sessions, Reports), violet marker on the active item.
- **Game room:** no global navigation; one "Leave room" action and the room title.

### Toasts and notifications
Toasts name the result and keep the action word from the button that triggered them: button "Publish quest" gives toast "Quest published". Errors persist until dismissed. The notification bell uses a count badge in flamingo with a text-equivalent for screen readers.

### Empty states
Say what belongs here and give the action.

| Place | Copy |
|---|---|
| Discover, no results | "No campaigns match these filters. Clear a filter or browse all open campaigns." |
| Quest Board, empty (player) | "Your Game Master hasn't posted a quest yet. You'll be notified when one appears." |
| Quest Board, empty (GM) | "No quests yet. Create one and assign it to your party." |
| Characters | "You have no characters. Build one to apply to a campaign." |
| Schedule | "No sessions scheduled. Your GM will post dates here." |

### Errors
State what failed and what to do. No apologies, no jokes. Example: "Couldn't reach the server. It may be waking up. Retrying in 5 seconds."

---

## 7. Layout

Grid: 12 columns, 24 px gutter, max content width 1200 px. Breakpoints follow Bootstrap (576, 768, 992, 1200, 1400).

### Game room (desktop, the screen that matters most)

```
+--------------------------------------------------------------------------+
| Room title                      [Live]  4 online          [Leave room]    |
+----------------------------------------------+---------------------------+
|                                              |  Chat   [In-character]    |
|  SCENE STAGE                                 |         [Out-of-character]|
|  Scene title (display)                       |                           |
|  Narration text, body-lg, 68ch               |  message log              |
|  Optional scene image                        |  ...                      |
|                                              |                           |
|  Party strip: avatars + HP/status chips      |  [ message input ]  [Send]|
+----------------------------------------------+---------------------------+
| Dice tray:  d4 d6 d8 d10 d12 d20 d100   [ 2d20kh1+5 ]  [Roll]  [Sheet]    |
+--------------------------------------------------------------------------+
```

Mobile: stage on top, a segmented control switches **Scene / Chat / Dice / Sheet**; the dice tray becomes a bottom sheet.

### Quest Board

```
+--------------------------------------------------------------------------+
|  QUEST BOARD  (lit sign)                   Campaign: Ashes of Palm Bay    |
|  display-xl, cyan outline, flamingo underline                            |
+-----------+----------------+----------------+----------------+-----------+
| Available | Active         | Completed      | Failed         |  filters  |
| [ticket]  | [ticket]       | [ticket]       | [ticket]       |           |
| [ticket]  | [ticket]       |                |                |           |
+-----------+----------------+----------------+----------------+-----------+
```

### GM dashboard
Top row: five stat tiles of different sizes, sized by importance (pending applications is the largest because it needs action). Below: two columns, "Needs your attention" (applications, characters to review, unscored sessions) and "Recent activity". Counts use the numeral face only where they are numbers to compare.

---

## 8. Motion

| Moment | Motion | Duration |
|---|---|---|
| Landing page load | Sign lights up once (opacity steps), sun bars settle | 900 ms, once |
| Dice roll | Die tumbles, lands, number resolves | 700 ms |
| Quest changes column | Ticket slides to new column | 250 ms |
| Scene published | Stage text cross-fades | 300 ms |
| Panels and modals | Opacity + 8 px translate | 150 ms |

Easing: `cubic-bezier(.2, .8, .2, 1)`. No parallax, no looping animation, no hover scale on cards.

```scss
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
```

Dice roll under reduced motion shows the result instantly with the same text label.

---

## 9. Iconography and imagery

- Icons: **Lucide** (`lucide-angular`), 20 px default, 1.75 px stroke, `currentColor`.
- Campaign covers and scene images are user-supplied. Frame them in a 16:9 crop with a 1 px line border and a Night overlay at 0.25 for text legibility; never apply colour filters.
- No stock illustrations, no palm-tree or car clip-art. If decoration is needed, use the striped sun from the Horizon.

---

## 10. Accessibility checklist

- [ ] Visible 3 px cyan focus ring on every interactive element
- [ ] All status, roll results, and chat channels carry text, not colour only
- [ ] Tab order in the game room: stage, chat input, dice tray, sheet
- [ ] Chat log `aria-live="polite"`; dice results `aria-live="assertive"` for the roller only
- [ ] Touch targets 44 px minimum
- [ ] Modals trap focus and return it on close
- [ ] Forms have programmatic labels and error association (`aria-describedby`)
- [ ] `prefers-reduced-motion` and `prefers-contrast` honoured
- [ ] 200% zoom and 360 px width without horizontal scroll

---

## 11. Angular implementation notes

- Folder: `src/styles/{_tokens,_bootstrap-theme,_typography,_components}.scss`, imported once from `styles.scss`.
- Build reusable standalone components: `qb-button`, `qb-panel`, `qb-quest-ticket`, `qb-status-chip`, `qb-dice-tray`, `qb-chat`, `qb-empty-state`, `qb-live-dot`.
- Theme tokens are CSS variables, so Konva stage colours read from `getComputedStyle` rather than duplicated hex values.
- One dark theme only in v1. Light theme is a non-goal; do not half-build it.
