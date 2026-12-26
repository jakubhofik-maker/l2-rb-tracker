-- Spusť tento skript v Supabase -> SQL Editor -> New Query -> Run

create table if not exists public.raid_bosses (
  id text primary key,
  room_id text not null default 'default',
  name text not null,
  category text not null default '',
  type text not null default 'exact',
  start_at bigint,
  end_at bigint,
  note text not null default '',
  notify boolean not null default true,
  updated_at bigint not null
);

create index if not exists raid_bosses_room_idx on public.raid_bosses (room_id);

-- Povolí čtení a úpravy všem s přístupem na web (pomocí veřejného anon/publishable klíče)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.raid_bosses to anon, authenticated;

alter table public.raid_bosses enable row level security;

drop policy if exists "Public read raid_bosses" on public.raid_bosses;
create policy "Public read raid_bosses"
  on public.raid_bosses for select
  using (true);

drop policy if exists "Public insert raid_bosses" on public.raid_bosses;
create policy "Public insert raid_bosses"
  on public.raid_bosses for insert
  with check (true);

drop policy if exists "Public update raid_bosses" on public.raid_bosses;
create policy "Public update raid_bosses"
  on public.raid_bosses for update
  using (true)
  with check (true);

drop policy if exists "Public delete raid_bosses" on public.raid_bosses;
create policy "Public delete raid_bosses"
  on public.raid_bosses for delete
  using (true);
