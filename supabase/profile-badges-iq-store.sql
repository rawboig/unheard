-- UNHEARD profile badge cosmetics purchased with IQ.
create table if not exists public.badge_catalog (
  code text primary key,
  label text not null,
  icon text not null,
  color text not null,
  description text not null default '',
  cost_iq integer not null check (cost_iq > 0),
  active boolean not null default true
);

insert into public.badge_catalog (code,label,icon,color,description,cost_iq) values
  ('signal','Сигнал','✦','#c9a9f4','Первый знак присутствия в UNHEARD.',100),
  ('orbit','Орбита','◈','#8ebeff','Знак постоянного движения.',250),
  ('prism','Призма','✧','#d9a5ff','Для тех, кто видит музыку под разными углами.',500),
  ('comet','Комета','☄','#ff9b83','Яркий след в сообществе.',1000),
  ('halo','Ореол','◉','#83dfc8','Редкое оформление профиля.',2000),
  ('crown','Корона','♛','#f0c875','Премиальный символ профиля.',3500),
  ('void','Пустота','⬡','#b9b5ff','Минималистичный знак для коллекционеров.',5000)
on conflict (code) do update set
  label=excluded.label, icon=excluded.icon, color=excluded.color,
  description=excluded.description, cost_iq=excluded.cost_iq, active=true;

alter table public.profiles
  add column if not exists badge_code text references public.badge_catalog(code) on delete set null;

create table if not exists public.user_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_code text not null references public.badge_catalog(code) on delete cascade,
  purchased_at timestamptz not null default now(),
  primary key (user_id,badge_code)
);

alter table public.badge_catalog enable row level security;
alter table public.user_badges enable row level security;

drop policy if exists "Badge catalog is public" on public.badge_catalog;
create policy "Badge catalog is public" on public.badge_catalog
  for select to anon, authenticated using (active = true);

drop policy if exists "Owned profile badges are public" on public.user_badges;
create policy "Owned profile badges are public" on public.user_badges
  for select to anon, authenticated using (true);

revoke all on public.badge_catalog from anon, authenticated;
grant select on public.badge_catalog to anon, authenticated;
revoke all on public.user_badges from anon, authenticated;
grant select on public.user_badges to anon, authenticated;

create or replace function public.purchase_profile_badge(p_badge_code text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  price integer;
  balance integer;
begin
  if actor is null then raise exception 'Необходимо войти в аккаунт.'; end if;

  select c.cost_iq into price
  from public.badge_catalog c
  where c.code = p_badge_code and c.active = true;
  if price is null then raise exception 'Значок недоступен.'; end if;

  perform 1 from public.profiles p where p.id = actor for update;
  select p.iq into balance from public.profiles p where p.id = actor;
  if not found then raise exception 'Профиль не найден.'; end if;

  if exists (select 1 from public.user_badges b where b.user_id = actor and b.badge_code = p_badge_code) then
    raise exception 'Этот значок уже есть в коллекции.';
  end if;
  if coalesce(balance,0) < price then raise exception 'Недостаточно IQ.'; end if;

  update public.profiles
  set iq = iq - price, badge_code = p_badge_code, updated_at = now()
  where id = actor;

  insert into public.user_badges(user_id,badge_code) values(actor,p_badge_code);
  insert into public.iq_ledger(user_id,points,reason)
  values(actor,-price,'badge_purchase:' || p_badge_code);

  return balance - price;
end;
$$;

create or replace function public.equip_profile_badge(p_badge_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Необходимо войти в аккаунт.'; end if;
  if p_badge_code is not null and not exists (
    select 1 from public.user_badges b
    where b.user_id = actor and b.badge_code = p_badge_code
  ) then raise exception 'Сначала получи этот значок.'; end if;

  update public.profiles
  set badge_code = p_badge_code, updated_at = now()
  where id = actor;

  return p_badge_code;
end;
$$;

revoke all on function public.purchase_profile_badge(text) from public, anon, authenticated;
grant execute on function public.purchase_profile_badge(text) to authenticated;
revoke all on function public.equip_profile_badge(text) from public, anon, authenticated;
grant execute on function public.equip_profile_badge(text) to authenticated;

notify pgrst, 'reload schema';
