# Ultramarine — Idea Board

## Context

Dania is brainstorming game-mode and "value" ideas for Ultramarine (the first app on the `apps-for-artists` monorepo). The brief is twofold:

1. **What's the "value" customers will pay for?** — name it explicitly, so every mode can be scored against it.
2. **Capture and score the ideas she just listed**, plus generate 5 more.

The product tension to hold: it should feel ASMR-calm but also have a quietly addictive "one more round" pull — the way Duolingo, Wordle, and tuning a guitar all hook you. ASMR ≠ frictionless; ASMR + micro-mastery is the wedge.

This is an ideation doc, not an implementation plan. No code changes follow from this directly — Dania picks which 1–2 ideas she wants to build next, and we'd write a separate implementation plan for those.

---

## The "value" frame (proposed)

Customers will pay for one of three things. Every mode should hit at least one; the best modes hit two:

1. **Skill formation** — "I am actually getting better at seeing and mixing color." (The Duolingo / tuner / Anki axis. Measurable, progressive, sticky.)
2. **Sensory pleasure** — "This is the most satisfying thing on my phone." (The ASMR / fidget / Alto's Adventure axis. Defensible against churn.)
3. **Creative artifact** — "I made something I want to keep or share." (The palette-builder / photo-derived-palette axis. Drives organic acquisition.)

Skill formation is the strongest paywall lever (people pay for tools that make them better). Sensory pleasure is the strongest retention lever. Creative artifact is the strongest virality lever. The current `color-match` mode is mostly axis #2 with a thin slice of #1 — the scored ideas below push hard on #1 and open a door to #3.

---

## Scoring rubric

Each idea is scored 1–5 on four dimensions, then given a single composite call (🟢 build next / 🟡 build later / 🔵 keep but deprioritize / 🔴 cut or rethink).

| Dim                | What it asks                                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Value fit**      | Does it advance skill / sensory / artifact in a way users would pay for?                                                                                          |
| **Addictive pull** | "One more round" quality. Variable reward, clear progression, micro-mastery.                                                                                      |
| **ASMR coherence** | Does it stay in the calm/satisfying register, or does it pull the app toward "another mobile game"?                                                               |
| **Build cost**     | Inverted — 5 = trivial, 1 = significant new engine work. Reflects what's actually in `packages/color-engine`, `packages/paint-data`, `packages/game-shell` today. |

Engine reality check (grounds the build-cost scores):

- N-pigment mixing is **already supported** (`ColorMixer.mix()` takes any-length input — [`packages/color-engine/src/ColorMixer.ts`](packages/color-engine/src/ColorMixer.ts)).
- ΔE2000 is the only public distance; **per-axis deltas (hue/value/chroma) exist internally in [`hints.ts:70-75`](packages/color-engine/src/hints.ts:70) but aren't exposed.** A tuner needs ~a day to surface them.
- Warmth/coolness is a **discrete `bias: 'warm' | 'cool' | 'neutral'` per pigment** ([`packages/paint-data/types.ts:17`](packages/paint-data/types.ts:17)), not a continuous temperature. A continuous "warmth axis" is real R&D (CCT estimation from spectral data, or a custom warm/cool projection).
- `GameMode<TState, TScore>` is fully generic — card games, flashcards, and canvas modes all fit ([`packages/game-shell/src/GameMode.ts:35-48`](packages/game-shell/src/GameMode.ts:35)).

---

## Dania's ideas — captured and scored

### 1. Color Tuner — start with Ultramarine + White, scale up

> Like a guitar tuner: show where you are relative to where you need to go, with haptic feedback when you cross the target threshold on value or hue. Start with 1 pigment (Ultramarine) + white. Build up to Cadmium Yellow + Alizarin Crimson + Ultramarine + white.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 5              | 5              | 4                 |

**Call: 🟢 Build next.** This is the strongest idea on the page and probably the most important product insight in the brainstorm. The tuner metaphor solves the core "what is the user actually learning" problem — it teaches you to _see_ color the way a guitar tuner teaches you to _hear_ pitch. The progression (1 pigment → 4 pigments) is a perfect Duolingo-style skill tree.

The haptic threshold crossing is the addictive hook — it's the closest thing to a slot-machine reward that still fits ASMR.

Build cost is 4/5 (not 5) because the engine needs ~a day's work to expose per-axis deltas — the math is already in [`hints.ts:70-75`](packages/color-engine/src/hints.ts:70), just not as a public `ColorMixer` method. Then the tuner UI itself is a Skia/Reanimated component, very buildable.

**Why this is the wedge:** every other idea in the list either uses the tuner (warmth tuner, progression) or sits alongside it (cards, photo). Build this first, ship it, see what it unlocks.

---

### 2. Warmth/Coolness Tuner

> A second tuner axis for warm/cool, if that's technically possible with the engine.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 4              | 5              | 2                 |

**Call: 🟡 Build later — but flag the engine work now.**

Pedagogically this is gold. Warm/cool is one of the hardest things for beginning painters to see, and a tuner that gives haptic feedback when you've drifted cool of the target would be a real teaching tool — there is genuinely nothing else like it on the App Store.

**The catch is the engine.** Today, "warmth" is a discrete per-pigment tag, not a continuous quantity ([`paint-data/types.ts:17`](packages/paint-data/types.ts:17)). To give a continuous warmth reading on an arbitrary mixed color, we need one of:

- CCT (correlated color temperature) estimation from the spectral curve — real but tractable
- A custom "warm/cool projection" — pick a warm pole (e.g., orange ~30°) and cool pole (~210°) in Lab and project the mixed color onto that axis. Cruder, but ships in a day.

**Recommendation:** ship the hue+value tuner first (idea #1), then a v0.1 warmth tuner using the projection approach to validate demand before doing the real CCT work. Score reflects the v0.1 path; full CCT would drop build cost to 1.

---

### 3. Progression / mode tree — build to harder challenges

> Earn progress within the game with modes that build to harder challenges.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 5              | 4              | 3                 |

**Call: 🟢 Build next, but as a layer not a mode.**

This is the meta-system that makes everything else sticky. Duolingo's skill tree, Headspace's courses, Wordle's streak — the artifact that turns a 3-minute experience into a daily habit. This is also the foundation that makes a subscription make sense (free = unlock at the natural pace; paid = unlock everything + extra exercises).

ASMR coherence is 4 not 5 because there's a real risk it pushes the app toward "Candy Crush with paint" if the unlocks get gamey (XP bars, level-up sounds, etc.). Keep the visual language quiet: progress shown as a growing palette of unlocked pigments, not a number going up.

Build cost 3/5 because it requires a save-state layer in `game-shell` that doesn't exist yet, plus a meta-UI shell above the per-mode UI.

**Sequence it after idea #1.** You need at least one mode with a clear difficulty axis (the tuner has one — # of pigments) before progression has anything to progress through.

**The learning spine.** The difficulty axis is not just "# of pigments." It is a _fixed pedagogical sequence_ that mirrors how painters actually learn color:

1. **Value** (light/dark) — match value-only targets, ignore hue. Taught by the **Brightness Meter** (idea 1a below).
2. **Hue** — match hue holding value roughly constant. Taught by the **Hue Tuner** (idea 1, framed as hue-axis at this stage).
3. **Chroma / saturation** — match how intense vs muted a color is, holding hue and value constant. Taught by the **Chroma Meter** (idea 1b below).
4. **Multi-axis** — match all three at once. The full Tuner (idea 1).
5. **Constraint mode (no black)** — mix any target without using black. Forces the player to learn how complementary pigments dull each other. The **Constraint hard mode** modifier (idea 3a below).
6. _(No-white constraint dropped 2026-05-22 per Dania's call. The no-black mode alone carries the constraint tier — doubling it was overkill.)_

Progression's job is to wrap this spine in a habit-forming surface. The wrapping itself (Duolingo skill tree? Headspace chapters? Procreate palette collection?) is the open design question. The spine is fixed.

---

### 1a. Brightness Meter — value-only on-ramp

> A single-axis meter that teaches **value** (light/dark) before the player worries about hue or chroma. Match a target's value with a small set of pigments. Haptic threshold when value lands. The simplest possible teaching surface.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 5              | 5              | 5                 |

**Call: 🟢 Build next.** The prerequisite teaching surface that precedes the Tuner (idea 1). Single-axis is cheaper than multi-axis — same engine work, simpler HUD (one bar instead of three).

This is **not** a sister of the Tuner; it is a predecessor. The Tuner is the multi-axis instrument; the Brightness Meter is the single-axis on-ramp. A player who can't yet hear pitch shouldn't be given a chord tuner.

**Why this is the right first rung:** value is the most important and most neglected dimension in beginning painting. A painting with correct values and wrong hues reads as a coherent scene; correct hues and wrong values look like garbage. Teach this first.

Pairs with the Chroma Meter (idea 1b) as the two single-axis predecessors to the multi-axis Tuner.

---

### 1b. Chroma Meter — saturation-only instrument

> A single-axis meter that teaches **chroma** (saturation — how intense vs muted a color is, distance from neutral grey). Match a target's chroma holding hue and value roughly constant.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 4              | 5              | 4                 |

**Call: 🟢 Build next (after Brightness Meter and Hue Tuner).**

Chroma is the third and most subtle of the three axes. Painters learn it last because it's the hardest to _see_ in isolation — a more-saturated red and a less-saturated red can look identical to an untrained eye when the value matches. A dedicated meter that holds value and hue constant and asks only "how saturated?" trains the eye for the discrimination that real palette mixing requires.

**This is not a "brightness meter for chroma."** The two are different dimensions with different perceptual properties. Don't conflate the terms.

Build cost is 4 (not 5) because the chroma axis needs careful target generation — pairs of swatches that differ _only_ in chroma require holding L and hue-angle constant, which is doable in Lab space but takes more care than the value or hue cases.

---

### 3a. Constraint hard mode — mix without black

> A **modifier** applicable to any mixing mode. At the easy setting, black is removed from the available pigments; the player must dull complementary pigments against each other to reach low-chroma neutrals. At the hardest setting, white is also removed; the player must lighten with unmixed pale pigments or by pure dilution.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 5              | 5              | 4                 |

**Call: 🟢 Build next as the top tier of the learning spine.**

This is **not** a standalone mode. It is a _modifier_ that any mixing mode (Tuner, Brightness Meter, color-match) inherits. The toggle lives in the level config and gates which pigments appear in the dock.

**Why it matters pedagogically:** intermediate painters lean on black to dim a color and white to lighten it. Both habits flatten paintings — black-darkened mixes go muddy and dead, white-lightened mixes go chalky and pale. Real palette mastery means lightening with cadmium yellow, dulling with the complement, and dropping value through the saturated pigments themselves. The constraint mode trains exactly this.

Build cost is 4 (not 5) because the unlock logic and dock-filtering plumbing exist as part of any progression layer; the only mode-specific work is verifying each level's target set is _reachable_ without the disallowed pigment(s) — a one-time engine check per level.

This is the top of the [learning spine](#3-progression--mode-tree--build-to-harder-challenges). A player who clears multi-axis matching graduates to constraint mode and learns the part of color mixing that books cannot teach.

---

### 3b. Photo Match — game mode in parallel development

> Snap or import a photo of a scene. The app reduces it to ~5 anchor colors. The player mixes each one in turn using their current pigment set. Output: a saved "painting palette" (a swatch set keyed to that photo) that the player can use as a recipe map when painting the actual scene on canvas.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 4              | 4              | 2                 |

**Call: 🟢 Build (in a parallel branch under feature flag `photoMatch`).**

This is the killer feature for working painters and one of the strongest Studio Pass anchors. Dania is developing it on a sibling branch; the main progression branch only stubs it (a "soon" entry in the hamburger and a "My Paintings" row in My Studio that fills in once the feature ships).

The hard part is the reverse mapping — turning extracted Lab colors back into mixable recipes using only the player's current pigment set. Engine work, not UI work.

---

### 3c. Personalized Studio — plants, tea, brushes in water

> The My Studio surface is the player's home in the app. It should be customizable in subtle, cozy ways: a small plant in the corner, a cup of tea, brushes resting in a jar of water. None of them functional — they're just the apartment around the work. Earned over time (one new item per N weeks of play) or available as cosmetic IAP.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 4         | 4              | 5              | 4                 |

**Call: 🟡 Build behind feature flag `personalizedStudio`.** v1 ships the clean My Studio surface. The cozy variant lives behind a flag until the items themselves are designed. Eventual loose-IAP candidate inside Studio Pass — or a Forest-style earn-them-by-playing system.

The flag exists so the cozy version can be turned on for user-testing without a code rebuild. Order of operations: ship clean first, design the items, flip the flag.

---

### 4. Multi-color palette mix — 3 colors in the same target space

> A palette where you have to mix 3 colors that all sit in the same target space.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 4         | 3              | 5              | 4                 |

**Call: 🟡 Build later — strong as a variant, weak as a mode.**

I'd reframe this. "Mix 3 colors in the same target space" is a _constraint_ you can apply to the existing color-match mode (or to the tuner), not a standalone mode. As a constraint it's interesting — it teaches palette cohesion, which is a real skill — but as a separate game it competes with the simpler tuner for attention without adding a new mechanic.

**Recommendation:** keep this in your back pocket as a "Harmony" challenge inside the progression tree (idea #3). E.g., "Level 4: hit three targets that all share the same value range." Reuses everything you've already built.

Engine cost is low — `ColorMixer.mix()` already handles N pigments, you just need a UI that holds three target swatches and three mix attempts.

---

### 5. Flashcards — warm/cool, dark/light, or compare two colors

> A flashcard mode where you have to say if a color is warm or cool, dark or light. Or compare two colors.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 4              | 4              | 5                 |

**Call: 🔵 Keep but deprioritize.** _Down-ranked 2026-05-20 — Dania cut from the current roadmap. Kept on this page as a parked idea, not a build-next._

The Anki / Quizlet move. Builds perceptual skill _without_ requiring the user to mix — the 60-second filler shape (in line, on the bus). The right mode if/when daily-streak mechanics become the priority. For now, the learning spine (Brightness Meter → Hue Tuner → Chroma Meter → multi-axis → constraint hard mode) and its progression wrapper are the wedge; flashcards sit on the bench.

ASMR coherence is 4 not 5 because flashcards are inherently a bit "quiz-like" — but you can dress them ASMR (soft chime on correct, no harsh red X on wrong, just a gentle pulse).

Build cost is 5/5 (cheapest mode on this list). No mixing engine needed — just render two swatches and ask a question. The `GameMode` contract supports it ([`GameMode.ts:35`](packages/game-shell/src/GameMode.ts:35)).

---

### 6. "War" card game — warmer color wins

> A war-type mode with two decks: warmer color wins. You collect warm colors on one side, cool on the other.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 3         | 4              | 3              | 4                 |

**Call: 🔵 Keep but deprioritize.**

The "you collect warm on one side, cool on the other" insight is lovely — it visualizes the bifurcation of the artist's palette, which is a real conceptual thing painters learn. But the war mechanic itself is randomness-driven (you draw what you draw), which means the _skill_ component is low. You're not getting better at seeing color; you're flipping cards.

There's a version of this that works: make it not war, but a **"call it"** game — you see two cards face-down, predict which will be warmer, then flip. Now there's skill (reading subtle cues) and addiction (variable reward). Same collect-the-decks payoff.

If you keep it as straight war, save it for after you've shipped the things in the green tier — it's a fun side-mode, not a wedge.

---

### 7. Paint Chip card stack — pull, mix, recipe, dollop

> Stack Paint Chip cards with a reveal mechanic. Pull cards from the stack to mix, determine the recipe, drop a dollop of that mixed color into your palette.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 5              | 5              | 3                 |

**Call: 🟢 Build next (after tuner).**

This is the second-strongest idea on the page and the one most likely to drive organic word-of-mouth. The mechanic is genius: it's a tactile, low-stakes way to discover what happens when you mix pigments you wouldn't normally think to combine, _and_ it produces an artifact (a custom palette) the user owns. That artifact hits the "creative artifact" lever from the value frame above — which means it's the most shareable thing in the brainstorm. ("Look at the palette I built this week.")

The "determine the recipe" beat is the addictive hook — it turns mixing into a discovery puzzle, not a copying exercise. The "dollop into your palette" beat is the ASMR payoff.

Build cost is 3/5: the card stack UI is new, the palette-as-artifact persistence is new, and you probably want each dollop to be a beautiful little Skia thing — but none of it requires engine work.

**This is your "made you fall in love" mode.** The tuner makes the app skillful; this makes it _yours_.

---

### 8. Photo → engine → color blocks + top 5–8 colors

> Take a photo of something you want to paint. The engine determines color blocks and the top 5–8 colors.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 3              | 4              | 2                 |

**Call: 🟡 Build later — premium feature, not v1.**

This is the killer feature for _actual painters_ (the highest-LTV segment) and probably the strongest single-feature paywall in the brainstorm — "extract a palette from any photo" is the kind of thing people pay $9.99/mo for. But it's not what gets you to product-market fit, because:

- Addictive pull is 3 because it's a tool, not a game. People use it once per painting, not 5×/day.
- Build cost is 2 because it requires real ML work: image segmentation, k-means or median-cut palette extraction in LAB space, mapping extracted colors back to _mixable_ pigment combinations (which is the hard part — and the most valuable part).

**Sequence:** ship the tuner, the flashcard mode, and the paint-chip cards first. Then add this as the headline feature of a paid tier ("Plein Air Pro" or whatever). Until then it's a research project disguised as a feature.

---

## 5 new game-mode ideas

### A. **Hue of the Day** — Wordle for color (also called "The Daily Hue")

One target color per day, same target for everyone, you get a small budget of mixing attempts (~6). 5-minute play. Score = how close you got + how few attempts you used. Share your result as a colored grid of attempts (like Wordle's green/yellow/grey squares, but each square is the color you mixed on that attempt, with a small ΔE number).

- **Value fit:** Skill + Artifact (the shareable result). The shareable artifact is the unfair distribution advantage.
- **Addictive pull:** ★★★★★. Wordle's daily-cadence + shareable-result loop is the most-validated mobile pull in the last 5 years.
- **ASMR coherence:** ★★★★★. The shared grid is the entire viral moment, and it's just colored squares — visually quiet.
- **Build cost:** ★★★★. Reuses the mixing engine entirely; new pieces are (1) deterministic daily seed, (2) share-card renderer.
- **Why it matters:** The cheapest path to organic acquisition. Every shared grid is a free install.

**🟡 Build later — outside the current progression-design exploration.** Dania flagged this 2026-05-20 as the canonical "5-minute, share-a-score, viral moment" framing for the app. It is _not_ part of the active progression / learning-spine exploration; it ships as its own feature once the core teaching loop and design system are locked. Captured here so it isn't lost.

### B. **Recipe Memory** — mix from memory, then check

Show the user a target for 5 seconds. Hide it. Ask them to mix it from memory. Reveal both side-by-side and score. Difficulty progresses: 5 sec → 3 sec → 1 sec → "you saw it through your peripheral vision while scrolling."

- **Value fit:** Skill, hard. This trains color memory, which is what separates intermediate painters from advanced ones.
- **Addictive pull:** ★★★★. The reveal is the dopamine moment — you genuinely don't know how close you got.
- **ASMR coherence:** ★★★★★. Quiet, focused, contemplative.
- **Build cost:** ★★★★★. Almost free — reuses existing color-match mode + a timer + a hide/reveal animation.
- **Why it matters:** This is the mode that makes painters say "this app actually made me a better artist." That's the testimonial that sells subscriptions.

### C. **Color Surgery** — fix the muddy mix

You're given a mix that's _almost_ the target but slightly off (too dark, too warm, too chromatic). Your job is to add the smallest possible amount of one pigment to fix it. Scored on accuracy AND on how little you added.

- **Value fit:** Skill, deep. "What do I add to fix this?" is the question every painter asks in front of every canvas. There is no app that teaches this.
- **Addictive pull:** ★★★★. Puzzle structure (each level has a "best" answer) creates the "I can do better" replay loop.
- **ASMR coherence:** ★★★★. The "tiny dollop" interaction is genuinely satisfying.
- **Build cost:** ★★★. Needs the per-axis distance scoring (same work as the tuner — so build the tuner first, then this comes nearly free) plus a puzzle-generator that produces "almost right" mixes.
- **Why it matters:** This is the bridge from "I can mix" to "I can paint." Highest-value skill the app could teach.

### D. **Glaze Stack** — layered transparent painting

Build up a color by stacking thin transparent glazes (the way oil painters actually work — Vermeer-style). Each glaze adds a small amount of pigment; the final color is the cumulative result. Get the target with the fewest, most economical glazes.

- **Value fit:** Skill + Sensory. Glazing is its own technique, and the slow-build sensory feel is uniquely calming.
- **Addictive pull:** ★★★. Slower-paced than the others — won't be your daily-streak driver, but will be the "I open this when I need to wind down" mode.
- **ASMR coherence:** ★★★★★. Watching color emerge through translucent layers is _the_ ASMR moment for painters.
- **Build cost:** ★★★. Needs a glaze-rendering layer in `ui-paint` (alpha-blended Skia layers) — not trivial but well-bounded.
- **Why it matters:** This is the mode that proves Ultramarine isn't a game with paint themes — it's a paint app that happens to be playful. Critical for the artist-credibility positioning.

### E. **Palette Curator** — build a 5-color set that paints a target image

Give the user a reference photo. Ask: "What 5 pigments would you choose to paint this?" They pick from the full pigment library. Score = how much of the photo's color range their 5-pigment palette can reach (via simulated mixing) vs. how restrained their choice was.

- **Value fit:** Skill + Artifact. The teachable skill is _palette economy_ — knowing which 5 paints can do the work of 15. The artifact is the curated palette itself, which they can save/share/use in other modes.
- **Addictive pull:** ★★★★. There are multiple "right" answers; you replay to find a better one.
- **ASMR coherence:** ★★★★. Less ASMR than the others (it's more cerebral), but quiet and slow.
- **Build cost:** ★★. This needs the same photo-palette extraction work as idea #8 PLUS a "can these 5 pigments mix to that color?" reachability check. So: real engine work. Schedule after #8.
- **Why it matters:** This is the most painterly mode in the whole brainstorm. It's also the mode most likely to make a real artist tweet about you.

---

## Recommended build sequence

Reading this list, there's a natural ordering — not because some ideas are "good" and others "bad" (most are good), but because some unlock others. Build cheap-and-foundational first; build expensive-and-premium last.

**Wave 1 — the teaching wedge (the learning spine + its progression wrapper):**

1. **Brightness Meter** (idea 1a) — single-axis value mode; the first rung of the learning spine. Cheaper than the multi-axis Tuner; the right on-ramp.
2. **Hue Tuner** (idea 1, restricted to the hue axis) — second rung of the spine.
3. **Chroma Meter** (idea 1b) — third rung; saturation-only teaching surface.
4. **Multi-axis Tuner** (idea 1, full form) — fourth rung; all three axes at once.
5. **Constraint hard mode** (idea 3a) — top of the spine; modifier on any mixing mode.
6. **Progression layer** (idea #3) — the wrapper that turns the spine into a habit. Cross-mode meta-state in `@afa/game-shell`.

_Wave 1 is the focus of the **`experiment/game-progression-goal`** exploration on 2026-05-20 — the design system and progression archetype get locked before any of these build._

**Wave 2 — the artifact and the daily hook:**

7. **The Paint Chip Stack** (idea #7) — the falling-in-love mode and the first thing that produces a _creative artifact_ the user owns. Most likely to drive word of mouth.
8. **Hue of the Day** (new idea A) — Wordle-for-color. The viral-acquisition flywheel once the teaching loop holds.

**Wave 3 — the painter's tools (the paywall):**

9. **Warmth Tuner** (idea #2) — continuous warm/cool axis. Engine R&D.
10. **Photo → palette blocking** (idea #8) — headline feature for _actual painters_ and the strongest single-feature paywall lever. Real ML work (segmentation + palette extraction + reverse mapping). Schedule once the rest of the app holds users.

Everything else (Multi-color palette mix, Flashcards, War / "Call It," Recipe Memory, Color Surgery, Glaze Stack, Palette Curator) gets revisited after Wave 3 ships and there is real user data on what's actually pulling people back.

> Note on "wave," not "version": these are sequencing groups, not release milestones. You can ship Wave 1 to users on its own, or hold and ship Wave 1 + 2 together. The point is the dependency order, not the cadence.

---

## Verification

This is an ideation doc — no code to verify. Dania reviews, picks the 1–2 ideas she wants to move on, and we write a separate implementation plan (e.g., a "Tuner mode + per-axis distance API" plan) before any engine or UI work begins.

If she also wants this captured into the Chief inbox so it surfaces in tomorrow's morning queue, the right move is to dispatch Chief to file it.

---

## Deferred from `journey-rn-port-and-ship` (added 2026-05-28)

These shipped to closed-testing as the v2.0.9 build deliberately _without_ the items below. They were either explicitly out-of-scope in the goal definition, or surfaced as user feedback during testing and parked for a follow-up.

### Engine / mixing surface

- **Streak smear masked PaletteKnife PNG.** v2.0.9 ships a plain colored-fill bar in `StreakSmear`. The prototype masked `PaletteKnifesmeartexture.png` with a colored fill underneath. RN has no direct CSS `mask` equivalent; needs `react-native-svg` `<Mask>` or platform-split tinted-image (iOS `tintColor` / Android colored overlay). Validate cross-platform before adopting.
- **Mix-controls radial menu.** The cleared-state ⌂ home button (v2.0.9) is a stand-in. Long-press on the canvas should open a radial menu carrying: home, try-again, share, undo. Lives on its own `feat/mix-controls-radial` branch.
- **PB29 in `@afa/paint-data`.** Carder's Ultramarine currently uses PB15:0 as a stand-in. PB29 is the historically correct pigment and reads cooler/more granulating. Add the spectral data + masstone hex.
- **Value Tuner UI.** Per-axis distance + tuning dial; sibling to the Free-Practice approach in v2.0.9. Designed in `feat/value-tuner`. Behind the `valueTuner` flag.

### Curriculum / lessons

- **5-round value progression with two-color-same-value exercises.** "Get this grey from white + ultramarine only" style. Teaches the value-vs-temperature decoupling. Includes a Carder-no-black round. Value-specific coaching tips ("you went too cool — pull back UM and add a touch of yellow"). Parallels the tuner work — both are about teaching one axis at a time. Currently v2.0.9 has 3 rounds: W+Bk grey, +UM cool grey, +UM deep slate.
- **Hue practice lesson.** Color-wheel UI. Behind `hueLesson`; the entry card in Practice already renders dimmed with "coming soon."
- **Temperature practice lesson.** Continuous warm/cool axis (related to wave-3 Warmth Tuner). Behind `temperatureLesson`.
- **"No-white" / constraint hard mode on Today's Mix.** Surfaces after enough dailies cleared. Behind `noBlackMode`.

### Studio / personalization

- **Personalized Studio variant.** The cozy My Studio with plants, tea, brushes-in-water motifs. Behind `personalizedStudio`. Designed in `feat/personalized-studio`.
- **Master Palettes section in My Studio.** Currently four placeholder tiles labelled "coming soon." Each unlocks an authored historical palette (Old Masters, Carder, Daniel Smith, Golden) with curated lessons keyed to that set.

### Monetization

- **Real Studio Pass purchase via RevenueCat or Play Billing.** v2.0.9 mocks the purchase — tapping any tier sets `journeyState.hasPass = true`. Replace with real entitlement check + restore-purchase + receipt-validation. Document integration points already exist in `StudioPass.tsx`.
- **Real-world paint-set licensing.** Daniel Smith / Golden / Old Masters require licensing agreements before their authored sets and lessons can ship to users. Until then, the sets in `pigmentSets.ts` use generic ID-coded approximations.

### Sequencing note

None of these are blockers for the next two waves of new modes (Tuner, Brightness/Chroma Meter, Paint Chip Stack, Hue of the Day). They're polish + monetization + curriculum extensions that compound the existing journey shell without changing its shape. Most likely sequencing:

1. PB29 + the value 5-round expansion ride together as a "Value depth" PR; cheap, high impact on the teaching loop.
2. Mix-controls radial menu + streak smear PNG variant ride together as a "Visual polish v2" PR.
3. Master Palettes + paint-set licensing is gated on real partner conversations; it doesn't ship from engineering alone.
4. RevenueCat wiring waits until either (a) the first paying-user signal in closed-testing is strong enough to justify the work, or (b) Studio Pass becomes the user-visible reason a closed-tester churns.

---

## Shell & navigation ideas (captured 2026-05-29)

From Dania's review of the drawer menu (the slide-in nav with Today's Mix / Practice / Photo Match / My Studio / Studio Pass / Settings). The current drawer reads flat and undifferentiated: a wordmark, six equal-weight text rows, and a solid blue pill that happens to be sitting on "Studio Pass." These ideas tighten the drawer into a navigable, on-brand surface. Design-area work — anything here that introduces a new token or pattern originates from `docs/design/` (see [designsystem.md](design/designsystem.md)), not ad-hoc in the shell.

### N1. Branded icon + header in the drawer

> The drawer header is just the "Ultramarine" wordmark. Add the branded app icon (the same `Ultramarine-Icon.png` that bug #24 is about wiring into builds) beside or above the wordmark so the menu opens with identity, not plain text.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 3         | 2              | 4              | 5                 |

**Call: 🟢 Build next — cheap, high polish-per-hour.** Pure presentation: drop the icon asset into the drawer header with the wordmark. Coordinate with bug #24 so the icon asset is settled in one pass. No engine work, no new pattern — just uses the existing brand asset.

### N2. More navigable IA — group gameplay vs. account

> Six flat rows give every destination equal weight. Group them: a **gameplay** cluster (Today's Mix, Practice, Photo Match) and a **studio/account** cluster (My Studio, Studio Pass, Settings), separated by a divider or a quiet section label. This is also the answer to "should Studio Pass / My Studio / Settings be grouped together" — yes, as the lower account/studio cluster, distinct from the modes you actually play.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 4         | 2              | 4              | 4                 |

**Call: 🟢 Build next.** Information-architecture clarity with no engine cost — a divider + section grouping in the drawer. The grouping should originate in the design area (it's a journey/IA decision), then the shell consumes it. Pairs naturally with N1 and N3 as a single "drawer pass."

### N3. Fix / rethink the selected-state highlight ("why is the blue pill on Studio Pass?")

> The solid blue pill is parked on **Studio Pass** even though that doesn't look like the current screen. Either the active-route highlight is stuck/defaulting to the wrong row (a **bug** — the pill should track the screen you're actually on), or the pill is being used as a _promotional_ emphasis on Studio Pass (an upsell), which is confusing because it reads identically to a nav-selection state. Decide which it is: if it's selection state, fix it to follow the current route; if it's an upsell, give it a visually distinct treatment (badge / accent outline) so it doesn't masquerade as "you are here."

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 4         | 2              | 4              | 4                 |

**Call: 🟢 Build next — verify whether it's a bug first.** Quick repro: open the drawer from different screens and watch whether the pill follows the active route. If it always lands on Studio Pass regardless of screen, it's a selected-state bug; log it in Known bugs and fix. If it's an intentional upsell, it needs a non-selection visual language (this is a design-area call). _Flag: likely overlaps a real bug — confirm before treating as pure design._

### N4. "Dollopy" selected state — less flat, more paint

> The blue pill and the drawer generally feel flat. Make the active-row indicator feel like a **dollop of paint** rather than a flat rounded rectangle — soft organic edge, a hint of dimensionality (subtle gradient / knife-smear texture), in the brand blue. Same complaint applies to the palette of the drawer overall: it's too flat for a paint app.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 3         | 3              | 5              | 3                 |

**Call: 🟡 Build later — design-area exploration first.** This is the most on-brand of the four (a paint app's nav should feel like paint) but it's the one that invents a new pattern, so it can't be done ad-hoc in the shell — it needs a "dollop" treatment defined in the design system first, then applied. Shares DNA with the paint-dab/square-swatch work (Known bug: paint dabs should be squarish swatches) and the [StreakSmear PaletteKnife PNG](#engine--mixing-surface) deferral — if a reusable paint-textured surface gets built for those, the dollopy nav indicator can reuse it. Sequence after the flat-IA fixes (N1–N3) land, since those are cheap and this is a deeper design pass.

---

## Photo Match UX ideas (captured 2026-05-29)

From Dania's review of the Photo Match screen (the photo → anchor-colors → mix-each flow; mode dir `modes/photo-paint/`, see [ADR-0005](adr/0005-photo-paint-imports-colormatch.md)). The screen today leads with a big photo and two heavy text buttons ("Mix this color →" / "Skip ›"), buries the painting palette near the bottom as faint empty circles, and exposes a long "Do it for me — auto-mix the rest →" button at the very bottom. These ideas re-rank the screen around the artifact the player is actually building. Layout/term changes touch the design area + journey; new patterns originate from `docs/design/`.

### P1. Mix / Skip as icons, not text buttons

> "Mix this color →" and "Skip ›" are too big and too wordy. Replace them with compact icon buttons (e.g. a knife/brush or check for "mix," a chevron/skip-forward for "skip"). Frees vertical space and reads faster.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 3         | 3              | 4              | 4                 |

**Call: 🟢 Build next.** Cheap presentation change. One caveat: icon-only "mix" risks ambiguity for first-timers — consider keeping a tiny label or a first-run tooltip. Icon choices come from the design system (don't invent glyphs ad-hoc).

### P2. Painting palette is the hero — move it to the top

> The painting palette is the artifact the whole mode produces (the swatch set keyed to the photo). Right now it's a row of faint empty circles near the bottom. Promote it to the top of the screen so the player watches their palette fill in as they mix — that's the reward loop.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 5         | 4              | 4              | 3                 |

**Call: 🟢 Build next — the highest-value item in this batch.** Reordering the screen so the filling palette is the persistent hero converts the mode from "task list of colors" to "watch your palette emerge." Connects to the "creative artifact" value lever. It's a layout reflow (journey/design decision), not just a CSS move — sequence the photo, "now mixing," up-next, and palette deliberately.

### P3. Shorten "Do it for me" and pull it up next to Mix/Skip

> "Do it for me — auto-mix the rest →" is a long button stranded at the bottom. Give it a short name (e.g. "Auto-mix" / "Auto") and place it near the Mix/Skip controls so all three actions live together.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 3         | 2              | 4              | 5                 |

**Call: 🟢 Build next.** Trivial: rename + relocate beside P1's icon buttons as a third (visually quieter, secondary) action. Keep it de-emphasized so "auto-mix the rest" reads as an escape hatch, not the primary path.

### P4. Replace the "Library" button — wire Photo Match ↔ My Studio

> The top-right "← Library" button is unclear. Replace it and make navigation bidirectional: from Photo Match you can reach My Studio, and from My Studio you can get back into Photo Match. The saved painting palettes are the shared object between the two surfaces.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 4         | 3              | 4              | 3                 |

**Call: 🟢 Build next — but it's a navigation/journey change, not a button swap.** "Library" likely _is_ today's path back to the photo picker / saved set; decide what it becomes (a "My Studio" link? a back-to-photos action?) before ripping it out. Since saved palettes live in My Studio, the clean model is: Photo Match → My Studio shows your saved painting palettes; tapping one re-enters Photo Match. Define the route in the journey (`docs/design/final-journey.html`) first.

### P5. Consolidate terminology — "Photo Match" vs "Photo Paint"

> The user-facing menu says "Photo Match"; the mode dir is `photo-paint`; copy drifts between the two. Pick one canonical user-facing term and use it everywhere.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 3         | 1              | 4              | 4                 |

**Call: 🟢 Build next — needs Dania's call on which term wins.** The package/dir name (`photo-paint`) is internal and can stay; this is about user-facing strings. _Open decision: "Photo Match" or "Photo Paint" (or a third name)?_ Once chosen, it's a string sweep across the mode + menu + journey docs. Recommend deciding before P1–P4 land so the renamed screen ships once.

### P6. Example tiles render as broken thumbnails (likely a bug)

> The three example entries (Garden portrait, "…er Lilies / …de Monet," etc.) on the Photo Match / My Studio surface read as broken/empty thumbnails. Pull in the actual painting images so they render as real previews, not placeholders.

| Value fit | Addictive pull | ASMR coherence | Build cost (inv.) |
| --------- | -------------- | -------------- | ----------------- |
| 3         | 2              | 4              | 4                 |

**Call: 🟢 Build next — verify whether it's a bug.** If the example tiles point at image assets that don't exist (or wrong paths / missing in the web bundle), that's a bug, not a design idea — log it in Known bugs once confirmed. Repro by opening the surface and checking the asset paths for the three examples. Note: image rendering is one of the things invisible-in-HTML-preview caveats can bite, so check the actual asset references, not just the preview. _Flag: probably a bug — confirm before treating as design polish._

---

## Known bugs (captured 2026-05-28, rescued from the `claude/create-bug-tracking` branch)

Three bugs were logged on a stray `docs/bug-tracker.md` that lived only on a banned-name local branch. The branch was deleted during worktree cleanup; the bugs are preserved here so they aren't lost. Engine/math bugs also belong in [`docs/testing/engine-bugs.md`](testing/engine-bugs.md) once reproduced; these are parked here as triage candidates first.

- **BUG: Color labels don't match the swatches.** Some pigment/swatch labels in color-match don't describe the rendered color — e.g. a dusty-rose swatch labelled "cool brown," and "pale cool" (a temperature, not a color name). Suspected mislabeled entries in `packages/paint-data`, or a display-name ↔ Color Index mix-up. Acceptance: every palette entry's name accurately describes its swatch and follows the generic-pigment + CI-code convention (no adjective/temperature-only labels). Likely needs a full audit pass, not just the two cited examples. _Type: bug · Area: paint-data / color-match UI._
- **BUG: Color-mixing hints are mostly wrong.** In-game tips ("add more X", "too warm") usually don't move the mix closer to target — following them literally doesn't decrease ΔE2000. Suspected wrong color space (sRGB vs Lab/LCh), weighted-RGB fallback instead of the spectral/K–M path, a channel sign error, or hints derived from the pigment _label_ rather than its reflectance curve (would compound the labels bug). Acceptance: applying a hint reliably decreases ΔE2000 (guard with a test over N random targets checking monotonic improvement). Likely a `pigment-engine` job. _Type: bug · Area: color-match hint logic / color-engine · likely P1 — it's the core teaching loop._
- **BUG: Paint dabs in the mixing area should be square swatches, not blobs.** The dabs read as organic blobs; preference is small squarish paint-chip swatches (subtle paint character, not perfect rectangles, not blobs). Change should live in the shared paint-dab component so future modes inherit it; no regression to the palette display. Awaiting a reference image to pin corner softness / edge texture / scale. _Type: bug · Area: shared paint-dab component / mixing canvas · likely P2 — visual polish._
- **BUG: Switching the active color palette doesn't switch the pigments used for mixing.** (Captured 2026-05-29.) Selecting a different active palette updates the displayed palette but the mixer keeps using the previous palette's pigments — the new selection never reaches the mix engine. Suspected stale state: the active-palette identity isn't threaded from the palette picker into the reducer/`ColorMixer` input (the mixer reads a default or initial pigment set rather than the currently-selected one). Acceptance: after switching palettes, mixing draws only from the newly-selected palette's pigments. _Type: bug · Area: color-match palette selection state / mixing wiring · likely P1 — silently breaks the core mix loop._
- **FEATURE: Colored score bars (value / hue / temperature).** (Captured 2026-05-29.) Iteration where each axis bar fills with a meaningful gradient instead of monochrome: value white→black, hue full spectrum sweep, temperature blue→red. Mocked in `docs/design/scorecard-preview.html`. Verdict: at low scores the gradient just shows the cold-end stub which is intuitive for value (whiter) but reads arbitrary for hue/temp. Logged as exploration, not shipping for now. _Type: feature · Area: MixFeedback / ShareArtifact bar rendering · likely P3 — design exploration._
- **FEATURE: ShareArtifact should include a Play Store deep link.** (Captured 2026-05-29.) When the player shares the cleared-day artifact, the share intent should include a link to the Play Store listing alongside the PNG — text caption on the native share sheet, or a small QR/URL rendered on the artifact itself. Even before the Play Store listing is public, ship the affordance so the muscle memory lands when the listing goes live. Two implementation paths to evaluate: (a) pass `text:` / `url:` alongside the file via `expo-sharing` (only supported on some platforms), or (b) render `play.ultramarine` (or the actual Play Store URL) directly on the artifact as a small QR code so anyone scanning the shared image lands on the listing. Acceptance: shared artifact carries the link in a way at least one recipient flow surfaces. _Type: feature · Area: ShareArtifact / ShareModal · likely P3 — nice-to-have until store listing is live._
