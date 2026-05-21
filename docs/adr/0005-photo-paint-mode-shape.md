# Photo-paint mode shape: wraps color-match, on-device, palette-only v1

`photo-paint-game` is a planned second mode that takes a user photo, extracts a k-color palette, and walks the user through mixing each color one at a time. We've made several architectural choices that hang together as one shape: the mode wraps color-match-game by importing its `ColorMatchScreen` with externally-supplied targets, the entire photo pipeline runs on-device, every target is gamut-snapped to the active palette so nothing is unmixable, and v1 ships with a painting-palette artifact only — the canvas-wash reward animation is deferred to v2.

## Status

Accepted (design). Not yet implemented.

## Decisions

1. **Composition: mode-imports-mode.** `modes/photo-paint/` imports `ColorMatchScreen` from `modes/color-match/`. The screen is extended with a small additive prop accepting an externally-supplied target color. Color-match-game's existing behavior (seeded initialState, free-tier standalone play) is unchanged. This is the only sanctioned cross-mode import; `modes/index.ts` remains the only file that knows about specific mode identities at the registry level.

2. **Sibling mode, not extension of color-match.** Photo-paint is its own `GameMode<TState, TScore>` entry in `ALL_MODES` with its own id, manifest, iapSku, and state shape. The `GameMode` contract is not modified. The two modes are peers on the home screen; color-match-game stays free/practice tier, photo-paint is the progression/paid tier.

3. **On-device photo pipeline.** Image picked via `expo-image-picker`, downsampled to ~256×256, clustered via k-means in CIE Lab. Nothing leaves the device. No backend, no upload UX, no privacy-policy delta, no offline-failure mode.

4. **Dynamic k, candidate set {4, 6, 8, 10, 12}, elbow method, override allowed.** k is chosen automatically from cluster-quality scoring across the candidate set; user can adjust ±. Photos that don't admit at least k=4 with meaningful separation are rejected ("too simple — pick another photo") rather than padded with redundant clusters.

5. **Gamut snap is mandatory.** Each raw k-means centroid is projected to the closest color the **active palette** can mix. Target cards and the simplified image always use snapped colors. The user is never presented with an unmixable target. When no acceptable snap exists, a just-in-time "add a paint" affordance surfaces a recommendation from the **pigment library**.

6. **Always-available palette expansion, canvas persists.** A persistent "add a paint" affordance is available throughout each card (not score-gated, not frustration-gated). When the user adds a pigment from the library, their in-progress trial canvas persists — the new pigment is simply added to the dock. Pigments added during a session join the **active palette** permanently (no session-scoped pigments).

7. **Active palette is player state, not mode state.** Both color-match-game and photo-paint-game read from a single `activePalette` slot in player state. The starter dock of 12 pigments is a default, not architectural; future starting palettes (e.g. a 3-pigment value-comprehension tutorial) reuse the same machinery.

8. **Card completion mechanic = "advance to next color" gesture, same as color-match-game.** No threshold-confirm, no auto-advance. User taps a "done" affordance when satisfied. Proximity feedback during mixing is the future tuner's job (deferred, inside color-match-game). The achieved color at the moment of submit is what enters the painting palette — not the target color.

9. **Painting palette is the v1 artifact and reward.** Completed cards add an achieved-color dab to the `palette.jpg` mixing-palette image. The painting palette is the user's takeaway; recipes are reviewable via the card stack drill-down (tap a dab → see source card + recipe). One painting palette per in-flight session; persists in MMKV.

10. **Canvas wash deferred to v2.** No fluid-engine region-bounded painting in v1. The simplified-image rendering and the animated wash of achieved colors into segmented regions become the v2 unlock — a meaningful upgrade reason for existing v1 users.

11. **Two scores, two stories.** **Color accuracy** = per-card ΔE2000 (drill-down detail). **Palette harmony** = headline label on the reward screen, computed from the achieved colors via a 3-axis Lab heuristic in `@afa/color-engine` (`describePaletteHarmony`). Harmony evaluates whether the colors work together as a set, independent of how close they were to the photo's literal clusters.

