-- Merge overlapping permissive policies without changing who can perform each operation.

drop policy if exists "CEO manages expert review permissions" on public.expert_review_permissions;
drop policy if exists "CEO inserts expert review permissions" on public.expert_review_permissions;
create policy "CEO inserts expert review permissions"
  on public.expert_review_permissions for insert to authenticated
  with check (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ));

drop policy if exists "CEO updates expert review permissions" on public.expert_review_permissions;
create policy "CEO updates expert review permissions"
  on public.expert_review_permissions for update to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ))
  with check (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ));

drop policy if exists "CEO deletes expert review permissions" on public.expert_review_permissions;
create policy "CEO deletes expert review permissions"
  on public.expert_review_permissions for delete to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ));

drop policy if exists "Moderators review pending tracks" on public.tracks;
drop policy if exists "Owners edit unapproved tracks" on public.tracks;
drop policy if exists "Owners and moderators update tracks" on public.tracks;
create policy "Owners and moderators update tracks"
  on public.tracks for update to authenticated
  using (
    (
      (select auth.uid()) = artist_id
      and status = any(array['pending','rejected']::text[])
    )
    or (
      status = 'pending'
      and (
        artist_id <> (select auth.uid())
        or exists (
          select 1 from public.profiles p
          where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
        )
      )
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.roles && array['moderator','ceo']::text[]
      )
    )
  )
  with check (
    (
      (select auth.uid()) = artist_id
      and status = any(array['pending','rejected']::text[])
    )
    or (
      status = any(array['approved','rejected']::text[])
      and reviewed_by = (select auth.uid())
      and (
        artist_id <> (select auth.uid())
        or exists (
          select 1 from public.profiles p
          where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
        )
      )
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.roles && array['moderator','ceo']::text[]
      )
    )
  );
