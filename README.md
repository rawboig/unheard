# UNHEARD

UNHEARD is a Node.js web app for discovering independent music, publishing tracks, reviewing releases, and building public artist profiles.

## Runtime and deployment

The repository is configured for Render through `render.yaml`.

- Node.js: `24.22.1` (see `.node-version`)
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/health`
- Main page: `index.html`
- Server entry point: `server.js`

Render reads its port from `PORT`. The app serves the Supabase public configuration from `/api/config`; set these Render environment variables:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY`

Only the public/anon key belongs in this browser-facing configuration. Never expose a Supabase `service_role` key in the browser.

## Local run

Requires Node.js 24.

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Supabase setup

Run the SQL files in Supabase SQL Editor in this order:

1. `supabase/schema.sql` — core profiles, tracks, follows, reviews, and IQ ledger tables.
2. `supabase/profile-media-and-handles.sql` — unique profile handles and the public `profile-media` bucket.
3. `supabase/track-upload-moderation.sql` — private track storage, upload fields, moderation statuses and policies, ratings/favorites tables, realtime publication, and safe cleanup for failed uploads.
4. `supabase/track-feat.sql` — adds the optional `feat` credit field. This is safe to run on an existing database; the main track-upload migration also adds the column for fresh installs.
5. `supabase/ceo-track-deletion.sql` — CEO-only deletion policy for tracks and their stored files.

`supabase/track-ratings.sql` is a standalone ratings/favorites migration for installations that need it separately; the track-upload migration already includes these tables and policies. Rating policies support the current `approved` status and the legacy `published` status.

To grant the configured CEO account all currently implemented profile roles, run `supabase/grant-all-roles-rawboyg.sql` separately. Do not run that script for other accounts.

## Current implementation notes

Implemented in the app: Supabase authentication, public profiles and handles, avatar/banner uploads, track uploads with moderation, approved-track catalog and player, track ratings, favorites, follows, profile portfolios, moderation refresh, and CEO-only track deletion.

Still incomplete: the full reviews/feedback workflow and persistent IQ reward/ledger logic. The visible IQ level display reads the profile value, but reward actions must not be treated as fully implemented until they are connected to trusted database-side rules.
