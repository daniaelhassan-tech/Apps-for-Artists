# Both Play tracks share one tester list

Every successful `pnpm staging` invocation ships the same AAB to **both** Play Console tracks — internal first, then promoted to closed testing (alpha) — and **both tracks list the same tester emails**. There is no segmentation between "dev cohort" and "beta cohort." If you're a tester, you receive every release the moment it lands.

## Considered alternatives

- **Internal = Dania only, closed = broader testers.** Use internal as a private pre-flight track that only Dania installs from, and closed testing for the actual tester cohort. Rejected because Dania's pre-flight verification already happens in Stage 3 of `pnpm staging` (HTML side-by-side, Expo Go on phone, OTA refresh). Adding a separate Play-track pre-flight duplicates that work and slows the loop without adding signal.
- **Closed only, no internal.** Skip the internal track entirely; submit directly to closed testing. Rejected because the internal track's primary value is operational: `eas submit` lands AABs there with low friction, and from there `promote-to-track.mjs` is a clean second step. Splitting submission from promotion lets us re-run either stage independently on failure.
- **Batch releases by week.** Only `pnpm staging` when there's a meaningful set of changes accumulated, to avoid spamming testers. Rejected as a policy because the auto-bump (ADR-0003) already encourages discretion — each release is a deliberate `pnpm staging` invocation, not a per-merge auto-deploy.

## Consequences

- Closed testing's 14-day / 12-tester pre-production clock keeps running automatically. Every shipped versionCode contributes to the eligibility window for production promotion.
- Testers see every release. There's no quiet "Dania-only" build. This means `pnpm staging` should be reserved for builds you'd actually want testers to see — Stage 3's gate is where that judgment happens.
- If we ever need a true private channel, the existing `preview` EAS Update channel handles it (Stage 3 already uses it; the preview APK never leaves Dania's phone).
- Tester list management is single-sourced: maintain one list in Play Console internal track; mirror to closed testing manually when adding/removing testers. (Could be automated later via Play API; not done because the list rarely changes.)
