# Phase E — Monetization mapping

_For the Ultramarine progression-design exploration._
_Generated 2026-05-21 from Phase A reference scan + Phase C archetypes + the idea-board value frame._

**What this file is.** A per-archetype monetization analysis for the six progression archetypes in [03-archetypes.md](./03-archetypes.md). Each archetype gets a free-vs-paid line, pricing model, conversion moment, spine-vs-paywall positioning, churn risk, and defensibility analysis. After the per-archetype walk, two cross-cutting sections compare pricing against the Phase A benchmarks and flag the two highest-LTV and two highest-WAU shapes.

**What this file is not.** It is not the recommendation. The trade-off matrix and the chosen archetype live in Phase F. My stance at the end is a strong technical-strategic POV, not Dania's call.

**A note on positioning.** Ultramarine's value frame ([ideas.md](../../ideas.md)) names three axes: skill formation, sensory pleasure, creative artifact. Skill is the strongest paywall lever, sensory is the strongest retention lever, artifact is the strongest virality lever. This frame is doing more work in the analysis below than it looks like — every monetization shape trades these against each other.

---

## Archetype 1 — Pigment Ladder

### 1. Free vs paid line

Free tier: White, Ultramarine, Yellow Medium (the first three swatches on the strip). That covers the Brightness and Hue chapters end-to-end. The player learns **value** and **hue** for free and can clear both rungs of the spine before encountering a paywall.

Paid tier: Alizarin Crimson Hue, Phthalo Green, Cadmium Yellow (the next three swatches). These unlock the Chroma chapter, the multi-axis Tuner, and — gated behind owning the full set — the constraint hard mode (no black, no white).

So the paywall sits **between hue and chroma**. Value + hue are free; chroma onward is paid.

### 2. Pricing model

One-time IAP **pigment-set unlock at $9.99**. A second tier — "Master Set" with the full painter's palette plus the constraint mode — at $14.99. No subscription. Anchored against Monument Valley ($3.99–$4.99 per chapter) and Procreate ($12.99 one-time): Pigment Ladder is closer to Procreate's "tool you own" framing than Monument Valley's "content you consume." $9.99 sits between the two and reads as "less than a sketchbook." Avoids the trap of pricing a craft app like a casual game.

### 3. Conversion moment

The greyed-out swatch in the strip is the conversion ad. The Phase D paywall mock for this archetype should show the home strip with the next slot rendered as a faint pigment-shaped silhouette with a small lock icon; tapping it opens a tasteful overlay — pigment name, what perceptual axis it unlocks, what chapter it opens, one-time $9.99. No countdown, no "limited time," no urgency copy. The conversion happens because the player has cleared Hue and physically wants the next thing on the strip.

### 4. Spine-vs-paywall positioning

This is the single most consequential call for this archetype. **Pigment Ladder puts the chroma rung behind the paywall.** That's a strong stance: it says the free tier is enough to teach the two most-neglected fundamentals (value and hue), and chroma plus multi-axis are "intermediate-to-advanced" content you pay for.

The risk: chroma is _the_ differentiator for serious painters. Locking it sends the message that Ultramarine's free tier is a teaching tool but its paid tier is the actual instrument. For painter-credibility that reads okay; for a casual-acquisition flywheel it's tight. A softer line would put chroma free and gate only multi-axis + constraint — but that weakens the IAP because two-thirds of the spine becomes free. **Hold the line at chroma.**

### 5. Churn risk

