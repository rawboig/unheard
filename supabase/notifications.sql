-- UNHEARD: persistent in-app notifications.
-- Run after the existing core, review, moderation, and security-hardening migrations.
-- Safe to re-run on an existing installation.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in (
    'new_follower', 'track_approved', 'track_rejected',
    'album_approved', 'album_rejected', 'track_rated', 'album_rated',
    'review_published', 'review_reaction', 'album_discussion', 'iq_reward'
  )),
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_recipient_unread_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;
drop policy if exists "Users can read their own notifications" on public.notifications;
create policy "Users can read their own notifications"
  on public.notifications for select to authenticated
  using (recipient_id = auth.uid());

revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;

create or replace function public.create_unheard_notification(
  p_recipient_id uuid, p_actor_id uuid, p_type text,
  p_entity_type text default null, p_entity_id uuid default null,
  p_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if p_recipient_id is null or p_actor_id = p_recipient_id then return; end if;
  insert into public.notifications (recipient_id, actor_id, type, entity_type, entity_id, payload)
  values (p_recipient_id, p_actor_id, p_type, p_entity_type, p_entity_id, coalesce(p_payload, '{}'::jsonb));
end;
$$;

revoke all on function public.create_unheard_notification(uuid, uuid, text, text, uuid, jsonb)
  from public, anon, authenticated;

create or replace function public.mark_unheard_notification_read(p_notification_id uuid)
returns boolean
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  update public.notifications
     set read_at = coalesce(read_at, now())
   where id = p_notification_id and recipient_id = auth.uid();
  return found;
end;
$$;

create or replace function public.mark_all_unheard_notifications_read()
returns integer
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare affected_count integer;
begin
  update public.notifications set read_at = now()
   where recipient_id = auth.uid() and read_at is null;
  get diagnostics affected_count = row_count;
  return affected_count;
end;
$$;

revoke all on function public.mark_unheard_notification_read(uuid) from public, anon;
revoke all on function public.mark_all_unheard_notifications_read() from public, anon;
grant execute on function public.mark_unheard_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_unheard_notifications_read() to authenticated;

-- Follows
create or replace function public.notify_unheard_new_follower()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  perform public.create_unheard_notification(
    new.followed_id, new.follower_id, 'new_follower', 'profile', new.follower_id, '{}'::jsonb
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_new_follower on public.follows;
create trigger unheard_notify_new_follower
after insert on public.follows for each row
execute function public.notify_unheard_new_follower();

-- Track moderation
create or replace function public.notify_unheard_track_moderation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare notification_type text;
begin
  if old.status is not distinct from new.status then return new; end if;
  notification_type := case new.status
    when 'approved' then 'track_approved'
    when 'rejected' then 'track_rejected'
    else null
  end;
  if notification_type is null then return new; end if;
  perform public.create_unheard_notification(
    new.artist_id, new.reviewed_by, notification_type, 'track', new.id,
    jsonb_build_object('release_title', new.title, 'moderation_note', coalesce(new.moderation_note, ''))
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_track_moderation on public.tracks;
create trigger unheard_notify_track_moderation
after update of status on public.tracks for each row
execute function public.notify_unheard_track_moderation();

-- Album moderation
create or replace function public.notify_unheard_album_moderation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare notification_type text;
begin
  if old.status is not distinct from new.status then return new; end if;
  notification_type := case new.status
    when 'approved' then 'album_approved'
    when 'rejected' then 'album_rejected'
    else null
  end;
  if notification_type is null then return new; end if;
  perform public.create_unheard_notification(
    new.artist_id, new.reviewed_by, notification_type, 'album', new.id,
    jsonb_build_object('release_title', new.title, 'moderation_note', coalesce(new.moderation_note, ''))
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_album_moderation on public.albums;
create trigger unheard_notify_album_moderation
after update of status on public.albums for each row
execute function public.notify_unheard_album_moderation();

-- Ratings notify on insert only (editing an existing rating does not create spam).
create or replace function public.notify_unheard_track_rating()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare recipient uuid; release_title text;
begin
  select artist_id, title into recipient, release_title from public.tracks where id = new.track_id;
  perform public.create_unheard_notification(
    recipient, new.user_id, 'track_rated', 'track', new.track_id,
    jsonb_build_object('release_title', coalesce(release_title, ''))
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_track_rating on public.track_ratings;
create trigger unheard_notify_track_rating
after insert on public.track_ratings for each row
execute function public.notify_unheard_track_rating();

create or replace function public.notify_unheard_album_rating()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare recipient uuid; release_title text;
begin
  select artist_id, title into recipient, release_title from public.albums where id = new.album_id;
  perform public.create_unheard_notification(
    recipient, new.user_id, 'album_rated', 'album', new.album_id,
    jsonb_build_object('release_title', coalesce(release_title, ''))
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_album_rating on public.album_ratings;
create trigger unheard_notify_album_rating
after insert on public.album_ratings for each row
execute function public.notify_unheard_album_rating();

-- Both reviews tables contain reviewer_id, track_id, album_id, title, and status.
create or replace function public.notify_unheard_review_published()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  recipient uuid;
  release_title text;
  target_type text;
  target_id uuid;
begin
  if new.status <> 'published' then return new; end if;
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then return new; end if;

  if new.track_id is not null then
    target_type := 'track'; target_id := new.track_id;
    select artist_id, title into recipient, release_title from public.tracks where id = new.track_id;
  elsif new.album_id is not null then
    target_type := 'album'; target_id := new.album_id;
    select artist_id, title into recipient, release_title from public.albums where id = new.album_id;
  else
    return new;
  end if;

  perform public.create_unheard_notification(
    recipient, new.reviewer_id, 'review_published', target_type, target_id,
    jsonb_build_object('release_title', coalesce(release_title, ''), 'review_title', coalesce(new.title, ''))
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_review_published on public.reviews;
create trigger unheard_notify_review_published
after insert or update of status on public.reviews for each row
execute function public.notify_unheard_review_published();
drop trigger if exists unheard_notify_release_review_published on public.release_reviews;
create trigger unheard_notify_release_review_published
after insert or update of status on public.release_reviews for each row
execute function public.notify_unheard_review_published();

-- Reactions on a review
create or replace function public.notify_unheard_review_reaction()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare recipient uuid; review_title text; release_title text;
begin
  select r.reviewer_id, r.title, coalesce(t.title, a.title)
    into recipient, review_title, release_title
    from public.reviews r
    left join public.tracks t on t.id = r.track_id
    left join public.albums a on a.id = r.album_id
   where r.id = new.review_id;
  perform public.create_unheard_notification(
    recipient, new.user_id, 'review_reaction', 'review', new.review_id,
    jsonb_build_object(
      'review_title', coalesce(review_title, ''),
      'release_title', coalesce(release_title, ''),
      'reaction_type', new.reaction_type
    )
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_review_reaction on public.review_reactions;
create trigger unheard_notify_review_reaction
after insert on public.review_reactions for each row
execute function public.notify_unheard_review_reaction();

-- Album discussions
create or replace function public.notify_unheard_album_discussion()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare recipient uuid; release_title text;
begin
  select artist_id, title into recipient, release_title from public.albums where id = new.album_id;
  perform public.create_unheard_notification(
    recipient, new.user_id, 'album_discussion', 'album', new.album_id,
    jsonb_build_object('release_title', coalesce(release_title, ''))
  );
  return new;
end;
$$;
drop trigger if exists unheard_notify_album_discussion on public.album_value_discussions;
create trigger unheard_notify_album_discussion
after insert on public.album_value_discussions for each row
execute function public.notify_unheard_album_discussion();

-- Positive IQ ledger entries
create or replace function public.notify_unheard_iq_reward()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if new.points > 0 then
    perform public.create_unheard_notification(
      new.user_id, null, 'iq_reward', null, new.reference_id,
      jsonb_build_object('points', new.points, 'reason', coalesce(new.reason, ''))
    );
  end if;
  return new;
end;
$$;
drop trigger if exists unheard_notify_iq_reward on public.iq_ledger;
create trigger unheard_notify_iq_reward
after insert on public.iq_ledger for each row
execute function public.notify_unheard_iq_reward();

-- Realtime delivery
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'notifications'
     ) then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end;
$$;
