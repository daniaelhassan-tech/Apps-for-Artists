# Photo-paint v1 build plan

Implements [ADR-0005](../adr/0005-photo-paint-mode-shape.md). v1 ships the photo → cards → painting-palette flow without canvas wash. Work is sequenced across area worktrees with explicit dependencies.

## Phase ordering at a glance

```
Phase 0 (foundations) — ships independently to main, in parallel where noted
  ├─ 0a color-engine: snapNearMix        ┐
  ├─ 0b color-engine: describePaletteHarmony  │ all 0a/0b/0c can be parallel
  ├─ 0c color-engine: vocab docs       ┘
  ├─ 0d game-shell: activePalette state slot
  ├─ 0e color-match-game: read dock from activePalette
  └─ 0f color-match-game: ColorMatchScreen accepts externalTarget

Phase 1 (scaffold) — depends on 0d–0f
  └─ 1a mode-builder: empty photo-paint/, smoke test, ALL_MODES registration, photo-paint-game worktree creation

Phase 2 (pipeline) — depends on 0a, 1a
  ├─ 2a image picker + downsample
  ├─ 2b k-means in Lab with elbow selection
  ├─ 2c "too simple" rejection
  ├─ 2d snap-near-mix of clusters → snapped target cards
  └─ 2e card stack ordering (largest-first in v1)

Phase 3 (single-card play) — depends on 0e–0f, 2d
  ├─ 3a embed ColorMatchScreen with externalTarget per card
  ├─ 3b "done" handler → capture achieved color, advance
  └─ 3c card state machine (pending / active / done)

Phase 4 (palette growth) — depends on 0d, 3a
  ├─ 4a always-available "add a paint" affordance
  ├─ 4b library picker UI with gamut-gap-driven recommendation
  └─ 4c on selection: activePalette grows permanently

Phase 5 (painting palette artifact) — depends on 3b
  ├─ 5a painting-palette data model
  ├─ 5b painting-palette UI (palette.jpg + dabs)
  └─ 5c dab-tap → card drill-down with recipe

Phase 6 (reward + scoring) — depends on 0b, 5a
  ├─ 6a session-complete trigger
  ├─ 6b harmony headline + painter-language chips
  └─ 6c per-card color accuracy drill-down

Phase 7 (session lifecycle) — depends on 5a, 6a
  ├─ 7a persist in-flight session in MMKV
  ├─ 7b home-screen resume / start-new affordance
  └─ 7c start-new confirm dialog

Phase 8 (store + tubes) — independent of 1–7, can ship anytime after 0d
  ├─ 8a crop 12 paint-tube assets from source PNG → packages/UI-assets/paint-tubes/
  ├─ 8b wire tube imagery into active-palette dock rendering
  └─ 8c stub store surface listing library pigments not in activePalette
```

## Phase 0 — foundations

Five-to-six small PRs, mostly parallel, each shippable on its own.

### 0a — `color-engine`: `snapNearMix`

**Worktree:** `worktrees/color-engine`
**Branch:** `feat/snap-near-mix`
**Files:** `packages/color-engine/src/snapNearMix.ts` (+ tests)

Pure function. Signature:

```ts
snapNearMix(target: Lab, options: { mixer: ColorMixer; pigments?: Pigment[]; maxDeltaE?: number }): {
  snapped: Lab;
  recipe: MixInput[];
  deltaE: number;
} | null
```

Returns `null` when no recipe lands within `maxDeltaE` (signals "library expansion needed" to caller). The `pigments` option restricts the search to a subset of the full library; omitting it falls back to the full `PIGMENTS` catalog. Built on `findRecipeFor` (existing two-stage brute-force + local-search) with the inner helpers parameterized over a pigment subset.

**Definition of done:** `pnpm verify` green; tests cover (i) in-range target → low ΔE result, (ii) out-of-range + tight bound → null, (iii) pigment restriction respected, (iv) snapped Lab round-trips to its recipe within hex quantization, (v) default `maxDeltaE` rejects clearly-unreachable targets.

