# Ultramarine — Tester onboarding

These are the instructions to send to each person you've added to the
Closed Testing track in Play Console. They need to opt in via the
Play-provided URL before the 14-day clock starts counting them as an
active tester.

## What you need from each tester before sending the email

- A **Gmail address** (or any Google account email). Their device must
  be signed into that account in Google Play.
- Confirmation they're using an **Android phone**.

## What you do in Play Console

1. Open `Play Console → App content / Testing → Closed testing → <track
name>`.
2. **Testers tab → Manage testers**. Either:
   - Create an **Email list** and paste 12+ Gmail addresses, OR
   - Provide a **Google Groups** address (everyone in the group is a
     tester). Easier to add/remove people later, recommended.
3. Save. Play Console generates a **"Join the test"** opt-in URL — copy
   that URL. It looks like:
   `https://play.google.com/apps/testing/com.appsforartists.ultramarine`

That URL is the only one you send to testers.

## Email / message to send to each tester

Subject: **Help me test Ultramarine on Android**

> Hi —
>
> I'm putting Ultramarine on Google Play closed testing and need you on
> the list of 12 testers (Play's requirement before I can launch). Two
> short steps on your Android phone:
>
> 1. Make sure your Google Play app is signed in with the same Google
>    account you gave me.
> 2. Open this link on the phone: <PASTE OPT-IN URL>
>
> Tap **Become a tester** → **Download it on Google Play**. The app
> shows up like any other Play Store install.
>
> What I'd love from you: open the app, play with it for a few minutes
> over the next two weeks, and message me with anything that feels off.
>
> You can leave the test anytime via the same opt-in URL.
>
> Thanks —
> Dania

## What Play counts as an "active tester"

Play counts a tester as active once they've **opted in via the URL and
installed the app**. The 14-day production-prereq clock requires:

- **≥ 12** active testers
- For **14 continuous days** (the clock resets if the count drops below
  12 at any point)

So get a buffer above 12 — if one tester uninstalls, you don't want to
restart the clock. Aim for 14–16 confirmed testers.

## Troubleshooting

- **Tester says "this item is not available in your country"** — the
  account isn't on the testers list yet (often a propagation delay,
  give it 30 min) or it's not the same Google account they're signed
  into Play with.
- **Tester says they can't see the app on Play** — they tapped the
  opt-in URL but didn't tap **Become a tester** first. Walk them
  through it.
- **You want to remove someone** — Play Console → Testers → Manage
  testers → remove the email. The 14-day count drops their entry.

## What testers do NOT need

- They do **not** need an Expo account.
- They do **not** need to install the APK from a Google Drive link or
  Firebase or anywhere outside Play Store. The Closed Testing AAB is
  shipped via real Play distribution; testers install via Play like
  any other app.
- They do **not** need any developer-mode permissions or USB cables.
  This is a regular Play Store install.
