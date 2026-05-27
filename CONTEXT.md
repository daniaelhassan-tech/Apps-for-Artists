# Apps for Artists — Context

The shared glossary for this monorepo. Terms here are project-specific — they have a precise meaning in this codebase that may differ from how they're used elsewhere.

## Language

### Branch & archival lifecycle

**Feature branch**:
A live branch intended to merge into `main`. Named `feat/<short>`, `fix/<short>`, `chore/<short>`, or `docs/<short>` — never `claude/<random>`.
_Avoid_: "WIP branch", "topic branch"

**Experiment**:
Work that was tried but won't merge to `main` (superseded, off-strategy, dead end). Archived as a git **tag** under `experiment/<name>` after the branch is deleted. A branch may start its life as a **feature branch** and only be reclassified as an **experiment** at archival time — you don't have to know upfront.
_Avoid_: "spike", "throwaway branch"

**Parked**:
Work blocked by an external dependency (license, hardware, vendor) that might be unblocked later. Archived as a git tag under `parked/<name>-<reason>`. Distinct from **experiment** because the work itself isn't dead — only the path to shipping is.
_Avoid_: "blocked branch", "shelved branch"

### Architecture

**Mode**:
The architectural concept — a registered implementation of the `GameMode<TState, TScore>` contract from `@afa/game-shell`. Modes live under `modes/<name>/`. The mode owns its UI, its gameplay engine, and its palette. Currently `color-match` exists; `photo-paint` is in design (see **photo-paint-game**). Use "mode" when talking about the contract or the registry; use the friendlier per-mode name when talking about a specific one.

**Photo-paint-game**:
The planned second mode — `modes/photo-paint/` (not yet built). Takes a user-supplied photo, extracts a k-color palette via on-device k-means in Lab space, presents the colors as a **card stack** that the user mixes one at a time using color-match-game's existing single-target mechanic, and assembles their achieved mixes into a **painting palette**. The user ends with a painter's palette they can take to a real easel. Wraps color-match-game by importing its `ColorMatchScreen` component with an externally-supplied target. See ADR-0005.
_Avoid_: "photo mode", "paint mode", "from-photo game"

**Color-match-game**:
The specific game — `modes/color-match/` — including the `ColorMatchScreen.tsx` UI, the `engine/` state machine, and the `palette.ts` dock. The user-facing name for this area of work (equivalent terms: "game+UI", "the color-match mode").
_Avoid_: "game", "color-match" alone (ambiguous), "color-match UI" (drops the engine)

**Shell (umbrella term)**:
The mode-agnostic app host. Split into a platform-neutral **core** and one or more **platform shells**.

**Core shell**:
`packages/game-shell/` — the `GameMode` contract, `ModeHost`, persistence interface. No platform-specific code (no `react-native`, no DOM). Every platform shell consumes it.

**Shell-mobile**:
The mobile platform shell — `apps/mobile/` (Expo entry, `App.tsx`, `app.json`, `eas.json`, `metro.config.js`) plus the **core shell** as a dependency. Owns React Native specifics.

**Shell-web** (future):
The web platform shell — `apps/web/` (Vite/web entry) plus the same **core shell**. Doesn't exist yet; will live alongside `shell-mobile` when it ships. Note: `apps/web-demo/` is _deprecated_ (a fluid-engine tuning harness), not the future web shell.

**Platform divergence**:
When a mode's UX needs to differ between platforms, the divergence lives **in the mode**, not in the shell. Pattern: start with `react-native-web` so the same `ColorMatchScreen.tsx` renders on both. When a real wall is hit, add a sibling `ColorMatchScreen.web.tsx` next to the existing `.tsx` (which Metro resolves as `.native.tsx`). Bundlers pick the right file per platform. The mode dir always owns the visual surface; the shell never does.
_Avoid_: "fork the mode", "branch by platform" (suggests separate dirs)

### Areas

An **area** is a logical work unit that owns one or more package directories. Each currently-active area maps to a **persistent worktree** (a directory checkout kept alive across feature branches). Areas are the canonical vocabulary for "where does this change belong."

