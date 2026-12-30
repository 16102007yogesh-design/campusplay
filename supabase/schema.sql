-- ============================================================================
-- CampusPlay — Complete Supabase SQL Setup + 6 Seeded College Sports Events
-- Run in: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Note: RLS is intentionally DISABLED for hackathon speed (as requested).
-- ============================================================================

-- 1. TABLES -------------------------------------------------------------------

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Outdoor', 'Indoor', 'Athletics')),
  sport_type text not null,
  event_date timestamptz not null,
  venue text not null,
  rules text,
  max_slots integer not null default 40 check (max_slots > 0),
  registered_count integer not null default 0 check (registered_count >= 0),
  team_size integer not null default 1 check (team_size >= 1),
  status text not null default 'Open' check (status in ('Open', 'Closed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  student_name text not null,
  roll_no text not null,
  department text not null check (department in ('CSE', 'ECE', 'MECH', 'IT', 'AIDS')),
  team_name text,
  team_code text,
  is_free_agent boolean not null default false,
  attendance_verified boolean not null default false,
  created_at timestamptz not null default now(),
  constraint registrations_event_roll_unique unique (event_id, roll_no)
);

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

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- Indexes for fast lookups
create index if not exists idx_events_event_date on public.events (event_date);
create index if not exists idx_registrations_event_id on public.registrations (event_id);
create index if not exists idx_registrations_roll_no on public.registrations (upper(roll_no));
create index if not exists idx_registrations_team_code on public.registrations (event_id, team_code);
create index if not exists idx_matches_event_id on public.matches (event_id);
create index if not exists idx_matches_status on public.matches (status);

-- 2. RLS DISABLED FOR HACKATHON SPEED ----------------------------------------

alter table public.events disable row level security;
alter table public.registrations disable row level security;
alter table public.matches disable row level security;
alter table public.announcements disable row level security;

-- 3. AUTOMATIC SLOT COUNTER + SERVER-SIDE SLOT LOCK TRIGGER -------------------
-- Keeps events.registered_count exact (no double counting) and blocks full/closed
-- events atomically at the database level, even under concurrent registrations.

create or replace function public.handle_registration_slots()
returns trigger
language plpgsql
as $$
declare
  v_max integer;
  v_count integer;
  v_status text;
begin
  if tg_op = 'INSERT' then
    select max_slots, registered_count, status
      into v_max, v_count, v_status
      from public.events
     where id = new.event_id
     for update;

    if v_status = 'Closed' then
      raise exception 'EVENT_CLOSED: Registrations are closed for this event.';
    end if;

    if v_count >= v_max then
      raise exception 'EVENT_FULL: All slots for this event are filled.';
    end if;

    update public.events
       set registered_count = registered_count + 1
     where id = new.event_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.events
       set registered_count = greatest(registered_count - 1, 0)
     where id = old.event_id;
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_registration_slots on public.registrations;
create trigger trg_registration_slots
  after insert or delete on public.registrations
  for each row execute function public.handle_registration_slots();

-- 4. SUPABASE REALTIME --------------------------------------------------------
-- Enables live score updates, slot counters, and announcement ticker pushes.

alter table public.events replica identity full;
alter table public.registrations replica identity full;
alter table public.matches replica identity full;
alter table public.announcements replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array['events', 'registrations', 'matches', 'announcements']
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

-- 5. SEED DATA: 6 REALISTIC COLLEGE SPORTS EVENTS -----------------------------
-- Fixed UUIDs + ON CONFLICT DO NOTHING make this script safe to re-run.

insert into public.events (id, title, category, sport_type, event_date, venue, rules, max_slots, registered_count, team_size, status, metadata)
values
  (
    '11111111-1111-1111-1111-111111111101',
    'Inter-Department Football Championship',
    'Outdoor',
    'Football',
    now() + interval '2 days 6 hours',
    'Main Football Ground',
    '11-a-side knockout format. Studs and shin guards mandatory. Reporting 30 mins before kickoff.',
    33,
    0,
    11,
    'Open',
    '{"format": "Knockout", "duration_minutes": 70, "coordinator_contact": "sports.office@college.edu"}'::jsonb
  ),
  (
    '11111111-1111-1111-1111-111111111102',
    'Basketball 5v5 Showdown',
    'Outdoor',
    'Basketball',
    now() + interval '1 day 4 hours',
    'Outdoor Basketball Court A',
    'Four quarters of 10 minutes. Two timeouts per half. Bring sports shoes and dept jersey.',
    25,
    0,
    5,
    'Open',
    '{"format": "League + Knockout", "ball_size": 7}'::jsonb
  ),
  (
    '11111111-1111-1111-1111-111111111103',
    'Kabaddi Premier Cup',
    'Outdoor',
    'Kabaddi',
    now() + interval '4 days',
    'Main Sports Ground - Kabaddi Mat Zone',
    '7 players on court. Standard Pro-Kabaddi raid and bonus point rules apply.',
    28,
    0,
    7,
    'Open',
    '{"format": "Round Robin", "match_minutes": 40}'::jsonb
  ),
  (
    '11111111-1111-1111-1111-111111111104',
    'Badminton Singles Open',
    'Indoor',
    'Badminton',
    now() + interval '18 hours',
    'Indoor Sports Complex - Courts 1 to 4',
    'BWF 21-point scoring system, best of 3 sets. Non-marking shoes compulsory.',
    12,
    0,
    1,
    'Open',
    '{"format": "Knockout", "shuttle": "Yonex Mavis 350"}'::jsonb
  ),
  (
    '11111111-1111-1111-1111-111111111105',
    'Chess Grandmasters Cup',
    'Indoor',
    'Chess',
    now() + interval '3 days 2 hours',
    'Seminar Hall B',
    'Rapid format: 15 minutes + 10 seconds increment per player. FIDE rules apply.',
    24,
    0,
    1,
    'Open',
    '{"format": "Swiss / Round Robin", "time_control": "15+10"}'::jsonb
  ),
  (
    '11111111-1111-1111-1111-111111111106',
    '100m Track Sprint Championship',
    'Athletics',
    'Athletics - 100m Sprint',
    now() + interval '5 days',
    'College Athletic Track',
    'Heats followed by finals. Spikes allowed up to 6mm. False start leads to disqualification.',
    8,
    0,
    1,
    'Open',
    '{"format": "Heats + Final", "distance_m": 100}'::jsonb
  )
on conflict (id) do nothing;

-- Seed registrations (slot trigger auto-increments registered_count).
insert into public.registrations (event_id, student_name, roll_no, department, team_name, team_code, is_free_agent, attendance_verified)
values
  -- Football: Team CSE Titans (5 members, code TEAM-7K2P) + Team ECE Eagles (4 members, code TEAM-4M9X) + 2 Free Agents
  ('11111111-1111-1111-1111-111111111101', 'Aarav Sharma', '23CSE101', 'CSE', 'CSE Titans', 'TEAM-7K2P', false, true),
  ('11111111-1111-1111-1111-111111111101', 'Priya Nair', '23CSE104', 'CSE', 'CSE Titans', 'TEAM-7K2P', false, true),
  ('11111111-1111-1111-1111-111111111101', 'Rohan Gupta', '23CSE118', 'CSE', 'CSE Titans', 'TEAM-7K2P', false, true),
  ('11111111-1111-1111-1111-111111111101', 'Karan Malhotra', '23CSE122', 'CSE', 'CSE Titans', 'TEAM-7K2P', false, false),
  ('11111111-1111-1111-1111-111111111101', 'Neha Reddy', '23CSE139', 'CSE', 'CSE Titans', 'TEAM-7K2P', false, false),
  ('11111111-1111-1111-1111-111111111101', 'Vikram Singh', '23ECE102', 'ECE', 'ECE Eagles', 'TEAM-4M9X', false, true),
  ('11111111-1111-1111-1111-111111111101', 'Ananya Iyer', '23ECE115', 'ECE', 'ECE Eagles', 'TEAM-4M9X', false, true),
  ('11111111-1111-1111-1111-111111111101', 'Siddharth Rao', '23ECE121', 'ECE', 'ECE Eagles', 'TEAM-4M9X', false, false),
  ('11111111-1111-1111-1111-111111111101', 'Divya Menon', '23ECE130', 'ECE', 'ECE Eagles', 'TEAM-4M9X', false, false),
  ('11111111-1111-1111-1111-111111111101', 'Arjun Deshmukh', '23MECH105', 'MECH', null, null, true, false),
  ('11111111-1111-1111-1111-111111111101', 'Kavya Joshi', '23IT108', 'IT', null, null, true, false),

  -- Basketball: CSE Hoopers (4) + ECE Ballers (3) -> 7 / 25
  ('11111111-1111-1111-1111-111111111102', 'Aditya Kulkarni', '23CSE112', 'CSE', 'CSE Hoopers', 'TEAM-9Q2R', false, true),
  ('11111111-1111-1111-1111-111111111102', 'Manav Patel', '23CSE126', 'CSE', 'CSE Hoopers', 'TEAM-9Q2R', false, true),
  ('11111111-1111-1111-1111-111111111102', 'Zoya Khan', '23CSE131', 'CSE', 'CSE Hoopers', 'TEAM-9Q2R', false, false),
  ('11111111-1111-1111-1111-111111111102', 'Harsh Vardhan', '23CSE145', 'CSE', 'CSE Hoopers', 'TEAM-9Q2R', false, false),
  ('11111111-1111-1111-1111-111111111102', 'Meera Krishnan', '23ECE109', 'ECE', 'ECE Ballers', 'TEAM-5T8N', false, true),
  ('11111111-1111-1111-1111-111111111102', 'Nikhil Bansal', '23ECE118', 'ECE', 'ECE Ballers', 'TEAM-5T8N', false, false),
  ('11111111-1111-1111-1111-111111111102', 'Tanvi Shah', '23ECE127', 'ECE', 'ECE Ballers', 'TEAM-5T8N', false, false),

  -- Kabaddi: 7 MECH students
  ('11111111-1111-1111-1111-111111111103', 'Rahul Yadav', '23MECH101', 'MECH', 'MECH Bulls', 'TEAM-6P3L', false, false),
  ('11111111-1111-1111-1111-111111111103', 'Sandeep Kumar', '23MECH103', 'MECH', 'MECH Bulls', 'TEAM-6P3L', false, false),
  ('11111111-1111-1111-1111-111111111103', 'Pooja Bhosale', '23MECH109', 'MECH', 'MECH Bulls', 'TEAM-6P3L', false, false),
  ('11111111-1111-1111-1111-111111111103', 'Amit Chavan', '23MECH112', 'MECH', 'MECH Bulls', 'TEAM-6P3L', false, false),
  ('11111111-1111-1111-1111-111111111103', 'Snehal Kadam', '23MECH116', 'MECH', 'MECH Bulls', 'TEAM-6P3L', false, false),
  ('11111111-1111-1111-1111-111111111103', 'Pranav Pawar', '23MECH120', 'MECH', 'MECH Bulls', 'TEAM-6P3L', false, false),
  ('11111111-1111-1111-1111-111111111103', 'Akash More', '23MECH124', 'MECH', 'MECH Bulls', 'TEAM-6P3L', false, false),

  -- Badminton Singles: 9 registrations -> 9/12 slots (75% full => Filling Fast)
  ('11111111-1111-1111-1111-111111111104', 'Asha Verma', '23IT101', 'IT', null, null, false, true),
  ('11111111-1111-1111-1111-111111111104', 'Rohan Mehta', '23CSE108', 'CSE', null, null, false, true),
  ('11111111-1111-1111-1111-111111111104', 'Ishita Bose', '23AIDS103', 'AIDS', null, null, false, true),
  ('11111111-1111-1111-1111-111111111104', 'Varun Nambiar', '23ECE111', 'ECE', null, null, false, false),
  ('11111111-1111-1111-1111-111111111104', 'Sanjana Patil', '23IT114', 'IT', null, null, false, false),
  ('11111111-1111-1111-1111-111111111104', 'Kunal Desai', '23MECH119', 'MECH', null, null, false, false),
  ('11111111-1111-1111-1111-111111111104', 'Ritika Kapoor', '23CSE134', 'CSE', null, null, false, false),
  ('11111111-1111-1111-1111-111111111104', 'Devansh Joshi', '23AIDS118', 'AIDS', null, null, false, false),
  ('11111111-1111-1111-1111-111111111104', 'Shreya Ghosh', '23ECE133', 'ECE', null, null, false, false),

  -- Chess: 4 registrations
  ('11111111-1111-1111-1111-111111111105', 'Aditi Kulkarni', '23AIDS102', 'AIDS', null, null, false, true),
  ('11111111-1111-1111-1111-111111111105', 'Yash Thakur', '23IT106', 'IT', null, null, false, false),
  ('11111111-1111-1111-1111-111111111105', 'Nandini Rao', '23CSE117', 'CSE', null, null, false, false),
  ('11111111-1111-1111-1111-111111111105', 'Soham Dutta', '23ECE123', 'ECE', null, null, false, false),

  -- 100m Sprint: 8 registrations -> 8/8 FULL
  ('11111111-1111-1111-1111-111111111106', 'Ajay Rajput', '23MECH107', 'MECH', null, null, false, true),
  ('11111111-1111-1111-1111-111111111106', 'Simran Kaur', '23AIDS105', 'AIDS', null, null, false, true),
  ('11111111-1111-1111-1111-111111111106', 'Naveen Kumar', '23CSE121', 'CSE', null, null, false, true),
  ('11111111-1111-1111-1111-111111111106', 'Pallavi Singh', '23ECE120', 'ECE', null, null, false, false),
  ('11111111-1111-1111-1111-111111111106', 'Manoj Tiwari', '23IT111', 'IT', null, null, false, false),
  ('11111111-1111-1111-1111-111111111106', 'Deepika Pillai', '23AIDS117', 'AIDS', null, null, false, false),
  ('11111111-1111-1111-1111-111111111106', 'Saurabh Jain', '23CSE140', 'CSE', null, null, false, false),
  ('11111111-1111-1111-1111-111111111106', 'Farhan Ali', '23MECH133', 'MECH', null, null, false, false)
on conflict (event_id, roll_no) do nothing;

-- Mark Kabaddi as coordinator-closed AFTER seeding so the insert guard allows demo rows.
update public.events
   set status = 'Closed'
 where id = '11111111-1111-1111-1111-111111111103';

-- Seed matches: Completed (for Archive & Leaderboard), Live (for Match Center), Scheduled (Upcoming)
insert into public.matches (id, event_id, team_a, team_b, score_a, score_b, winner, status, match_time)
values
  (
    '22222222-2222-2222-2222-222222222201',
    '11111111-1111-1111-1111-111111111101',
    'CSE Titans',
    'IT Falcons',
    3,
    1,
    'CSE Titans',
    'Completed',
    now() - interval '1 day'
  ),
  (
    '22222222-2222-2222-2222-222222222202',
    '11111111-1111-1111-1111-111111111102',
    'CSE Hoopers',
    'ECE Ballers',
    24,
    21,
    null,
    'Live',
    now() - interval '20 minutes'
  ),
  (
    '22222222-2222-2222-2222-222222222203',
    '11111111-1111-1111-1111-111111111101',
    'CSE Titans',
    'ECE Eagles',
    0,
    0,
    null,
    'Scheduled',
    now() + interval '2 days 6 hours'
  )
on conflict (id) do nothing;

-- Seed announcements for live ticker & notification bell
insert into public.announcements (title, message)
select * from (
  values
    ('Welcome to CampusPlay 2026', 'Registrations are open for inter-departmental sports! Check your slots and grab your digital entry pass.'),
    ('Basketball Live Now', 'CSE Hoopers vs ECE Ballers is underway at Outdoor Basketball Court A! Come cheer for your department.'),
    ('Badminton Reporting Time', 'All Badminton Singles players must report to Indoor Sports Complex 30 minutes before their first match.')
) as seed(title, message)
where not exists (select 1 from public.announcements);

-- Ensure existing slot counts match seeded registration rows on fresh installs.
update public.events e
   set registered_count = sub.cnt
  from (
    select event_id, count(*)::integer as cnt
      from public.registrations
     group by event_id
  ) sub
 where e.id = sub.event_id;
