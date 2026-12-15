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

drop function if exists public.delete_album_as_ceo(uuid);

create function public.delete_album_as_ceo(p_album_id uuid)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $
declare
  deleted_track_ids uuid[] := array[]::uuid[];
begin
  if auth.uid() is distinct from 'd40ea622-937b-4dc5-87de-21cb92811bb7'::uuid
     or not exists (
       select 1 from public.profiles p
       where p.id = auth.uid() and p.roles @> array['ceo']::text[]
     ) then
    raise exception 'Удаление релизов доступно только CEO.';
  end if;

  perform 1
  from public.albums a
  where a.id = p_album_id
  for update;
  if not found then
    raise exception 'Релиз не найден или уже удалён.';
  end if;

  -- Lock attached tracks so concurrent album membership inserts cannot race
  -- the shared-track check below.
  perform t.id
  from public.tracks t
  join public.album_tracks at on at.track_id = t.id
  where at.album_id = p_album_id
  order by t.id
  for update of t;

  -- Keep tracks referenced by another release; delete only exclusive tracks.
  with doomed as (
    select distinct at.track_id as id
    from public.album_tracks at
    where at.album_id = p_album_id
      and not exists (
        select 1
        from public.album_tracks other
        where other.track_id = at.track_id
          and other.album_id <> p_album_id
      )
  ),
  deleted as (
    delete from public.tracks t
    using doomed d
    where t.id = d.id
    returning t.id
  )
  select coalesce(array_agg(id), array[]::uuid[])
  into deleted_track_ids
  from deleted;

  delete from public.albums where id = p_album_id;
  return deleted_track_ids;
end;
$;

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


-- Enforce the public minimum length for published release reviews.
alter table public.release_reviews
  drop constraint if exists release_reviews_published_body_min;
alter table public.release_reviews
  add constraint release_reviews_published_body_min
  check (status <> 'published' or char_length(btrim(body)) >= 300);

notify pgrst, 'reload schema';


-- Evaluate auth.uid() once per statement in RLS policies (Supabase linter 0003).
-- Existing policy predicates and role grants remain unchanged.
do $$
declare
  policy_row record;
  alter_sql text;
begin
  for policy_row in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (
        (coalesce(qual, '') like '%auth.uid()%' and coalesce(qual, '') !~* '\(\s*select\s+auth\.uid\(\)')
        or
        (coalesce(with_check, '') like '%auth.uid()%' and coalesce(with_check, '') !~* '\(\s*select\s+auth\.uid\(\)')
      )
  loop
    alter_sql := format('ALTER POLICY %I ON %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
    if policy_row.qual is not null then
      alter_sql := alter_sql || format(' USING (%s)', replace(policy_row.qual, 'auth.uid()', '(select auth.uid())'));
    end if;
    if policy_row.with_check is not null then
      alter_sql := alter_sql || format(' WITH CHECK (%s)', replace(policy_row.with_check, 'auth.uid()', '(select auth.uid())'));
    end if;
    execute alter_sql;
  end loop;
end
$$;

notify pgrst, 'reload schema';
