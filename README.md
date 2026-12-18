# EARN IT

Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm test` for domain tests and `npm run build` to typecheck and produce dist. Serve dist at an HTTPS origin root for PWA installation. Guest data lives in localStorage on that origin. The guest starts with an editable sample, which Settings can clear before a strict commitment. Cloud profiles start empty.

## Cloud setup

1. Run schema.sql once in a new Supabase project's SQL editor. Row-level security isolates authenticated users.
2. Enable email magic links and Google in Supabase Auth. Configure the Google client with the callback URL shown by Supabase. Set Site URL and allowed redirects to your app origin.
3. Create .env.local with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (public client key only). Restart Vite or rebuild and redeploy. Sign in from Settings. Never bundle a service role key.
4. Verify both providers with separate users. Concurrent stale writes stop with a reload warning. Cloud profiles require connectivity. Guest and cloud data remain separate.

Plans save immediately. Commit confirms the plan and optionally locks it. Deadlines and allowances are reminders for self-accountability. Days end at local midnight. Past plans are read-only. Each fully completed nonempty day counts toward a streak. Every 500 XP earns a level up to level 5. Strict Mode is enforced in the interface, not against deliberate modification of local or account data.
