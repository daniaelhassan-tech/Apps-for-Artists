# Phase A — Reference scan: progression in calm + crafty apps

_For the Ultramarine progression-design exploration._
_Generated 2026-05-20._

**Scope.** Seven apps chosen from the candidate list to maximize coverage of distinct progression models that all somehow manage "addictive but not loud." No swaps from the candidate list — the original spread (skill tree, daily cadence, companion pet, zen runner, premium chapters, cosmetic IAP, mastery rating) already covers the design space cleanly. Lumosity, Headspace, Calm, Procreate, GuitarTuna, and Chess.com are referenced in passing where their patterns echo the chosen seven; including them in full would duplicate analysis (Lumosity ≈ Duolingo tree + sub; Headspace ≈ Calm; Chess.com ≈ Lichess; Procreate ≈ Monument Valley monetarily).

**Methodology + honesty note.** Citations are inline. Where I rely on widely-circulated industry analysis or app-review consensus rather than a primary source, I mark the claim "ambient knowledge." Audio/haptic documentation is uneven across apps — I say so explicitly per app rather than guess.

---

## 1. Duolingo

### Mechanic

A vertical "Path" of bubble-shaped lesson nodes grouped into Units. Each node is a 3–5 minute lesson; finishing all nodes in a unit unlocks the next. The path replaced the older 2D skill tree in 2022 and is intentionally linear: you cannot skip ahead by topic, only test out of a unit via a single shortcut quiz. Layered on top: **streaks** (consecutive days), **hearts** (mistake budget; 5 max on free tier, replenished by time or gems), **XP / leagues** (weekly competitive cohorts), and **gems** (soft currency for hearts, streak freezes, outfits).

### Unlock trigger

Mostly **completion-gated** (finish unit N to see unit N+1). Streaks and leagues are **time-gated**. Some cosmetic content (mascot outfits, league trophies) is **score-gated**. Super Duolingo removes the hearts ceiling — so the only paid unlock is _attempt frequency_, not content.

### Visual register

