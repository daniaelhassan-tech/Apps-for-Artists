# Journey Bugs Roundup — Play Store testing pass

Branch: `fix/journey-bugs-roundup` (worktrees/journey-rn-port)
Source: Dania's Play Store testing notes, 2026-05-28

Each item lists the **bug**, where it lives, and the **proposed fix**. Items are independent — can be PR'd separately or bundled.

---

## 1. Daily Mix: score widget intercepts palette taps

**Symptom:** In daily mix, the score banner sits on top of the bottom palette so pigments can't be selected to remix.

**Location:** `modes/color-match/src/ColorMatchScreen.tsx` lines 587–593 (score badge), 722–814 (palette block).

**Diagnosis:** The score badge already has `pointerEvents="none"` and the palette block has `pointerEvents="box-none"` — but the issue is the daily-mix screen (TodaysMix), not ColorMatchScreen. Need to inspect `TodaysMix` rendering — score there likely doesn't carry the same `pointerEvents="none"` guard, or is in a sibling container with hit-testable bg.

**Fix:** Match TodaysMix's score positioning to ColorMatchScreen's (`pointerEvents="none"` on the score wrapper; verify zIndex doesn't shadow palette hit area). Test on device.

---

## 2. Selecting a new palette should set it active (except in value mode)

**Symptom:** Picking a new palette doesn't update the "active palette" everywhere it should.

**Location:**

- `packages/game-shell/src/activePalette.ts:82` — `setActivePalette(ids)`
- `apps/mobile/src/screens/CustomSetPicker.tsx:36` — calls it
- `apps/mobile/src/screens/SwapSet.tsx:39,41` — calls it

**Diagnosis:** Some palette-pick paths don't call `setActivePalette`. Value-mode lesson should be guarded so picking pigments for a value lesson doesn't overwrite the user's active palette.

**Fix:**

1. Audit every place a palette is selected (daily mix, photo match, swap, custom picker, value lesson) — call `setActivePalette` on all of them _except_ the value-lesson flow.
2. Add an `isValueLessonContext` guard at call sites in `ValueLesson.tsx`.

---

## 3. Practice: add a "Generate New Card + Practice" entry

**Symptom:** Need a new practice menu entry that combines "generate new card" with practice mode.

**Location:** `apps/mobile/src/screens/Practice.tsx` lines 34–49 (LessonCard list), 55–84 (LessonCard component).

**Fix:** Add a fourth `<LessonCard>` (e.g. "Free Practice" or "New Card + Practice") with a new `onOpenFreePractice` callback. Wire the callback in `App.tsx` to mount color-match with a fresh generated card. Confirm UX copy with Dania.

---

## 4. Studio: "My Pigments" always shows the golden pigments

**Symptom:** The studio "my pigments" tile always renders the golden/starter dock regardless of the user's actual saved palette.

**Location:**

- `apps/mobile/src/screens/MyStudio.tsx:30–36` — reads via `getActivePalette()`
- `packages/game-shell/src/activePalette.ts:31–32, 69–72` — envelope version mismatch returns `STARTER_DOCK_IDS` fallback

**Diagnosis:** Stored envelopes from older versions fail the schema check, so every load falls back to STARTER_DOCK_IDS (the golden set). Either CURRENT_VERSION got bumped without a migration, or `setActivePalette` isn't being called on the paths that update the dock.

**Fix:**

1. Log version mismatches in dev.
2. Either add a migration from version 0 → 1 in `activePalette.ts` or stop bumping versions when the shape is compatible.
3. Verify the active palette is written when Dania completes a swap.

---

## 5. Studio: "My Paintings" doesn't update from Photo Match

**Symptom:** Paintings completed in photo match don't appear in studio's "my paintings" list.

**Location:**

- Photo match saves to its own mode state: `modes/photo-paint/src/engine/index.ts:599–647` (`saveCurrentPainting`) → MMKV key `gameshell.mode.photo-paint`
- `apps/mobile/src/screens/MyStudio.tsx:64–69` — reads `journeyState`, which has no `paintings` field

**Fix:** In MyStudio, read photo-paint state via `loadState('photo-paint')` (or expose a `getSavedPaintings()` helper from `@afa/mode-photo-paint`) and render its `savedPaintings`. Optionally also surface color-match recipes once that mode persists keepsakes.

---

## 6. Value mode: recipe colors mismatch + score too low

**Symptom:** In value-lesson mode, matching the recipe yields a _slightly different_ color than the target, and the value-score is lower than feels right.

**Location:** `apps/mobile/src/screens/ValueLesson.tsx` (582 lines — value-mode lives here, not in color-match).

**Diagnosis:** Two likely causes:

1. The target color shown is computed one way (e.g. direct hex) but the "match" is computed by mixing the displayed recipe through the spectral mixer → small ΔE because spectral round-trip ≠ source hex.
2. Value-mode scoring uses generic ΔE which weights chroma/hue heavily — for a _value_-only lesson, score should weight L* and de-weight a*/b\*.

**Fix:**

1. Read ValueLesson scoring path; confirm target generation uses the same mixer as the user's recipe so both sides round-trip identically.
2. Replace ΔE2000 with an L*-dominant metric (e.g. weight ΔL 3×, Δa/Δb 1×) for value-mode score normalization, so a correct *tonal\* match scores high even if chroma drifts.

---

## 7. Background / canvas color inconsistency across modes

**Symptom:** App background, canvas background, slide-up panels, photo-match bg, today's-mix bg are all _slightly_ different shades.

**Locations:** Hardcoded hex values are sprinkled across `PhotoPaintScreen.tsx` (40+ `backgroundColor` assignments mixing `T.bg`, `T.card`, `T.bgEdge`, `#C49A6B`, `#1F1B17`, `#FFFFFF`, rgba variants), `ColorMatchScreen.tsx`, `TodaysMix.tsx`, and slide-up-panel components. Theme tokens already exist at `apps/mobile/src/theme.ts`:

```
ink #1A1A18 · inkSoft #4B4842 · paper #F1ECE0 · paperWarm #E5DECF · accent #1E2D8F ...
```

**Fix:**

1. Pick the canonical app background from photo-match (per Dania) — likely `colors.paper` (`#F1ECE0`) or `paperWarm`. Document which token represents "app surface."
2. Sweep every screen's outer `backgroundColor` to consume that token.
3. Same sweep for slide-up panels — single shared `Panel` component or a single panel-bg token (`colors.panel`).
4. Ban hardcoded hex literals in screen/component code via a lint rule (Phase 2).

---

## 8. Design system / HTML preview — do we have one?

**Answer:** Yes, partially.

- **Tokens:** `apps/mobile/src/theme.ts` — colors, space, type, radius scales. Lean (45 lines).
- **Spec:** `docs/design/designsystem.md` — full prose spec (326 lines).
- **HTML previews:**
  - `docs/design/designsystem-options.html`
  - `docs/design/designsystem-picker.html`
  - Plus journey/screen previews under `docs/design/progression-research/04-screens-*.html` (palette collection, pigment ladder, studio pass, master class, daily palette, eye rating)
- **Gap:** The HTML previews are _picker/option boards_, not a living-styleguide HTML that mirrors React Native components 1:1. The modes (especially photo-paint) drift from `theme.ts` with inline hex.

**Recommendation (separate task, not this PR):**

1. Promote one of the existing HTML previews to a canonical `docs/design/styleguide.html` showing: every color token as a swatch, every type scale, every component (Card, Panel, Pill, LessonCard, ScoreBadge, Palette).
2. Add a CI check that hardcoded hex literals don't appear outside `theme.ts` / paint-data.
3. Optional: a single command (`pnpm styleguide`) that opens the HTML so Dania can eyeball it next to the running Expo app.

---

## Suggested PR slicing

- **PR A — pure bug fixes (low risk):** §1 daily-mix taps, §4 my-pigments fallback, §5 my-paintings wiring.
- **PR B — value mode:** §6 (scoring + recipe round-trip).
- **PR C — practice entry + active-palette audit:** §2 + §3.
- **PR D — bg color sweep:** §7 (touches every screen — keep isolated).
- **Separate task / RFC:** §8 styleguide HTML + lint rule.
