-- UNHEARD: CEO-only deletion of a release and all tracks attached to it.
-- Run this entire file in Supabase SQL Editor.
-- The matching browser call is:
-- supabase.rpc('delete_album_as_ceo', { p_album_id: releaseId })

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


-- Allow the configured CEO account to remove the release's audio and cover
-- objects from the track-files bucket after the database rows are deleted.
drop policy if exists "CEO can delete track files" on storage.objects;
create policy "CEO can delete track files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'track-files'
  and auth.uid() = 'd40ea622-937b-4dc5-87de-21cb92811bb7'::uuid
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.roles @> array['ceo']::text[]
  )
);

-- Make PostgREST pick up the new RPC immediately.
notify pgrst, 'reload schema';
