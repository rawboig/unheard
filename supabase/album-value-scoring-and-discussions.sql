-- UNHEARD community album value scoring and discussion.
-- Scores are 0-10 per criterion; the community score is a weighted mean.

alter table public.album_value_votes
  add column if not exists rarity smallint not null default 5 check (rarity between 0 and 10),
  add column if not exists worth smallint not null default 5 check (worth between 0 and 10),
  add column if not exists depth smallint not null default 5 check (depth between 0 and 10),
  add column if not exists quality smallint not null default 5 check (quality between 0 and 10),
  add column if not exists influence smallint not null default 5 check (influence between 0 and 10);

create or replace function public.set_album_value_vote_level()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  personal_score numeric;
begin
  personal_score :=
    new.rarity * 0.15 +
    new.worth * 0.20 +
    new.depth * 0.20 +
    new.quality * 0.25 +
    new.influence * 0.20;

  new.level := case
    when personal_score < 2.5 then 'skromny'
    when personal_score < 4.0 then 'serebryany'
    when personal_score < 5.5 then 'zolotoy'
    when personal_score < 7.0 then 'izumrudny'
    when personal_score < 8.5 then 'sapfirovy'
    else 'rubinovy'
  end;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists album_value_vote_level_before_write on public.album_value_votes;
create trigger album_value_vote_level_before_write
before insert or update on public.album_value_votes
for each row execute function public.set_album_value_vote_level();

update public.album_value_votes set rarity = rarity;

drop view if exists public.album_value_summary;
create view public.album_value_summary
with (security_invoker = true) as
select
  album_id,
  count(*)::integer as votes,
  round(avg(rarity)::numeric, 2) as rarity,
  round(avg(worth)::numeric, 2) as worth,
  round(avg(depth)::numeric, 2) as depth,
  round(avg(quality)::numeric, 2) as quality,
  round(avg(influence)::numeric, 2) as influence,
  round(avg(
    rarity * 0.15 +
    worth * 0.20 +
    depth * 0.20 +
    quality * 0.25 +
    influence * 0.20
  )::numeric, 2) as score,
  case
    when avg(rarity * 0.15 + worth * 0.20 + depth * 0.20 + quality * 0.25 + influence * 0.20) < 2.5 then 'skromny'
    when avg(rarity * 0.15 + worth * 0.20 + depth * 0.20 + quality * 0.25 + influence * 0.20) < 4.0 then 'serebryany'
    when avg(rarity * 0.15 + worth * 0.20 + depth * 0.20 + quality * 0.25 + influence * 0.20) < 5.5 then 'zolotoy'
    when avg(rarity * 0.15 + worth * 0.20 + depth * 0.20 + quality * 0.25 + influence * 0.20) < 7.0 then 'izumrudny'
    when avg(rarity * 0.15 + worth * 0.20 + depth * 0.20 + quality * 0.25 + influence * 0.20) < 8.5 then 'sapfirovy'
    else 'rubinovy'
  end as level
from public.album_value_votes
group by album_id;

grant select on public.album_value_summary to anon, authenticated;

create table if not exists public.album_value_discussions (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 1500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists album_value_discussions_album_idx
  on public.album_value_discussions(album_id, created_at desc);

alter table public.album_value_discussions enable row level security;

drop policy if exists "Album value discussions are public" on public.album_value_discussions;
create policy "Album value discussions are public"
  on public.album_value_discussions for select
  to anon, authenticated
  using (true);

drop policy if exists "Users create own value discussion" on public.album_value_discussions;
create policy "Users create own value discussion"
  on public.album_value_discussions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users edit own value discussion" on public.album_value_discussions;
create policy "Users edit own value discussion"
  on public.album_value_discussions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own value discussion" on public.album_value_discussions;
create policy "Users delete own value discussion"
  on public.album_value_discussions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.album_value_discussions to anon, authenticated;
grant insert, update, delete on public.album_value_discussions to authenticated;

notify pgrst, 'reload schema';
