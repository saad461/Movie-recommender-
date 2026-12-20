# Deploying to Vercel + Supabase

## 1. Set up Supabase
1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the contents of `supabase/schema.sql`.
3. Open **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`)

> Guest sessions remain fast and stateless in cookie/memory without filling your database. Registered accounts, mood history, and favorites are stored permanently in Supabase.

## 2. Deploy to Vercel
1. Push this repository to GitHub (`.env` is gitignored so your secrets stay safe).
2. Go to [vercel.com](https://vercel.com) → **Add New Project** → import this repo.
3. Add these **Environment Variables** in Vercel Project Settings:
   - `TMDB_API_KEY` — your TMDB API key
   - `TMDB_BASE_URL` — `https://api.themoviedb.org/3/`
   - `SESSION_SECRET` — a long random string (e.g. `openssl rand -hex 32`)
   - `SUPABASE_URL` — your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` — your Supabase `service_role` key
4. Click **Deploy**. Vercel detects `vercel.json` and `api/index.ts` automatically.

## 3. Verify
Visit `https://<your-vercel-app>.vercel.app/health` and confirm:
- `"tmdbConfigured": true`
- `"supabaseConfigured": true`