### 0b — `color-engine`: `describePaletteHarmony`

**Worktree:** `worktrees/color-engine`
**Branch:** `feat/palette-harmony`
**Files:** `packages/color-engine/src/describePaletteHarmony.ts` (+ tests)

Pure function. Signature:

```ts
describePaletteHarmony(colors: Lab[]): {
  headline: string;             // "A warm, harmonious palette."
  chips: { axis: 'value' | 'hue' | 'chroma'; phrase: string }[];
};
```

Computes three axes:

- **Value** — `L*_max − L*_min`. Bands: narrow / moderate / wide. Phrase pattern: "wide contrast" etc.
- **Chroma** — mean and range of `C* = √(a*² + b*²)`. Bands: muted / medium / bold. Phrase pattern: "medium intensity" etc.
- **Hue** — chroma-weighted hue center and angular spread. Bands: warm-dominant / cool-dominant / balanced. Phrase pattern: "warm tones" etc.

Headline composes 1–2 axis words ("warm, harmonious"). Chip order in output: hue, value, chroma — matches the painter-language rendering in CONTEXT.md.

**Definition of done:** tests cover hand-picked palettes representing each combination of axis bands → expected headline + chips; total label-space coverage ≥ 8 distinct outcomes.

### 0c — `color-engine`: vocabulary documentation

**Worktree:** `worktrees/color-engine`
**Branch:** `docs/color-engine-vocab`
**Files:** `packages/color-engine/README.md` (or top-of-file comment on the harmony function)

Document the value/hue/chroma model — what each axis measures, how it maps to Lab, the painter-language rendering convention. References CONTEXT.md as the source of truth.

### 0d — `game-shell`: `activePalette` player-state slot

**Worktree:** `worktrees/shell-mobile`
**Branch:** `feat/active-palette-state`
**Files:** `packages/game-shell/src/` (player-state shape + MMKV serialization)

Add `activePalette: PigmentId[]` to player state. Initial value: the 12 default pigments (same list color-match-game uses today). Persists via MMKV. Exposes a getter and an `addPigment(id)` mutator. No mode reads or writes the active palette directly through MMKV — only via the game-shell accessor.

**Definition of done:** unit tests for serialization round-trip + addPigment idempotence. Player state is backward-compatible with existing color-match-game saves (falls back to default 12 if the slot is missing).

### 0e — `color-match-game`: read dock from `activePalette`

**Worktree:** `worktrees/color-match-game`
**Branch:** `refactor/dock-from-active-palette`
**Files:** `modes/color-match/src/palette.ts`, `modes/color-match/src/ColorMatchScreen.tsx`

Replace the hardcoded 12-pigment dock with a read from `activePalette` via the game-shell accessor. Behavior unchanged for existing players (their `activePalette` starts at the same 12). No new UX, no new tests beyond confirming the dock still renders the same set on a fresh install.

**Depends on:** 0d.

### 0f — `color-match-game`: `ColorMatchScreen` accepts `externalTarget`

**Worktree:** `worktrees/color-match-game`
**Branch:** `feat/external-target-prop`
**Files:** `modes/color-match/src/ColorMatchScreen.tsx`

Add an optional prop. When supplied, overrides the seeded initialState's target; the rest of the screen behaves identically. Color-match-game's own `GameMode.initialState(seed)` path is untouched. Internal API only — color-match-game does not call this from itself. Photo-paint will.

**Definition of done:** type-level test that the prop is optional and additive; existing color-match-game smoke tests still pass.

## Phase 1 — scaffold

### 1a — `mode-builder`: create `modes/photo-paint/`

**Worktree:** ad-hoc (created and removed for this task) or `worktrees/photo-paint-game` if you're ready to make it permanent.
**Branch:** `feat/photo-paint-scaffold`
**Files:** `modes/photo-paint/` (package.json, src/index.ts, smoke test), `modes/index.ts` (one-line registration)

