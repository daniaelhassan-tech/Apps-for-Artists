# Phase C — Progression archetypes for Ultramarine

_For the Ultramarine progression-design exploration._
_Generated 2026-05-21 from Phase A reference scan + the idea-board learning spine._

**What this file is.** Six progression archetypes — distinct ways to wrap Ultramarine's fixed learning spine (value → hue → chroma → multi-axis → no-black → no-black/no-white) into a habit-forming surface. Each archetype is a different _answer_ to the question "what does a player land on when they open the app, and what makes them open it again tomorrow?"

**What this file is not.** It is not a recommendation. The trade-off matrix and the recommendation live in Phase F (the assembled `progression-options.html`). This document is the analytical raw material that F draws from, and that Phase D (HTML screen mocks) and Phase E (monetization mapping) both consume.

**Selection from the candidate set.** The plan listed six starting candidates: Pigment Ladder, Daily Palette Page, Master Class Chapters, Palette Collection, Tuner Mastery Rating, and Hybrid (course + cosmetic IAP). I keep all six but rename two for sharper handle: "Tuner Mastery Rating" → **Eye Rating**, and "Hybrid" → **Studio Pass + Loose IAP**. The renames are explained in their respective entries.

---

## Cross-cutting constraints every archetype must satisfy

These are non-negotiable inputs from the idea board and the Phase A patterns. An archetype that violates any of them is disqualified.

