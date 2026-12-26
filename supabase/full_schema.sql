-- Khotoba Invite Studio — schéma COMPLET (copie exacte de la base en prod, 26/12/2026)
-- À coller tel quel dans Supabase > SQL Editor d'un projet NEUF, puis Run.

create extension if not exists pgcrypto;
create schema if not exists private;

-- ========== Tables ==========
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  phone text not null default '',
  email text not null default '',
  status text not null default 'En attente' check (status in ('En attente','Confirmé','Décliné')),
  sent boolean not null default false,
  sent_at timestamptz,
  seen boolean not null default false,
  seen_at timestamptz,
  responded_at timestamptz,
  send_requested boolean not null default false,
  wa_message_id text,
  wa_error text,
  created_at timestamptz not null default now()
);
create index guests_event_id_idx on public.guests(event_id);
create index guests_owner_idx on public.guests(owner);
create index guests_wa_message_id_idx on public.guests(wa_message_id);

-- Une config par type d'invitation (henna = porte, khotoba = enveloppe)
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('henna','khotoba')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (event_id, kind)
);

-- Chaque envoi garde une copie figée (snapshot) de l'invitation
create table public.sends (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  guest_id uuid not null references public.guests(id) on delete cascade,
  invitation_id uuid references public.invitations(id) on delete set null,
  kind text not null check (kind in ('henna','khotoba')),
  snapshot jsonb not null,
  status text not null default 'En attente',
  party_size int check (party_size between 1 and 20), -- nombre de personnes, null = non précisé
  send_requested boolean not null default false,
  sent boolean not null default false,
  sent_at timestamptz,
  seen boolean not null default false,
  seen_at timestamptz,
  responded_at timestamptz,
  wa_message_id text,
  wa_error text,
  created_at timestamptz not null default now()
);
create index sends_guest_idx on public.sends(guest_id, kind, created_at desc);
create index sends_msg_idx on public.sends(wa_message_id);
create index sends_queue_idx on public.sends(owner) where send_requested;

-- État du bot WhatsApp (heartbeat, QR, commande "logout")
create table public.wa_bot (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  state text not null default 'offline',
  qr text,
  phone text,
  command text,
  last_seen timestamptz not null default now()
);

create table if not exists private.settings (key text primary key, value text not null);

-- ========== RLS (chaque compte ne voit que ses données) ==========
alter table public.events enable row level security;
alter table public.guests enable row level security;
alter table public.invitations enable row level security;
alter table public.sends enable row level security;
alter table public.wa_bot enable row level security;

create policy events_owner_all on public.events for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy guests_owner_all on public.guests for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()) and exists (select 1 from public.events e where e.id = guests.event_id and e.owner = (select auth.uid())));
create policy "own invitations" on public.invitations for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own sends" on public.sends for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy wa_bot_owner_all on public.wa_bot for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- ========== Fonctions publiques (page invité, sans login) ==========
create or replace function public.get_send(p_send uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare r json;
begin
  update public.sends set seen = true, seen_at = coalesce(seen_at, now()) where id = p_send;
  select json_build_object('kind', s.kind, 'event', s.snapshot, 'status', s.status, 'party', s.party_size,
    'guest', json_build_object('name', g.name, 'phone', g.phone, 'status', s.status))
  into r from public.sends s join public.guests g on g.id = s.guest_id where s.id = p_send;
  return r;
end $$;

create or replace function public.submit_send_rsvp(p_send uuid, p_status text, p_party int default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('Confirmé','Décliné') then raise exception 'invalid status'; end if;
  if p_party is not null and (p_party < 1 or p_party > 20) then raise exception 'invalid party size'; end if;
  update public.sends set status = p_status,
    party_size = case when p_status = 'Confirmé' then coalesce(p_party, party_size) end,
    seen = true, seen_at = coalesce(seen_at, now()), responded_at = now() where id = p_send;
  return found;
end $$;

create or replace function public.get_invitation(p_guest uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare r json; sid uuid;
begin
  update public.guests set seen = true, seen_at = coalesce(seen_at, now()) where id = p_guest;
  select id into sid from public.sends where guest_id = p_guest order by sent_at desc nulls last, created_at desc limit 1;
  if sid is not null then
    update public.sends set seen = true, seen_at = coalesce(seen_at, now()) where id = sid;
    select json_build_object('guest', json_build_object('id', g.id, 'name', g.name, 'phone', g.phone, 'status', s.status), 'event', s.snapshot, 'kind', s.kind, 'send', s.id)
      into r from public.sends s join public.guests g on g.id = s.guest_id where s.id = sid;
  else
    select json_build_object('guest', json_build_object('id', g.id, 'name', g.name, 'phone', g.phone, 'status', g.status), 'event', e.data)
      into r from public.guests g join public.events e on e.id = g.event_id where g.id = p_guest;
  end if;
  return r;
end $$;

create or replace function public.submit_rsvp(p_guest uuid, p_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if p_status not in ('Confirmé','Décliné') then raise exception 'invalid status'; end if;
  update public.guests set status = p_status, seen = true, seen_at = coalesce(seen_at, now()), responded_at = now() where id = p_guest;
  select id into sid from public.sends where guest_id = p_guest order by sent_at desc nulls last, created_at desc limit 1;
  if sid is not null then
    update public.sends set status = p_status, seen = true, seen_at = coalesce(seen_at, now()), responded_at = now() where id = sid;
  end if;
  return true;
end $$;

grant execute on function public.get_send(uuid), public.submit_send_rsvp(uuid, text, int),
  public.get_invitation(uuid), public.submit_rsvp(uuid, text) to anon, authenticated;

-- ========== Realtime (le dashboard se met à jour tout seul) ==========
alter publication supabase_realtime add table public.guests, public.invitations, public.sends, public.wa_bot;
