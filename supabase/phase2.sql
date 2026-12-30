-- ============================================================================
-- CampusPlay — Phase 2 Migration (Role-Based Login + Gear Tracking + Matches)
-- Run AFTER supabase/schema.sql on a fresh database (or run standalone on an
-- existing CampusPlay database — fully idempotent and safe to re-run).
-- RLS is DISABLED for hackathon speed as requested.
-- ============================================================================

-- 1. USERS TABLE (Students & Coordinators — no email verification links) -------
-- Hackathon note: passwords are stored in plaintext for instant demos.
-- For production, switch to Supabase Auth / hashed passwords (bcrypt) + RLS.

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  role text not null default 'student' check (role in ('student', 'coordinator')),
  roll_no text not null,
  full_name text not null,
  department text check (department is null or department in ('CSE', 'ECE', 'MECH', 'IT', 'AIDS')),
  password text not null,
  created_at timestamptz not null default now()
);

-- Uniqueness scoped by role so coordinator IDs never block student roll numbers.
create unique index if not exists users_role_roll_unique on public.users (role, roll_no);
create index if not exists idx_users_roll_no on public.users (upper(roll_no));

alter table public.users disable row level security;
alter table public.users replica identity full;

-- 2. NEW REGISTRATION COLUMN: GEAR RETURNED ------------------------------------

alter table public.registrations
  add column if not exists gear_returned boolean not null default false;

-- 3. MATCHES TABLE (ensures table, columns, RLS & Realtime for Live Scores) ----

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  team_a text not null,
  team_b text not null,
  score_a integer not null default 0 check (score_a >= 0),
  score_b integer not null default 0 check (score_b >= 0),
  winner text,
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Live', 'Completed')),
  match_time timestamptz not null default now()
);

alter table public.matches add column if not exists score_a integer not null default 0;
alter table public.matches add column if not exists score_b integer not null default 0;
alter table public.matches add column if not exists winner text;
alter table public.matches add column if not exists status text not null default 'Scheduled';
alter table public.matches add column if not exists match_time timestamptz not null default now();

alter table public.matches disable row level security;
alter table public.matches replica identity full;

-- 4. SUPABASE REALTIME PUBLICATION (idempotent for all 5 tables) ---------------

do $$
declare
  t text;
begin
  foreach t in array array['events', 'registrations', 'matches', 'announcements', 'users']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 5. DEMO SEED ACCOUNTS (safe to re-run; never overwrites existing users) ------

insert into public.users (role, roll_no, full_name, department, password)
select 'coordinator', 'ADMIN001', 'Head Sports Coordinator', null, 'ADMIN2026'
where not exists (
  select 1 from public.users where role = 'coordinator' and roll_no = 'ADMIN001'
);

insert into public.users (role, roll_no, full_name, department, password)
select 'student', '23CSE101', 'Aarav Sharma', 'CSE', '123456'
where not exists (
  select 1 from public.users where role = 'student' and roll_no = '23CSE101'
);

insert into public.users (role, roll_no, full_name, department, password)
select 'student', '25CSE042', 'Demo Student', 'CSE', '123456'
where not exists (
  select 1 from public.users where role = 'student' and roll_no = '25CSE042'
);
