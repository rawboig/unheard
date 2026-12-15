-- UNHEARD shared site copy editor.
-- All visitors can read the strings; only a profile with the CEO role can change them.
create table if not exists public.site_content (
  copy_key text primary key,
  ru_text text not null,
  en_text text not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint site_content_key_length check (char_length(copy_key) between 1 and 500),
  constraint site_content_ru_length check (char_length(ru_text) <= 4000),
  constraint site_content_en_length check (char_length(en_text) <= 4000)
);

alter table public.site_content enable row level security;

drop policy if exists "Shared site copy is public" on public.site_content;
create policy "Shared site copy is public"
  on public.site_content for select to anon, authenticated using (true);

drop policy if exists "CEO manages shared site copy" on public.site_content;
drop policy if exists "CEO inserts shared site copy" on public.site_content;
create policy "CEO inserts shared site copy"
  on public.site_content for insert to authenticated
  with check (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ));

drop policy if exists "CEO updates shared site copy" on public.site_content;
create policy "CEO updates shared site copy"
  on public.site_content for update to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ))
  with check (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ));

drop policy if exists "CEO deletes shared site copy" on public.site_content;
create policy "CEO deletes shared site copy"
  on public.site_content for delete to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.roles @> array['ceo']::text[]
  ));

revoke insert, update, delete, truncate, references, trigger on public.site_content from anon;
revoke delete, truncate, references, trigger on public.site_content from authenticated;
grant select on public.site_content to anon, authenticated;
grant insert, update on public.site_content to authenticated;

notify pgrst, 'reload schema';