1. **Calm register.** No XP bars, no level-up sounds, no streak-loss FOMO, no leaderboard cohorts, no progress-bar-going-up. The Phase A scan made one thing very clear: every app with high addictive pull _and_ a calm register (Forest, Finch, Monument Valley, Alto's) carries the addictive pull through a _visible artifact_ (a tree, a pet, a chapter completion), not through a counter. Ultramarine has to follow that pattern.
2. **The learning spine is the content.** Every archetype must surface the value → hue → chroma → multi-axis → constraint-mode sequence as the actual thing the player progresses through. The archetype is the wrapper, not the curriculum.
3. **Constraint hard mode is reachable.** The no-black (and no-black-no-white) modifier must have a natural home in the archetype — a place to live that doesn't feel bolted on.
4. **Cross-mode compatible.** Today only the color-matching modes (Brightness Meter / Hue Tuner / Chroma Meter / multi-axis Tuner) exist. The archetype must accommodate future modes (Paint Chip Stack, Hue of the Day, Glaze Stack, Color Surgery) without re-architecting.
5. **No daily-streak coercion.** Streaks may exist as a quiet artifact ("you've painted 14 days") but must never be the unlock currency. The single biggest pattern from the reference scan is that streaks-as-currency _converts well_ and _destroys calm register_. We have to pick calm.

---

## Archetype 1 — Pigment Ladder

> **One-line definition.** A linear ladder of named pigments; clearing the current pigment's chapter unlocks the next pigment, which adds a new perceptual axis to the player's available palette. The visible artifact is a growing horizontal row of unlocked pigment swatches at the top of the home screen.

### Mechanic

The home screen shows a horizontal strip of pigment swatches — initially three slots: **Titanium White**, **Ultramarine Blue**, and one greyed-out slot. The player taps Ultramarine to enter the Brightness chapter (value-only mode using just Ultramarine and Titanium White). Clearing N rounds (idea-board default: 3 at ΔE ≤ 5) in the Brightness chapter unlocks the next pigment slot, which fills in with **Yellow Medium** and opens the Hue chapter. Three Hue clears unlock **Alizarin Crimson Hue** and the Chroma chapter. Three Chroma clears unlock the multi-axis Tuner. The constraint hard mode appears as a separate "without black" lane that branches off the multi-axis Tuner once it's cleared.

The pigment swatches themselves are the progress indicator. There is no number. The strip grows.

### How it wraps the learning spine

Perfect 1:1 mapping. Each rung of the spine is bound to a specific pigment unlock, and the pigment carries pedagogical meaning: Ultramarine + White teaches value because that pair has no hue variation; adding Yellow Medium teaches hue because now hue is the variable; adding Alizarin teaches chroma because you can finally desaturate via the complement.

The constraint hard mode (no black, no white) sits as the _terminal_ lane of the ladder — you reach it by completing the whole pigment unlock sequence, which is itself the pre-requisite skill.

### Reference apps that exemplify it

- **Duolingo Path** — sequential gated nodes; you cannot skip ahead by topic. Pigment Ladder is the calm-register version of this.
- **Lichess puzzle themes** — themed puzzle batches unlock by completing the previous theme. Looser gating than Duolingo, tighter than Procreate.
- **Headspace foundations** — chapter 1 prerequisite for chapter 2. But Headspace allows skipping; Pigment Ladder doesn't.

### Risks

1. **Linearity boredom.** A skilled player who already knows color theory has nothing to do until they grind the Brightness chapter. Mitigation: a "test out" round (single shortcut quiz at higher difficulty) that grants a clear if cleared cleanly — borrows from Duolingo's unit-shortcut.
2. **The artifact is visually quiet to the point of invisibility.** A row of six pigment swatches doesn't read as "progress" the way a tree or a pet does. Mitigation: make the swatches _physical_ — paper cards, soft shadow, the gentle reveal animation of slot-becoming-pigment as the unlock moment. Steal the swatch-card motif from the (rejected) design system options.
3. **Cross-mode brittleness.** When the Paint Chip Stack mode arrives, where does it sit on the ladder? It doesn't unlock a pigment. Mitigation: the ladder is _one_ surface; modes that don't unlock pigments live in a separate "shelf" below the ladder. Risk that this creates two competing affordances.

### Monetization implication

Cleanest match is **freemium pigment unlocks**. First three pigments (White, Ultramarine, Yellow Medium) are free; the next three (Alizarin, Phthalo Green, Cadmium Yellow) require either grinding or a one-time pigment-set purchase. The constraint hard mode is gated behind owning the full free-tier set.

This pattern converts because the player can _see_ the locked pigments — they're slots in the strip, greyed but visible. The conversion moment is tapping a greyed slot. Aligns with the cosmetic-IAP pattern from Forest and Finch.

Risk: this turns pigments into IAP currency, which subtly cheapens the painter-credibility positioning. Procreate explicitly avoided this and shipped a single $12.99 unlock.

---

## Archetype 2 — Daily Palette Page

> **One-line definition.** One curated daily challenge from the spine, shown on a calendar grid; clearing the day fills that day's square with the swatch you mixed. The page fills in over weeks and months into a personal painted calendar.

### Mechanic

The home screen is a monthly calendar grid (think `cal(1)`-shaped, 7 × 5). Today's square is highlighted; past squares show a small painted swatch (the color the player landed when they cleared that day's challenge); future squares are blank. Tap today: the app picks a chapter from the spine for the day (Monday = Brightness, Tuesday = Hue, Wednesday = Chroma, Thursday = multi-axis, Friday = no-black constraint, weekends = player's choice). Round runs as normal; on clear, the calendar square fills with the player's mixed color.

The artifact is the painted calendar. After 90 days the player has a small painting made of their own attempts.

### How it wraps the learning spine

The spine cycles by day-of-week. The player touches every rung of the ladder every week, with the chroma and multi-axis chapters appearing later in the week as the hardest. The constraint hard mode lives on Fridays — a small ceremony each week.

This is a _cyclic_ rather than _gated_ progression. The player isn't unlocking content; they're filling in days. Progression is measured in the visible richness of the calendar.

### Reference apps that exemplify it

- **NYT Wordle** — daily-cadence, shareable result, visible-history-as-artifact. The calendar grid is the same artifact pattern as Wordle's published grid.
- **Forest** — your forest fills with trees over time; each session adds one tree. Daily Palette Page is a calendar-shaped Forest.
- **Finch** — daily check-in fills the pet's day. Same cadence, less artifact.

### Risks

1. **Miss-a-day guilt.** A calendar with empty squares can read as "you failed Wednesday." Critical mitigation: empty squares are aesthetically _fine_ — they're paper showing through. No red Xs. No "broken streak" copy. The artifact is "what you painted," not "what you missed."
2. **No clear progression handle for skilled players.** A painter who can already mix a Brightness target in 30 seconds has no harder challenge to seek out. Mitigation: each day's challenge has a difficulty tier visible on the calendar (the swatch's saturation indicates how hard the target was). Optionally, paid "studio days" with harder targets.
3. **Constraint hard mode confined to Fridays.** Once a week is too rare for the spine's top tier. Mitigation: after the player completes 4 Fridays, the constraint mode unlocks as a "lane" the player can opt into on any day.

