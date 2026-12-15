-- UNHEARD IQ earning rules. Points are granted only by database triggers,
-- never from browser-supplied values. Plays and ordinary ratings do not earn IQ.

create unique index if not exists iq_ledger_reward_once_idx
  on public.iq_ledger(user_id,reason,reference_id)
  where reference_id is not null;

create or replace function public.award_iq_once(
  p_user_id uuid,
  p_points integer,
  p_reason text,
  p_reference_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_id uuid;
begin
  if p_user_id is null or p_points <= 0 or p_reference_id is null then return; end if;
  insert into public.iq_ledger(user_id,points,reason,reference_id)
  values(p_user_id,p_points,p_reason,p_reference_id)
  on conflict (user_id,reason,reference_id) where reference_id is not null
  do nothing
  returning id into inserted_id;

  if inserted_id is not null then
    update public.profiles
    set iq = iq + p_points, updated_at = now()
    where id = p_user_id;
  end if;
end;
$$;

create or replace function public.reward_profile_completion_iq()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.avatar_url is not null
     and char_length(btrim(coalesce(new.bio,''))) >= 30
     and char_length(btrim(coalesce(new.handle,''))) >= 3 then
    perform public.award_iq_once(new.id,10,'profile_completed',new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_reward_completion_iq on public.profiles;
create trigger profiles_reward_completion_iq
after insert or update of bio,avatar_url,handle on public.profiles
for each row execute function public.reward_profile_completion_iq();

create or replace function public.reward_first_release_iq()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved'
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.award_iq_once(new.artist_id,10,'first_approved_release',new.artist_id);
  end if;
  return new;
end;
$$;

drop trigger if exists tracks_reward_first_release_iq on public.tracks;
create trigger tracks_reward_first_release_iq
after insert or update of status on public.tracks
for each row execute function public.reward_first_release_iq();

drop trigger if exists albums_reward_first_release_iq on public.albums;
create trigger albums_reward_first_release_iq
after insert or update of status on public.albums
for each row execute function public.reward_first_release_iq();

create or replace function public.reward_expert_review_iq()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
declare
  target_artist uuid;
begin
  if new.review_type <> 'expert'
     or new.status <> 'published'
     or (tg_op <> 'INSERT' and old.status is not distinct from new.status) then
    return new;
  end if;

  if new.album_id is not null then
    select artist_id into target_artist from public.albums where id = new.album_id;
  elsif new.track_id is not null then
    select artist_id into target_artist from public.tracks where id = new.track_id;
  end if;

  if target_artist is not null and target_artist <> new.reviewer_id then
    perform public.award_iq_once(new.reviewer_id,15,'expert_review_approved',new.id);
  end if;
  return new;
end;
$;

drop trigger if exists reviews_reward_expert_review_iq on public.reviews;
create trigger reviews_reward_expert_review_iq
after insert or update of status on public.reviews
for each row execute function public.reward_expert_review_iq();

create or replace function public.reward_helpful_expert_review_iq()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_reviewer uuid;
  target_type text;
  target_status text;
begin
  if new.reaction_type <> 'useful' then return new; end if;
  select reviewer_id,review_type,status
    into target_reviewer,target_type,target_status
    from public.reviews where id = new.review_id;
  if target_reviewer is not null
     and target_reviewer <> new.user_id
     and target_type = 'expert'
     and target_status = 'published' then
    -- One reward per expert review, not one reward per reaction/user.
    perform public.award_iq_once(target_reviewer,5,'expert_review_helpful',new.review_id);
  end if;
  return new;
end;
$$;

drop trigger if exists review_reactions_reward_helpful_iq on public.review_reactions;
create trigger review_reactions_reward_helpful_iq
after insert or update of reaction_type on public.review_reactions
for each row execute function public.reward_helpful_expert_review_iq();

create or replace function public.reward_moderation_iq()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
begin
  if new.status not in ('approved','rejected')
     or new.reviewed_by is null
     or new.reviewed_by = new.artist_id
     or (tg_op <> 'INSERT' and old.status is not distinct from new.status) then
    return new;
  end if;

  if tg_table_name = 'tracks' and exists (
    select 1
    from public.album_tracks at
    join public.albums a on a.id = at.album_id
    where at.track_id = new.id
      and a.status = 'pending'
  ) then
    return new;
  end if;

  perform public.award_iq_once(new.reviewed_by,5,'moderation_decision',new.id);
  return new;
end;
$;

drop trigger if exists tracks_reward_moderation_iq on public.tracks;
create trigger tracks_reward_moderation_iq
after insert or update of status on public.tracks
for each row execute function public.reward_moderation_iq();

drop trigger if exists albums_reward_moderation_iq on public.albums;
create trigger albums_reward_moderation_iq
after insert or update of status on public.albums
for each row execute function public.reward_moderation_iq();

revoke all on function public.award_iq_once(uuid,integer,text,uuid) from public,anon,authenticated;
revoke all on function public.reward_profile_completion_iq() from public,anon,authenticated;
revoke all on function public.reward_first_release_iq() from public,anon,authenticated;
revoke all on function public.reward_expert_review_iq() from public,anon,authenticated;
revoke all on function public.reward_helpful_expert_review_iq() from public,anon,authenticated;
revoke all on function public.reward_moderation_iq() from public,anon,authenticated;

notify pgrst, 'reload schema';
