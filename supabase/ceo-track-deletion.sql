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

-- Allow the same CEO account to remove the audio and cover objects
-- belonging to a track after its database row has been deleted.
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