### Monetization implication

Highest WAU among the six archetypes — the daily cadence is the most-validated mobile pull pattern. Monetization fits two shapes:

- **Subscription**, gated on "studio days" — paid users get a harder daily challenge plus the constraint mode without the Friday wait. ~$4.99/mo or $39.99/yr. This is the Headspace / NYT Games shape.
- **Cosmetic IAP** for calendar decoration — paper textures, swatch frame styles, monthly motif themes. Lower per-user revenue, no churn risk.

This archetype is also the one most likely to produce **viral acquisition**: a screenshot of your painted month is a shareable artifact (the Hue-of-the-Day feature lives here naturally, as a single-target daily).

---

## Archetype 3 — Master Class Chapters

> **One-line definition.** A vertical list of named chapters — "On Value," "On Hue," "On Chroma," "On Mixing Without Black" — each containing 4–8 exercises. The player works through chapters; chapters can be paywalled individually.

### Mechanic

The home screen is a vertical list of chapter cards. Each card has a title ("On Value"), a one-line description ("Match light and dark before you worry about color"), an exercise count ("0 of 6 cleared"), and a state indicator (in-progress, complete, locked, paid-only). Tapping a chapter opens its exercise list; each exercise is a mode configuration (Brightness Meter with a specific target set, for instance). Clearing all exercises in a chapter marks it complete with a small medal-equivalent (a saved swatch the chapter produced collectively).

Chapters can be unlocked sequentially (required prerequisite) or in any order (free-roaming) — a design call inside this archetype.

### How it wraps the learning spine

The chapters _are_ the spine. Each rung is a chapter; sub-exercises within a chapter teach the same concept with different target distributions (Brightness chapter has a "high-key" sub-exercise, a "low-key" sub, a "mid-grey" sub, etc.). Constraint hard mode is its own chapter — "On Mixing Without Black" — that opens after the multi-axis chapter is cleared.

Closest match to how art is actually taught — every painting book in print follows this structure.

### Reference apps that exemplify it

- **Headspace** — course-shaped meditation library, chapters are named, paywall is per-chapter. The closest direct analog in the reference scan.
- **Lumosity training** — categorized exercises, daily prescription, paid tier unlocks the full library.
- **Monument Valley** — Forgotten Shores DLC is a paid extra chapter. The chapter-as-paid-content pattern works for premium-positioned apps.

### Risks

1. **Reads as schoolwork.** "On Value" sounds like a textbook section. Mitigation: in voice/tone, lean into the museum-placard register sparingly and let the painted artifacts inside each chapter do the warmth. The chapter title can be the inscription on a museum wall; the contents are the painting.
2. **High initial commitment.** A player landing in the app sees six chapter cards and bounces because nothing's started. Mitigation: chapter 1 ("On Value") auto-opens with the first exercise pre-loaded. The home screen _is_ the in-progress chapter view until chapter 1 is cleared.
3. **Less daily-return pull.** Course-shaped content reads as "I'll come back when I have time" rather than "I'll do today's." Mitigation: a small "today's exercise" suggestion at the top of the home, picked from whatever chapter is in progress. Doesn't make it a streak, just a gentle resume-handle.

### Monetization implication

This is the archetype with the **highest LTV** in the reference scan. Headspace and Calm both converge on per-chapter-paywall + subscription. Specifically:

- First 1–2 chapters fully free ("On Value", "On Hue").
- Chapters 3+ require **Ultramarine Studio** subscription (~$6.99/mo or $59.99/yr).
- Constraint hard mode is part of the paid tier.

This is the model that converts professional and serious-amateur painters (the high-LTV segment from the value frame). It is also the model with the **highest paywall-encounter rate** — every chapter tap is potentially a conversion moment.