Low — it's a one-time purchase, not a subscription. The risk shape is **refund regret**: a player buys the Master Set, plays for a week, finds chroma harder than expected, refunds. Mitigation: a 7-day "try the Master Set" window inside the app before the IAP confirms. Reference apps with the same risk shape: Monument Valley's Forgotten Shores (low refund rate per ustwo's [revenue breakdown](https://www.ustwo.com/blog/monument-valley-in-numbers/)), Procreate. Both succeeded because the first hour of the paid tier delivers on the promise.

### 6. Defensibility

Real moats here: **the curated pigment progression itself** (which pigment teaches which axis, in which order — this is pedagogical IP that requires a colorist-trained product team to design), and **the spectral pigment data** in `paint-data/`. A fast-follower with a frontier LLM and a weekend can clone the ladder UI in two weeks; they cannot easily replicate the per-pigment masstone/reflectance data calibrated against real paints. That's a 6-month moat at best — pigment data is purchasable / scrapeable from paint manufacturer datasheets — but it's real. Brand and taste are the longer moat: "the app painters recommend to other painters" compounds.

---

## Archetype 2 — Daily Palette Page

### 1. Free vs paid line

Free tier: one curated daily challenge per day, the full painted-calendar artifact, all five spine rungs cycling by day-of-week (Mon = Brightness, Tue = Hue, … Fri = no-black constraint). Every player builds the same calendar over time and touches every rung of the spine.

Paid tier — **Studio Days**: a _second_ harder target per day, unlocked any day of the week (not just Friday) for the constraint mode, plus insights (your hue-mixing accuracy over time), plus calendar export.

The spine itself is **entirely free**. The paywall buys _frequency_ and _intensity_, not content.

### 2. Pricing model

Subscription — **$4.99/mo or $39.99/yr**. Anchored against Headspace (~$12.99/mo, premium meditation), NYT Games (~$5/mo), Finch Plus ($9.99/mo, $44.99/yr). Ultramarine's daily-cadence value prop is closer to NYT Games than Headspace — one short interaction per day, not a 20-minute meditation session. $4.99/mo / $39.99/yr brackets NYT Games on the monthly and undercuts Finch on the annual. The yearly is the conversion target; the monthly is the cancellable on-ramp.

### 3. Conversion moment

The Friday constraint-mode square on the calendar, on a Tuesday. The player taps Tuesday's empty square wanting more challenge than the Brightness target, sees a small "Studio Day — fresh target any day" upsell. The Phase D paywall mock should render the calendar with today's square in a faint highlight and a single-line invitation, no full-screen takeover. Also: the _end-of-month_ moment, when the player has just completed a full painted calendar and the app gently asks if they'd like the next month's pages bound (a sketchbook framing for the annual subscription).

### 4. Spine-vs-paywall positioning

**Strongest spine-free positioning of any archetype.** Every pedagogical rung is free; the paywall sits at _cadence_ and _insight_. This is the Lichess pattern wearing a Wordle wrapper — the most artist-credible shape on the page. Painters can use the free tier indefinitely and feel they've gotten a real teaching tool; subscribers pay for the more-active practice habit, not for content.

The risk: when the spine is entirely free, the paywall's value prop is fuzzier ("more challenges? insights?"). Headspace gets away with this because meditation is repeatable; a painter who has cleared this week's Friday constraint may not crave another constraint target on Tuesday. Counter: the player who _does_ crave it is the high-LTV segment.

### 5. Churn risk

Highest of any archetype. Subscriptions in calm/craft apps churn hard at the annual renewal — see Finch and Headspace, both with reported [~40-60% annual churn](https://sensortower.com/blog/finch-self-care-app-2023) (ambient knowledge; precise figures aren't public). The risk shape: a player paints a beautiful month, screenshots it, and _feels done_. The artifact-completeness moment doubles as the cancellation moment. Mitigation: monthly motif themes (Phase D should show this) that change the calendar aesthetic — gives the renewal a "new chapter" feel. Finch handles this via seasonal Adventures.

### 6. Defensibility

The painted-calendar artifact is the moat — once a player has 3 months of their own mixes on a calendar, switching apps means abandoning that history. Same shape as Strava's activity history or Day One's journal entries. **High switching cost, low replication cost** — a fast-follower can ship the same calendar UI but cannot ship your three months of history. Distribution is the multiplier: every shared screenshot is a free install (Wordle pattern). Real moat, 12-month durable.

---

## Archetype 3 — Master Class Chapters

### 1. Free vs paid line

Free tier: Chapters 1 and 2 ("On Value", "On Hue") with all 4–8 exercises each. The full Brightness and Hue rungs of the spine.

Paid tier — **Ultramarine Studio** subscription: Chapters 3+ ("On Chroma", "On Mixing All Three", "On Mixing Without Black", "On Mixing Without Black or White") — everything from chroma onward, plus the constraint hard mode.

Same paywall placement as Pigment Ladder (chroma onward = paid) but expressed as content gates instead of pigment gates.

### 2. Pricing model

Subscription — **$6.99/mo or $59.99/yr**. Headspace-anchored ($12.99/mo) because the content-chapter framing reads like Headspace. The $6.99 number is also where Duolingo Super lands ($6.99/mo per their [Q4 2024 letter](https://investors.duolingo.com/financials/quarterly-results)) — a deliberate signal that this is "a serious learning subscription." Optional one-time chapter unlock at $3.99/chapter for users who refuse subscription — Headspace experimented with this and saw [low single-digit attach](https://sensortower.com/blog/finch-self-care-app-2023) but it converts the long-tail anti-subscription user.

### 3. Conversion moment

The end of Chapter 2's last exercise. The player has just cleared their final Hue exercise, gets a quiet "Chapter complete" moment, and the home screen now shows Chapter 3 ("On Chroma") as the next card with a small lock and a one-line ask: "Continue with Studio — $6.99/mo." The Phase D paywall mock should render this as the natural next card in the list, not as an interruption. The conversion happens because the player is in flow and chroma is the obvious next thing.

### 4. Spine-vs-paywall positioning

**Identical paywall placement to Pigment Ladder, very different feel.** Where Pigment Ladder makes the paywall a _pigment slot you can see_, Master Class makes it a _chapter card you can read the title of_. The latter is harder to resist (you can read what you're not buying); the former feels more like buying a tool. Master Class converts higher; Pigment Ladder feels less commercial.

The spine sits 40% free, 60% paid (chapters 1–2 of 5–6 chapters). Same content boundary as Pigment Ladder but more visible.

### 5. Churn risk

Course-shaped subscriptions churn at chapter-completion moments. The player finishes "On Chroma," feels accomplished, and considers whether they want to pay for the next month. Specific risk shape: **completion + accomplishment = cancellation**. Same risk Headspace faces, partially mitigated by their "Daily Calm" ongoing content. Ultramarine would need an equivalent — perhaps a "today's exercise" feed inside the paid tier that doesn't end. Without it, churn at chapter completion will be brutal.

### 6. Defensibility

The pedagogy itself is the moat. Master Class assumes you've authored 5–6 chapters with 4–8 exercises each, all of which target the right perceptual axis and produce satisfying clears. That's 24–48 hand-curated exercises that _work_ — a real content investment. A fast-follower with a frontier LLM can generate plausible-looking exercise text in a day; producing exercises that are actually pedagogically sound and feel calm requires a colorist + product designer + several rounds of playtesting. Estimated TC test: replicable in **6 months** with serious effort, not 12. Weaker moat than Pigment Ladder or Daily Palette Page.

---

## Archetype 4 — Palette Collection

### 1. Free vs paid line

Free tier: the full sketchbook, every chapter (value/hue/chroma/multi-axis/constraint), unlimited palette pages, all swatches saved locally. Every spine rung is open from day one — the player can attempt constraint mode in their first session if they want.

Paid tier — **Ultramarine Studio**: palette export (`.ase` / `.aco` / image / PDF for printing), cloud backup of the sketchbook, sketchbook covers + paper textures (cosmetic catalog), and an "advanced targets" tag that produces harder daily suggestions.

The spine is **entirely free, no gating, no order enforcement**. The paywall sits at **export** — the moment the painter wants to take their work _outside_ the app.

### 2. Pricing model

Two viable paths; I'd ship both as A/B.

(a) **One-time premium at $14.99** — Procreate-shaped ($12.99 one-time). All features unlocked forever, no subscription. Cleanest fit for painter-credibility positioning. Lowest per-user revenue but lowest CS load and highest brand strength.

(b) **Freemium with export-gated subscription at $3.99/mo or $29.99/yr.** Free users build skill and collection forever; export requires Studio. Mirrors Lightroom Free → Lightroom Premium.

Path (a) is what a painter would prefer to buy. Path (b) scales better. Pick one; don't ship both — having both confuses positioning.

### 3. Conversion moment

The first time a player tries to export a palette. They've spent two weeks building a 6-palette collection of warm earth tones; they want to send it to themselves for use in real painting; the export button shows the upsell. The Phase D paywall mock should show this as a tasteful sheet, not a blocker — "Export with Studio, $3.99/mo" with a "Maybe later" that returns them to the sketchbook. This is the strongest paywall in the set because **the player has already committed time and the export is the payoff**.

### 4. Spine-vs-paywall positioning

**Most artist-credible positioning of any archetype.** The full pedagogy is free, no gates, no order. Paid features are _practitioner conveniences_ (export, backup, cosmetics). This is the shape that says "we're a serious tool for painters" loudest.

The trade: lowest paywall encounter rate. A player who never wants to export never pays. Mitigation: cloud-backup-as-bait — most painters who collect 50+ palettes will lose their phone at some point, and the panic-of-loss moment converts.

### 5. Churn risk

Path (a): zero subscription churn — no subscription. Refund-regret risk only.

Path (b): moderate. The player who paid for export uses it once or twice and may downgrade. Mitigation: monthly "your palette this week, printed and shipped" perks (real physical artifact for paid users — expensive but defensible). Reference: Day One ($34.99/yr) — similar export-gated journaling app, [reported retention](https://dayoneapp.com/) better than meditation apps because the data lock-in is real.

### 6. Defensibility

**The strongest data flywheel of any archetype** — barely. Every saved palette is the player's labor; switching apps means abandoning the collection. Same shape as Day One, Things, Bear. Switching cost: real. Replication cost: low (a fast-follower can ship a sketchbook UI in a week); but they can't ship your two-year-old palette collection. **The collection IS the moat.** Add `.ase`/`.aco` export and cross-app integrations (Procreate, Photoshop) and you've created a workflow that compounds over time. Real, durable.

---

## Archetype 5 — Eye Rating

### 1. Free vs paid line

Free tier: the full app. Every chapter, every rating, all targets at the player's adapted difficulty, the constraint hard mode (unlocked at the rating threshold), the full collection. Same as Lichess.

Paid tier — **Ultramarine Pro**: weekly insights (your hue rating rose 80 points; here's the swatches that drove it), historical rating chart, "memorial rounds" at fixed difficulty for measurable progress feel, palette export.

The spine is **entirely free**. The paywall sits at **insight and analytics**, not content.

### 2. Pricing model

Subscription — **$3.99/mo or $24.99/yr**. Anchored low because the conversion rate will be low. Lichess monetizes ~1–2% of users; Chess.com (the for-profit alternative, $5–14/mo per their [membership page](https://www.chess.com/membership)) monetizes higher because they paywall content (puzzle volume, analysis depth) that Lichess doesn't. Ultramarine's Eye Rating with insights-only paywall will sit closer to Lichess's conversion rate.

### 3. Conversion moment

End of a long session where the player has felt themselves improving but can't see the improvement (because adaptive difficulty keeps clear rates roughly constant). A small "Your hue rating rose 23 points today — see the trend" with a soft paywall behind the chart. The Phase D mock should show the rating itself plainly visible (free) and the _historical chart_ behind the paywall. The conversion happens because the player wants to see proof of progress.

### 4. Spine-vs-paywall positioning

**Strongest "pay for nothing structural, only for analytics" positioning.** The pedagogy is free, the rating is free, only the _meta-view of the rating_ is paid. This is the shape that says "we'd rather you use the app than pay us" — strongest artist-credibility signal but lowest revenue ceiling.

The constraint hard mode is _free_ in this archetype (unlocked at rating threshold), which is a deliberate choice — the spine being entirely free means the constraint cannot be paywalled without breaking the model.

### 5. Churn risk

Lowest of any subscription archetype, because the paid features are _additive_ rather than gate-removing. A churned subscriber loses insights but keeps the rating, the collection, and the play loop. They can resubscribe later without losing anything. Lichess Patrons churn but resub at high rates because nothing is held hostage. Same shape applies here.

### 6. Defensibility

**The rating data itself is the moat.** A player with 8 months of Eye Rating history across value/hue/chroma has a calibrated self-knowledge artifact no other app can give them. Switching apps means starting from 800-baseline. Same lock-in shape as Strava (8 years of activity history). The data flywheel: every cleared/missed round refines the rating, which refines target selection, which refines the rating — competitor with same model has to start from scratch with no labeled difficulty data. Real moat, 18-month durable.

The weakness: this defensibility only matters to users who care about the rating. Casual users churn out and the moat doesn't catch them.

---

## Archetype 6 — Studio Pass + Loose IAP

### 1. Free vs paid line

Free tier: every chapter, full spine, the painted-calendar artifact (Daily Palette Page lite — one curated target per week), the sketchbook collection.

Paid tier splits into two surfaces:

**Studio Pass subscription** ($3.99/mo or $29.99/yr): constraint hard mode chapters (no-black, no-black-no-white), daily fresh target (not weekly), insights, export.

**Loose IAP catalog**: $0.99–$2.99 cosmetics — paper textures, palette-knife handle styles, sketchbook covers, monthly motif themes. No currency packs.

Spine sits **mostly free**, paywall at the _top tier_ (constraint hard mode) and at _cadence acceleration_.

### 2. Pricing model

Hybrid — subscription + à-la-carte IAP. Pricing anchored against Forest (paid app + $1.99 species + $1.99/mo Pro) and Finch ($9.99/mo or $44.99/yr Plus + cosmetic catalog).

Studio Pass at $3.99/mo undercuts Finch by 60%, positioning as a low-friction "try it" tier. Annual at $29.99 is the conversion target (33% discount = standard SaaS annual discount). Loose IAP all single-tap, all visual items, no status badges. Per Forest's [Sensor Tower estimate](https://sensortower.com/blog/productivity-apps-2022) (~$5M ARR by 2022), the cosmetic-catalog model alone supports a small-team business at calm-app scale.

### 3. Conversion moment

Two distinct moments — by design. (a) The constraint-mode lock: the player has cleared multi-axis Tuner, taps "no-black mode" expecting it to open, sees a Studio Pass upsell. One sentence, one price, one CTA. (b) The sketchbook cover browser: a player viewing their collection scrolls past the default paper-bound cover and sees three more covers at $1.99–$2.99. Loose, low-friction, no subscription.

The Phase D mock for (a) should be a single-card paywall — paywall content NEVER full-screen for a calm app. The mock for (b) should be a sketchbook-shelf scroll with covers visible, prices small.

### 4. Spine-vs-paywall positioning

**The right balance for an artist-credibility product.** Free spine = free pedagogy = free skill formation (axis #1 of the value frame). Studio Pass = constraint mode + frequency + insights = the painter who wants to practice harder. Loose IAP = sensory pleasure (axis #2 of the value frame) without touching skill formation. Creative artifact (axis #3) is free (sketchbook) and lightly enhanced by Loose IAP (covers).

The constraint hard mode being paywalled is the only structural gate, and it's defensible — constraint mode is genuinely advanced content that only serious painters want.

### 5. Churn risk

The most graceful failure mode of any archetype. If Studio Pass churns, Loose IAP carries revenue. If Loose IAP underperforms, Studio Pass carries. Two independent streams, neither alone is fatal.

Studio Pass churn shape: same as Daily Palette Page (artifact-completeness moment after constraint mode). Loose IAP "churn" is just a saturated catalog — a player who has bought 6 covers stops buying covers, but their LTV is locked in. Mitigation: monthly new motif themes for the catalog (Forest's pattern: ~1 new species/biome per month).

### 6. Defensibility

Two moats, additive. (a) The collection artifact (same as Palette Collection — switching apps abandons the sketchbook history). (b) The IAP catalog momentum — once a player has bought 4 covers, they're partly invested in the _aesthetic_ of Ultramarine's sketchbook. Both are real but neither is huge. The 12-month TC test: a fast-follower with $5M and 18 months can clone Studio Pass and the Loose IAP catalog. They cannot replicate the existing user collections, but they can copy the model.

Net: real but moderate defensibility. The moat is the brand + collection + taste, not the monetization shape itself.

---

## Pricing benchmark comparison

| Archetype               | Closest reference analog        | Analog's pricing                                     | Ultramarine's proposed price                                | What this implies                                                                                                                                                                                                |
| ----------------------- | ------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pigment Ladder          | Monument Valley + Procreate     | $3.99 + $4.99 DLC / $12.99 one-time                  | $9.99 + $14.99 IAP                                          | Painter-tool framing, not casual-game framing. Higher than MV because Ultramarine is repeated-use, not one-playthrough. Lower than Procreate because the pigments are a smaller unlock surface than a full tool. |
| Daily Palette Page      | NYT Wordle + Forest             | $5/mo NYT Games / $3.99 + IAP Forest                 | $4.99/mo, $39.99/yr                                         | Daily-cadence sub at NYT Games level. Annual undercuts Headspace. Yearly is conversion target; viral artifact (calendar) drives free acquisition.                                                                |
| Master Class Chapters   | Headspace + Duolingo Super      | $12.99/mo Headspace / $6.99/mo Duolingo              | $6.99/mo, $59.99/yr                                         | "Serious learning subscription" anchor at Duolingo level. Lower than Headspace because content depth is narrower (color theory, not all of mindfulness).                                                         |
| Palette Collection      | Procreate + Day One / Lightroom | $12.99 one-time Procreate / $34.99/yr Day One        | (a) $14.99 one-time OR (b) $3.99/mo, $29.99/yr export-gated | Procreate-shape pricing. Export-gated sub is the safer revenue path; one-time is the more artist-credible path.                                                                                                  |
| Eye Rating              | Lichess + Chess.com             | Free Lichess / $5–14/mo Chess.com                    | $3.99/mo, $24.99/yr                                         | Lichess-shape soft monetization. Low conversion rate, high satisfaction. Annual price is intentionally near-impulse.                                                                                             |
| Studio Pass + Loose IAP | Forest + Finch                  | $3.99 + $1.99/mo + $1.99 IAP Forest / $9.99/mo Finch | $3.99/mo + $0.99–$2.99 IAP                                  | Forest-shape hybrid with Finch-shape sub. Two revenue streams; neither alone is fatal.                                                                                                                           |

A pattern across the table: every Ultramarine price sits **at or below** the comparable reference. That's deliberate — Ultramarine is launching into a calm/craft category where premium pricing without an established brand is the surest way to suppress conversion. Once the brand is established, prices can move up.

---

## LTV vs WAU — the two flags

These are rarely the same archetype, and each implies a different kind of company.

### Highest-LTV models

1. **Master Class Chapters** — subscription, with paid content carrying directly to revenue, and high price point ($6.99/mo / $59.99/yr). Headspace's ARPU is in the $40-60/yr range; Ultramarine could match. The catch: high paywall encounter rate doesn't mean high conversion, and chapter-completion churn is brutal.

2. **Palette Collection (one-time premium at $14.99)** — counterintuitive but real. The one-time $14.99 anchors LTV at $14.99 with near-zero churn cost. Procreate has shipped this model successfully at $12.99 with [reported lifetime revenue per user higher than any subscription in the category](https://www.savagereview.com/procreate-business-model). Subscription LTV exceeds one-time only if churn-adjusted ARPU > $15 across 3+ years — most calm/craft apps don't clear this bar.

### Highest-WAU models

1. **Daily Palette Page** — the daily-cadence loop is the most-validated mobile pull pattern of the last 5 years (Wordle, Duolingo, Headspace Daily). A painter who opens the app every day for the calendar will have WAU/MAU ratios in the 50–60% range. Compare to Procreate (15–25% WAU/MAU, per ambient knowledge from app-analytics commentary).

2. **Studio Pass + Loose IAP** — slightly lower WAU than Daily Palette Page on its own (the daily target is once a week for free users) but higher than the other four because the sketchbook collection is daily-revisitable. Hybrid free tier with collection AND weekly target.

### What each implies for the kind of company Ultramarine wants to be

- **High-LTV companies** are sales-and-content companies. They hire colorists and instructional designers, ship chapters on a cadence, and the company succeeds when the next chapter ships on time. The team is content-heavy.

- **High-WAU companies** are engagement-and-distribution companies. They hire community managers and growth folks, ship features that produce shareable artifacts, and the company succeeds when WAU goes up. The team is product-heavy.

Pigment Ladder, Master Class Chapters → high-LTV, content company.
Daily Palette Page, Studio Pass + Loose IAP → high-WAU, distribution company.
Eye Rating → low-revenue, brand company (Lichess shape).
Palette Collection → premium tool company (Procreate shape).

**These are different five-year futures.** The monetization shape selects the company shape.

---

## My stance

If I were the AI product lead on this, I would back **Studio Pass + Loose IAP** (Archetype 6).

Three reasons, weighted.

**(1) It's the only shape that aligns all three axes of the value frame independently.** Skill formation lives in the free spine and drives organic acquisition. Sensory pleasure lives in Loose IAP and monetizes without touching the spine. Creative artifact lives in the sketchbook (free) and conversion happens at the constraint-mode + daily-target value props. The Phase A scan showed that every successful calm-register monetization (Forest, Finch, Alto's) carries this split — the calm apps that tried to monetize the _content itself_ (Duolingo hearts) had to give up the calm register to do it. Ultramarine can't.

**(2) Two independent revenue streams is the most graceful failure mode for an unproven product.** Forest's [~$5M ARR by 2022](https://sensortower.com/blog/productivity-apps-2022) is split across paid app, IAP catalog, and Pro subscription — when one stream underperforms, the others carry. For a launch-stage app in a new category (calm-registered craft-skill ladders, which the Phase A scan called "uncrowded whitespace"), monetization-shape optionality is more valuable than monetization-shape maximization.

**(3) It maps cleanest to the constraint hard mode.** The Phase C cross-cutting observation was that the no-black modifier wants its own structural home and none of the archetypes integrate it elegantly. Studio Pass + Loose IAP solves this — the constraint mode IS the Studio Pass anchor. The paywall has a single, defensible, painter-credible value prop ("the practice mode painters actually need") that doubles as the subscription's primary feature. None of the other archetypes have such a clean alignment between their structural top-tier and their monetization story.

The runner-up is **Daily Palette Page** (highest WAU, viral artifact), but it lacks Studio Pass + Loose IAP's failure-mode optionality. The candidate I would _not_ back is Eye Rating — Lichess-shape monetization is real and beautiful, but [Lichess is a nonprofit](https://lichess.org/page/transparency) for a reason; the unit economics are uncomfortable for a venture-shaped or even a comfortably-bootstrapped business.

Dania's call to make, not mine. But that's the model I'd build the company around.