**Color-engine area**:
The reusable, game-agnostic color libraries — `packages/color-engine/` (mixing math, ΔE2000 scoring, `nameForHex`, `describeHex`, `findRecipeFor`) plus `packages/paint-data/` (pigment palette, named recipes, color-tips text). Bundled as one area because paint-data only feeds color-engine and evolves together with it. Any future color-related mode consumes both. When referring to just the `@afa/color-engine` package specifically, say "the color-engine package."
_Avoid_: "color science", "color matching" (as an area name), "color stuff", "the engine" alone (ambiguous — see Flagged ambiguities)

**Color-match-game area**:
Same scope as the **Color-match-game** term above — `modes/color-match/`. The mode is the area; the area is the mode. One persistent worktree per actively-iterated mode.

**Fluid-engine area**:
`packages/fluid-engine/` — the WebGL hybrid particle-pigment renderer. One package, one area. The visual surface that the color-match-game renders into.

**Photo-paint-game area** (planned):
Same scope as the **Photo-paint-game** term — `modes/photo-paint/`. Persistent worktree at `worktrees/photo-paint-game` once the mode begins active iteration. Imports `ColorMatchScreen` from color-match-game (the only sanctioned mode-to-mode import); otherwise consumes `@afa/color-engine` and `@afa/paint-data` like any mode.

**Shell-mobile area**:
`apps/mobile/` (everything in it, including `app.json`, `eas.json`, `metro.config.js`) plus `packages/game-shell/` (the core shell). All React Native specifics live here. By the **by-location ownership rule**, this area owns every file in `apps/mobile/` — even `eas.json` and `app.json`, which are release-relevant but physically forced to live in the Expo app directory.

**Release-eng area**:
The release pipeline — `scripts/`, `docs/store/`, `docs/forbidden-brand-strings.txt`, `.github/workflows/`. Persistent worktree because release infra is actively iterated right now and will keep ticking after launch (version bumps, release notes, store assets for new modes). Bursty traffic acknowledged. Note: planning/convention docs (`CLAUDE.md`, `CONTEXT.md`, `docs/adr/`) used to live here but were split out to the **planning area** so cross-cutting design work can land independently of release pipeline iteration.

**Planning area**:
The cross-cutting planning and convention surface — `CLAUDE.md`, `CONTEXT.md`, `docs/adr/`, `docs/plans/`. Persistent worktree at `worktrees/planning/`. Any area worktree may read these files; only the planning worktree modifies them. This avoids the failure mode of two parallel branches editing the same convention/glossary/decision file and having to reconcile semantic conflicts at merge time. Grilling sessions, ADRs, multi-area build plans, vocabulary updates, and CLAUDE.md changes all originate from this worktree.
_Avoid_: "docs area", "planning branch" (the worktree is permanent; specific branches inside it are named `docs/<topic>`)

### Color & palette

**Pigment library**:
The full catalogue of pigments defined in `packages/paint-data/` — every real pigment with a spectral reflectance curve and a Color Index code. The library is fixed by data; it does not change per player. The **active palette** and the **store** both draw from the library.
_Avoid_: "all paints", "the pigment set", "the catalogue"

**Active palette**:
The subset of the **pigment library** currently available to a specific player in the dock. Player state, not mode state. Mutable: grows as the player acquires pigments (via photo-paint sessions, the **store**, or future progression). Both color-match-game and photo-paint-game read from the active palette — neither hard-codes the dock contents. Defaults to a starter set of 12 pigments today but the count is not architectural.
_Avoid_: "the dock" (the dock is the UI; the active palette is the data), "the 12", "the player's paints"

**Store**:
The commercial surface where additional pigments from the **pigment library** (beyond what's in the player's **active palette**) are catalogued for purchase or unlock. Visual presentation uses the paint-tube template at `packages/UI-assets/paint-tubes/`. Acquisition channels (IAP, real-paint manufacturer link-out, earned unlock) all converge on the same outcome: pigment joins the active palette permanently.
_Avoid_: "shop", "paint shop", "IAP screen"

**Painting palette**:
A per-session artifact unique to **photo-paint-game**. Built on the `packages/UI-assets/palette.jpg` mixing-palette image; each completed card adds a dab of the user's **achieved color** to the palette surface. One painting palette per in-flight photo-paint session. Persists in MMKV via game-shell's storage. The user's takeaway artifact — the thing they bring to a real easel.
_Avoid_: "session palette" (overloaded), "the palette" alone (ambiguous with **active palette**)