Use the `mode-builder` subagent. Empty rendering screen. Smoke test that imports and renders the screen. Manifest: title TBD, shortDescription TBD, iapSku stub (`null` for now — IAP wiring is post-v1).

After scaffold lands on main: create the persistent worktree at `worktrees/photo-paint-game` and use it for all subsequent phases.

**Depends on:** 0d (activePalette state exists), 0f (externalTarget prop exists) — both must be on main first so the scaffold can reference them.

## Phase 2 — pipeline

All in `worktrees/photo-paint-game`.

### 2a — image picker + downsample

**Branch:** `feat/photo-input`. Adds `expo-image-picker` (verify size budget; <50KB rule may not apply since it's already in the Expo SDK). Downsample selected image to 256×256 in a Lab-friendly format before passing on.

### 2b — k-means in Lab with elbow selection

**Branch:** `feat/kmeans-clustering`. Pure function: `clusterImage(pixels: Lab[]) → { k: number; centroids: Lab[]; labels: Uint8Array }`. Iterates candidate k ∈ {4,6,8,10,12}, picks the elbow by within-cluster variance or silhouette. Returns the winner.

### 2c — "too simple" rejection

**Branch:** `feat/too-simple-rejection`. If the k=4 candidate has any cluster with average distance < threshold to another, surface "too simple — pick another photo" before play begins.

### 2d — snap-near-mix → target cards

**Branch:** `feat/cluster-to-cards`. Run each centroid through `snapNearMix` (Phase 0a). Build the card stack with snapped colors. When `snapNearMix` returns null for any card, defer to Phase 4's library-expansion flow at play time (don't pre-block).

### 2e — card stack ordering

**Branch:** `feat/card-stack-ordering`. v1: sort by area-fraction descending (largest region first). Encapsulate ordering behind a function so the v2 background-to-foreground algorithm can replace it without touching call sites.

## Phase 3 — single-card play

All in `worktrees/photo-paint-game`.

### 3a — embed `ColorMatchScreen` with `externalTarget`

**Branch:** `feat/single-card-host`. The photo-paint mode renders the active card by passing its snapped color to `ColorMatchScreen`'s new `externalTarget` prop (from 0f).

### 3b — "done" handler advances cards

**Branch:** `feat/card-advance`. Captures the achieved color from the trial canvas at the moment of submit. Pushes it onto the painting palette (Phase 5). Advances to next card.

### 3c — card state machine

**Branch:** `feat/card-state-machine`. `pending → active → done`. One card active at a time. Reducer is testable in isolation.

## Phase 4 — palette growth

All in `worktrees/photo-paint-game` (plus one shared-engine touch).

### 4a — "add a paint" affordance

**Branch:** `feat/add-paint-affordance`. Persistent button visible during active card. Tap → opens library picker (4b).

### 4b — library picker with gamut-driven suggestions

**Branch:** `feat/library-picker`. Lists pigments in `pigment library` not yet in `active palette`. For the currently-active card's target, compute which library pigment would most close the gamut gap; highlight that pigment. (Suggestion logic is a small helper in `color-engine`, additive; may need a tiny 0g cross-area touch.)

### 4c — activePalette growth

**Branch:** `feat/active-palette-grow`. On pigment selection, call `addPigment` (Phase 0d). Dock updates. Player continues the active card with the new pigment available; trial canvas persists.

## Phase 5 — painting palette artifact

All in `worktrees/photo-paint-game`.

### 5a — painting-palette data model

**Branch:** `feat/painting-palette-data`. Array of `(cardIndex, achievedColor, recipe)`. Lives in photo-paint's `TState`. Persisted via game-shell.

### 5b — painting-palette UI

**Branch:** `feat/painting-palette-ui`. Renders `packages/UI-assets/palette.jpg` with dabs of each achieved color overlaid. Dab layout: v1 picks reasonable positions algorithmically (e.g. arc around the thumb-hole); not a design-system commitment.

### 5c — dab-tap drill-down

