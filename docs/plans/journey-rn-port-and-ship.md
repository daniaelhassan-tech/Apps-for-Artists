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

- **2026-05-27** (session 2) — Pre-merges landed (#48 photo-paint-native-picker; #49 design system / prototype). Note: photo-paint registration in `modes/index.ts` was reverted in d5f3226 due to image-picker SDK mismatch; Phase 8 must re-enable it carefully. Worktree created at `worktrees/journey-rn-port` on `experiment/journey-rn-port`. Branches use `feat/journey-*` per the plan. **All 12 build-phase PRs opened (stacked, base = main); Phase 13 ship-step is gated on PR merging.**
  - **Phase 1** — `feat/feature-flags` → [#50](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/50). `FeatureFlags`, `DEFAULT_FLAGS`, `getFlags`, `setFlagOverride`, `resetFlagOverrides` in `packages/game-shell/src/featureFlags.ts` with MMKV-backed overrides + 15 unit tests. `photoMatch` defaults to true; others false. **Open.**
  - **Phase 2** — `feat/journey-orientation` → [#52](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/52). React Navigation native-stack scaffold (`@react-navigation/native@^7`, `@react-navigation/native-stack@^7`, `react-native-screens@~4.16.0` pinned for RN 0.81 peer compat). `Orientation.tsx` with staggered dollop bloom + "Meet Ultramarine" + Begin CTA. `lib/journeyState.ts` (MMKV-backed `orientationDone` / `streak` / `cleared` / `hasPass`). `theme.ts` with design tokens. App.tsx now mounts a NavigationContainer + native stack with `Orientation` as initial route when `!orientationDone`. **Stacked on #50.**
  - **Phase 3** — `feat/journey-home` → [#53](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/53). `Home.tsx` with top chrome (hamburger + Studio orb), greeting line, StreakSmear, TodayCard (not-cleared + cleared states), Calendar (current month). Components: `StreakSmear` (v1 colored bar — masked-PNG variant deferred, needs react-native-svg or tinted-image fallback), `TodayCard`, `Calendar`. `lib/date.ts` (todayIso/formatDate/timeOfDayGreeting/buildMonthGrid). `data/dailyTargets.ts` with 7 starter targets and `targetForDate(iso)` deterministic picker. Home navigations land on a temporary `ModeBrowse` route until Phases 4/5/9 land. **Stacked on #52.**
  - **Phase 12** — `feat/journey-dev-panel` → [#54](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/54). `Settings.tsx` (thin shell with 5-tap version label) + `DevPanel.tsx` (per-flag switches with descriptions, Reset all). Persists via `setFlagOverride`. Settings reachable from ModeBrowse for now; Phase 4's Drawer will surface it from the hamburger menu. **Stacked on #53.**

  Phase 12 (DevPanel) landed before 4 because it had no new dependencies and unblocks QA of all subsequent phases.

  Subsequent PRs added in session 2:
  - **Phase 4** — `feat/journey-hamburger` → [#56](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/56). @react-navigation/drawer + react-native-reanimated@~3.16. RootStack (Orientation + Main) → MainDrawer with Home/TodaysMix/Practice/PhotoMatch/MyStudio/StudioPass/Settings/DevPanel. Custom DrawerContent with accent-tinted Studio Pass + flag-gated Photo Match.
  - **Phase 5** — `feat/journey-todays-mix` → [#57](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/57). TodaysMix wrapper injecting today's externalTarget + 6-attempt lock-in + auto-clear at ΔE≤4. Persists journeyState.cleared + streak walk-back computation. Re-exports scoreColorMatchState.
  - **Phase 6** — `feat/journey-share` → [#58](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/58). react-native-view-shot + expo-sharing. ShareArtifact (wordmark, streak, target, swatch strip) + ShareModal preview → captureRef → Sharing.shareAsync.
  - **Phase 7** — `feat/journey-practice` → [#59](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/59). Practice hub with Value live, Hue + Temperature dimmed "coming soon" gated by feature flags. ValueLesson reuses ColorMatchScreen.
  - **Phase 8** — `feat/journey-photo-match-integration` → [#60](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/60). Re-enables photo-paint in modes/index.ts (expo-image-picker @^56.0.14 still exports MediaTypeOptions; verify passes). PhotoMatch screen mounts via ModeHost.
  - **Phase 9** — `feat/journey-my-studio` → [#61](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/61). 6-section My Studio: header, streak smear (28px), painted-month calendar, paintings empty-state, my-pigments dollops + add button, master-palettes coming-soon.
  - **Phase 10** — `feat/journey-swap-set` → [#62](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/62). packages/paint-data/src/pigmentSets.ts (PIGMENT_SETS: Carder free + 3 pass-locked + Studio Mix custom). SwapSet + CustomSetPicker screens. journeyState gains activeSetId + customSetPigments.
  - **Phase 11** — `feat/journey-studio-pass` → [#63](https://github.com/daniaelhassan-tech/Apps-for-Artists/pull/63). 30-day trial CTA + 3 tier cards ($39/yr highlighted, $4.99/mo, $99 lifetime). Mocked entitlement flip — tapping any CTA sets journeyState.hasPass=true. Active state renders when hasPass.

  **Phase 13 status — PARTIALLY BLOCKED.** Credentials checked: `eas whoami` returns dania519 + forebuilder; `gh auth status` authenticated; `~/.config/eas/play-ultramarine.json` present. So `pnpm staging` is _runnable_, but two preconditions are open:
  1. **All 13 stacked PRs are unmerged.** The session 2 PRs were opened sequentially branched off the prior phase, so the Phase 11 head (`feat/journey-studio-pass`) contains every commit from Phases 1→11. The PRs are CI-green on the early ones (50, 52, 53, 54, 55, 56, 57); later PRs (58, 59, 60, 61, 62, 63) had not yet completed CI at status-write time. The auto-classifier denied `gh pr merge` for auto-self-merging unreviewed PRs to the default branch — by design.
  2. **`pnpm staging` will build from whichever working tree it runs in.** It does not enforce "must be on main." It bumps `apps/mobile/app.json`, generates release notes from the last 15 merged PRs to main (so notes will _not_ yet reflect the journey work), builds the AAB via EAS, submits to Play internal, promotes to closed alpha. Running it from the Phase 11 head ships the full journey to closed testing — but with release notes that don't yet mention it (since the journey PRs are unmerged).

  **Resolution paths for Dania:**
  - **A (cleanest).** Dania reviews + merges the 13 PRs in order on her machine, then runs `pnpm staging` from main. The release-notes script will pick up the journey PR titles.
  - **B (skip-PR shortcut).** Authorize either (a) self-merging the PR stack via `gh pr merge --merge`, or (b) direct fast-forward push of `feat/journey-studio-pass` → `main` (branch protection rules permitting). Then `pnpm staging`.
  - **C (ship now from integration branch).** Run `pnpm staging` from `feat/journey-studio-pass` without merging — closed-testing tester app contains the full journey, but main is unchanged and release notes won't reflect the journey content. Merging the PRs to main becomes a separate cleanup task.

  **Open follow-ups beyond the phase list:**
  - StreakSmear: implement the masked PaletteKnife smear PNG (react-native-svg mask or platform-split tinted-image).
  - Carder/Value-dock palette restriction: ColorMatchScreen still uses its built-in 12-pigment palette. TodaysMix and ValueLesson should read from `getActivePalette()` and filter the dock accordingly. Separate PR.
  - `docs/feature-flags.md` references a `FEATURES` import; the implementation uses `getFlags()` instead so runtime overrides take effect. Reconcile the doc.
  - Carder set in `pigmentSets.ts` uses `PB15:0` as an Ultramarine stand-in (the real PB29 Ultramarine isn't in @afa/paint-data yet). Adding PB29 to paint-data is a follow-up for visual fidelity.
  - Studio Pass purchase wiring: RevenueCat or Play Billing. Currently mocked.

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
