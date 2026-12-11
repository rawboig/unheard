-- UNHEARD: CEO-only deletion of a release and all tracks attached to it.
-- Run this entire file in Supabase SQL Editor.
-- The matching browser call is:
-- supabase.rpc('delete_album_as_ceo', { p_album_id: releaseId })

create or replace function public.delete_album_as_ceo(p_album_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from 'd40ea622-937b-4dc5-87de-21cb92811bb7'::uuid
     or not exists (
       select 1 from public.profiles p
       where p.id = auth.uid() and p.roles @> array['ceo']::text[]
     ) then
    raise exception 'Удаление релизов доступно только CEO.';
  end if;

  if not exists (select 1 from public.albums a where a.id = p_album_id) then
    raise exception 'Релиз не найден или уже удалён.';
  end if;

  -- Remove attached tracks; dependent ratings/favorites are handled by
  -- the existing foreign-key cascades.
  delete from public.tracks t
  where t.id in (
    select at.track_id from public.album_tracks at where at.album_id = p_album_id
  );

  delete from public.albums where id = p_album_id;
end;
$$;

revoke all on function public.delete_album_as_ceo(uuid) from public;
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
