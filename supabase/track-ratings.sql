-- UNHEARD: server-calculated track ratings
-- Run once in Supabase SQL Editor. Safe to re-run.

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
  constraint track_ratings_one_per_user unique (track_id, user_id)
);

create index if not exists track_ratings_track_id_idx
  on public.track_ratings(track_id);

alter table public.track_ratings enable row level security;

drop policy if exists "Track ratings are public" on public.track_ratings;
create policy "Track ratings are public"
  on public.track_ratings for select
  using (exists (
    select 1 from public.tracks t
    where t.id = track_id and t.status in ('approved','published')
  ));

drop policy if exists "Users add own track rating" on public.track_ratings;
create policy "Users add own track rating"
  on public.track_ratings for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own track rating" on public.track_ratings;
create policy "Users update own track rating"
  on public.track_ratings for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own track rating" on public.track_ratings;
create policy "Users delete own track rating"
  on public.track_ratings for delete to authenticated
  using (auth.uid() = user_id);

create or replace function public.refresh_track_rating_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_track uuid;
begin
  target_track := coalesce(new.track_id, old.track_id);

  update public.tracks t
  set
    average_score = coalesce((
      select round(avg(r.rhymes + r.structure + r.style + r.charisma + r.atmosphere), 2)
      from public.track_ratings r
      where r.track_id = target_track
    ), 0),
    rating_count = (
      select count(*)::integer
      from public.track_ratings r
      where r.track_id = target_track
    )
  where t.id = target_track;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists track_rating_stats_after_change on public.track_ratings;
create trigger track_rating_stats_after_change
after insert or update or delete on public.track_ratings
for each row execute function public.refresh_track_rating_stats();

grant select on public.track_ratings to anon, authenticated;
grant insert, update, delete on public.track_ratings to authenticated;


-- Persistent favorites: one row per user and track.
create table if not exists public.track_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

create index if not exists track_favorites_track_id_idx
  on public.track_favorites(track_id);

alter table public.track_favorites enable row level security;

drop policy if exists "Users view own favorites" on public.track_favorites;
create policy "Users view own favorites"
  on public.track_favorites for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users add own favorites" on public.track_favorites;
create policy "Users add own favorites"
  on public.track_favorites for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users remove own favorites" on public.track_favorites;
create policy "Users remove own favorites"
  on public.track_favorites for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, delete on public.track_favorites to authenticated;


-- Rating totals are maintained only by the trigger, never by artist-side edits.
create or replace function public.protect_track_rating_stats()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.average_score := old.average_score;
    new.rating_count := old.rating_count;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_track_rating_stats_before_update on public.tracks;
create trigger protect_track_rating_stats_before_update
before update on public.tracks
for each row execute function public.protect_track_rating_stats();

-- A rating may only be submitted for a publicly published track.
drop policy if exists "Users add own track rating" on public.track_ratings;
create policy "Users add own track rating"
  on public.track_ratings for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.tracks t
      where t.id = track_id and t.status in ('approved','published')
    )
  );

drop policy if exists "Users update own track rating" on public.track_ratings;
create policy "Users update own track rating"
  on public.track_ratings for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.tracks t
      where t.id = track_id and t.status in ('approved','published')
    )
  );
