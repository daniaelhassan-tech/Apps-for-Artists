# Ultramarine — Design System

_Locked spec. Phase B2 of `docs/plans/game-progression-goal.md`. Source of truth for every visual artifact the app or its docs ships._

_Decided 2026-05-21 by Dania via [`designsystem-picker.html`](./designsystem-picker.html). The picker remains in the repo as rationale archive; this file is the single source of truth from here forward._

---

## 1. Palette

**Carder Set** — the Mark Carder oil-painter's palette as UI tokens, on a true raw-canvas neutral. Vibrant but not electric. The background was tightened from the picker's initial `#FAF3E2` to `#F1ECE0` to read as canvas, not Naples Yellow.

| Token         | Hex       | When to use                                                                                                                      |
| ------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `ink`         | `#1A1A18` | Primary body text, primary icon stroke, hard outlines.                                                                           |
| `ink-soft`    | `#4B4842` | Body text on paper, secondary copy.                                                                                              |
| `ink-quiet`   | `#8A8479` | Labels, captions, contextual chips, placeholder text.                                                                            |
| `paper`       | `#F1ECE0` | The canvas. App background. The default surface.                                                                                 |
| `paper-warm`  | `#E5DECF` | Card backgrounds, hint cards, hover states. Sits one step down from `paper`.                                                     |
| `accent`      | `#1E2D8F` | The Ultramarine. CTAs, target swatches, links, the live "you are here" mark.                                                     |
| `accent-deep` | `#13205F` | Hover/pressed states on `accent`. Icon-on-accent. Stacked-paper shadows on swatch cards.                                         |
| `warm`        | `#E5311D` | The Cadmium Red. Used sparingly — celebration moments, stamps, the rare "this matters" call-out. Never the default action color. |
| `line`        | `#D4CDB8` | Section dividers, card borders.                                                                                                  |
| `line-soft`   | `#E2DBC8` | Inner dividers inside cards.                                                                                                     |

**Usage rules:**

- `accent` is the only color that announces. Every other UI element sits in the ink/paper continuum.
- `warm` appears at most once per screen. It is reserved for moments the player did something — never as a hover state, never as a structural element.
- A swatch in the player's collection uses its own pigment color, not these tokens. The token set is for chrome; pigment colors live in `@afa/paint-data` and render at their actual hex.
- No pure black, no pure white. `#1A1A18` and `#F1ECE0` are the extremes.

---

## 2. Typography

**Manrope** — single family throughout. No serif, no monospace. Picked 2026-05-22 per Dania's call: the body register should be calmer than a system sans default and not break the calm with a monospace numeric face. Manrope's tabular-figures support handles numerals without needing a second family.

| Use                                               | Stack                                                                 | Weight | Notes                                                                                                                      |
| ------------------------------------------------- | --------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------- |
| Display (headings, chapter titles, target labels) | `'Manrope', -apple-system, BlinkMacSystemFont, system-ui, sans-serif` | 700    | Letter-spacing `-0.015em` at sizes ≥ 24px. Line-height 1.1.                                                                |
| Body                                              | `'Manrope', -apple-system, BlinkMacSystemFont, system-ui, sans-serif` | 400    | Line-height 1.5. Size 16–17px minimum.                                                                                     |
| Body-emphasis (the hint sentence, near-miss copy) | `'Manrope', -apple-system, BlinkMacSystemFont, system-ui, sans-serif` | 500    | Regular weight bumped to 500 for the in-play hint. No italic, no serif — calm-register voice stays in the sans family.     |
| Numerals (date labels, attempt count, ratings)    | `'Manrope', -apple-system, BlinkMacSystemFont, system-ui, sans-serif` | 600    | `font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums;` — tabular so digits don't dance. Same family as body. |
| Caption labels                                    | `'Manrope', -apple-system, BlinkMacSystemFont, system-ui, sans-serif` | 700    | 11px, `text-transform: uppercase; letter-spacing: 0.08em;`. The little "target" / "your mix" tags.                         |

