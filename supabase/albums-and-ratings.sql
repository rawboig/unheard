-- UNHEARD albums: independent releases and album-level ratings.
-- Run after schema.sql and track-upload-moderation.sql. Safe to re-run.

create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  artist_name text not null check (char_length(artist_name) between 1 and 80),
  description text,
  status text not null default 'approved' check (status = 'approved'),
  average_score numeric(5,2) not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.album_tracks (
  album_id uuid not null references public.albums(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  position smallint not null check (position between 1 and 30),
  primary key (album_id, track_id),
  unique (album_id, position)
);
create index if not exists album_tracks_track_id_idx on public.album_tracks(track_id);
create index if not exists albums_artist_created_idx on public.albums(artist_id, created_at desc);
create index if not exists albums_rating_idx on public.albums(average_score desc, rating_count desc);

alter table public.albums enable row level security;
alter table public.album_tracks enable row level security;

drop policy if exists "Approved albums are visible" on public.albums;
create policy "Approved albums are visible"
on public.albums for select
using (status = 'approved' or auth.uid() = artist_id);

drop policy if exists "Album tracks visible with album" on public.album_tracks;
create policy "Album tracks visible with album"
on public.album_tracks for select
using (
  exists (
    select 1 from public.albums a
    where a.id = album_id and (a.status = 'approved' or a.artist_id = auth.uid())
  )
);

grant select on public.albums, public.album_tracks to anon, authenticated;
revoke insert, update, delete on public.albums, public.album_tracks from anon, authenticated;

-- Atomic creation: only the owner may bundle 2-30 of their own approved tracks.
create or replace function public.create_album_with_tracks(
  p_title text,
  p_description text,
  p_track_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_album_id uuid;
  owner_id uuid := auth.uid();
  artist_display text;
  track_total integer;
begin
  if owner_id is null then raise exception 'Необходимо войти в UNHEARD.'; end if;
  if char_length(trim(coalesce(p_title,''))) not between 1 and 100 then
    raise exception 'Название альбома должно содержать от 1 до 100 символов.';
  end if;
  if p_track_ids is null or cardinality(p_track_ids) not between 2 and 30 then
    raise exception 'В альбоме должно быть от 2 до 30 треков.';
  end if;
  select count(distinct x) into track_total from unnest(p_track_ids) x;
  if track_total <> cardinality(p_track_ids) then raise exception 'В списке есть повторяющиеся треки.'; end if;
  if exists (
    select 1 from unnest(p_track_ids) requested(id)
    left join public.tracks t on t.id=requested.id
    where t.id is null or t.artist_id<>owner_id or t.status<>'approved' or t.audio_path is null
  ) then
    raise exception 'Добавлять можно только свои опубликованные треки с загруженным аудио.';
  end if;
  select coalesce(nullif(trim(p.artist_name),''),p.username)
    into artist_display from public.profiles p where p.id=owner_id;
  if artist_display is null then raise exception 'Профиль исполнителя не найден.'; end if;

  insert into public.albums(artist_id,title,artist_name,description)
  values(owner_id,trim(p_title),left(artist_display,80),nullif(trim(coalesce(p_description,'')),''))
  returning id into new_album_id;

  insert into public.album_tracks(album_id,track_id,position)
  select new_album_id, requested.id, requested.ordinality::smallint
  from unnest(p_track_ids) with ordinality requested(id,ordinality);
  return new_album_id;
end;
$$;

revoke all on function public.create_album_with_tracks(text,text,uuid[]) from public;
grant execute on function public.create_album_with_tracks(text,text,uuid[]) to authenticated;

create table if not exists public.album_ratings (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rhymes smallint not null check (rhymes between 0 and 20),
  structure smallint not null check (structure between 0 and 20),
  style smallint not null check (style between 0 and 20),
  charisma smallint not null check (charisma between 0 and 20),
  atmosphere smallint not null check (atmosphere between 0 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint album_ratings_one_per_user unique (album_id,user_id)
);
create index if not exists album_ratings_album_id_idx on public.album_ratings(album_id);
alter table public.album_ratings enable row level security;
grant select on public.album_ratings to anon, authenticated;
grant insert, update, delete on public.album_ratings to authenticated;

drop policy if exists "Album ratings are public" on public.album_ratings;
create policy "Album ratings are public"
on public.album_ratings for select
using (exists (select 1 from public.albums a where a.id=album_id and a.status='approved'));

drop policy if exists "Users add own album rating" on public.album_ratings;
create policy "Users add own album rating"
on public.album_ratings for insert to authenticated
with check (
  auth.uid()=user_id
  and exists (select 1 from public.albums a where a.id=album_id and a.status='approved')
);

drop policy if exists "Users update own album rating" on public.album_ratings;
create policy "Users update own album rating"
on public.album_ratings for update to authenticated
using (auth.uid()=user_id)
with check (
  auth.uid()=user_id
  and exists (select 1 from public.albums a where a.id=album_id and a.status='approved')
);

drop policy if exists "Users delete own album rating" on public.album_ratings;
create policy "Users delete own album rating"
on public.album_ratings for delete to authenticated
using (auth.uid()=user_id);

create or replace function public.refresh_album_rating_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare target_album uuid;
begin
  target_album := coalesce(new.album_id,old.album_id);
  update public.albums a set
    average_score = coalesce((
      select round(avg(r.rhymes+r.structure+r.style+r.charisma+r.atmosphere),2)
      from public.album_ratings r where r.album_id=target_album
    ),0),
    rating_count = (select count(*)::integer from public.album_ratings r where r.album_id=target_album)
  where a.id=target_album;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists album_rating_stats_after_change on public.album_ratings;
create trigger album_rating_stats_after_change
after insert or update or delete on public.album_ratings
for each row execute function public.refresh_album_rating_stats();