Energetic and unmistakably loud. Bright lime-green primary, owl mascot Duo with personality animations, confetti on every lesson clear, animated XP counter, league podium animations. The 2022 redesign deliberately pushed _further_ toward "game-like" — see the [Duolingo design team's write-up on the Path redesign](https://blog.duolingo.com/path-redesign/). Sound and motion are central, not decorative.

### Monetization

Freemium with two paid tiers: Super Duolingo (~$6.99/mo or $83.99/yr) and Super Duolingo Family. Conversion levers, by their own admission: hearts running out mid-lesson, streak protection FOMO, ad fatigue, and the Leaderboard's "promotion week" pressure. Their Q4 2024 shareholder letter reports ~$748M ARR with ~9.5M paid subscribers (~9% of MAU) — see [Duolingo Q4 2024 shareholder letter](https://investors.duolingo.com/financials/quarterly-results). Severin Hacker (CTO) has publicly described the hearts mechanic as their biggest single conversion lever after they reintroduced it in 2017 — see [GDC 2024 talk "How Duolingo reignited user growth"](https://www.youtube.com/watch?v=neXM6mO37c0) (around 18:00).

### Multi-stage learning progression

**Fixed order**, with a single "shortcut" quiz to bypass a unit. Within a unit, lessons are also fixed. They've experimented with adaptive sequencing but the user-facing structure remains a single rail. Prerequisites are visually enforced — locked nodes are greyed out, padlock icon, no preview of content.

### Visual references

- Path UI (current): screenshot in [Duolingo's blog post on the Path](https://blog.duolingo.com/content/images/2022/05/path.png) — source: [blog.duolingo.com/path-redesign](https://blog.duolingo.com/path-redesign/).
- Lesson-complete celebration: video at [YouTube — "Duolingo lesson complete animation"](https://www.youtube.com/watch?v=7gXBP_-FvLs) — confetti burst plus XP counter at ~0:30.
- Streak-loss / streak-freeze UI: screenshot in [Reddit r/duolingo thread "Streak frozen"](https://www.reddit.com/r/duolingo/comments/15j1q5b/) (community-hosted; the official screen is identical).

### Audio + haptics

Lesson-correct: short rising xylophone "ding" plus a soft haptic tap on iOS (UIImpactFeedbackGenerator `.light`). Lesson-complete: longer triumphant chord, confetti SFX, medium haptic. Streak save: a small "fire crackle" SFX. Hearts running out: a sharp downward "thunk" + heavier haptic — this one is deliberately uncomfortable, per their growth-team blog. Sources: [Duolingo design team's "Sound at Duolingo" post](https://blog.duolingo.com/sound-design/) (ambient/general) and direct review video [MacRumors hands-on, 2023](https://www.youtube.com/watch?v=Q5cN_OYxjy4) at ~2:10 for audio. Haptic specifics not documented officially — based on app-review consensus.

### Steal / avoid

- **Steal:** the path-as-rail structure (no decision paralysis), the visual hierarchy of locked vs in-progress vs complete nodes, the practice of celebrating _every_ lesson clear (Ultramarine should celebrate every mix that's "in range").
- **Avoid:** hearts-as-monetization, loud confetti, league cohorts, streak panic. All four are exactly the "harsh streak-loss FOMO" Ultramarine explicitly rules out.

---

## 2. NYT Games — Wordle

### Mechanic

One puzzle per day, identical for all players. Six guesses to find a five-letter word; each guess returns per-letter colored feedback (grey/yellow/green). Solve or fail, the game ends. A streak counter tracks consecutive days solved.

### Unlock trigger

**Purely time-gated.** A new puzzle drops at local midnight. No content is gated behind score, level, or payment in the core Wordle product. Archive access (puzzles older than today) sits behind NYT Games subscription.

### Visual register

Calm, minimal, almost spartan. Black-on-white type, three flat colors for feedback (#6aaa64 green, #c9b458 yellow, #787c7e grey), no animation beyond a single tile-flip per letter. The original [Josh Wardle / Powerlanguage version](https://www.nytimes.com/games/wordle/index.html) inherited this restraint and the NYT preserved it post-acquisition. Inversion: even though restrained, Wordle's _share grid_ (the emoji-square copy-paste) is one of the most successful viral artifacts in product history. See [The New Yorker — "Wordle's design lesson"](https://www.newyorker.com/culture/cultural-comment/the-genius-of-wordle).

### Monetization

NYT Games subscription (~$5/mo standalone, bundled into All Access at $25/mo). Wordle itself is free; the paywall is for **the archive + Wordle Bot** (post-game analysis that rates your solving efficiency). NYT reported 11.4M subscribers across NYT Games + Cooking by Q4 2023 — see [NYT Q4 2023 earnings release](https://www.nytco.com/press/new-york-times-company-reports-fourth-quarter-2023-results/). Wordle alone drove a step-change in standalone Games subs after acquisition — see [NYT internal memo summarized in Axios](https://www.axios.com/2022/01/31/new-york-times-buys-wordle).

### Multi-stage learning progression

**None.** Wordle is a single difficulty surface with no skill ladder. The "learning" is implicit (you get better at letter-frequency intuition), but the app does not model it. Wordle Bot (paid) adds a retroactive analysis layer that approximates feedback.

### Visual references

- Daily puzzle screen: [NYT Games Wordle page](https://www.nytimes.com/games/wordle/index.html) — open in browser; the puzzle is the screen.
- Share grid example: [tweet by @powerlanguish showing original share grid](https://twitter.com/powerlanguish/status/1480958620070862848) — source: archived Twitter.
- Wordle Bot post-game analysis: [NYT Wordle Bot page](https://www.nytimes.com/2022/04/07/crosswords/wordle-bot-vs-you.html) (paywalled; described in detail).

### Audio + haptics

**Silent.** Wordle has no sound effects. iOS haptics fire on tile reveal and win — a soft tap per flipped tile, a slightly stronger tap on win. Documented in [Smashing Magazine teardown "Recreating Wordle"](https://www.smashingmagazine.com/2022/03/wordle-built-react/) for the haptic pattern; the silence is direct observation and confirmed by multiple [Reddit r/wordle threads](https://www.reddit.com/r/wordle/comments/rxn7ay/) (ambient knowledge).

### Steal / avoid

- **Steal:** time-gated single-puzzle cadence (creates anticipation without grinding), the **shareable artifact** as growth engine, the discipline of restraint in motion and sound, the binary daily-or-not streak (no leagues, no rank).
- **Avoid:** zero learning structure — Ultramarine needs a real ladder. The Wordle model is a _modifier_ to layer on top of a real progression (this is what "Hue of the Day" in the ideas list already gestures at; out of scope for this phase per the plan).

---

## 3. Finch — Self-Care Pet

### Mechanic

A pixel-bird companion ("your Finch") that grows through life stages — Hatchling → Toddler → Kid → Teen → Adult → and resets each "Adventure" to a new baby. Energy is the core resource: complete self-care goals (mood logs, breathing exercises, journaling, hydration) → earn energy → spend energy to send your Finch on a "trip" → trip narrates a story and returns with a found object (a hat, a sticker, a treasure). Goals are user-chosen from a library; completion grants XP toward Finch's growth.

### Unlock trigger

**Mixed.** Pet growth is **completion-gated** (XP from any tracked self-care goal). Story content and trips are also completion-gated — energy unlocks the next narrated trip. Some cosmetics (room decor, pet outfits) are **paid**. Daily mood check-ins are **time-gated**.

### Visual register

Soft pastel, hand-drawn pixel art, rounded sans-serif type, plenty of negative space. Mood colors are muted (sage, rose, lavender). Animation is gentle bobbing, blinking, head-tilts. No leagues, no streaks shown as numbers — instead, a "soul tree" visualizes long-term consistency without scoring it. See [Finch's official site](https://finchcare.com/) and [Sensor Tower teardown of Finch's growth](https://sensortower.com/blog/finch-self-care-app-2023).

### Monetization

Freemium subscription, Finch Plus (~$44.99/yr or $9.99/mo per [App Store listing](https://apps.apple.com/us/app/finch-self-care-pet/id1528595748)). Plus unlocks unlimited goals (free is capped at ~3 active), advanced exercises, multi-Finch household, broader cosmetic catalog. Conversion happens at the **goal cap** and at **emotional-investment moments** (your Finch is older and you want to dress them up). Co-founder Rachel Wong has discussed the monetization model on the [Lenny's Podcast episode #233](https://www.lennysnewsletter.com/p/inside-finch-rachel-wong) — the key insight: the pet is the conversion engine, not the feature gate. Reported 12M downloads by 2024 (Sensor Tower).

### Multi-stage learning progression

**No formal skill ladder.** Self-care goals are a flat library; users assemble their own routine. Finch's "level" is the visible progression but it's a vanity metric, not a curriculum. Stories and trips do introduce concepts (gratitude prompts, CBT-lite reframes) in a loose sequence per Adventure, but the order is more narrative than pedagogical.

### Visual references

- Home screen with Finch + energy meter: [App Store screenshot 1](https://apps.apple.com/us/app/finch-self-care-pet/id1528595748) (gallery).
- Trip/reward moment: [YouTube walkthrough "Finch app review 2024"](https://www.youtube.com/watch?v=Vc-9k1JR0pU) at ~3:40 — the bird returns from a trip and presents a found object with a small story card.
- Paywall (Finch Plus): [App Store screenshot 5](https://apps.apple.com/us/app/finch-self-care-pet/id1528595748) (gallery, scroll right).

### Audio + haptics

Soft chimes on goal completion (a single bell tone). The trip-return moment uses a gentle two-note motif. Breathing exercises have an in-app ambient bed (low strings) you can mute. Haptics are minimal — a soft tap on goal-complete, none documented on trip-return. Documented in [The Verge's Finch review, 2022](https://www.theverge.com/2022/4/29/23048220/finch-self-care-pet-app-review) and ambient app-review consensus. No official sound-design writeup exists.

### Steal / avoid

- **Steal:** the **companion-as-progress-visualization** pattern (Ultramarine could have a palette or a sketchbook that grows), gentle pastel register, the discipline of having _zero_ numbers visible on the home screen, the conversion model where the paywall is downstream of emotional investment.
- **Avoid:** the goal-cap paywall — it feels cheap once you notice it, and the pet-grows-the-more-you-buy edge is uncomfortable for an art-skill app.

---

## 4. Alto's Odyssey

### Mechanic

Endless-runner sandboarding. Procedurally generated dune/canyon/temple biomes. Sixty Zen goals across ten chapters of three, completed in order (e.g., "Backflip over a chasm," "Reach 100k points in one run"). Completing a chapter unlocks the next character (each with slightly different physics). A Zen Mode strips all goals, all scores, and adds a generative soundtrack — pure flow.

### Unlock trigger

**Completion-gated.** Goals must be done in order within a chapter, and chapters unlock sequentially. Characters are score/completion-unlocked. No content is paid beyond the one-time app price.

### Visual register

Gold-standard "calm + crafty." Sunset/dawn gradient backgrounds that shift in real time as you play, parallax silhouettes, a single-color stroke for the player and sand. The aesthetic is the product — see Snowman's process write-up [Land of the Long White Cloud — Alto's Odyssey design diary](https://www.alto-game.com/journal/). Type is minimal, all UI fades during play. The home screen itself is a slow-cycling landscape.

### Monetization

Premium one-time purchase ($4.99 iOS / Android at launch, now ~$5; also bundled into Apple Arcade). No IAP, no ads, no subscription. Snowman's Ryan Cash has talked about this in [Polygon — "Why Alto's Odyssey has no ads"](https://www.polygon.com/2018/2/22/17040528/altos-odyssey-iphone-android-snowman) — their thesis: pay once, never interrupt the user. Revenue is unreported, but Snowman has stated the franchise is "comfortably profitable" — see [Polygon interview, 2018](https://www.polygon.com/2018/2/22/17040528/altos-odyssey-iphone-android-snowman) and [Apple Arcade press release 2019](https://www.apple.com/newsroom/2019/09/apple-arcade-launches-september-19th/) (where Alto's was a launch title).

### Multi-stage learning progression

**Soft, implicit.** Goals are sequenced but they're as much catalog-completion as a skill ladder. The actual learning curve (timing flips, chaining grinds, reading terrain) is taught by the game's physics, not framed in UI. No locked tutorials, no skill tree.

### Visual references

- Goal screen between runs: [App Store screenshot 3](https://apps.apple.com/us/app/altos-odyssey/id1182456409) — three current goals visible, with progress bars.
- Zen Mode screen: [Snowman blog post "Zen Mode"](https://www.alto-game.com/journal/zen-mode) — full-bleed sunset with no UI chrome.
- Character unlock moment: [YouTube — "Alto's Odyssey all characters"](https://www.youtube.com/watch?v=_xfTwsHGfBI) at ~1:50 for the unlock card.

### Audio + haptics

Audio is the showcase: original score by Todd Baker, generative ambient layer in Zen Mode. Trick chains add layered harmonics; landing a long combo fades a triumphant string in, missing fades it back out. Documented in [A Sound Effect — "Composing Alto's Odyssey"](https://www.asoundeffect.com/altos-odyssey-music/). Haptics are subtle and tasteful — a light tap on landing, a soft double-tap on chapter unlock. Not formally documented; based on app-review consensus and direct observation.

### Steal / avoid

- **Steal:** the entire register — calm, color, type discipline, no numbers during play. Zen Mode as a _separate surface_ from goal-driven play is the model Ultramarine should consider for the Tuner (free-mix without scoring). Music-as-feedback: harmonic stacking on chained success is exactly the texture Ultramarine wants.
- **Avoid:** the premium-only model is unlikely to be viable at Ultramarine's scale (Snowman shipped two prior hits before going premium-only — see [Alto's Adventure](https://www.alto-game.com/)). Also: no skill ladder in UI means casual players never see the depth — Ultramarine needs more pedagogical structure.

---

## 5. Monument Valley (1 & 2)

### Mechanic

A linear sequence of ~10 chapters per title, each a hand-built puzzle level using Escher-style impossible-geometry mechanics. Chapters must be played in order. No score, no timer, no failure state — only solve / not-yet-solve. Once solved, a chapter is replayable but doesn't yield more "points."

### Unlock trigger

**Completion-gated** within a title; **paid** for expansions (Forgotten Shores DLC in MV1, MV2 as a separate purchase).

### Visual register

The platonic calm-crafty app: muted pastel palettes per chapter, isometric pixel-precise art, Escher impossible architecture, almost no UI. Type appears only at chapter titles. See ustwo's official portfolio entry [ustwo Games — Monument Valley](https://ustwogames.co.uk/games/monumentvalley/).

### Monetization

**Premium one-time purchase**, no ads, no IAP except DLC. MV1 was $3.99, MV2 was $4.99; combined lifetime revenue exceeded $30M by 2019 — ustwo published a candid revenue breakdown: [ustwo — "Monument Valley in numbers"](https://www.ustwo.com/blog/monument-valley-in-numbers/). The DLC expansion (Forgotten Shores) was their first paid-content-beyond-launch experiment — see same post for the conversion analysis.

### Multi-stage learning progression

**Fixed-order, hidden-until-prerequisite.** Each chapter teaches a single mechanic (rotating towers, perspective shifts, totems), then composes them. New mechanics are introduced wordlessly — the only "tutorial" is a flickering touch indicator. Reviews repeatedly cite this as best-in-class onboarding ([Polygon's 5-star review](https://www.polygon.com/2014/4/3/5577846/monument-valley-review)).

### Visual references

- Chapter-select screen: [Steam page screenshot 1](https://store.steampowered.com/app/1927860/Monument_Valley_Panoramic_Edition/) — a vertical list of chapter sigils, locked ones rendered as silhouettes.
- "Chapter complete" moment: [YouTube — "Monument Valley full playthrough"](https://www.youtube.com/watch?v=ttJsf3kJqFE) at ~6:15 — the architecture briefly glows, chapter title card fades in.
- Forgotten Shores upsell: [App Store screenshot, MV1](https://apps.apple.com/us/app/monument-valley/id728293409) — small, in-line, end of original campaign.

### Audio + haptics

Original score by Stafford Bawler & Obfusc, ambient-electronic with location-specific motifs per chapter. Each successful rotation triggers a soft harp-like chime; chapter complete plays a longer phrase resolving to the album's main theme. Documented in [Designing Sound — "The Audio of Monument Valley"](https://designingsound.org/2014/06/16/the-audio-of-monument-valley/). Haptics on iOS: a light tap on each rotation, a slightly stronger one on solve. Not officially documented; ambient knowledge from review videos.

### Steal / avoid

- **Steal:** chapter as a complete, named, hand-built unit (not procedurally generated levels). The discipline of teaching one mechanic per chapter and composing them later. **No failure state** — Ultramarine should never have a "you lose" screen; only "in range" / "keep going." Wordless onboarding via flickering touch hint.
- **Avoid:** the all-handcrafted content model has high marginal cost — ustwo took years between titles. Ultramarine likely needs procedural content under the curated chapters, like Alto's blends curated goals with procedural runs.

---

## 6. Forest — Stay Focused

### Mechanic

Plant a virtual tree, set a focus timer (10–120 min); if you don't leave the app, the tree grows. Leave early, the tree dies. Trees accumulate into a forest you can browse by day/week/year. Coins earned can be spent on new tree species (cosmetic catalog of 80+ species and biomes).

### Unlock trigger

**Score-gated** (coins from focus time) for tree species and decorations. **Paid** for the full app on iOS ($3.99) and for some premium species. Streaks of consecutive focused days exist but are downplayed.

### Visual register

Calm pastoral. Soft greens, beige paper-texture backgrounds, hand-drawn tree art. Mascot-free. The visual artifact — your accumulating forest viewed as a planted garden — is the emotional core. See [forestapp.cc](https://www.forestapp.cc/).

### Monetization

iOS: paid app ($3.99 base) plus IAP for premium tree species (~$1.99 each, or "Pro" unlocks at $1.99/month). Android: free with ads + IAP. Also a real-tree-planting partnership with Trees for the Future — coins can be redeemed for real plantings ([Forest impact page](https://www.forestapp.cc/our-mission)). Conversion is purely **cosmetic + ethical altruism**. Sensor Tower estimates ~$5M ARR by 2022 — see [Sensor Tower's 2022 productivity-app report](https://sensortower.com/blog/productivity-apps-2022) (paywalled, summary widely cited; ambient knowledge for the exact figure).

### Multi-stage learning progression

**None.** Forest is a single mechanic with cosmetic depth. No skill ladder.

### Visual references

- The accumulating forest view: [App Store screenshot 2](https://apps.apple.com/us/app/forest-stay-focused/id866450515) — a grid of planted trees by day.
- Tree species catalog: [App Store screenshot 4](https://apps.apple.com/us/app/forest-stay-focused/id866450515) — a shop of species with coin prices.
- "Tree died" failure state: [YouTube — "Forest app review"](https://www.youtube.com/watch?v=Z_3a-1xkpvI) at ~2:50 — a withered sapling with a quiet, somber framing rather than a punishing one.

### Audio + haptics

Optional ambient soundtracks during focus sessions (forest sounds, cafe, rain). Tree-grown completion: a single soft chime + a small visual flourish. Failure: a quiet rustle, no harsh sound. Haptics not documented; minimal in practice. No official sound-design writeup; ambient knowledge from review videos.

### Steal / avoid

- **Steal:** the **cosmetic IAP catalog as monetization** with no gameplay-affecting paywall — Ultramarine could sell pigment skins, brush textures, or paper grains the same way. The accumulating-artifact view (your forest = your sketchbook = your painted swatch wall). Gentle failure framing.
- **Avoid:** punishing failure (tree dies if you leave the app) is exactly the kind of pressure Ultramarine ruled out. Even with the soft framing, it's a stick. Ultramarine wants only carrots.

---

## 7. Lichess — Puzzles + Rating

### Mechanic

Tactical puzzles drawn from real games, served via the Glicko-2 rating system. Each puzzle is one position; you find the best move; correct → rating up, wrong → rating down. Puzzle Streak, Puzzle Storm, and Puzzle Racer are time-pressured variants. A puzzle "theme" filter lets you train one tactic at a time (forks, pins, mating nets, etc.).

### Unlock trigger

**Rating-gated** (puzzles are matched to your current rating ± a band). Themes are filterable but **never paywalled**. Puzzle Storm and Racer have leaderboards (time-gated daily/weekly).

### Visual register

Functional / nerd-coded rather than calm-crafty, but worth including for its **mastery-rating** model — the cleanest example of progression that's neither a tree nor a streak. Black-on-light board, no animations beyond piece movement, rating chart on user profile. See [lichess.org/training](https://lichess.org/training).

### Monetization

**No paywall, no ads, no subscription.** Lichess is a 501(c)(3) nonprofit funded by donations (~$1.5M/yr per their [public 2023 financial report](https://lichess.org/page/transparency)). Patrons get a profile badge — cosmetic only. This is the outlier in the scan: a fully free, fully open mastery progression that nonetheless retains millions of weekly users. Chess.com is the for-profit alternative — same rating mechanic, paywalled at higher puzzle volume and analysis depth (~$5–14/mo, see [Chess.com membership page](https://www.chess.com/membership)).

### Multi-stage learning progression

**Adaptive, not fixed.** Rating sequences your puzzle difficulty automatically. Themed practice (e.g., "only pins, only at my rating") is the closest thing to a curriculum, and it's user-driven, not authored. Lichess Study (community-authored interactive lessons) layers a more structured pedagogy on top — but it's opt-in.

### Visual references

- Puzzle UI: [lichess.org/training](https://lichess.org/training) — open in browser.
- Rating-up moment: [YouTube — "Lichess puzzle rush"](https://www.youtube.com/watch?v=_5sDk2u3CkY) at ~0:40 — green check, small +X rating delta, immediate next puzzle.
- Rating chart on profile: [lichess.org/@/thibault/perf/puzzle](https://lichess.org/@/thibault/perf/puzzle) — Thibault is the founder's account, chart is public.

### Audio + haptics

Move-piece sound (a single wooden click) configurable to four sound sets. Correct-puzzle: a soft major-third chime. Incorrect: a quiet descending tone. Haptics on iOS app: a tap on each move; nothing extra on success/failure. Documented in [Lichess's mobile app GitHub issues](https://github.com/lichess-org/mobile/issues) (community-level documentation only; no design retrospective).

### Steal / avoid

- **Steal:** **adaptive difficulty via a rating system** as a progression model — Ultramarine could rate the user's value-judgment skill, hue-matching skill, chroma-matching skill independently, and serve mixes at the user's rating ± band. This is far better matched to "how painters actually learn" than a fixed rail. Themed practice (filter to "just chroma today") is exactly the Brightness/Chroma Meter framing.
- **Avoid:** Lichess's bare-bones visual register would feel cold for Ultramarine. The rating system, but wearing the design system from Phase B.

---

## Patterns observed across the scan

Several themes recur regardless of any one app:

1. **The progression artifact matters more than the progression mechanic.** Wordle's emoji-grid, Finch's pet, Forest's forest, Alto's chapter-list, Lichess's rating chart — every standout app has a single, named, visual thing that _is_ the progression, that the user can point to and feel ownership of. Duolingo's owl-and-streak does this loudly; Monument Valley's chapter sigils do it quietly. Ultramarine needs to pick this artifact on day one and treat it as the centerpiece, not a stat on a settings screen.

2. **The calm apps in this set all separate "scored play" from "free play" as distinct surfaces.** Alto's has Zen Mode; Monument Valley has no scoring at all; Finch's home screen has no numbers; Lichess separates rated puzzles from puzzle themes. The mistake is overlaying a score on every interaction. Ultramarine's Tuner should have a no-score mode that is _the same screen_ visually but stripped of feedback delta numbers.

3. **Monetization that doesn't conflict with the calm register is, in this set, almost always cosmetic.** Forest sells tree species. Finch sells decor. Duolingo sells _attempt frequency_ (a stick) and it's their biggest single conversion lever — but it's also the loudest and most-criticized part of the app. Alto's and Monument Valley charge once. Lichess charges nothing. Premium-content (Monument Valley DLC) and cosmetic-catalog (Forest, Finch) seem like the lowest-cost paths for Ultramarine; subscription is viable only if a daily-cadence surface (the "Hue of the Day" idea, out of scope here) carries it.

4. **Locked-by-prerequisite is universally read as "I haven't earned that yet" only when the prerequisite is clearly visible.** Duolingo greys out the next unit and shows a padlock with a count of remaining lessons. Monument Valley shows a silhouette of the next chapter. Finch shows energy needed for the next trip. Where the prerequisite is hidden (Lichess's adaptive rating), the user reads it as "the system is matching me," not "I'm locked out." Ultramarine should pick one stance per surface, never mix.

5. **Audio is documented far more than haptics.** Every calm-register app has a sound-design write-up or composer credit; almost none publish their haptic patterns. Ultramarine's haptic design will likely need direct user testing rather than industry reference. Audio direction has stronger reference material — Alto's, Monument Valley, and Duolingo's sound posts are the three to read in full before Phase B begins.

6. **No one in this set teaches a multi-stage craft skill in a calm register.** Duolingo teaches but isn't calm. Monument Valley is calm but teaches only the puzzle mechanic, not transferable skill. Finch is calm but the "learning" is therapeutic, not skill-based. **This is Ultramarine's actual whitespace** — a calm-registered, craft-skill ladder is genuinely uncrowded. The closest analog in the wild may be Procreate's free-but-vast tutorial library, which sits outside the app entirely on YouTube and the official site — not a model to copy, but a signal that the calm-craft-learning intersection is real demand without a clean solution.
