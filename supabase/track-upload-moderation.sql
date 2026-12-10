-- UNHEARD native audio uploads and moderation.
-- Run once in Supabase SQL Editor. Safe to re-run.

alter table public.tracks
  add column if not exists artist_name text not null default '',
  add column if not exists feat text,
  add column if not exists description text,
  add column if not exists file_name text,
  add column if not exists file_size bigint,
  add column if not exists mime_type text,
  add column if not exists audio_path text,
  add column if not exists cover_path text,
  add column if not exists moderation_note text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

alter table public.tracks drop constraint if exists tracks_status_check;
update public.tracks
set status = case
  when status = 'published' then 'approved'
  when status = 'hidden' then 'rejected'
  when status not in ('pending','approved','rejected') then 'pending'
  else status
end;
alter table public.tracks alter column status set default 'pending';
alter table public.tracks
  add constraint tracks_status_check check (status in ('pending','approved','rejected'));
alter table public.tracks
  drop constraint if exists tracks_file_size_limit_check;
alter table public.tracks
  add constraint tracks_file_size_limit_check
  check (file_size is null or (file_size > 0 and file_size <= 20971520));
alter table public.tracks
  drop constraint if exists tracks_moderation_note_length_check;
alter table public.tracks
  add constraint tracks_moderation_note_length_check
  check (moderation_note is null or char_length(moderation_note) <= 500);

create index if not exists tracks_moderation_queue_idx
  on public.tracks(status, created_at) where status = 'pending';

-- Audio and cover files share one private bucket. Nothing is publicly readable
-- until the related track is approved and a short-lived signed URL is issued.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'track-files',
  'track-files',
  false,
  20971520,
  array[
    'audio/mpeg','audio/flac','audio/wav','audio/x-wav','audio/wave',
    'audio/mp4','audio/aac','audio/ogg','audio/opus',
    'image/jpeg','image/png','image/webp','image/avif'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.tracks enable row level security;

drop policy if exists "Published tracks are visible" on public.tracks;
drop policy if exists "Artists add own tracks" on public.tracks;
drop policy if exists "Artists edit own tracks" on public.tracks;
drop policy if exists "Artists delete own tracks" on public.tracks;
drop policy if exists "Approved tracks and owner drafts are visible" on public.tracks;
drop policy if exists "Users submit tracks for moderation" on public.tracks;
drop policy if exists "Owners edit unapproved tracks" on public.tracks;
drop policy if exists "Moderators review pending tracks" on public.tracks;
drop policy if exists "Owners delete own tracks" on public.tracks;

create policy "Approved tracks and owner drafts are visible"
on public.tracks for select
using (
  status = 'approved'
  or auth.uid() = artist_id
  or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.roles && array['moderator','ceo']::text[]
  )
);

create policy "Users submit tracks for moderation"
on public.tracks for insert to authenticated
with check (auth.uid() = artist_id and status = 'pending');

create policy "Owners edit unapproved tracks"
on public.tracks for update to authenticated
using (auth.uid() = artist_id and status in ('pending','rejected'))
with check (auth.uid() = artist_id and status in ('pending','rejected'));

create policy "Moderators review pending tracks"
on public.tracks for update to authenticated
using (
  status = 'pending'
  and (
    artist_id <> auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.roles @> array['ceo']::text[]
    )
  )
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.roles && array['moderator','ceo']::text[]
  )
)
with check (
  status in ('approved','rejected')
  and reviewed_by = auth.uid()
  and (
    artist_id <> auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.roles @> array['ceo']::text[]
    )
  )
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.roles && array['moderator','ceo']::text[]
  )
);

-- Track deletion is intentionally reserved for the configured CEO account.
-- The CEO-only policy is installed by ceo-track-deletion.sql.

-- Failed uploads can be cleaned up by their owner without granting general track deletion.
-- This RPC can delete only the caller's own pending submission.
create or replace function public.cleanup_failed_track_upload(p_track_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $
begin
  if auth.uid() is null then
    raise exception 'Необходимо войти в аккаунт.';
  end if;

  delete from public.tracks
  where id = p_track_id
    and artist_id = auth.uid()
    and status = 'pending';

  if not found then
    raise exception 'Можно очистить только собственную заявку на модерации.';
  end if;
end;
$;

revoke all on function public.cleanup_failed_track_upload(uuid) from public;
grant execute on function public.cleanup_failed_track_upload(uuid) to authenticated;

-- Do not allow the artist to approve their own track or forge moderation fields.
create or replace function public.guard_track_moderation_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  is_moderator boolean;
begin
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.roles && array['moderator','ceo']::text[]
  ) into is_moderator;

  if not is_moderator and auth.uid() = old.artist_id then
    new.status := old.status;
    new.moderation_note := old.moderation_note;
    new.reviewed_at := old.reviewed_at;
    new.reviewed_by := old.reviewed_by;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_track_moderation_fields_before_update on public.tracks;
create trigger guard_track_moderation_fields_before_update
before update on public.tracks
for each row execute function public.guard_track_moderation_fields();

