-- UNHEARD release formats for Telegram submissions.
-- Run in Supabase SQL Editor after telegram-album-moderation.sql.
alter table public.albums
  add column if not exists release_type text not null default 'album';

alter table public.albums
  drop constraint if exists albums_release_type_check;

alter table public.albums
  add constraint albums_release_type_check
  check (release_type in ('single','multi_single','ep','album'));

comment on column public.albums.release_type is
  'single = 1 track; multi_single = 2 tracks; ep = 3-4 tracks; album = 5-30 tracks.';