**Type scale** (use these sizes, don't invent new ones):

| Token       | Px  | Used for                                                                       |
| ----------- | --- | ------------------------------------------------------------------------------ |
| `display-l` | 32  | First-run hero, paywall headlines                                              |
| `display-m` | 24  | Chapter titles, screen headlines                                               |
| `display-s` | 20  | Section headings inside a screen                                               |
| `body-l`    | 17  | Body copy default                                                              |
| `body-m`    | 15  | Card body, hint text                                                           |
| `body-s`    | 13  | Captions, contextual labels                                                    |
| `caption`   | 11  | Uppercase-tracked labels (`letter-spacing: 0.08em; text-transform: uppercase`) |
| `num`       | 14  | Inline numeric readouts                                                        |
| `num-l`     | 22  | Score moments, rating display                                                  |

---

## 3. Spacing

**Tight** — `4 · 8 · 12 · 20 · 32 · 48`. Roughly 25% less whitespace than Generous. Suits the dense in-mode HUD; still has breathing room on the home screen.

| Token     | Px  | Used for                                                |
| --------- | --- | ------------------------------------------------------- |
| `space-1` | 4   | Inline gap (chip + label, icon + text)                  |
| `space-2` | 8   | Adjacent UI elements                                    |
| `space-3` | 12  | Tight section padding, hint-card padding                |
| `space-4` | 20  | Card padding, screen edge padding                       |
| `space-5` | 32  | Section vertical rhythm                                 |
| `space-6` | 48  | Hero-to-content separation, screen-top to chapter title |

Touch targets are ≥ 44px regardless of spacing scale.

---

## 4. Motifs

Three canonical motifs. Everything else from the picker (brushstroke borders, hand-numerals, margin-sketch hint, stamp, torn edge, studio stains) is **rejected** for v1 to keep the language tight. Revisit when a screen needs more than these three.

### Dollop UI shapes

Asymmetric blobs for tappable pigment chips and saved swatches. **Never** perfect circles or perfect rectangles. The asymmetry is the signal that this is matter, not abstraction.

```css
.dollop {
  width: 56px;
  height: 56px;
  background: var(--accent);
  border-radius: 60% 40% 55% 45% / 50% 60% 40% 50%;
  position: relative;
}
.dollop::after {
  content: '';
  position: absolute;
  inset: 8px 10px 12px 8px;
  background: var(--accent-deep);
  opacity: 0.4;
  border-radius: 55% 45% 60% 40% / 45% 55% 50% 50%;
}
```

Used for: pigment chips in the dock, saved swatches in the collection, the "current pigment" indicator. Vary the corner-radius pattern slightly between instances so no two dollops look identical — even ~5% variance reads as hand-mixed.

### Swatch-card target

The target color and all saved colors render as small paper-card swatches with a soft layered-paper shadow. Conveys "this is a thing you can hold" without skeuomorphism.

```css
.swatch-card {
  background: var(--accent); /* or any pigment color */
  border-radius: 4px;
  box-shadow:
    0 2px 0 var(--paper-warm),
    0 8px 0 -3px var(--accent-deep);
}
```

Used for: target color on the home screen and in-mode header, every saved color in the collection, the post-session reward swatch. The shadow gives a `~6–8px` apparent thickness — like a paint chip you could pick up.

### Paper-grain background

Subtle radial-dot noise applied to the `paper` surface. Adds tactility without competing with content. Should be barely perceptible at first glance — closer to natural paper texture than "decorative pattern."

```css
.paper-grain {
  background-color: var(--paper);
  background-image:
    radial-gradient(rgba(26, 26, 24, 0.05) 1px, transparent 1px),
    radial-gradient(rgba(26, 26, 24, 0.03) 1px, transparent 1px);
  background-position:
    0 0,
    7px 11px;
  background-size:
    13px 13px,
    17px 17px;
}
```

Used for: the app's root background under all content. Not on cards (which sit on `paper-warm`, clean). Not in the in-mode mixing canvas (the fluid surface owns that). Toggle-able if it ever degrades performance on lower-end Android — the visual cost is small enough to drop without breaking identity.

---

## 5. Iconography

**Hand-drawn, even stroke.** Open paths, generous round caps and joins, single 1.8px stroke weight. No fills. Reads as drawn-by-someone-who-cares.

Standard SVG defaults for every icon:

```svg
<svg viewBox="0 0 24 24" fill="none" stroke="#1A1A18" stroke-width="1.8"
     stroke-linecap="round" stroke-linejoin="round"> ... </svg>
```

Canonical icon set (these eight ship at launch; add only after the set is too small to express something the UI needs):

| Name            | Use                                                       |
| --------------- | --------------------------------------------------------- |
| `palette-knife` | The mix tool. App icon supporting mark. Mix button.       |
| `swatch`        | A saved color. Collection screen. Swatch-card identifier. |
| `target`        | A target color in a round. Round headers.                 |
| `lock`          | A locked chapter or constraint.                           |
| `check`         | A clear (successful round). Chapter completion.           |
| `plus`          | "Save this swatch." "New collection page."                |
| `gear`          | Settings. Single use — bottom-of-screen settings tap.     |
| `home`          | Return-to-home affordance.                                |

**Known issues to fix during implementation:**

- The minimal-line variant of `palette-knife` and `gear` (which we didn't ship) was misreading as a feather and a sun respectively. When implementing the hand-drawn `palette-knife`, ensure the blade is rendered as a clear parallelogram (not a leaf shape) with the handle as a visibly thicker stub. When implementing `gear`, the 8 radial teeth must be drawn as small trapezoids attached to the perimeter circle — not as 8 detached short lines (which read as a sun).

---

## 6. Voice &amp; tone

**Warm gallerist (precise).** Soft, specific, never exclaims. The picker's draft was slightly too long; the locked variant is tighter — short sentences, no em dashes, no rhetorical flourishes. The pace is the calm of someone who has seen a lot of paintings.

Rules:

- **Short sentences.** Default to one clause. Two if the second sentence adds a specific piece of information.
- **No em dashes.** Use commas, periods, or rewrite.
- **No exclamation marks.** Ever, including in celebration moments.
- **No "you" lectures.** "Brightness first." not "You should work on Brightness first."
- **Precise verbs.** "Settled." "Warmer." "Cleared." Not "good job" or "way to go."
- **The numbers do their share.** When ΔE or a level count appears, the copy doesn't need to also describe the situation. "Cleared." next to "ΔE 2.1" says enough.

### Standard-moment copy

| Moment                                            | Copy                          |
| ------------------------------------------------- | ----------------------------- |
| Daily-return greeting                             | _Today's target waits._       |
| Round clear (success)                             | _Cleared. The blue settled._  |
| Near-miss (ΔE between threshold and 2× threshold) | _A touch warmer._             |
| Drift (off by more than 2× threshold)             | _Cool of target._             |
| Locked content (tapped a locked chapter)          | _Brightness first._           |
| Paywall (tapped a Studio-tier item)               | _Glaze is in the Studio set._ |
| Empty state (first-launch, no rounds yet)         | _Pick a pigment to begin._    |
| Constraint-mode entry                             | _No black this round._        |

Variants are encouraged for the round-clear, near-miss, and drift moments — keep the same structure (one short sentence, axis-specific verb) and vary by which axis dominated. E.g.:

- _Cleared. The hue settled._
- _Cleared. The chroma settled._
- _A touch lighter._
- _A touch deeper._
- _Warm of target._
- _North of target._ (for hue)

---

## 7. In-app glossary

The canonical word for each concept. Aliases are retired — the app sounds like one app.

| Concept                                                                   | Canonical         | Notes                                                                              |
| ------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------- |
| Mixing tool                                                               | **palette knife** | Painter's word. Never "knife" alone (aggressive), never "spatula" (kitchen).       |
| A blob of paint                                                           | **dollop**        | Has the right weight and motion. The verb form: "drop a dollop" / "add a dollop."  |
| A saved color the player made                                             | **swatch**        | Standard painter's term. Never "chip" (hardware-store).                            |
| One play                                                                  | **round**         | Travels across tenses and modes.                                                   |
| A teaching stage (Brightness / Hue / Chroma / multi-axis / no-black)      | **chapter**       | Headspace-adjacent register; calmer than "level."                                  |
| A successful round at threshold                                           | **clear**         | "Three clears in Brightness." Verb: "to clear a round."                            |
| When a single axis crosses below threshold                                | **lock-in**       | The per-axis success moment. Distinct from "clear" (which is for the whole round). |
| When the mix is far from target                                           | **drift**         | Reusable as verb: "you're drifting cool." Neutral, not punitive.                   |
| The artifact of saved swatches                                            | **collection**    | Owned by the player. "Palette" is overloaded with the tool surface.                |
| The pedagogical sequence (value → hue → chroma → multi-axis → constraint) | **the spine**     | Project-internal term. May want to revisit if user-testing reads it as anatomical. |
| The mix verb                                                              | **mix**           | Reserve "knead" for the impasto / fully-mix vortex moment.                         |
| Add-pigment verb                                                          | **add**           | "Add a dollop of Cadmium Yellow." Noun and verb compose cleanly.                   |

---

## 8. Component templates

Reusable templates that combine the above tokens. These are not all the components — they're the ones that recurred across the Phase D mocks and need a canonical reference.

### `<HintCard>` — near-miss / locked / paywall

```html
<div class="hint-card">
  <div class="ctx">Near-miss</div>
  <div class="body">A touch warmer.</div>
</div>
```

```css
.hint-card {
  background: var(--paper-warm);
  padding: var(--space-3);
  border-radius: 8px;
  margin-bottom: var(--space-4);
}
.hint-card .ctx {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ink-quiet);
  font-weight: 700;
  margin-bottom: var(--space-1);
}
```

### `<Stat>` — inline numeric readout

```html
<span class="stat">ΔE <b>2.4</b></span>
```

```css
.stat {
  font-family: var(--num);
  font-feature-settings: 'tnum';
  color: var(--ink-soft);
  font-size: 14px;
}
.stat b {
  color: var(--ink);
  font-weight: 600;
}
```

### `<PrimaryButton>` — the bottom-of-screen full-width CTA

```html
<button class="btn-primary">Mix again</button>
```

```css
.btn-primary {
  width: 100%;
  min-height: 44px;
  background: var(--ink);
  color: var(--paper);
  font-family: var(--body);
  font-weight: 700;
  font-size: 17px;
  border: none;
  border-radius: 8px;
}
.btn-primary:active {
  background: var(--accent);
}
```

Note: the active state uses `accent`, not the usual hover-darken pattern. That's the single moment of brightness when the player commits.

### `<PaletteTray>` — the pigment dock

_Decided 2026-05-30 by Dania._ Supersedes the original bottom-left dock (a 4-column × 3-row cluster of swatches with the palette knife and mix-swirl inline to its right). Originated from a Free Mix restyle in Figma; promoted to a shared pattern because it touches every mode (Today's Mix, Practice/Value, Free Mix, Photo Match). Adopted across all modes.

The dock becomes a **full-width tray pinned to the bottom edge**, holding the active palette as a **6-column × 2-row** grid (12 pigments). The tray reads as a shelf the dollops rest on.

```css
.palette-tray {
  /* full-bleed shelf along the bottom edge */
  background: var(--paper-warm); /* NOT pure white — keeps the no-#fff rule */
  border-top: 1px solid var(--line);
  padding: var(--space-4); /* 20 */
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  grid-template-rows: repeat(2, auto);
  column-gap: var(--space-2); /* 8 */
  row-gap: var(--space-1); /* 4 */
  justify-items: center;
}
.palette-tray .dollop {
  width: 48px;
  height: 48px;
} /* dollop motif unchanged — asymmetric radii, never a perfect circle/rect */
```

**Decisions captured (and the one open question):**

- **Surface token.** The Figma draft used pure white (`#ffffff`) with a `#dadada` divider. Both are off-system — §1 forbids pure white and `#dadada` is not a token. Resolved onto `paper-warm` + `line`, which preserves the shelf read without breaking the locked palette.
- **Chip shape stays a dollop.** §4's "never perfect circles or perfect rectangles" still holds — the grid changes, the chip motif does not. (Note: the shipped code currently renders perfect-circle chips, predating this; the tray migration is the moment to bring chips back to the dollop spec.)
- **Tools keep, don't drop.** The palette knife is the canonical mix tool (§7 glossary) and is **not** removed. The knife and mix-swirl relocate out of the grid row to a vertical stack at the **top-right** of the mixing surface, under the reset control, so the bottom shelf is pigments only.

Once signed off: remove the _proposed_ banner, then ship the `PaletteBlock` change (`modes/color-match/src/ColorMatchScreen.tsx`) as a cross-area PR originating from the design worktree, per the design-area ownership rule.

---

## 9. Things explicitly out of scope for v1

- Dark mode. Indigo Dusk in the picker is the candidate when we want it; revisit after launch.
- Light/dark mode auto-switch.
- A second accent color. Two-accent systems pull the eye in too many directions for the calm register.
- Hand-lettered numerals anywhere. Manrope tabular figures handle every numeric display.
- Monospace anywhere. Replaced by Manrope tabular-nums.
- Serif italic for narrative copy. Replaced by Manrope at weight 500.
- Brushstroke-border dividers. Rejected in favor of subtle `line` dividers; the brushstroke read as decorative.
- Animated transitions beyond simple opacity fades and the dollop reveal. Motion design is a separate phase if needed.

---

## 10. Application

Every visual artifact this project ships from 2026-05-21 forward cites this file. The Phase D mocks at `docs/design/progression-research/04-screens-*.html` will be re-skinned to match. Phase F's assembled `docs/design/progression-options.html` ships in this design language. Any future ADR or store-listing graphic uses these tokens.