-- Remove broad table grants and grant only fields needed by the client.
revoke insert, update, delete on public.tracks from anon, authenticated;
grant select on public.tracks to anon, authenticated;
grant insert (artist_id,title,artist_name,feat,genre,description,file_name,file_size,mime_type,status)
  on public.tracks to authenticated;
grant update (title,artist_name,feat,genre,description,file_name,file_size,mime_type,audio_path,cover_path,status,moderation_note,reviewed_at,reviewed_by,updated_at)
  on public.tracks to authenticated;
grant delete on public.tracks to authenticated;

-- Private object access: only the track owner, moderators, or everyone after approval.
drop policy if exists "Track files visible to owner and public after approval" on storage.objects;
drop policy if exists "Owners upload files for pending tracks" on storage.objects;
drop policy if exists "Owners delete their track files" on storage.objects;

create policy "Track files visible to owner and public after approval"
on storage.objects for select
using (
  bucket_id = 'track-files'
  and exists (
    select 1 from public.tracks t
    where t.id::text = split_part(name, '/', 1)
      and (
        t.status = 'approved'
        or t.artist_id = auth.uid()
        or exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.roles && array['moderator','ceo']::text[]
        )
      )
  )
);

create policy "Owners upload files for pending tracks"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'track-files'
  and exists (
    select 1 from public.tracks t
    where t.id::text = split_part(name, '/', 1)
      and t.artist_id = auth.uid()
      and t.status = 'pending'
  )
);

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

grant select on storage.objects to anon, authenticated;
grant insert, delete on storage.objects to authenticated;

-- Rating tables and server-side aggregates are included so this migration
-- can be applied even if the earlier optional rating migration was not run.
alter table public.tracks
  add column if not exists average_score numeric(5,2) not null default 0,
  add column if not exists rating_count integer not null default 0;

create table if not exists public.track_ratings (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rhymes smallint not null check (rhymes between 0 and 20),
  structure smallint not null check (structure between 0 and 20),
  style smallint not null check (style between 0 and 20),
  charisma smallint not null check (charisma between 0 and 20),
  atmosphere smallint not null check (atmosphere between 0 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint track_ratings_one_per_user unique (track_id,user_id)
);
create index if not exists track_ratings_track_id_idx on public.track_ratings(track_id);
alter table public.track_ratings enable row level security;
grant select on public.track_ratings to anon, authenticated;
grant insert, update, delete on public.track_ratings to authenticated;

create or replace function public.refresh_track_rating_stats()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare target_track uuid;
begin
  target_track := coalesce(new.track_id,old.track_id);
  update public.tracks t set
    average_score = coalesce((select round(avg(r.rhymes+r.structure+r.style+r.charisma+r.atmosphere),2)
      from public.track_ratings r where r.track_id=target_track),0),
    rating_count = (select count(*)::integer from public.track_ratings r where r.track_id=target_track)
  where t.id=target_track;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists track_rating_stats_after_change on public.track_ratings;
create trigger track_rating_stats_after_change
after insert or update or delete on public.track_ratings
for each row execute function public.refresh_track_rating_stats();

create table if not exists public.track_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,track_id)
);
create index if not exists track_favorites_track_id_idx on public.track_favorites(track_id);
alter table public.track_favorites enable row level security;

drop policy if exists "Users view own favorites" on public.track_favorites;
create policy "Users view own favorites" on public.track_favorites for select to authenticated using(auth.uid()=user_id);
drop policy if exists "Users add own favorites" on public.track_favorites;
create policy "Users add own favorites" on public.track_favorites for insert to authenticated with check(auth.uid()=user_id);
drop policy if exists "Users remove own favorites" on public.track_favorites;
create policy "Users remove own favorites" on public.track_favorites for delete to authenticated using(auth.uid()=user_id);
grant select,insert,delete on public.track_favorites to authenticated;

-- Ratings are only possible for approved tracks.
drop policy if exists "Track ratings are public" on public.track_ratings;
drop policy if exists "Track ratings are public" on public.track_ratings;
create policy "Track ratings are public"
on public.track_ratings for select
using (exists (select 1 from public.tracks t where t.id = track_id and t.status = 'approved'));

drop policy if exists "Users add own track rating" on public.track_ratings;
create policy "Users add own track rating"
on public.track_ratings for insert to authenticated
with check (
  auth.uid() = user_id
  and exists (select 1 from public.tracks t where t.id = track_id and t.status = 'approved')
);

drop policy if exists "Users update own track rating" on public.track_ratings;
create policy "Users update own track rating"
on public.track_ratings for update to authenticated
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and exists (select 1 from public.tracks t where t.id = track_id and t.status = 'approved')
);

drop policy if exists "Users delete own track rating" on public.track_ratings;
create policy "Users delete own track rating"
on public.track_ratings for delete to authenticated
using (auth.uid() = user_id);

-- Existing SoundCloud-only records remain private/unlisted until re-uploaded as files.
update public.tracks
set status = 'rejected',
    moderation_note = 'Повторно загрузите аудиофайл в UNHEARD для публикации.'
where status = 'approved' and audio_path is null;


-- Realtime: publish track submissions and moderation status changes to connected clients.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'tracks'
     ) then
    alter publication supabase_realtime add table public.tracks;
  end if;
end
$$;