Risk: subscriptions in calm/craft apps have lower attach rates than in productivity / language apps. The price point that converts in Duolingo / Headspace may not transfer.

---

## Archetype 4 — Palette Collection

> **One-line definition.** No "levels." The player collects palettes — every cleared round contributes a swatch; saved swatches group into named palettes; the collection itself is the artifact and the progression. Procreate-style craft archive.

### Mechanic

The home screen is the player's collection: a wall of palette pages (think a sketchbook with one palette per page), each page holding 4–8 swatches the player mixed. New rounds start by tapping "new palette" (or selecting an in-progress page); the round runs as normal; on clear, the swatch is named (auto, or by the player) and added to the active page.

Progression isn't tracked numerically. It's tracked by the volume and variety of the collection — "I have 23 palettes, 4 of them are warm-only studies, 2 are constraint-mode palettes."

The chapters (Brightness, Hue, Chroma, multi-axis, constraint mode) appear as _tags_ on palettes: a palette built entirely in the Brightness chapter is auto-tagged "Brightness study." Filters on the collection wall let the player browse by tag.

### How it wraps the learning spine

The spine is implicit. There's no gating; the player can attempt any chapter at any time. But the system gently guides — when the player starts, the suggested first palette is a Brightness study. As they save Brightness swatches, the suggestion graduates to Hue. The progression is _recommended_ not _enforced_.

Constraint hard mode appears as a chapter the player can select any time. Once they save 3+ constraint palettes, the system flags them as "constraint-proficient" — quietly.

### Reference apps that exemplify it

- **Procreate** — the canonical artifact-as-progression app. No tutorials, no skill tree, no streaks. Your gallery is your progression.
- **Alto's Odyssey** — coins → cosmetics → outfits. The collection of outfits is the progression.
- **Photography apps generally** — your library is your skill.

### Risks

1. **No teaching scaffold.** A complete beginner staring at a blank wall doesn't know what to do. Mitigation: the first-launch state is a "suggested palette" already in progress, with the first swatch slot highlighted and an "add to this palette" prompt that opens the Brightness chapter. The player learns the system by completing the suggestion.
2. **Loose progression weakens monetization handles.** Without a paywall trigger ("locked chapter," "out of hearts"), the monetization moment has to come from elsewhere — cosmetics, export, or an explicit "support the work" subscription.
3. **Collection bloat over time.** After 6 months a player has 200 palettes, 90 of them forgotten. Mitigation: archive UI, favorites, and the "sketchbook" framing (rather than "library") so old work is _expected_ to fade into background and new work always sits front.

### Monetization implication

The Procreate / Photoshop pattern. Two paths:

- **One-time premium** (~$12.99–$19.99). All features free after purchase. Cleanest with the painter-credibility positioning. Lowest LTV per converted user but highest brand strength and lowest CS load.
- **Free with cosmetic IAP** — sketchbook covers, swatch frame styles, paper textures, palette-knife handle styles. Forest / Finch model. Per-user revenue lower but reach higher.

A third option: **freemium with export gating** — the player builds their collection free, but exporting a palette as `.ase` / `.aco` / image requires the Studio subscription. This is the model with the cleanest match to the artist value frame: free users build skill; paid users use that skill outside the app. Highest defensibility because the export format itself is the moat.

---

## Archetype 5 — Eye Rating

> **One-line definition.** A per-axis proficiency rating (value rating, hue rating, chroma rating) that quietly creeps up with practice and surfaces as a small numeric label on each chapter. Adaptive difficulty — the rating drives the target distribution the player sees next.

> **Renamed from "Tuner Mastery Rating."** "Tuner" overloaded with the Tuner mode; "Mastery" reads too gamified. **Eye Rating** captures what it actually measures (your eye for color on that axis) and the gentle progression it implies.

### Mechanic

