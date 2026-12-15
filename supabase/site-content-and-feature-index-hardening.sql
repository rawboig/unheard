-- Tighten shared copy permissions and index the foreign keys introduced by UNHEARD features.
drop policy if exists "CEO manages shared site copy" on public.site_content;

drop policy if exists "CEO inserts shared site copy" on public.site_content;
create policy "CEO inserts shared site copy"
  on public.site_content for insert to authenticated
  with check (
    exists (select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[])
  );

drop policy if exists "CEO updates shared site copy" on public.site_content;
create policy "CEO updates shared site copy"
  on public.site_content for update to authenticated
  using (
    exists (select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[])
  )
  with check (
    exists (select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[])
  );

drop policy if exists "CEO deletes shared site copy" on public.site_content;
create policy "CEO deletes shared site copy"
  on public.site_content for delete to authenticated
  using (
    exists (select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[])
  );

revoke insert, update, delete, truncate, references, trigger on public.site_content from anon;
revoke delete, truncate, references, trigger on public.site_content from authenticated;
grant select on public.site_content to anon, authenticated;
grant insert, update on public.site_content to authenticated;

create index if not exists album_value_discussions_user_idx on public.album_value_discussions(user_id);
create index if not exists album_value_votes_user_idx on public.album_value_votes(user_id);
create index if not exists album_value_votes_level_idx on public.album_value_votes(level);
create index if not exists profiles_badge_code_idx on public.profiles(badge_code);
create index if not exists site_content_updated_by_idx on public.site_content(updated_by);
create index if not exists user_badges_badge_code_idx on public.user_badges(badge_code);

notify pgrst, 'reload schema';
