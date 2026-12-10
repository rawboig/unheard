-- Optional featured artist/credit text for track releases.
-- Accepts an @handle, a display name, or any free-form credit.
alter table public.tracks
  add column if not exists feat text;

comment on column public.tracks.feat is
  'Optional featured artist credit; free-form text such as @handle or artist names.';

grant insert (feat) on public.tracks to authenticated;
grant update (feat) on public.tracks to authenticated;
