-- UNHEARD: only the configured CEO account may delete published tracks.
-- Run once in Supabase SQL Editor after committing the matching app update.

drop policy if exists "Artists delete own tracks" on public.tracks;
drop policy if exists "Owners delete own tracks" on public.tracks;
drop policy if exists "CEO can delete tracks" on public.tracks;

create policy "CEO can delete tracks"
on public.tracks
for delete
to authenticated
using (
  auth.uid() = 'd40ea622-937b-4dc5-87de-21cb92811bb7'::uuid
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.roles @> array['ceo']::text[]
  )
);

-- Artists may clean up files only while their own track is still pending.
-- Approved/rejected track files can be deleted only by the CEO policy below.
drop policy if exists "Owners delete their track files" on storage.objects;
create policy "Owners delete their track files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'track-files'
  and exists (
    select 1 from public.tracks t
    where t.id::text = split_part(name, '/', 1)
      and t.artist_id = auth.uid()
      and t.status = 'pending'
  )
);

-- Allow the configured CEO account to remove audio and cover objects
-- belonging to any track after its database row has been deleted.
drop policy if exists "CEO can delete track files" on storage.objects;

create policy "CEO can delete track files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'track-files'
  and auth.uid() = 'd40ea622-937b-4dc5-87de-21cb92811bb7'::uuid
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.roles @> array['ceo']::text[]
  )
);
