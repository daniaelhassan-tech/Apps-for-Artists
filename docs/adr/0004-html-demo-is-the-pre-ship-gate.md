# HTML demo is the pre-ship verification gate

Stage 3 of `pnpm staging` — the **only** human gate in the release pipeline — uses `apps/staging/website.html` (the same self-contained web build that `pnpm demo` produces) as its primary verification artifact. The HTML opens in a browser side-by-side with the previous release's HTML; the human inspects and answers a single y/N. Two secondary verification channels — Expo Go via Metro tunnel, and `eas update --channel preview` for an OTA refresh — run in parallel but are optional bonuses, not required steps.

## Considered alternatives

- **Install the actual AAB on a real device before Play submission.** Build the production AAB, install it via `adb`, sanity-check, then submit. Rejected because (a) the AAB build is exactly what we're gating _before_ paying for, so installing it would invert the cost-benefit; (b) the AAB is what gets shipped to Play — at that point the gate is meaningless because the artifact is finalized. The HTML gate runs _before_ EAS spend, which is the only place the gate has leverage.
- **Use Expo Go only (no HTML).** Rejected because Expo Go runs in dev mode (warnings, dev-only error overlays, slower JS), and depends on the phone being on the same network as the laptop. The HTML demo is more reliable, requires no phone, and renders the production-mode bundle. Expo Go is kept as a secondary channel because it does run actual React Native (native fluid-engine) — the HTML doesn't.
- **Skip the gate entirely; rely on tests + tester feedback.** Rejected because shipping a regression to closed testing has real reputational cost — testers churn out, and 14-day clocks reset only on production-track promotion, not internal-track corrections. A 30-second visual gate is much cheaper than the alternative.

## Consequences

- The HTML demo's fidelity to the native AAB is **load-bearing**. The web target uses `react-native-web` and a web-rendered fluid-engine; the native target uses real React Native and the WebGL fluid-engine. They diverge on:
  - Native-only modules (e.g., `react-native-mmkv` persistence)
  - WebGL behavior subtleties (texture quirks, shader differences)
  - Touch-vs-mouse input handling
  - Native-only animation primitives
- This means the HTML gate catches **gross regressions** (broken UI, missing UI, JS errors) but not **native-only bugs** (touch handling, persistence, performance on real hardware). Those are caught by the secondary Expo Go channel and tester feedback.
- The `apps/staging/` package and its build script (`pnpm -F @afa/staging build`) are critical-path. A regression that breaks the web bundle quietly disables the gate. The CI `staging-smoke` job exists to catch this — see `docs/release/ci-contract.md`.
- The "before" image (left pane of the side-by-side viewer) requires checking out the previous `release/*` tag and rebuilding. If the working tree is dirty, the before-image is skipped (graceful degradation) — the gate still runs, just without diff.
- This decision is reversible. If the HTML gate becomes unreliable, we can change Stage 3 to require Expo Go validation only, or add a real-device install step. The y/N prompt stays; the artifacts behind it can change.