**Branch:** `feat/dab-tap-drilldown`. Tap a dab → modal showing source card + pigment recipe. Recipe rendering: pigment-stripe under the swatch, scaled to mix proportions.

## Phase 6 — reward + scoring

All in `worktrees/photo-paint-game`.

### 6a — session-complete trigger

**Branch:** `feat/session-complete`. When all cards done → trigger reward screen.

### 6b — harmony headline + chips

**Branch:** `feat/reward-harmony`. Calls `describePaletteHarmony` (Phase 0b) on the achieved colors. Renders headline + painter-language chips per the CONTEXT.md spec.

### 6c — color accuracy drill-down

**Branch:** `feat/color-accuracy-drilldown`. Per-card ΔE2000 list reachable from the reward screen. Same drill-down as 5c, viewed cumulatively.

## Phase 7 — session lifecycle

All in `worktrees/photo-paint-game`.

### 7a — persist in-flight session

**Branch:** `feat/session-persistence`. Photo-paint's `TState` (source image reference, card stack with progress, painting palette) persists across app restarts via game-shell's MMKV.

### 7b — resume / start-new affordance

**Branch:** `feat/resume-or-new`. Home screen shows "resume painting" CTA when an in-flight session exists; otherwise "new painting." Touches shell-mobile minimally if at all (the home screen is the shell's responsibility; consider whether photo-paint's manifest needs a `hasInFlightSession` signal for the shell to read).

### 7c — start-new confirm dialog

**Branch:** `feat/start-new-confirm`. Confirm before discarding an in-flight session.

## Phase 8 — store + tubes (parallel track)

Independent of phases 1–7. Can ship anytime after Phase 0d.

### 8a — crop 12 paint-tube assets

**Worktree:** ad-hoc.
**Branch:** `feat/paint-tube-assets`. Crop the source PNG (path TBD — user saving) into 12 transparent-bg PNGs named per pigment id, placed at `packages/UI-assets/paint-tubes/`. Filenames match `paint-data` pigment ids exactly.

### 8b — wire tube imagery into dock

**Worktree:** `worktrees/color-match-game`.
**Branch:** `feat/dock-tubes`. The dock pigment buttons render the matching tube PNG instead of a flat color circle. Falls back to a flat-color rendering for any pigment without an image asset.

### 8c — stub store surface

**Worktree:** ad-hoc (new mode-agnostic feature; probably in shell-mobile).
**Branch:** `feat/store-stub`. Lists library pigments not in active palette using the tube template. No purchase flow yet — surfaces "coming soon" or similar. Establishes the data model and route.

## Cross-area touchpoints

- **0d → 0e**: game-shell exposes `activePalette` accessor; color-match-game consumes it. Two PRs in different worktrees, sequenced.
- **0f → 1a → 3a**: `ColorMatchScreen.externalTarget` prop must exist before photo-paint scaffold; photo-paint then uses it.
- **0a → 2d, 4b**: `snapNearMix` is the canonical projection primitive; phase 2 uses it for the cluster→cards step, phase 4 uses it to suggest library expansions.
- **0b → 6b**: `describePaletteHarmony` ships from color-engine, photo-paint renders its output.

## Out of scope for v1 (explicit non-goals)

- Canvas wash animation and fluid-engine region-bounded painting (v2).
- Interactive paintbrush tool as a sibling to the knife (v3).
- IAP wiring for the store (post-v1, separate plan).
- Real-paint manufacturer link-out (v3+).
- Future tuner inside color-match-game (separate plan; ships with `feat/color-match-engine` 5% threshold work).
- Multiple in-flight paintings, gallery, sharing/export of painting palettes.
- Background-to-foreground card ordering algorithm (becomes v2's job once canvas exists; v1 uses largest-first).
- Onboarding flow for photo-paint as a first-time experience.

## Definition of v1 done

Single criterion: a player can pick a photo, mix through the resulting card stack with their active palette (expanding it as needed), end with a painting palette of achieved colors plus a harmony headline. No part of color-match-game's existing free-tier behavior has regressed. `pnpm verify` is green on every PR.
