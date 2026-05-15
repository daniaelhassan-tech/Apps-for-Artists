# Ultramarine — App Signing Fingerprints

Public fingerprints of the **Google-managed Play App Signing key** used to
sign the per-device APKs that Play Console generates from our AAB and
distributes to testers / Play Store users.

These are project-level identifiers, **not secrets** — they can be checked
into source — but they're not worth posting publicly either. Treat as
internal reference material.

## Where to retrieve

Play Console → `forebuilder/ultramarine` → **Setup → App integrity →
App signing → Internal test certificate**. Same fingerprints appear under
"Release certificate" once you promote to the production track.

## Fingerprints

| Algorithm         | Fingerprint                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------- |
| MD5 (legacy)      | `B4:93:9B:7E:FC:19:5D:45:AC:74:38:8E:ED:08:EB:28`                                           |
| SHA-1 (standard)  | `F8:36:3B:69:73:89:C9:92:04:F2:C0:56:62:8D:B1:C7:8E:34:24:E5`                               |
| SHA-256 (current) | `12:0A:5E:A6:F8:D6:94:54:EF:20:38:4F:E8:9D:AA:1E:C1:94:6A:C0:69:70:73:14:D1:DC:0F:3F:BB:11` |

## When you'd actually use these

| Integration                                             | Which fingerprint                              |
| ------------------------------------------------------- | ---------------------------------------------- |
| Firebase Auth / Google Sign-In                          | SHA-1 in Firebase console                      |
| Google Maps SDK for Android                             | SHA-1 in Google Cloud Console                  |
| Play Games Services (achievements, leaderboards)        | SHA-1 in Play Console → Play Games             |
| Sentry / Datadog mobile SDKs                            | SHA-1 or SHA-256 in the SDK's project settings |
| Generic OAuth providers that verify Android app signing | SHA-256                                        |

For v1 of Ultramarine we wire **none** of these — no auth, no analytics,
no maps, no third-party SDKs — so this doc is here as a forward-looking
reference for the day we add an integration.

## Upload-key (separate, EAS-managed)

There's a second key in the chain: the **upload key** EAS generates and
stores cloud-side to sign the AAB _before_ it reaches Play. Google then
re-signs the per-device APKs with the **app signing key** above. The
upload key fingerprints are different and live in `eas credentials`
output, not in Play Console. If we ever lose access to the upload key,
we use Play's "upload key reset" flow — the app signing key (and these
fingerprints) stays the same.