**Target card**:
One of the k cluster colors extracted from a photo in **photo-paint-game**, presented to the player as a single mixing target. Each card carries: the snapped target color (always reachable from the active palette plus any pigments added during the session), its area-fraction of the source image, the user's achieved color once submitted, and the underlying pigment recipe.

**Card stack**:
The ordered sequence of **target cards** for a photo-paint session. Order is forced (background-to-foreground, with luminance as tiebreaker once canvas-wash ships in v2; until then largest-region-first). The user works through the stack one card at a time.

**Snap-near-mix**:
The pre-game step in **photo-paint-game** that projects each raw k-means cluster centroid onto the closest color the **active palette** can actually mix. The simplified image and the target cards always show snapped colors, not raw extracted ones — the user is never asked to mix something unreachable. When no acceptable snap exists, the just-in-time "add a paint" flow surfaces a recommendation from the **pigment library**.

**Value / hue / chroma**:
The canonical three-axis vocabulary for describing color in this app. Value = lightness (L\*). Hue = the angle in a\*b\* (warm/cool/specific hue family). Chroma = saturation (distance from grey in a\*b\*). These three axes are the **conceptual language** behind every color analysis surface (per-card scoring breakdown, palette-harmony chips, the future tuner inside color-match-game), and they map to a consistent **visual language** (each axis has its own icon and gauge treatment).

User-facing chip rendering uses **painter-language phrases**, not axis-labelled readouts. The chips read as a quiet phrase row beneath the harmony headline:

```
A warm, harmonious palette.
warm tones · wide contrast · medium intensity
```

Each phrase corresponds to one axis (hue → "warm tones", value → "wide contrast", chroma → "medium intensity") but the axis name is never shown in the user-facing rendering — the colon form (`hue: warm`) reads as a dashboard and is explicitly avoided. Internal code may track the axis identity for analytics or icon mapping; the rendered surface shows only the phrase.

_Avoid_: "lightness", "brightness", "saturation", "intensity", "warmth", "temperature", "tone" as standalone terms in user-facing copy. Also avoid axis-labelled readouts (`value: wide`); render painter-language phrases instead.

**Palette harmony**:
A holistic evaluation of how the colors of a **painting palette** work together as a set, computed over the achieved (not target) colors. Lives in `@afa/color-engine` as `describePaletteHarmony(colors: Lab[]) → { headline, axes }`. Distinct from **color accuracy** — palette harmony asks "do these colors make a good painting?", color accuracy asks "did the user hit each target?".

**Color accuracy**:
Per-target ΔE2000 scoring — how close the user's achieved color is to a single **target card**'s color. The existing color-match-game scoring metric. Coexists with **palette harmony** in photo-paint-game: per-card color accuracy is the drill-down detail, palette harmony is the headline on the reward screen.

### Release

**Release**: A single Play Console submission cycle initiated by `pnpm staging`. One versionCode (one AAB) pushed to both the internal and closed-testing (alpha) tracks. Tagged in git as `release/<versionName>` on success.
_Avoid_: "deploy", "ship" used in isolation (ambiguous — Stage 5 ships to Play; Stage 3 "ships" an OTA to the preview channel). Qualify with the destination.

