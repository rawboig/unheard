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
2. Add these Render environment variables (keep all secrets server-side):

- `TELEGRAM_BOT_TOKEN` — the UNHEARD BotFather token.
- `TELEGRAM_WEBHOOK_SECRET` — random secret, at least 32 characters.
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`).
- `SUPABASE_SERVICE_ROLE_KEY` — server-only; never expose it to frontend code.

Telegram setup:

1. Link each streamer's Telegram account to their UNHEARD profile through Artist Studio / the UNHEARD bot (`/start` linking flow).
2. The streamer must be an administrator of their own Telegram channel and must paste a link to an existing channel post when creating a session (`https://t.me/channel/123` or `https://t.me/c/12345/678`).
3. Link that channel to its discussion supergroup in Telegram channel settings.
4. Add the UNHEARD bot as an administrator in the streamer's channel and linked discussion group. In the channel, allow posting; in the discussion group, ensure the bot can read messages. Group Privacy can remain enabled for an administrator bot.
5. After Render variables are saved and the service restarts, configure the webhook by POSTing to `/telegram/setup` with `x-telegram-setup-secret: <same TELEGRAM_WEBHOOK_SECRET>`.
6. A user must have the `artist` or `streamer` role (or `moderator` / `ceo`) in `profiles.roles` to create sessions.
7. Open `/streamer`, paste the URL of the streamer's own Telegram post and create the session. UNHEARD does not publish a replacement post. Viewers reply to the automatic forwarded copy of that exact post in its discussion thread with MP3, WAV, or FLAC (up to 20 MB).

The bot must see discussion replies: Telegram privacy mode or group permissions can prevent delivery. This implementation deliberately uses explicit Telegram-account linking for UNHEARD profile association; it never merges accounts based only on a matching username. The current `/start` linking flow from Artist Studio remains available.

### Streamer-owned Telegram post

Streamer Mode now binds to the streamer's own existing Telegram channel post. The streamer first links their Telegram account to their UNHEARD profile in Artist Studio, then pastes a `t.me/<channel>/<message_id>` or `t.me/c/<channel_id>/<message_id>` post URL when creating a session. The server resolves the supplied channel post and its linked discussion group. The UNHEARD bot only needs to be a member of the linked discussion group with access to messages; it does not need administrator rights in the channel. It stores that exact channel ID/message ID; it does not publish a new bot-owned post. Replies to the automatic forwarded copy of that exact channel post are matched to the stream queue. When the discussion group has only one active stream session, audio sent directly into that group is also routed to that session; if multiple sessions share a group, exact post/thread metadata is required. Anonymous group senders are accepted as a shared chat identity.
