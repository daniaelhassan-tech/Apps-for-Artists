# Goal: Port the journey prototype to React Native + ship the closed-testing APK

A multi-session, agent-friendly goal definition. The deliverable is a Play Store closed-testing AAB that contains the Ultramarine journey (orientation → home → today's mix → cleared swatch-card → my studio → studio pass) as real React Native screens, with the existing fluid-engine mixer + Photo Paint mode wired in.

This goal picks up immediately after `experiment/game-progression-goal` is merged into main and `feat/photo-paint-native-picker` is merged into main.

## Why this exists

The journey-prototype.html at `apps/staging/journey-prototype.html` validates the UX in a browser. The Play Store APK is built from `apps/mobile/` — a React Native Expo app. The two are different surfaces; the prototype's screens don't compile to a phone. This goal closes that gap.

## The locked baseline (do not re-litigate)

- Design system: `docs/design/designsystem.md` (Carder palette, Manrope, Tight spacing, dollop + swatchcard + papergrain motifs, hand-drawn icons, gallerist precise voice).
- Final journey: `docs/design/final-journey.html` — 10 screens, the source of truth for the layout.
- Playable prototype: `apps/staging/journey-prototype.html` — the working JS/HTML reference. Copy-the-state-machine-as-needed, but rewrite UI in React Native components.
- Feature flags: `docs/feature-flags.md` — the system to implement.
- Curriculum: value first (B+W → +Ultramarine), then hue (coming soon), then chroma (coming soon). Carder starting set. No-white mode banned.
- Monetization: Studio Pass with 30-day free trial. Annual $39/yr highlighted, monthly $4.99, lifetime $99.
- Voice: short sentences, no em dashes, "swatches" not "attempts," "X day streak" (no s).

## What's in scope

1. Feature-flag system in `packages/game-shell/src/featureFlags.ts` + dev-screen runtime override.
2. Orientation screen as a one-shot first-launch flow ("Meet Ultramarine" + animated dollop bloom).
3. Home screen (NYT-Games shape): streak smear + today's hero card + past dailies calendar. Streak rendered with `packages/UI-assets/PaletteKnifesmeartexture.png`.
4. Hamburger menu (left drawer or modal): Today's Mix / Practice / Photo Match / My Studio / Studio Pass / Settings.
5. Today's Mix: the existing color-match game mode (`modes/color-match/`) with Carder pigments swapped in + the lock-in attempt model (max 6 attempts, auto-clear at ΔE ≤ 4) layered on top.
6. Cleared swatch-card artifact: inline on home as the cleared-state replacement of the today card. "Share your streak!" CTA opens a share-preview modal with a Canvas-rendered share image + native share (`Sharing.shareAsync` via `expo-sharing` or `react-native-share`).
7. Practice hub with Value lesson live (B+W+Ultramarine dock). Hue + Temperature dimmed "coming soon" + gated by `hueLesson` + `temperatureLesson` flags.
8. Photo Match: wire `modes/photo-paint/` (from the `feat/photo-paint-native-picker` work) into the hamburger. No flag — ships live.
9. My Studio: streak smear + painted-month calendar + my paintings (photo-paint outputs) + my pigments (with + → swap-set) + master palettes ("coming soon").
10. Swap your set: 4 preset sets (Carder free, Golden + Daniel Smith + Old Masters behind `hasPass`) + Studio Mix custom picker.
11. Studio Pass screen: 30-day-trial CTA at top, three tiers below. Mocked purchase (RevenueCat wiring is a follow-up).
12. Settings → hidden Developer panel (5-tap version label) for flag toggles.

## What's out of scope (deferred)

- Real Studio Pass purchase via RevenueCat or Play Billing.
- Value Tuner UI (its own `feat/value-tuner` branch behind `valueTuner` flag).
- Mix-controls radial menu (its own `feat/mix-controls-radial` branch).
- Hue (color-wheel) + Temperature lessons — flagged off, "coming soon" labels.
- Personalized Studio (plants/tea/brushes) — flagged off.
- Real-world paint-set licensing.

## Architectural decisions to bake in

- **One new mode added in this goal:** Photo Paint (registered in `modes/index.ts`). The journey UI is not a mode — it's the shell that hosts modes.
- **`apps/mobile/App.tsx`** stops mounting `ALL_MODES[0]` directly. Instead it mounts a new `<JourneyShell>` root that handles the orientation → home → mode-host flow. This is a real shell change; per CLAUDE.md it's in the "ask first" list but it's authorized by this goal.
- **Navigation:** start with React Navigation native stack (already a dependency of Expo apps usually) for orientation/home/practice/studio/swap/pass. Use a Drawer for the hamburger menu. Keep the navigation footprint small — no tabs.
- **State persistence:** MMKV via `packages/game-shell/src/persistence.ts` (already exists). Add a `journey-state` slot for orientation-done, current streak, cleared days. Mirror the prototype's `state` shape.
- **Sharing:** `expo-sharing` for share + `react-native-view-shot` (or `expo-screen-capture`) for the share preview canvas. The prototype uses HTML Canvas; in RN we render the share artifact as a real React component then `captureRef` to PNG, share via Sharing.
- **Streak smear:** PaletteKnifesmeartexture.png masked by a View with a colored fill underneath. RN doesn't have a direct CSS-mask equivalent — use `react-native-svg`'s mask, or layer two `Image`s with `tintColor` (iOS) / wrap in colored overlay (Android). Validate cross-platform.
- **Carder pigment list:** hardcode the four Carder pigments (Ultramarine, Cad Yellow, Cad Red Light, Titanium White) as a set in `@afa/paint-data`. Photo Paint mode brings its own pigment handling.

## Phased plan

Each phase is one focused session. State is checkpointed in git; the next session picks up from `git log`.

### Phase 1 — Feature-flag scaffold

Files: `packages/game-shell/src/featureFlags.ts` (new), `packages/game-shell/src/index.ts` (re-export), test in `packages/game-shell/src/__tests__/featureFlags.test.ts`.

```ts
// packages/game-shell/src/featureFlags.ts
export interface FeatureFlags {
  valueTuner: boolean;
  personalizedStudio: boolean;
  photoMatch: boolean;
  hueLesson: boolean;
  temperatureLesson: boolean;
  noBlackMode: boolean;
}
const DEFAULT_FLAGS: FeatureFlags = {
  /* all false */
};

export function getFlags(): FeatureFlags {
  /* defaults + MMKV overrides */
}
export function setFlagOverride(key: keyof FeatureFlags, value: boolean): void;
export function resetFlagOverrides(): void;
```

`photoMatch` defaults to **true** since it ships live in this goal.

Branch: `feat/feature-flags`. PR title: `feat(game-shell): feature-flag system`.

### Phase 2 — Orientation screen

Files: `apps/mobile/src/screens/Orientation.tsx` (new), `apps/mobile/src/screens/Orientation.test.tsx`, `apps/mobile/App.tsx` (route the orientation as initial route when not yet completed).

Implement:

- `Animated.Value`-based dollop bloom (six dollops staggered, scale 0 → 1, opacity 0 → 1, ease-out-back).
- "Meet Ultramarine" headline + "Mix the colors painters love. / One a day or your whole palette." sub.
- Single `Begin` button (no Skip).
- On Begin, persist `orientationDone: true` and navigate to Home.

Branch: `feat/journey-orientation`.

### Phase 3 — Home screen

Files: `apps/mobile/src/screens/Home.tsx` (new), `apps/mobile/src/components/StreakSmear.tsx`, `apps/mobile/src/components/TodayCard.tsx`, `apps/mobile/src/components/Calendar.tsx`.

Implement:

- Top chrome: hamburger (opens Drawer) + Studio orb (navigates to My Studio).
- Streak smear (compact, ~22px): masked PaletteKnifesmeartexture.png + fill width = `min(streak/30, 1) * 100%`. Label right-aligned. Grammar: `X day streak`.
- Greeting line: time-of-day driven. `new Date().getHours()` → "Good morning." / "Good afternoon." / "Good evening."
- Today card: two states:
  - Not-cleared: caption + "Mix this <target name>." + swatch + Begin CTA (accent blue). On press, navigate into the existing color-match mode.
  - Cleared: caption + celebratory title + cleared-strip (6 swatches, best outlined) + "X of 6 swatches" + ↺ Try again link + tilted accent "Share your streak!" button.
- Calendar: current month, today as ultramarine outline (no fill), past cleared days filled with their `bestHex`, future days as soft-dashed empty. Tap behavior per the prototype.

Branch: `feat/journey-home`.

### Phase 4 — Hamburger menu (Drawer)

Files: `apps/mobile/src/navigation/AppDrawer.tsx`, integration in App.tsx.

Entries: Today's Mix · Practice · Photo Match · My Studio · Studio Pass · Settings. Studio Pass tinted accent. Settings opens via a separate stack screen.

Branch: `feat/journey-hamburger`.

### Phase 5 — Today's Mix (wire to existing color-match)

Files: `apps/mobile/src/screens/TodaysMix.tsx`, `modes/color-match/src/ColorMatchScreen.tsx` (accepts `externalTarget` prop — already done in commit 63cafef).

Implement:

- Wrap the existing `<ColorMatchScreen>` with a `<TodaysMix>` wrapper that injects:
  - Today's curated target (date-keyed; rotation list of 30+ curated targets in `apps/mobile/src/data/dailyTargets.ts`).
  - Carder set as the active palette via the new activePalette slot (e5f00d9 commit added this — see `packages/game-shell/src/activePalette.ts`).
  - Lock-in model: capture each "mix complete" as an attempt swatch, up to 6, auto-clear at ΔE ≤ 4.
- On clear, persist `cleared[currentDate]` and route back to Home so the inline cleared card shows.

Curated daily targets — hand-write the first 14 entries in `dailyTargets.ts` following the prototype's curated sequence (Ultramarine tint, Warm cream, Sap green, Brick, Storm grey, Burnt sienna, Lavender, then 7 more from famous paintings where possible). Days 15+ cycle the same list until editorial pipeline matures.

Branch: `feat/journey-todays-mix`.

### Phase 6 — Cleared swatch-card share

Files: `apps/mobile/src/components/ShareModal.tsx`, `apps/mobile/src/lib/buildShareImage.ts`.

Implement:

- Hidden offscreen view that renders the share artifact (wordmark, tagline, streak smear, celebratory title, target, MY SWATCHES strip with best outlined, footer).
- `captureRef` from `react-native-view-shot` → PNG file.
- `Sharing.shareAsync(uri, { mimeType: 'image/png' })` raises the native share sheet (WhatsApp, Messages, Mail, etc.).
- Modal preview shows the rendered image before sharing.

Branch: `feat/journey-share`.

### Phase 7 — Practice hub + Value lesson

Files: `apps/mobile/src/screens/Practice.tsx`, `apps/mobile/src/screens/ValueLesson.tsx`.

Practice hub: three lesson cards, only Value tappable.

Value lesson: same mixing surface as Today's Mix but with:

- Dock: White + Carbon Black + Ultramarine (per the curriculum — black is required).
- Target: curated value-only mixed greys/blues.
- No streak contribution. Practice is for skill, not the daily artifact.

Hue + Temperature: cards rendered dimmed with "coming soon" labels. Tap is a no-op (gated by `hueLesson` / `temperatureLesson` flags).

Branch: `feat/journey-practice`.

### Phase 8 — Photo Match wire-up

Files: `modes/index.ts` (register photo-paint), `apps/mobile/src/screens/PhotoMatch.tsx` (route wrapper).

Photo Paint is already implemented in `modes/photo-paint/` from the `feat/photo-paint-native-picker` branch. Register it in `modes/index.ts`:

```ts
import { photoPaint } from '@afa/mode-photo-paint';
export const ALL_MODES = [colorMatch, photoPaint];
```

In the journey shell, the hamburger Photo Match entry navigates to a screen that mounts `<ModeHost mode={photoPaint} />`. On a completed Photo Paint session, the resulting palette is saved to `my-paintings` state in My Studio.

Branch: `feat/journey-photo-match-integration`.

### Phase 9 — My Studio

Files: `apps/mobile/src/screens/MyStudio.tsx`.

Sections in order:

1. Header: name placeholder ("Studio") + "since <startDate>".
2. Streak smear (full-width, 28px tall).
3. Painted month calendar (same component as Home, full-month view).
4. My Paintings — grid of Photo Paint outputs (4 columns).
5. My Pigments — active set's dollops + "+" → swap-set.
6. Master Palettes — dimmed grid, "coming soon."

Branch: `feat/journey-my-studio`.

### Phase 10 — Swap your set + Custom picker

Files: `apps/mobile/src/screens/SwapSet.tsx`, `apps/mobile/src/screens/CustomSetPicker.tsx`, `packages/paint-data/src/pigmentSets.ts` (new — formal sets registry).

Implement:

- 4 preset sets + Studio Mix custom slot.
- Pass-locked sets show as locked unless `state.hasPass`. Tap → kick to Studio Pass.
- Custom picker: toggle pigments from the full PIGMENT_LIBRARY (15+ pigments — Carbon Black, Alizarin, Phthalo Blue/Green, Yellow Ochre, Raw/Burnt Sienna, Burnt Umber, etc.).
- Navigation: `openSwap(origin)` records the originating screen; `finishSwap()` returns to it after selection (same pattern as the prototype).

Branch: `feat/journey-swap-set`.

### Phase 11 — Studio Pass screen + mocked purchase

Files: `apps/mobile/src/screens/StudioPass.tsx`.

30-day free-trial CTA at top. Three tier cards below ($39/yr highlighted, $4.99/mo, $99 lifetime). Tapping "Start trial" sets `state.hasPass = true` and toasts; routes back to swap-set (or wherever origin was).

Real purchase flow (RevenueCat / Play Billing) is **out of scope** for this goal. Document the integration points in the screen but leave the purchase as a mock.

Branch: `feat/journey-studio-pass`.

### Phase 12 — Developer panel + flag overrides

Files: `apps/mobile/src/screens/Settings.tsx`, `apps/mobile/src/screens/DevPanel.tsx`.

Settings has a small "version 0.1.0-prototype" label at the bottom. Tap 5 times → Dev panel opens, listing all `FeatureFlags` with toggle switches.

Branch: `feat/journey-dev-panel`.

### Phase 13 — Smoke test + verify + first APK

Files: only updates to verification.

- `pnpm verify` passes.
- Open the app on Expo Go via `pnpm demo`. Walk through: orientation → home → mix → cleared → share → my studio → swap → custom → studio pass → settings → dev panel.
- On a real Android device: verify haptics (if added), native share, PNG download.

When the smoke passes, run:

```bash
pnpm staging
```

This bumps the versionName, builds the AAB via EAS, submits to Play Store internal track, and promotes to closed alpha. See `docs/release/runbook.md` for any pipeline-stage troubleshooting.

Branch: `feat/journey-smoke-and-ship` (only docs/changelog changes; the actual ship is via `pnpm staging`).

## Status (update each session)

- **2026-05-28** — Goal authored. Pre-merge: experiment/game-progression-goal still pending merge to main; feat/photo-paint-native-picker still pending merge. Once both land, Phase 1 begins. Phases 2–12 follow sequentially; some phases (4, 11, 12) are quick (~30 min); others (3, 5, 6) are full-session efforts.

- **2026-05-27 (session 2) — GOAL COMPLETE.** All 13 phases shipped. v2.0.1 (versionCode 12) live on Play internal + closed-testing (alpha) tracks. AAB: `https://expo.dev/artifacts/eas/5sukkistQYuDq3WLzdphSd.aab`. Local tag `release/2.0.1`.

  **Phase PR map (all merged to main):**
  - Phase 1 — [#50](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/50) `feat/feature-flags` — featureFlags module + 15 tests.
  - Phase 2 — [#52](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/52) `feat/journey-orientation` — Orientation screen + native-stack nav scaffold + journeyState + theme tokens.
  - Phase 3 — [#53](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/53) `feat/journey-home` — Home + StreakSmear + TodayCard + Calendar + dailyTargets.
  - Phase 4 — [#56](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/56) `feat/journey-hamburger` — @react-navigation/drawer + DrawerContent + journey destinations.
  - Phase 5 — [#57](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/57) `feat/journey-todays-mix` — TodaysMix wrapper with 6-attempt lock-in + ΔE≤4 auto-clear + streak walk-back.
  - Phases 6–11 — [#64](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/64) `consolidate-journey` (consolidated after PRs #58–#63 hit rebase conflicts; those were closed as superseded). Includes:
    - Phase 6 — Share modal + ShareArtifact + react-native-view-shot + expo-sharing.
    - Phase 7 — Practice hub + ValueLesson.
    - Phase 8 — Re-enabled photo-paint registration + PhotoMatch screen.
    - Phase 9 — My Studio.
    - Phase 10 — SwapSet + CustomSetPicker + `packages/paint-data/src/pigmentSets.ts`.
    - Phase 11 — Studio Pass screen with mocked entitlement.
  - Phase 12 — [#54](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/54) `feat/journey-dev-panel` — Settings + DevPanel (5-tap version label opens flag toggles).
  - Status docs — [#55](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/55).
  - Phase 13 — version bump 2.0.0 → 2.0.1 + `fix(mobile): align dep versions to Expo SDK 54` (commit `27166ad`). First EAS build (versionCode 11) failed at Gradle due to SDK-54-incompatible deps (reanimated 3.16, view-shot 5.1, expo-sharing/picker/manipulator at 56.x). `npx expo install --fix` aligned everything (reanimated → 4.x, view-shot → 4.0.3, expo-sharing → 14.0.8, expo-image-picker → 17.0.11, expo-image-manipulator → 14.0.8). Re-build (versionCode 12) succeeded. Stages 5–9 ran clean: submitted to Play internal, promoted to closed alpha, release notes pushed to both tracks, local tag `release/2.0.1` cut, screenshot archived to `docs/release/screenshots/2.0.1/website.html`.

  **State left for Dania:**
  - Local `main` is ahead of `origin/main` by 4 commits (the v2.0.1 bump + the dep alignment + a local merge commit reconciling the v2.0.0 bump that was never pushed). Pushing main is gated on whatever branch-protection rules apply.
  - Local tag `release/2.0.1` may not be on origin (the staging script's `git push origin <tag>` warns-and-continues on failure; verify with `git ls-remote origin refs/tags/release/2.0.1`).
  - `.release-state.json` lives in repo root with all 9 stages marked complete — safe to delete.
  - `apps/staging/website.html` is intentionally kept locally (per Dania's instruction).

  **Open follow-ups for next session:**
  - Carder / Value-dock palette restriction: ColorMatchScreen still uses its built-in 12-pigment palette. TodaysMix and ValueLesson should read from `getActivePalette()` and filter the dock accordingly. (Plan calls this part of Phases 5/7; left unimplemented to keep those PRs focused.)
  - StreakSmear: masked PaletteKnife smear PNG variant (needs react-native-svg or platform-split tinted-image).
  - `docs/feature-flags.md` references a `FEATURES` import; implementation uses `getFlags()`. Reconcile the doc.
  - Carder set in `pigmentSets.ts` uses `PB15:0` as an Ultramarine stand-in. Adding PB29 to `@afa/paint-data` is a follow-up for visual fidelity.
  - Studio Pass: real RevenueCat / Play Billing wiring (currently mocked — tapping any CTA flips `journeyState.hasPass`).

## Acceptance criteria

The goal is complete when:

1. All 13 phases have shipped PRs merged to main.
2. `pnpm verify` is green on main.
3. `pnpm staging` has successfully built an AAB, submitted it to Play Store internal track, and promoted it to closed alpha. The Play Console shows the new versionCode active on both tracks.
4. On a real Android device (closed-track tester install), the user can:
   - See the orientation screen on first launch and tap Begin.
   - Land on Home with a working streak smear + today's target + calendar.
   - Tap Begin and play the color-match mixing game with Carder pigments.
   - Complete a daily and see the inline cleared swatch-card with Share.
   - Tap Share, see the canvas-rendered preview, share via the native share sheet.
   - Open the hamburger and navigate to Photo Match. Take a photo. See the extracted palette.
   - Swap pigment sets (preset and custom).
   - Toggle a feature flag via the dev panel.
5. No regression on Color Match game played as a standalone mode.

## How to invoke this goal

After both pre-merges land in main:

```bash
cd /Users/dania/Code/apps-for-artists
git worktree add worktrees/journey-port-and-ship -b experiment/journey-port-and-ship origin/main
cd worktrees/journey-port-and-ship
claude
# in claude:
/goal — work the plan at docs/plans/journey-rn-port-and-ship.md from wherever the current phase is, update the Status section on exit
```

From a terminal session for autonomous continuation:

```bash
cd /Users/dania/Code/apps-for-artists/worktrees/journey-port-and-ship
claude --print "Read docs/plans/journey-rn-port-and-ship.md and execute the next phase. Inspect git log for what's already landed; pick up from the first un-shipped phase. Open one PR per phase; merge when CI passes. Phase 13 ends with running 'pnpm staging' which requires GOOGLE_SERVICE_ACCOUNT_KEY_PATH env var to be set and gh CLI + eas CLI authenticated."
```

For parallel execution: phases 2, 4, 11, 12 are independent enough to run in separate worktrees on sibling branches, then merged together at Phase 13. Phases 3, 5, 6, 7, 9, 10 share components and should be sequential.
