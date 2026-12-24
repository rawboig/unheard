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
6. `supabase/albums-and-ratings.sql` — album releases, ordered track membership, and independent album-level ratings.
7. `supabase/ceo-album-deletion.sql` — CEO-only release deletion and secure cleanup of release audio and covers.
8. `supabase/release-reviews.sql` — the release page: reviews with the 90-point criteria system, album preferences, and community album-value levels/votes.
9. `supabase/telegram-album-moderation.sql` — enables pending/rejected album submissions and moderator review.
10. `supabase/release-types.sql` — stores Single, Double Single, EP, and Album release formats.
11. `supabase/telegram-upload.sql` — secure Telegram account linking for the upload bot.
12. `supabase/security-hardening.sql` — removes legacy track-delete access and restricts privileged function execution. Run this last.

After running `release-reviews.sql`, the release page is fully functional: users can rate a release without a review, publish a 300–8500 character review scored across five criteria (0–10 each, 90 points total), add albums to preferences, and assign an album value level.

`supabase/track-ratings.sql` is a standalone ratings/favorites migration for installations that need it separately; the track-upload migration already includes these tables and policies. Rating policies support the current `approved` status and the legacy `published` status.

To grant the configured CEO account all currently implemented profile roles, run `supabase/grant-all-roles-rawboyg.sql` separately. Do not run that script for other accounts.

## Current implementation notes

Implemented in the app: Supabase authentication, public profiles and handles, avatar/banner uploads, track uploads with moderation, approved-track catalog and player, track ratings, favorites, follows, profile portfolios, moderation refresh, CEO-only track deletion, and (after applying the album migration) album releases with separate album ratings. After also applying `release-reviews.sql`, album and track cards open the reference release page with the 90-point review workspace, album preferences, and community value levels.

Still incomplete: persistent IQ reward/ledger logic. The visible IQ level display reads the profile value, but reward actions must not be treated as fully implemented until they are connected to trusted database-side rules.


## Telegram upload bot

The Telegram bot writes submissions into the same tracks table and private track-files bucket as website uploads. Every bot upload starts with pending status and uses the existing moderation queue.

1. Run the Telegram migrations listed above (`ceo-album-deletion.sql`, `telegram-album-moderation.sql`, `release-types.sql`, then `telegram-upload.sql`) before `security-hardening.sql`.
2. Add these Render environment variables:
   - SUPABASE_SERVICE_ROLE_KEY — server-only Supabase service role key. Never expose it in browser code or commit it to GitHub.
   - TELEGRAM_BOT_TOKEN — token created through BotFather.
   - TELEGRAM_WEBHOOK_SECRET — random secret, at least 32 characters.
3. Configure Telegram webhook to https://YOUR-RENDER-DOMAIN/telegram/webhook with the same value as `secret_token`. To set or refresh it through the app server, send a POST request to `/telegram/setup` with the `x-telegram-setup-secret` header set to the same webhook secret; the endpoint rejects unauthenticated requests.
4. Sign in to UNHEARD, open your profile, create a Telegram linking code and send /start CODE to the bot. The code expires after 10 minutes and is single-use.
5. Send 1–30 audio files one by one, then send `/done`. The bot classifies 1 track as a Single, 2 as a Double Single, 3–4 as an EP, and 5–30 as an Album. It then asks for the release title, optional description, genre, cover and artist credit, and creates one pending moderation submission.

Supported audio: MP3, FLAC, WAV, M4A, AAC, OGG, OPUS, up to 20 MB per track. A release can contain up to 30 tracks. Cover: Telegram photo up to 5 MB. The conversation wizard is kept in server memory; if Render restarts during a wizard, start the upload again.

## Native mobile app

The native iOS/Android app lives in `mobile/`. It is built with React Native and Expo, shares the existing Supabase backend, and includes background audio, iOS Now Playing controls, a native Like command, and an ActivityKit Live Activity target for Dynamic Island. See `mobile/README.md` for build instructions and the current feature scope. The native app is being developed alongside the web app; it does not replace the existing website.


## STREAMER MODE (Telegram discussion submissions)

Apply `supabase/streamer-mode.sql` after `telegram-upload.sql`. This adds isolated streamer sessions, private submission records, per-session queue state, review history, webhook idempotency, and owner-only RLS reads. It reuses the existing Node server, Supabase project, and private `track-files` Storage bucket; it does not publish submitted tracks into artist profiles or the public catalogue.

Add these Render environment variables (keep all secrets server-side):

- `TELEGRAM_BOT_TOKEN` — the existing UNHEARD BotFather token.
- `TELEGRAM_WEBHOOK_SECRET` — random secret, at least 32 characters.
- `TELEGRAM_STREAM_CHANNEL_ID` — numeric Telegram channel ID (usually `-100…`) where the bot publishes stream posts.
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`).
- `SUPABASE_SERVICE_ROLE_KEY` — server-only; never expose it to frontend code.

Telegram setup:

1. Link the Telegram channel to its discussion supergroup in Telegram channel settings.
2. Add the UNHEARD bot as an administrator in the channel with permission to post messages, and add it to the linked discussion group with permission to read and reply to messages. If the bot is not an administrator in the group, disable Group Privacy for the bot via BotFather (`/setprivacy` → Disable), then re-add it to the group.
3. Set `TELEGRAM_STREAM_CHANNEL_ID` to the channel's numeric ID, not its title.
4. After the Render variables are saved and the service restarts, configure the webhook by POSTing to `/telegram/setup` with `x-telegram-setup-secret: <same TELEGRAM_WEBHOOK_SECRET>`.
5. A user must have the `artist` or `streamer` role (or `moderator` / `ceo`) in `profiles.roles` to create sessions. The CEO account already has elevated permissions. Grant the `streamer` role to approved streamer accounts through the existing trusted role-management process.
6. Open `/streamer`, create a session, and use the generated `/streamer/<public_code>` link. The bot publishes a post to the configured channel; viewers reply to its auto-forwarded copy in the linked discussion group with MP3, WAV, or FLAC (up to 20 MB, matching Telegram Bot API cloud download limits).

The bot must see discussion replies: Telegram privacy mode or group permissions can prevent delivery. This implementation deliberately uses explicit Telegram-account linking for UNHEARD profile association; it never merges accounts based only on a matching username. The current `/start` linking flow from Artist Studio remains available.

For private sessions, optionally set `TELEGRAM_PRIVATE_STREAM_CHANNEL_ID` to a separate private channel linked to a private discussion group. Private sessions are never posted to the public stream channel; without this optional private channel they remain dashboard-only until a private Telegram destination is configured.
