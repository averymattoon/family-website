# Family site

Plain HTML, CSS, and JavaScript with D3. No build step: open `index.html` in a browser and it runs.

Until you finish the first section below, everything saves in one browser on one device. After it, all four of you sign in and see the same thing.

## Turn on sharing (Supabase)

Only you can do these steps, because they create your account and your family's passwords. Supabase moves its menus around, so names may differ slightly.

1. **Create a project** at supabase.com on the Free plan. Leave "Enable Data API" on. Save the database password somewhere safe; the site never needs it.
2. **Set up storage.** In SQL Editor, open a new query, paste all of `supabase/1-setup.sql`, and run it. Do this once.
3. **Create four sign-ins.** In Authentication, then Users, choose Add user, then Create new user. Enter an email and a temporary password for each person, and leave Auto Confirm on. Everyone can change their password on the site under their name.
4. **Link sign-ins to people.** Put the four emails into `supabase/2-family.sql`, and run it the same way. It should list four people.
5. **Close the door.** In Authentication, under Sign In / Providers, turn off "Allow new users to sign up".
6. **Connect the site.** Press Connect at the top of the project to see the project URL and the *publishable* key. The key is also under Settings, then API Keys. Paste both into `js/config.js`. These two are safe to publish. Never put a *secret* or *service_role* key in this folder.

If you already added things in your browser, download a backup from Settings before step 6, then restore it after signing in. "I'll get this" marks aren't carried over.

**Free plan limits:** 500 MB of database and 1 GB of photos. The site shrinks photos before saving them. Supabase pauses a free project after about a week without use; you can resume it from the dashboard.

## Put it on GitHub

1. Create a repository and upload the contents of this folder, with `index.html` at the top level.
2. Go to Settings, then Pages. Under "Deploy from a branch" choose `main` and `/ (root)`.
3. The address appears on that page after a minute or two.

Anyone can open the address, but with sharing on they only see a sign-in page. **Never commit real photos, backups, or passwords to the repository**, and keep the real emails in `2-family.sql` out of it too.

## Change things

- Names and the site title: `js/config.js`
- Home page photo: on the site, under Settings
- Look: `css/style.css` (colors are at the top)
- A new running contest: one line in `CONTESTS` in `js/pages/runs.js`
- A new page: copy `js/pages/_template.js`, then add a `<script>` line in `index.html`. The menu, home page, saving, sharing, and backups pick it up.

## How privacy works

- Database rules only let the four linked sign-ins read or write anything.
- Gift purchases are never sent to the person the gift is for.
- Photos sit in private storage and are shown through links that expire after a day.
- Passwords are encrypted in the browser before saving (PBKDF2 with SHA-256 and 600,000 rounds, then AES-256-GCM). Supabase only ever holds the scrambled version. A lost family passphrase can't be recovered. "Keep it open on this device" saves a key in that browser, so the passphrase is only typed once per device.
- The site loads no outside scripts. Keep it that way: any script on the page could read an unlocked vault.

## Spotify

The Music page blends everyone's own listening. Do this after the site has its web address.

1. At developer.spotify.com/dashboard, create an app with your own Premium account. For the redirect URI, use the site's exact web address, including the final slash. Choose Web API.
2. Copy the Client ID into `spotifyClientId` in `js/config.js`. Never use the client secret.
3. In the app's User Management, add each family member's Spotify email.
4. Each person signs in to the family site, opens Music, and presses Connect my Spotify.

A person's songs update when they visit the site on a device where they've connected. Their Spotify sign-in stays on that device; only their songs go in the family database.

## Strava

New activities show up when anyone opens the site, at most every five minutes. Strava needs a private key, so that part runs as a helper inside Supabase.

1. At strava.com/settings/api, create an app (this needs a Strava subscription). The Authorization Callback Domain is the site's domain only, such as `yourname.github.io`. Raise the athlete limit to 10 there too.
2. In Supabase, run `supabase/3-strava.sql` in the SQL Editor.
3. In Edge Functions, choose Deploy a new function, then Via Editor. Name it exactly `strava`, paste in `supabase/functions/strava/index.ts`, and deploy. In its details, turn off JWT verification; the helper checks sign-ins itself.
4. In Edge Functions, under Secrets, add `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET`.
5. Put the client ID, not the secret, in `stravaClientId` in `js/config.js`.
6. Each person signs in to the family site, opens Running, and presses Connect my Strava.

## Credits

D3 and TopoJSON (ISC), world-atlas (ISC) with Natural Earth shapes, supabase-js (MIT), Lucide icons (ISC), Familjen Grotesk and Hanken Grotesk (SIL OFL).