The home screen shows three small numbers: your Eye Rating for Value, Hue, and Chroma (a fourth combined number for multi-axis appears once you've cleared all three single-axis chapters). Ratings start at a baseline (say, 800) and move up/down 5–20 points per round based on clear vs miss and target difficulty. The system uses the rating to pick the next target's difficulty — a 1200 hue-rating player gets targets with subtler distinctions than an 800.

Progress is the gentle rise of the three numbers. Chapters aren't "complete"; they're always available, always adapting.

### How it wraps the learning spine

The spine is the order of unlocks (Value rating → Hue rating → Chroma rating → multi-axis), but once unlocked, all axes remain accessible and the rating system decides difficulty.

Constraint hard mode unlocks at a combined rating threshold (e.g., all three single-axis ratings ≥ 1200). Once unlocked, it has its own dedicated constraint-mode rating that progresses independently.

### Reference apps that exemplify it

- **Lichess Glicko-2 rating** — the gold standard for adaptive, calm progression. Quietly numeric, never celebrated, but it's the spine of why people keep playing chess.
- **GuitarTuna's exercises** — adaptive difficulty across ear-training categories; calm presentation.
- **Lumosity's per-skill scores** — but Lumosity _celebrates_ the score going up, which Ultramarine should avoid.

### Risks

1. **Numbers read as "judgment."** "Your Hue rating is 847" can feel like a grade. Critical mitigation: the numbers are _small_, presented as facts not scores, and never highlighted/celebrated when they change. No big animated "+12" overlay. They just are.
2. **Adaptive difficulty hides progress.** A player whose hue rating rose from 800 to 1100 sees harder targets, so their clear rate stays similar — their experience of "getting better" is masked. Mitigation: occasional "memorial round" at fixed difficulty so the player can feel a target they once struggled with now lands cleanly. Lichess does this with "puzzle rush at fixed difficulty."
3. **Cold start is brutal.** A new player at baseline rating sees targets calibrated to baseline, which may be too hard or too easy. Mitigation: first 5 rounds in any chapter are a quick calibration with no rating impact.

### Monetization implication

The Lichess pattern: free, with paid features that _aren't_ the progression itself. Specifically:

- Free: all chapters, all ratings, all targets, the full collection.
- Paid: insights ("your hue rating jumped 80 points this week — here's why"), historical analysis, export, possibly an "Ultramarine Pro" tier with the constraint hard mode and advanced target distributions.

This is the model with the **highest user satisfaction** and the **lowest paid-conversion rate**. Lichess monetizes ~1–2 % of users. The trade is reach over depth.

Risk: monetization is so soft that it may not pay for the app's development. Needs a careful look at the unit economics before committing.

---

## Archetype 6 — Studio Pass + Loose IAP

> **One-line definition.** A hybrid: a small subscription ("Ultramarine Studio") gates the constraint hard mode and a "fresh daily target" feature; a loose à-la-carte IAP catalog sells cosmetics (paper textures, swatch frame styles, palette-knife variants). Free users get all chapters and the full spine.

> **Renamed from "Hybrid (course + cosmetic IAP)."** The new name names the product surface (the Pass) and the IAP catalog (Loose IAP) so each is referenceable.

### Mechanic

The home screen is structurally similar to Archetype 4 (Palette Collection) — the player's sketchbook of palettes — but with a small banner at top showing today's curated daily target (Daily Palette Page-lite). Tapping the target enters the appropriate chapter pre-configured for the day's target. Chapters all available free. The "Studio Pass" subscription unlocks:

- The constraint hard mode chapters (no-black, no-black-no-white).
- A "fresh target every day" tag — without the pass, the daily target is once a week; with it, every day.
- Insights (rating trends, recipe history) — the Lichess soft-paid features.

Loose IAP sells one-off cosmetics: $1.99 paper textures, $0.99 palette-knife handle styles, $2.99 sketchbook covers. Forest / Finch pattern.

### How it wraps the learning spine

The spine is fully free — every chapter, every axis, the full pedagogical content. The paywall sits at the top tier (constraint hard mode) and at the daily-cadence acceleration, not on teaching content.

This is the model that _most clearly aligns with the value frame_ in the idea board:

- **Skill formation** (free) → drives organic acquisition.
- **Sensory pleasure** (Loose IAP cosmetics) → low-friction monetization.
- **Creative artifact** (Studio Pass insights, constraint mode) → the conversion moment.

### Reference apps that exemplify it

- **Forest + Finch** — both run the loose-IAP catalog with a small subscription on top. The cleanest mechanical analog.
- **Procreate** — but Procreate is one-time, not subscription. Studio Pass is the subscription-shaped Procreate.
- **Adobe Lightroom Free** — full free tier with explicit subscription for "the part professionals need."

### Risks

1. **Two monetization surfaces complicate UX.** Loose IAP browse + subscription upsell is two distinct surfaces. Risk that the app starts to look like a store. Mitigation: the IAP catalog lives inside the "sketchbook covers" UI, not as a top-level shop tab. Subscription upsell happens once at the constraint-mode lock and never again.
2. **The Studio Pass's value prop is split** (constraint mode + daily cadence + insights). Hard to communicate in one sentence. Mitigation: tighten to ONE primary benefit ("daily fresh target") and treat the others as bonuses.
3. **Loose IAP risks the painter-credibility positioning.** A $2.99 paper texture in a craft app is fine; a $4.99 "premium" badge is corrosive. Mitigation: every IAP is a _visual_ item (something the player sees in their sketchbook), never a status item.

### Monetization implication

The model with the **best LTV/WAU balance**. Forest's catalog of "premium trees" generated meaningful revenue at ~5–10× the per-user revenue of Wordle while keeping the calm register. Finch operates similarly.

Pricing anchors:

- **Studio Pass:** $3.99/mo or $29.99/yr (lower than Headspace; positions as cheap-enough-to-try).
- **Loose IAP:** all items $0.99–$2.99. No "currency packs"; one tap = one purchase.

This is also the model with the **most graceful failure mode**. If Studio Pass conversion is low, Loose IAP carries the app. If Loose IAP is low, Pass carries it. Two independent revenue streams.

---

## Cross-cutting observations

A few patterns surfaced as I wrote these. They belong in the Phase F synthesis but are worth flagging now:

1. **The artifact matters more than the mechanic.** Pigment Ladder's strip, Daily Palette Page's calendar, Palette Collection's sketchbook, Studio Pass's daily-curated-target — these are the surfaces the player returns to. The chapter mechanic itself (Brightness Meter, Hue Tuner) is the same across all six archetypes. Pick the artifact that fits Ultramarine's register first; the mechanic is downstream.

2. **The split is between _gating_ and _cycling_.** Pigment Ladder, Master Class Chapters, and Eye Rating (loosely) are gating archetypes — you unlock content. Daily Palette Page, Palette Collection, and Studio Pass are cycling archetypes — you revisit content. The reference scan found that calm-register apps lean cycling; loud-register apps lean gating. Ultramarine should lean cycling.

3. **The constraint hard mode wants its own home.** Across all six archetypes, the no-black modifier ends up as either a "lane," a "chapter," or a "tier." None of the archetypes integrate it elegantly into the main flow. This is a hint that the constraint hard mode may want its own structural treatment regardless of archetype — possibly a separate "Studio" surface that all paid users enter alongside the free spine.

4. **Subscription works only if it carries a daily surface.** The Phase A scan was unambiguous: Headspace and Calm convert because the player encounters their app daily; Procreate converts because the player encounters it weekly-but-deeply. Apps with neither pattern (one-time use, no daily hook) cannot sustain a subscription. Studio Pass and Daily Palette Page can support subscription. Pigment Ladder and Master Class Chapters can support one-time + IAP. Eye Rating supports either soft paid or low-conversion subscription. Palette Collection supports one-time premium or export-gated.

---

## What's next

- **Phase D** (HTML screen mocks per archetype) consumes this file. Each archetype gets 3–5 mocks demonstrating the home screen, in-mode header strip, post-session reward, locked-state / paywall, and constraint-mode entry. Pending the redesign of Phase B (design system), mocks will use a neutral wireframe-fidelity style and will need a re-skin pass once design language locks.
- **Phase E** (monetization mapping) also consumes this file. The monetization-implication section in each archetype above is the seed; Phase E expands each into a full free-vs-paid line, conversion moment, churn risk, and defensibility analysis.
- **Phase F** (assembled `progression-options.html`) brings A + C + D + E together into the decision artifact. The trade-off matrix and recommendation are written in F.
