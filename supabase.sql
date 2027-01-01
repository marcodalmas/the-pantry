-- The Pantry — tabelle e funzioni su Supabase.
-- Da eseguire una volta nel progetto The Ledger: SQL Editor → New query → incolla tutto → Run.
-- Non tocca le tabelle delle altre app: qui tutti i nomi iniziano con «spesa_». Si può rieseguire senza perdere dati.

-- 1. Tabelle ------------------------------------------------------------------------------------
create table if not exists public.spesa_lists (
  id      uuid primary key default gen_random_uuid(),
  name    text not null default 'La spesa di casa',
  code    text not null unique default replace(gen_random_uuid()::text, '-', ''),
  owner   uuid not null references auth.users(id) on delete cascade,
  created timestamptz not null default now()
);
create table if not exists public.spesa_members (
  list_id uuid not null references public.spesa_lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name    text not null default '',
  joined  timestamptz not null default now(),
  primary key (list_id, user_id)
);
create table if not exists public.spesa_records (
  list_id   uuid not null references public.spesa_lists(id) on delete cascade,
  id        text not null check (length(id) <= 80),
  kind      text not null check (kind in ('item', 'code', 'meta')),
  data      jsonb not null default '{}'::jsonb check (pg_column_size(data) < 16000),
  updated   bigint not null,
  deleted   boolean not null default false,
  server_ts timestamptz not null default clock_timestamp(),
  primary key (list_id, id)
);
create index if not exists spesa_records_ts on public.spesa_records (list_id, server_ts);

-- 2. Chi può vedere cosa ------------------------------------------------------------------------
-- Le righe di una lista le legge e le modifica solo chi ne fa parte.
create or replace function public.spesa_is_member(p_list uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.spesa_members m where m.list_id = p_list and m.user_id = auth.uid());
$$;

alter table public.spesa_lists   enable row level security;
alter table public.spesa_members enable row level security;
alter table public.spesa_records enable row level security;
-- Liste e membri: nessun accesso diretto, solo attraverso le funzioni qui sotto.
revoke all on public.spesa_lists, public.spesa_members from anon, authenticated;
revoke all on public.spesa_records from anon, authenticated;
grant select, insert, update on public.spesa_records to authenticated;

drop policy if exists "sr_select" on public.spesa_records;
drop policy if exists "sr_insert" on public.spesa_records;
drop policy if exists "sr_update" on public.spesa_records;
create policy "sr_select" on public.spesa_records for select to authenticated using (public.spesa_is_member(list_id));
create policy "sr_insert" on public.spesa_records for insert to authenticated with check (public.spesa_is_member(list_id));
create policy "sr_update" on public.spesa_records for update to authenticated using (public.spesa_is_member(list_id)) with check (public.spesa_is_member(list_id));

-- Se due telefoni cambiano lo stesso prodotto vince la modifica più recente, anche se arriva per prima.
create or replace function public.spesa_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated < old.updated then return null; end if;
  new.server_ts := clock_timestamp();
  return new;
end $$;
drop trigger if exists spesa_touch on public.spesa_records;
create trigger spesa_touch before insert or update on public.spesa_records
for each row execute function public.spesa_touch();

-- 3. Funzioni usate dall'app --------------------------------------------------------------------
-- La lista di cui faccio parte, con i membri.
create or replace function public.spesa_mine() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', l.id, 'name', l.name, 'code', l.code, 'owner', l.owner, 'me', auth.uid(),
    'members', (select json_agg(json_build_object('id', m.user_id, 'name', m.name) order by m.joined)
                  from public.spesa_members m where m.list_id = l.id))
    from public.spesa_lists l join public.spesa_members me on me.list_id = l.id and me.user_id = auth.uid()
   order by me.joined desc limit 1;
$$;

create or replace function public.spesa_create(p_me text) returns json
language plpgsql security definer set search_path = '' as $$
declare l uuid;
begin
  if auth.uid() is null then raise exception 'Accesso richiesto'; end if;
  if exists (select 1 from public.spesa_members where user_id = auth.uid()) then return public.spesa_mine(); end if;
  insert into public.spesa_lists (owner) values (auth.uid()) returning id into l;
  insert into public.spesa_members (list_id, user_id, name) values (l, auth.uid(), left(btrim(p_me), 40));
  return public.spesa_mine();
end $$;

create or replace function public.spesa_join(p_code text, p_me text) returns json
language plpgsql security definer set search_path = '' as $$
declare l uuid;
begin
  if auth.uid() is null then raise exception 'Accesso richiesto'; end if;
  select id into l from public.spesa_lists where code = lower(btrim(p_code));
  if l is null then raise exception 'Invito non valido o scaduto: fattene mandare uno nuovo.'; end if;
  insert into public.spesa_members (list_id, user_id, name) values (l, auth.uid(), left(btrim(p_me), 40))
  on conflict (list_id, user_id) do update set name = excluded.name, joined = now();
  return public.spesa_mine();
end $$;

-- Cambia il codice: gli inviti già mandati smettono di funzionare.
create or replace function public.spesa_new_code(p_list uuid) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not public.spesa_is_member(p_list) then raise exception 'Non fai parte di questa lista'; end if;
  update public.spesa_lists set code = replace(gen_random_uuid()::text, '-', '') where id = p_list;
  return public.spesa_mine();
end $$;

-- Esce chi lo chiede; il proprietario può anche togliere un altro. Se non resta nessuno la lista si cancella.
create or replace function public.spesa_remove(p_list uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  if not public.spesa_is_member(p_list) then raise exception 'Non fai parte di questa lista'; end if;
  select owner into o from public.spesa_lists where id = p_list;
  if p_user <> auth.uid() and o <> auth.uid() then raise exception 'Solo chi ha creato la lista può togliere altre persone'; end if;
  delete from public.spesa_members where list_id = p_list and user_id = p_user;
  if not exists (select 1 from public.spesa_members where list_id = p_list) then
    delete from public.spesa_lists where id = p_list;
  elsif p_user = o then
    update public.spesa_lists set owner = (select user_id from public.spesa_members where list_id = p_list order by joined limit 1) where id = p_list;
  end if;
  if p_user <> auth.uid() then
    update public.spesa_lists set code = replace(gen_random_uuid()::text, '-', '') where id = p_list;
  end if;
end $$;

revoke all on function public.spesa_is_member(uuid), public.spesa_mine(), public.spesa_create(text),
  public.spesa_join(text, text), public.spesa_new_code(uuid), public.spesa_remove(uuid, uuid) from public, anon;
grant execute on function public.spesa_is_member(uuid), public.spesa_mine(), public.spesa_create(text),
  public.spesa_join(text, text), public.spesa_new_code(uuid), public.spesa_remove(uuid, uuid) to authenticated;

-- 4. Controllo ----------------------------------------------------------------------------------
-- Il risultato deve dire «protetta» su ogni riga: nessuna tabella del progetto è leggibile senza regole.
select tablename as tabella, case when rowsecurity then 'protetta' else 'ATTENZIONE: aperta' end as stato
  from pg_tables where schemaname = 'public' order by 1;
