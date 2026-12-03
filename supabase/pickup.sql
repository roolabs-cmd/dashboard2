-- Pickup requests: run this once in Supabase > SQL Editor (after chat.sql). Safe to run again.

-- Per-person switch, off by default.
alter table public.chats add column if not exists pickup boolean not null default false;

create table if not exists public.pickup_requests (
  id            bigint generated always as identity primary key,
  chat_id       uuid not null references public.chats (id) on delete restrict,
  location      text not null check (char_length(location) between 1 and 200),
  items         text not null check (char_length(items) between 1 and 1000),
  pickup_at     timestamptz not null,
  order_number  text check (char_length(order_number) <= 80),   -- optional
  tracking_url  text check (char_length(tracking_url) <= 500),  -- optional
  status        text not null default 'pending'
                check (status in ('pending', 'accepted', 'declined', 'picked_up', 'delivered', 'cancelled')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists pickup_requests_chat_id_idx on public.pickup_requests (chat_id, id desc);

-- Locked like the other tables: only the Worker (secret key) can read or write it.
alter table public.pickup_requests enable row level security;

-- Decline reason, order cost and paid/unpaid.
alter table public.pickup_requests add column if not exists reply text check (char_length(reply) <= 200);
alter table public.pickup_requests add column if not exists cost  numeric(9,2) check (cost >= 0);
alter table public.pickup_requests add column if not exists paid  boolean not null default false;

-- The admin's available / unavailable switch (a single row).
create table if not exists public.pickup_settings (
  id        integer primary key check (id = 1),
  available boolean not null default true
);
alter table public.pickup_settings enable row level security;
