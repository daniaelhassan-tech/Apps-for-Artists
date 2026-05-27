# Photo-paint — ideas bucket

Unscoped product ideas surfaced during photo-paint prototype iteration.
None are committed; all are candidates for future planning sessions.
The v1 build plan ([photo-paint-v1.md](./photo-paint-v1.md)) is the
authoritative scope for what ships first.

## Real-painting affordances

The **painting palette** is the artifact the player takes to a real
easel. Everything here strengthens that handoff.

### Photographable real palette + drag recipe cards on top — _Dania, 2026-05-27_

The user takes a photo of their actual mixing palette (the physical
surface they're painting from). The app lets them place / drag the
recipe cards on top of the photo, anchoring each card to its
corresponding mix on the real palette. The artifact becomes a hybrid:
real photo of physical paint + digital recipes pinned where they sit.

Why it matters: when the painter is at the easel, they're looking at
their real palette, not the app. They want to glance at the app, find
the recipe for the color they just touched on the palette, adjust if
needed. The mapping between "this blob of paint" and "this recipe card"
should match the physical layout, not an arbitrary grid.

Open questions:

- Where is the photo taken? Inside the session (after submitting last
  card) or as a separate "set up your palette" step?
- Cards snap to color-similarity on the photo, or pure manual placement?
- Multiple physical palettes per painting (the painter restocks)?

### Comparison strip — region of photo next to mix swatch

For each card, save a small crop of the source photo's cluster region
next to the achieved color. The painter at the easel can hold the
palette card up against the actual canvas region and verify the mix
matches its intended use, not just the abstract target. Solves the
"this looked right on the swatch but is wrong on the canvas" problem.

### Mix-amount scaling

Recipes today show grams as discrete units. Add a "how much do you
need" slider that scales the whole recipe (1g → 1g, or 1g → 50g) and
shows the new amounts in real units (tsp, fl oz, ml). The painter can
pre-mix the right quantity instead of mixing small and running out.

### Mixing order suggestion

Suggest an order to mix the recipes in: usually lightest values first
(easier to keep the palette knife clean), or biggest-area colors first
(less waste). Adapt to the player's medium when we know it.

### Per-card painter annotations

Free-text note per card. "Used a little more umber than the recipe."
"Looked better with a hint of yellow ochre on the canvas." Carry the
notes with the saved painting so the player builds a personal record
of what worked.

### Pigment shopping list

Identify which pigments the painting needed that aren't in the
player's physical stash. Export as a list with brand-agnostic names
(Color Index codes — "PB29" not "Winsor Ultramarine"). Optional
hand-off to retailers; not pushy.

### Lightfastness / drying-time annotations on recipes

Each pigment in `@afa/paint-data` could carry lightfastness rating and
drying-time hint; the recipe shows the lowest-rated pigment's
lightfastness so the painter knows whether this color will hold up in
sunlight or fade in a year. Same for drying — alkyd-on-oil orders matter.

## Mechanic ideas

### Tap-cluster-on-photo to merge or split

Today the player can tap to add a new color. Inverse moves:

- Tap an existing cluster marker to remove that card (don't include
  in palette)
- Long-press → split: the cluster's pixels re-cluster into two finer
  clusters

### Live ΔE preview while taping in mixing

In the embedded ColorMatchScreen mixing view, surface a live ΔE pip
that updates as the player adds pigments. They get faster feedback than
waiting for full reveal.

### Difficulty band per painting

Sort completed paintings by mean ΔE so the player sees their progress
over time. Could feed a "skill tier" that gates the next harder mode.

## Studio Pass scope ideas

Subtle branding for the paid tier. Don't pile features under it; pick
one or two compelling additions.

### Famous works gallery

Already prototyped in the choose-photo screen. Studio Pass unlocks:

- The actual full-resolution image to paint from
- Curator notes about the original (palette context, technique notes)
- The artist's recorded pigment list, if known
- Comparison: your palette vs. the artist's palette, scored

### Expanded pigment library

Studio Pass unlocks an additional ~30 pigments beyond the starter 12.
Surfaces in the "add a paint" flow when a photo extracts a color the
free palette can't reach.

### Print / export the painting palette as PDF

Studio Pass adds a "print" action on the reward screen. PDF version
of the painting palette with recipes, value chips, and pigment list.
Real-world artifact for the painter.

## Out-of-scope-but-thinking-about-it

### Cross-mode integration with color-match-game

A "practice mode" inside photo-paint: tap a card on the deck to drill
that color in color-match-game without committing it to the painting
palette. Useful for a player who wants to practice mixing the color
before locking it in.

### Saved paintings accessible from a Gallery mode

The photo-paint mode owns `savedPaintings` today. A future Gallery
mode could surface the same artifact across all modes — every
painting the player has ever made, regardless of which mode created it.
Implies `savedPaintings` migrates from photo-paint state to a
shared player-state slot in game-shell.
