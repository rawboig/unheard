-- UNHEARD security hardening.
-- Run after all schema, upload, album, review, and Telegram SQL files.
-- Safe to re-run.

-- Track removal is reserved for the configured CEO account.
drop policy if exists "Owners delete own tracks" on public.tracks;
drop policy if exists "Artists delete own tracks" on public.tracks;

-- RPC functions callable from the authenticated browser client.
-- Their SECURITY DEFINER bodies still enforce ownership / role checks.
revoke all on function public.create_album_with_tracks(text,text,uuid[]) from public, anon, authenticated;
grant execute on function public.create_album_with_tracks(text,text,uuid[]) to authenticated;

revoke all on function public.create_telegram_link_code() from public, anon, authenticated;
grant execute on function public.create_telegram_link_code() to authenticated;

revoke all on function public.delete_album_as_ceo(uuid) from public, anon, authenticated;
grant execute on function public.delete_album_as_ceo(uuid) to authenticated;

revoke all on function public.review_album_submission(uuid,text,text) from public, anon, authenticated;
grant execute on function public.review_album_submission(uuid,text,text) to authenticated;

revoke all on function public.set_profile_handle(text) from public, anon, authenticated;
grant execute on function public.set_profile_handle(text) to authenticated;

-- Telegram account redemption is server-only and uses the service-role key.
revoke all on function public.redeem_telegram_link_code(text,bigint,bigint) from public, anon, authenticated;
grant execute on function public.redeem_telegram_link_code(text,bigint,bigint) to service_role;

-- These functions are run by PostgreSQL triggers, not by client RPC calls.
revoke all on function public.enforce_review_reaction_rate_limit() from public, anon, authenticated;
revoke all on function public.enforce_review_submission() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.refresh_album_rating_stats() from public, anon, authenticated;
revoke all on function public.refresh_track_rating_stats() from public, anon, authenticated;
