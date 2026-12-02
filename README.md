# QuickDraw Duel

A small, build-free reaction game starter with Supabase accounts, saved player progression, and a public leaderboard.

## Set up Supabase

1. Create a Supabase project.
2. In **Project Settings → API**, copy the project URL and publishable (or legacy `anon`) key into `src/config.js`. Never put a `service_role` key in browser code.
3. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql).
4. In **Authentication → URL Configuration**, add your local URL and deployed site URL to the allowed redirect URLs. Add a Vercel preview URL pattern too if you want OAuth to work on preview deployments.
5. To enable Google sign-in, configure Google as a provider in **Authentication → Sign In / Providers** and add the OAuth credentials required by Supabase.
6. Serve this folder over HTTP. For example, if Python is installed, run `python3 -m http.server 8000` here and open `http://localhost:8000`.

Email/password accounts and Google sign-in are handled by Supabase Auth. Player XP, level, tier, and best score are stored per Supabase user. The SQL function checks the authenticated user and score range; the public leaderboard exposes display names and scores, not email addresses.

## Deploy to Vercel

This is a static site with no build step. Push the project to a Git provider, import it into Vercel, select **Other** as the framework preset, and deploy from the project root without a build command. Set the Supabase URL and publishable/anon key in `src/config.js` before deploying. These browser credentials are public; do not use a Supabase `service_role` key.

After deployment, add the production Vercel URL (for example, `https://your-project.vercel.app`) to Supabase's allowed redirect URLs. If using Google sign-in, also make sure your Google OAuth setup uses the callback URL shown by Supabase. Re-deploy after changing `src/config.js`.

## Game rules

Each challenge has five reaction rounds. The score is `1000 - average reaction time in milliseconds`, clamped to 0–1000. Each score adds XP; every 500 XP advances a level. Best-score tiers are Bronze, Silver (400+), Gold (600+), Platinum (750+), and Diamond (900+).

This is a starter implementation: authoritative anti-cheat validation and production rate limiting are not included.