12. **Value / hue / chroma is the canonical color vocabulary across the app.** Used in the harmony chips (photo-paint reward), the future tuner (color-match-game), and any future surface that describes color qualitatively. Synonyms ("lightness", "saturation", "warmth") are not used in user-facing copy.

13. **Session lifecycle: single in-flight session, resumable explicitly.** One photo-paint session at a time. The in-progress painting is visible from the home screen with explicit "resume" / "start new" affordances. Multiple-paintings-in-flight is a v2+ feature.

## Considered alternatives

- **Extend color-match-game with a "from photo" entry point.** Rejected. The state shape (single target / single score) vs. (k targets, ordered, with a session palette and a reward beat) is fundamentally different. Cramming both into color-match's reducer distorts both modes and complicates the color-match worktree.
- **Extract a shared `@afa/color-match-engine` package.** Rejected because "engine" is reserved for color science (`@afa/color-engine`) and fluid physics (`@afa/fluid-engine`). Mode-imports-mode is sufficient given how small the extracted surface is (one component with one new prop). Avoids destabilizing the color-match-game worktree during photo-paint development.
- **Server-side photo processing.** Rejected — adds backend, upload UX, privacy-policy delta, data-safety form changes, cost-per-session, and offline failure mode. None of this is justified by the gain (slightly higher cluster quality from LLM-assisted segmentation).
- **Show raw photo colors, score generously.** Rejected. Users would burn time on cards they can never reach; the simplified image and the cards would disagree (one shows raw, the other can't reach raw). Snapping pre-empts the problem.
- **Canvas wash in v1.** Rejected on scope. Requires region-bounded painting primitive in fluid-engine and segmentation-pipeline work that doesn't otherwise exist. v1 with palette-only reward is a complete experience; canvas wash is a meaningful v2 expansion.
- **Single canvas (master) where the user paints directly into regions.** Rejected. Region-constrained interactive painting is materially harder on fluid-engine than one-shot region wash, and it eliminates the "trial space vs. committed work" metaphor that maps to how real painters use a palette card. Master-canvas-on-submit is the cleaner separation. (Moot for v1 since the canvas is deferred entirely.)

## Consequences

- **Color-match-game gets one small additive change**: `ColorMatchScreen` accepts an optional external target. The free-tier mode's behavior is unchanged; live branches in the color-match-game worktree are not destabilized.
- **`@afa/color-engine` gains `describePaletteHarmony`** and a `gamutSnap` (or equivalent — exact API TBD by [pigment-engine](.claude/agents/pigment-engine.md)). Both are pure functions; both are testable in isolation.
- **`@afa/game-shell` gains an `activePalette` slot** in player state, alongside whatever color-match-game persists today. Both modes read from it.
- **No `GameMode` contract change.** Photo-paint fits the existing `GameMode<TState, TScore>` shape with `TState` capturing the photo, the card stack, the painting palette, and per-card progress.
- **No fluid-engine work in v1.** The canvas-wash deferral is what makes this possible. v2 will require a region-bounded wash primitive on fluid-engine; that is a separately-scoped change.
- **The `modes/photo-paint/` directory is the only place outside `modes/index.ts` that mentions `color-match` by name.** Future modes still cannot import other modes; photo-paint is a documented exception, not a relaxation of the rule.
- **The "active palette is not 12" decision propagates through both modes** — color-match-game's existing palette assumptions need a small refactor to read from `activePalette` rather than a hard-coded dock. Worth doing now, not after photo-paint ships.
- **Variable card-stack size (4–12) plus paint-tube store UI plus painting palette layout** are real visual-design surface area that will need design work before v1 implementation begins.
- **The store concept exists in CONTEXT.md but the acquisition channels (IAP, real-paint manufacturer link-out, earned unlock) are deliberately deferred.** v1 ships with the data model (active palette is mutable, store catalogues additions) but the commercial surface itself is post-v1 work.