**Demo (artifact)**: The output of `pnpm demo` — `apps/staging/website.html` plus a local Expo Go dev server. A visual preview of HEAD, used as the pre-ship sanity check. Distinct from the `apps/staging/` directory (which is the demo's build target — see Flagged ambiguities).

**Staging pipeline / `pnpm staging`** (verb): The full Play release pipeline. Nine gated stages: `bump → notes → preview → build → submit → promote → notes-push → tag → screenshot`. Each is independently re-runnable via `pnpm staging:<stage>`. State is checkpointed in `.release-state.json` for resume after failure. See `docs/release/runbook.md`.
_Avoid_: "the staging build" (overloaded — could mean the verb or the directory).

**Preview gate (Stage 3)**: The pre-ship verification stage. Launches three artifacts in parallel — (a) HTML side-by-side viewer in browser showing HEAD vs. last `release/*` tag, (b) Expo Go via Metro tunnel (the project appears under your account's "Development servers" on the phone, no QR), (c) `eas update --channel preview` OTA refresh of the installed preview APK. A single y/N prompt decides whether to continue to Stage 4 (Play submit).

**Internal track**: Play's first distribution stop. The AAB lands here first via `eas submit` (Stage 5).

**Closed testing (alpha) track**: Play's pre-production track. Every shipped versionCode is promoted here (Stage 6) so the 14-day / 12-tester pre-production clock keeps running. Both tracks share the same tester list — see ADR-0002.

**versionName** vs **versionCode**: `versionName` (e.g., `1.0.7`) is the user-facing semver string in `apps/mobile/app.json`. `versionCode` (e.g., `7`) is Play's monotonic build identifier, EAS-auto-incremented. Each successful `pnpm staging` produces exactly one new pair. The orchestrator auto-bumps versionName per ADR-0003.

**Release tag**: `release/<versionName>` — a git tag created on successful Play submission (Stage 8). The marker for "last shipped commit," used by Stage 3's side-by-side preview to build the "before" image.

### CI

**CI contract**: `.github/workflows/ci.yml` runs typecheck + lint + tests + format-check + a staging HTML smoke test + a forbidden-brand-string scan on every PR. It also soft-warns when launcher icons match the Expo template defaults. CI does **not** run a full EAS production build. See `docs/release/ci-contract.md`.

### Workflow rules

**By-location ownership**:
A file is owned by the area whose directory contains it. `eas.json` lives in `apps/mobile/` → owned by **shell-mobile**, not release-eng, even though its purpose is release configuration. Worktree boundaries follow the filesystem.

**Cross-area PR discipline** (the F3 rule):
The default is one PR = one area. Cross-area PRs are allowed when the changes are tightly coupled (e.g., a `ColorMixer` interface change that must ship simultaneously with the consumer update). Pick the worktree based on where the _origin_ of the change lives. The PR description acknowledges the cross-area touch.

**Mode worktree lifecycle** (the H3 rule):
A mode worktree exists while the mode is in active iteration. When the mode ships and stabilizes, `git worktree remove` it. Spin up an ad-hoc worktree for occasional follow-up edits. Worktree count tracks _active work_, not packages.

**Minimum-shippable registry rule**:
A mode is only added to `modes/index.ts` once it has at least an empty rendering screen and one passing smoke test. Half-built modes don't appear in `ALL_MODES`.

## Relationships

- A **Mode** runs inside the **Shell** via `ModeHost`.
- A **Mode** consumes the **Color-engine area** packages; the **Shell** does not.
- A **Feature branch** can become an **Experiment** or **Parked** retroactively, at archival time.
- A **Shell** change is rare and high-stakes; a **Mode** change is the normal unit of feature work.
- **Photo-paint-game** imports `ColorMatchScreen` from **Color-match-game** — the one sanctioned mode-to-mode import. All other mode-to-mode imports are still forbidden.
- The **Active palette** is the dock for any mode that has a dock. Modes never hard-code which pigments are in the dock.
- A **Painting palette** belongs to one in-flight **Photo-paint-game** session. Completing or discarding the session ends the painting palette.

## Flagged ambiguities

- "color matching" / "color science" — **resolved**. When used as the name of a work area, it means the **Color-engine area** (`packages/color-engine/` + `packages/paint-data/`), not the `color-match` Mode. If you mean the game, say "color-match mode."
- "the engine" can mean either `packages/color-engine/` (color math) or `packages/fluid-engine/` (WebGL paint physics) or `modes/color-match/src/engine/` (the mode's game state machine). Always qualify: **color-engine**, **fluid-engine**, or **color-match game engine**.
- "staging" — overloaded. As a **verb** (`pnpm staging`) it's the Play release pipeline. As a **directory** (`apps/staging/`) it's the HTML demo's build target consumed by `pnpm demo`. Always disambiguate: "the staging pipeline" vs. "the staging package."
- "palette" — overloaded. **Active palette** is the player's dock contents. **Painting palette** is the photo-paint-game per-session artifact. **Pigment library** is the full catalogue. Always qualify.
- "card" — in **photo-paint-game** a **target card** is one cluster color the user must mix. Don't use "card" for any other concept (collectibles, achievements, etc.) without qualification.
- "score" — in **photo-paint-game**, **color accuracy** (per-card ΔE) and **palette harmony** (holistic label) are two different scores measuring two different things. Always qualify which one you mean.
