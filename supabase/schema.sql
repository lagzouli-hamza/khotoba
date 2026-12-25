-- Khotoba Invite Studio — Supabase schema (already applied to project einzgptjngiuioszpqxq)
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
  seen boolean not null default false,
  sent_at timestamptz,
  seen_at timestamptz,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);
create index guests_event_id_idx on public.guests(event_id);
create index guests_owner_idx on public.guests(owner);

alter table public.events enable row level security;
alter table public.guests enable row level security;

create policy "events_owner_all" on public.events for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "guests_owner_all" on public.guests for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()) and exists (select 1 from public.events e where e.id = event_id and e.owner = (select auth.uid())));

-- Public invite page: read one invitation by its secret guest id (marks it as seen)
create or replace function public.get_invitation(p_guest uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare r json;
begin
  update public.guests set seen = true, seen_at = coalesce(seen_at, now()) where id = p_guest;
  select json_build_object('guest', json_build_object('id', g.id, 'name', g.name, 'phone', g.phone, 'status', g.status), 'event', e.data)
    into r from public.guests g join public.events e on e.id = g.event_id where g.id = p_guest;
  return r;
end $$;

create or replace function public.submit_rsvp(p_guest uuid, p_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('Confirmé','Décliné') then raise exception 'invalid status'; end if;
  update public.guests set status = p_status, seen = true, seen_at = coalesce(seen_at, now()), responded_at = now() where id = p_guest;
  return found;
end $$;

revoke all on function public.get_invitation(uuid) from public;
revoke all on function public.submit_rsvp(uuid, text) from public;
grant execute on function public.get_invitation(uuid) to anon, authenticated;
grant execute on function public.submit_rsvp(uuid, text) to anon, authenticated;

alter publication supabase_realtime add table public.guests;

-- WhatsApp webhook (Green-API): read receipts + RSVP replies
alter table public.guests add column if not exists wa_message_id text;
create index if not exists guests_wa_message_id_idx on public.guests(wa_message_id);
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.settings (key text primary key, value text not null);
-- insert into private.settings(key, value) values ('webhook_secret', '<SECRET>');
-- public.wa_webhook(p_secret, p_kind, p_message_id, p_phone, p_status, p_text): see migration "whatsapp_webhook" in Supabase.

-- ============================================================
-- Deux invitations par événement + envois figés (déc. 2026)
-- ============================================================
-- invitations(id, owner, event_id, kind 'henna'|'khotoba', data jsonb, updated_at) unique(event_id, kind)
-- sends(id, owner, guest_id, invitation_id, kind, snapshot jsonb, send_requested, sent, sent_at,
--       wa_message_id, wa_error, seen, seen_at, status, responded_at)
-- Chaque envoi garde une copie figée (snapshot) de l'invitation: le lien invite.html?s=<send id>
-- montre toujours exactement ce qui a été envoyé, même si l'invitation change ensuite.
-- RPC publiques: get_send(p_send), submit_send_rsvp(p_send, p_status).
-- get_invitation / submit_rsvp (anciens liens ?id=<invité>) utilisent le dernier envoi de l'invité.
-- (Migration appliquée: "invitations_and_sends")
