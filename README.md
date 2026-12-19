# EARN IT

React, TypeScript, Vite and Tailwind. Use Node 24, run `npm ci`, then `npm run dev`. Run `npm test` for domain tests. Run `npm run build` to typecheck and build the PWA in dist. Use HTTPS on the root of a domain for installation.

## Enable accounts on your current Vercel site

1. Use the **same Supabase project** if you already have account records. Otherwise create a Free project at https://supabase.com/dashboard. In its SQL Editor, open a new query, paste all of `schema.sql`, and click Run. This adds owner-only access and enables Realtime if the publication exists. It keeps existing plan rows. Run it even if you used the earlier schema.
2. In Authentication, allow new users and enable Email with password. Keep confirmation enabled. Under URL Configuration, set Site URL and allowed redirects to your exact production address with a trailing slash. Add the exact localhost development URL if needed. Allow multiple device sessions. For public signup, confirmations, password resets and email links, configure an email sender that supports your users. Supabase's default sender is restricted and may only deliver to project team members. Use a free SMTP tier if needed.
3. Optional Google login needs the Google provider enabled in Supabase. Use the callback URL shown there when creating the OAuth client. The Google client secret belongs only in Supabase.
4. In the existing Vercel project under Settings → Environment Variables, add **VITE_SUPABASE_URL** (the https://…supabase.co project URL) and **VITE_SUPABASE_ANON_KEY** (the publishable key beginning sb_publishable_ or legacy anon key). These public client values are available from Supabase Connect / API Keys. Do not use the database password, service_role, secret API key or Google secret. Values in a Vite frontend are visible. The database policies protect records.
5. Push the code to the GitHub branch connected to that Vercel project. Keep the existing production domain, Vite preset, root containing package.json, build command `npm run build` and output folder `dist`. Redeploy after any environment changes. The free Hobby plan is sufficient for a personal project. For local development use .env.local based on .env.example and restart Vite. If both values are absent the app runs in guest mode only.
6. On your laptop, open Settings → Sign up. Confirm your email if prompted. Use Log in with the same account on your phone. Wait for Synced after a change. Check a task on one device and verify its privilege updates on the other. Sign out on one device and verify the other remains signed in.

## Bring back previous information

Signing in loads all saved account history. Guest data lives in one browser profile at one site address, including the protocol and port. Anyone using that browser profile can see guest data. Keep each original browser and its site data until you confirm the transfer.

- Open the updated app at the original address in each browser where you worked as a guest. Log in to the same account. Use Settings → Review guest data → View entries to import → Confirm import. Finish one device and wait for Synced before starting the next. Imports do not erase local copies.
- If switching domains, open this updated version at the original address in guest mode. In Settings, expand “Moving to a different website address?” and download a guest backup. On the new address, log in and use Settings → Import a backup. Keep this file private.
- Imports add missing plans, task history, rewards and templates. Existing account entries win. Matching same-day task names and template names are skipped, along with unchanged example missions. Strict or legacy plan overlaps are protected. Review skipped counts and make any needed adjustments manually. The account's display name is editable under Profile.
- Sign out ends this device's session. Account data never replaces local guest data. The database stores one JSON document per authenticated owner, protected by row-level security. Never disable these policies.

## Sync behavior

The active session subscribes to the owner's row and fetches changes after Realtime notifications, on focus and on reconnect. Revision polling covers disconnected subscriptions. Concurrent writes use the previously loaded revision. Independent changes are merged. If two devices change the same field differently, download a private copy of the unsynced edits, load the account version and reapply the desired changes. Reopening a signed-in account requires a connection. If interrupted during a save, keep the tab open until Synced. Pending changes are retained in session storage when available. The offline cache is restricted to static files.

Daily plans use local midnight. Past plans are read-only. A fully completed nonempty day counts toward your streak. Every 500 XP earns a level up to level 5. Privileges and Strict Mode are for self-accountability.

## Testing sync without credentials

Run `npx playwright install chromium` or set CHROMIUM_PATH to a local Chromium executable. Start a separate test instance on port 4511 with VITE_SUPABASE_URL set to https://sync-test.supabase.co and VITE_SUPABASE_ANON_KEY set to sb_publishable_example_test. Use `npm run dev -- --port 4511 --strictPort`, then `npm run test:sync` in another terminal. Run the same test with REALTIME=1 for the WebSocket path. The browser tests intercept only the fixture hostname. Never publish a fixture build or enter real credentials in it.
