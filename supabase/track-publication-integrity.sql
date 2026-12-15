-- UNHEARD publication integrity and live catalogue updates.
-- Safe to apply more than once.

create or replace function public.require_uploaded_audio_before_track_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    if new.audio_path is null or not exists (
      select 1
      from storage.objects object_row
      where object_row.bucket_id = 'track-files'
        and object_row.name = new.audio_path
    ) then
      raise exception using
        errcode = '23514',
        message = 'Нельзя опубликовать трек без загруженного аудиофайла в хранилище.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.require_uploaded_audio_before_track_approval() from public;

drop trigger if exists tracks_require_audio_before_approval on public.tracks;
create trigger tracks_require_audio_before_approval
before insert or update of status, audio_path on public.tracks
for each row
execute function public.require_uploaded_audio_before_track_approval();

-- The React app listens for publication changes so an already-open catalogue
-- and artist portfolio refresh immediately after moderation.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tracks'
    ) then
      alter publication supabase_realtime add table public.tracks;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'albums'
    ) then
      alter publication supabase_realtime add table public.albums;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'album_tracks'
    ) then
      alter publication supabase_realtime add table public.album_tracks;
    end if;
  end if;
end
$$;
