create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.events add column if not exists duration_minutes integer not null default 60;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_duration_minutes_check'
  ) then
    alter table public.events
      add constraint events_duration_minutes_check check (duration_minutes between 1 and 1440);
  end if;
end $$;

update public.events
set duration_minutes = case
  when coalesce(metadata->>'duration_minutes', '') ~ '^[0-9]+$'
    then least(1440, greatest(1, (metadata->>'duration_minutes')::integer))
  when coalesce(metadata->>'match_minutes', '') ~ '^[0-9]+$'
    then least(1440, greatest(1, (metadata->>'match_minutes')::integer))
  else duration_minutes
end
where coalesce(metadata->>'duration_minutes', '') ~ '^[0-9]+$'
   or coalesce(metadata->>'match_minutes', '') ~ '^[0-9]+$';

alter table public.registrations add column if not exists user_id uuid references public.users(id) on delete cascade;
alter table public.registrations add column if not exists gear_item text;
alter table public.registrations add column if not exists gear_issued_at timestamptz;
alter table public.registrations add column if not exists gear_returned_at timestamptz;

update public.registrations r
set user_id = u.id
from public.users u
where u.role = 'student'
  and upper(u.roll_no) = upper(r.roll_no)
  and r.user_id is null;

create index if not exists idx_registrations_user_id on public.registrations(user_id);
create unique index if not exists registrations_event_upper_roll_unique
  on public.registrations(event_id, upper(roll_no));

update public.users set roll_no = upper(roll_no) where roll_no <> upper(roll_no);
create unique index if not exists users_role_upper_roll_unique
  on public.users(role, upper(roll_no));

update public.users
set password = extensions.crypt(password, extensions.gen_salt('bf', 10))
where password not like '$2%';

create table if not exists public.app_sessions (
  token uuid primary key default gen_random_uuid(),
  role text not null check (role in ('student', 'coordinator')),
  user_id uuid references public.users(id) on delete cascade,
  roll_no text not null,
  full_name text not null,
  department text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '12 hours')
);

create index if not exists idx_app_sessions_expires on public.app_sessions(expires_at);
create index if not exists idx_app_sessions_user on public.app_sessions(user_id);

create table if not exists public.login_security (
  lookup_key text primary key,
  failures integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.app_sessions enable row level security;
alter table public.login_security enable row level security;
alter table public.users enable row level security;

create or replace function public.handle_registration_slots()
returns trigger
language plpgsql
security definer
set search_path = public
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

revoke all on function public.handle_registration_slots() from public, anon, authenticated;

create or replace function public._build_auth_response(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.app_sessions;
begin
  select s.* into v_row from public.app_sessions s where s.token = p_token;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'INVALID_SESSION', 'message', 'Session not found.');
  end if;
  return jsonb_build_object(
    'ok', true,
    'token', v_row.token,
    'expires_at', v_row.expires_at,
    'user', jsonb_build_object(
      'id', v_row.user_id,
      'role', v_row.role,
      'roll_no', v_row.roll_no,
      'identifier', v_row.roll_no,
      'full_name', v_row.full_name,
      'name', v_row.full_name,
      'department', v_row.department
    )
  );
end;
$$;

create or replace function public._create_session(
  p_role text,
  p_user_id uuid,
  p_roll text,
  p_name text,
  p_dept text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token uuid;
begin
  delete from public.app_sessions s where s.expires_at < now() - interval '1 day';
  insert into public.app_sessions (role, user_id, roll_no, full_name, department)
  values (p_role, p_user_id, p_roll, p_name, p_dept)
  returning token into v_token;
  return v_token;
end;
$$;

create or replace function public._require_session(p_token uuid, p_role text default null)
returns public.app_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.app_sessions;
begin
  if p_token is null then
    raise exception 'INVALID_SESSION: Please log in again.';
  end if;
  select s.* into v_row
    from public.app_sessions s
   where s.token = p_token and s.expires_at > now();
  if not found then
    raise exception 'INVALID_SESSION: Your session has expired. Please log in again.';
  end if;
  if p_role is not null and v_row.role <> p_role then
    raise exception 'FORBIDDEN: This action requires a % account.', p_role;
  end if;
  return v_row;
end;
$$;

create or replace function public._assert_not_locked(p_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_locked timestamptz;
  v_mins integer;
begin
  select s.locked_until into v_locked
    from public.login_security s
   where s.lookup_key = p_key;

  if v_locked is not null and v_locked > now() then
    v_mins := greatest(1, ceil(extract(epoch from (v_locked - now())) / 60.0)::integer);
    raise exception 'ACCOUNT_LOCKED: Too many failed attempts. Try again in % minute(s).', v_mins;
  end if;
end;
$$;

create or replace function public._register_login_failure(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_failures integer;
  v_locked timestamptz;
  v_new integer;
begin
  select s.failures, s.locked_until into v_failures, v_locked
    from public.login_security s
   where s.lookup_key = p_key
   for update;

  if v_locked is not null and v_locked > now() then
    return jsonb_build_object(
      'ok', false,
      'code', 'ACCOUNT_LOCKED',
      'message', 'Too many failed attempts. Account is temporarily locked for 5 minutes.'
    );
  end if;

  if v_locked is not null and v_locked <= now() then
    v_new := 1;
  else
    v_new := coalesce(v_failures, 0) + 1;
  end if;

  if v_new >= 5 then
    insert into public.login_security (lookup_key, failures, locked_until, updated_at)
    values (p_key, 0, now() + interval '5 minutes', now())
    on conflict (lookup_key) do update
      set failures = 0, locked_until = excluded.locked_until, updated_at = now();

    return jsonb_build_object(
      'ok', false,
      'code', 'ACCOUNT_LOCKED',
      'message', 'Too many failed attempts. Account locked for 5 minutes.'
    );
  end if;

  insert into public.login_security (lookup_key, failures, locked_until, updated_at)
  values (p_key, v_new, null, now())
  on conflict (lookup_key) do update
    set failures = v_new, locked_until = null, updated_at = now();

  return jsonb_build_object(
    'ok', false,
    'code', 'INVALID_CREDENTIALS',
    'message', format('Invalid credentials. %s of 5 attempts used before a 5-minute lock.', v_new)
  );
end;
$$;

create or replace function public.register_student(
  p_full_name text,
  p_roll_no text,
  p_department text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_name text := left(trim(coalesce(p_full_name, '')), 120);
  v_roll text := upper(regexp_replace(trim(coalesce(p_roll_no, '')), '\s+', '', 'g'));
  v_dept text := trim(coalesce(p_department, ''));
  v_token uuid;
  v_user public.users;
begin
  if length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_NAME', 'message', 'Please enter your full name (at least 2 characters).');
  end if;
  if length(v_roll) < 4 or length(v_roll) > 30 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_ROLL', 'message', 'Please enter a valid roll number (4 to 30 characters).');
  end if;
  if v_dept not in ('CSE', 'ECE', 'MECH', 'IT', 'AIDS') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_DEPT', 'message', 'Please choose a valid department.');
  end if;
  if length(coalesce(p_password, '')) < 6
     or p_password !~ '[A-Za-z]'
     or p_password !~ '[0-9]' then
    return jsonb_build_object('ok', false, 'code', 'WEAK_PASSWORD', 'message', 'Password must be at least 6 characters and contain both letters and numbers.');
  end if;

  if exists (select 1 from public.users u where u.role = 'student' and upper(u.roll_no) = v_roll) then
    return jsonb_build_object('ok', false, 'code', 'ROLL_EXISTS', 'message', format('An account for roll number %s already exists. Switch to Login above.', v_roll));
  end if;

  insert into public.users (role, roll_no, full_name, department, password)
  values ('student', v_roll, v_name, v_dept, extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
  returning * into v_user;

  v_token := public._create_session('student', v_user.id, v_user.roll_no, v_user.full_name, v_user.department);
  return public._build_auth_response(v_token);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'ROLL_EXISTS', 'message', format('An account for roll number %s already exists. Switch to Login above.', v_roll));
end;
$$;

create or replace function public.login_student(p_roll_no text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_roll text := upper(regexp_replace(trim(coalesce(p_roll_no, '')), '\s+', '', 'g'));
  v_key text := 'student:' || v_roll;
  v_user public.users;
  v_valid boolean := false;
  v_token uuid;
begin
  perform public._assert_not_locked(v_key);

  select u.* into v_user
    from public.users u
   where u.role = 'student' and upper(u.roll_no) = v_roll;

  if found then
    if v_user.password like '$2%' then
      v_valid := (extensions.crypt(coalesce(p_password, ''), v_user.password) = v_user.password);
    else
      v_valid := (v_user.password = coalesce(p_password, ''));
    end if;
  end if;

  if not v_valid then
    return public._register_login_failure(v_key);
  end if;

  if v_user.password not like '$2%' then
    update public.users u
       set password = extensions.crypt(p_password, extensions.gen_salt('bf', 10))
     where u.id = v_user.id;
  end if;

  delete from public.login_security s where s.lookup_key = v_key;
  v_token := public._create_session('student', v_user.id, upper(v_user.roll_no), v_user.full_name, v_user.department);
  return public._build_auth_response(v_token);
end;
$$;

create or replace function public.login_coordinator(p_identifier text, p_passcode text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_raw text := left(trim(coalesce(p_identifier, '')), 120);
  v_id text := upper(v_raw);
  v_key text := 'coord:' || v_id;
  v_user public.users;
  v_valid boolean := false;
  v_token uuid;
  v_name text;
begin
  if length(v_id) < 3 or coalesce(p_passcode, '') = '' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'message', 'Enter your Coordinator ID/Email and passcode.');
  end if;

  perform public._assert_not_locked(v_key);

  select u.* into v_user
    from public.users u
   where u.role = 'coordinator' and upper(u.roll_no) = v_id;

  if found then
    if v_user.password like '$2%' then
      v_valid := (extensions.crypt(p_passcode, v_user.password) = v_user.password);
    else
      v_valid := (v_user.password = p_passcode);
    end if;
  end if;

  if v_valid then
    delete from public.login_security s where s.lookup_key = v_key;
    v_token := public._create_session('coordinator', v_user.id, upper(v_user.roll_no), v_user.full_name, v_user.department);
    return public._build_auth_response(v_token);
  end if;

  if p_passcode = 'ADMIN2026'
     and (v_id ~ '^ADMIN[0-9]+$' or position('@' in v_raw) > 1) then
    delete from public.login_security s where s.lookup_key = v_key;
    v_name := case
      when v_id = 'ADMIN001' then 'Head Sports Coordinator'
      when position('@' in v_raw) > 1 then 'Coordinator (' || split_part(v_raw, '@', 1) || ')'
      else 'Coordinator (' || v_id || ')'
    end;
    v_token := public._create_session('coordinator', null, v_id, v_name, null);
    return public._build_auth_response(v_token);
  end if;

  return public._register_login_failure(v_key);
end;
$$;

create or replace function public.demo_login(p_role text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user public.users;
  v_token uuid;
begin
  if p_role = 'student' then
    select u.* into v_user from public.users u where u.role = 'student' and upper(u.roll_no) = '23CSE101';
    if not found then
      insert into public.users (role, roll_no, full_name, department, password)
      values ('student', '23CSE101', 'Aarav Sharma', 'CSE', extensions.crypt('123456', extensions.gen_salt('bf', 10)))
      returning * into v_user;
    end if;
    delete from public.login_security s where s.lookup_key = 'student:23CSE101';
    v_token := public._create_session('student', v_user.id, upper(v_user.roll_no), v_user.full_name, v_user.department);
    return public._build_auth_response(v_token);
  elsif p_role = 'coordinator' then
    select u.* into v_user from public.users u where u.role = 'coordinator' and upper(u.roll_no) = 'ADMIN001';
    if not found then
      insert into public.users (role, roll_no, full_name, department, password)
      values ('coordinator', 'ADMIN001', 'Head Sports Coordinator', null, extensions.crypt('ADMIN2026', extensions.gen_salt('bf', 10)))
      returning * into v_user;
    end if;
    delete from public.login_security s where s.lookup_key = 'coord:ADMIN001';
    v_token := public._create_session('coordinator', v_user.id, upper(v_user.roll_no), v_user.full_name, v_user.department);
    return public._build_auth_response(v_token);
  end if;

  return jsonb_build_object('ok', false, 'code', 'INVALID_ROLE', 'message', 'Unsupported demo role.');
end;
$$;

create or replace function public.validate_session(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean;
begin
  if p_token is null then
    return jsonb_build_object('valid', false);
  end if;
  select exists (
    select 1 from public.app_sessions s
    where s.token = p_token and s.expires_at > now()
  ) into v_ok;
  if not v_ok then
    return jsonb_build_object('valid', false);
  end if;
  return public._build_auth_response(p_token) || jsonb_build_object('valid', true);
end;
$$;

create or replace function public.logout_session(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.app_sessions s where s.token = p_token;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.change_password(
  p_token uuid,
  p_old_password text,
  p_new_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess public.app_sessions;
  v_hash text;
  v_valid boolean := false;
begin
  v_sess := public._require_session(p_token, null);
  if v_sess.user_id is null then
    return jsonb_build_object('ok', false, 'code', 'NO_ACCOUNT', 'message', 'Password change is available for saved user accounts only.');
  end if;

  select u.password into v_hash from public.users u where u.id = v_sess.user_id for update;
  if v_hash like '$2%' then
    v_valid := (extensions.crypt(coalesce(p_old_password, ''), v_hash) = v_hash);
  else
    v_valid := (v_hash = coalesce(p_old_password, ''));
  end if;

  if not v_valid then
    return jsonb_build_object('ok', false, 'code', 'WRONG_PASSWORD', 'message', 'Current password is incorrect.');
  end if;

  if length(coalesce(p_new_password, '')) < 6
     or p_new_password !~ '[A-Za-z]'
     or p_new_password !~ '[0-9]' then
    return jsonb_build_object('ok', false, 'code', 'WEAK_PASSWORD', 'message', 'New password must be at least 6 characters and contain both letters and numbers.');
  end if;

  update public.users u
     set password = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10))
   where u.id = v_sess.user_id;

  delete from public.app_sessions s where s.user_id = v_sess.user_id and s.token <> p_token;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.register_for_event(
  p_token uuid,
  p_event_id uuid,
  p_student_name text default null,
  p_department text default null,
  p_team_name text default null,
  p_team_code text default null,
  p_is_free_agent boolean default false,
  p_clash_acknowledged boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_event public.events;
  v_reg public.registrations;
  v_roll text;
  v_name text;
  v_dept text;
  v_team_name text;
  v_team_code text;
  v_free boolean := coalesce(p_is_free_agent, false);
  v_count integer;
begin
  v_sess := public._require_session(p_token, 'student');
  v_roll := upper(regexp_replace(v_sess.roll_no, '\s+', '', 'g'));
  v_name := left(trim(coalesce(
    (select u.full_name from public.users u where u.id = v_sess.user_id and u.role = 'student'),
    v_sess.full_name
  )), 120);
  v_dept := coalesce(
    (select u.department from public.users u where u.id = v_sess.user_id and u.role = 'student'),
    v_sess.department,
    'CSE'
  );

  if v_dept not in ('CSE', 'ECE', 'MECH', 'IT', 'AIDS') then
    raise exception 'INVALID_DEPARTMENT: Invalid department.';
  end if;

  select e.* into v_event from public.events e where e.id = p_event_id for update;
  if not found then
    raise exception 'EVENT_NOT_FOUND: Event not found.';
  end if;
  if v_event.status = 'Closed' then
    raise exception 'EVENT_CLOSED: Registrations are closed by the sports coordinator for this event.';
  end if;
  if v_event.registered_count >= v_event.max_slots then
    raise exception 'EVENT_FULL: Registrations locked: all slots for this event have been filled.';
  end if;

  if exists (
    select 1 from public.registrations r
    where r.event_id = p_event_id
      and upper(regexp_replace(r.roll_no, '\s+', '', 'g')) = v_roll
  ) then
    raise exception 'Duplicate registration blocked: this roll number is already registered for this event.'
      using errcode = '23505';
  end if;

  v_team_name := nullif(left(trim(coalesce(p_team_name, '')), 80), '');
  v_team_code := upper(nullif(left(trim(coalesce(p_team_code, '')), 24), ''));

  if v_team_code is not null and not v_free then
    select count(*)::integer into v_count
      from public.registrations r
     where r.event_id = p_event_id
       and upper(r.team_code) = v_team_code
       and not r.is_free_agent;

    if v_count >= v_event.team_size then
      raise exception 'TEAM_FULL: This team is already full (% players).', v_count;
    end if;

    if v_team_name is null then
      select r.team_name into v_team_name
        from public.registrations r
       where r.event_id = p_event_id and upper(r.team_code) = v_team_code
       limit 1;
    end if;
  elsif v_free then
    v_team_name := null;
    v_team_code := null;
  else
    v_team_code := null;
  end if;

  if not coalesce(p_clash_acknowledged, false) then
    if exists (
      select 1
        from public.registrations r
        join public.events e2 on e2.id = r.event_id
       where upper(regexp_replace(r.roll_no, '\s+', '', 'g')) = v_roll
         and e2.id <> p_event_id
         and tstzrange(e2.event_date, e2.event_date + make_interval(mins => e2.duration_minutes), '[)')
             && tstzrange(v_event.event_date, v_event.event_date + make_interval(mins => v_event.duration_minutes), '[)')
    ) then
      raise exception 'SCHEDULE_CLASH: This event overlaps in time with another event you are registered for. Please acknowledge the time-clash warning.';
    end if;
  end if;

  insert into public.registrations (
    event_id, user_id, student_name, roll_no, department,
    team_name, team_code, is_free_agent, attendance_verified
  )
  values (
    p_event_id, v_sess.user_id, v_name, v_roll, v_dept,
    v_team_name, v_team_code, v_free, false
  )
  returning * into v_reg;

  return to_jsonb(v_reg);
end;
$$;

create or replace function public.coordinator_set_attendance(
  p_token uuid,
  p_reg_id uuid,
  p_value boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_reg public.registrations;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  update public.registrations r
     set attendance_verified = coalesce(p_value, false)
   where r.id = p_reg_id
   returning * into v_reg;
  if not found then
    raise exception 'NOT_FOUND: Registration not found.';
  end if;
  return to_jsonb(v_reg);
end;
$$;

create or replace function public.coordinator_set_gear(
  p_token uuid,
  p_reg_id uuid,
  p_value boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_reg public.registrations;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  update public.registrations r
     set gear_returned = coalesce(p_value, false),
         gear_returned_at = case when coalesce(p_value, false) then now() else null end,
         gear_issued_at = case when coalesce(p_value, false) then coalesce(r.gear_issued_at, now()) else r.gear_issued_at end
   where r.id = p_reg_id
   returning * into v_reg;
  if not found then
    raise exception 'NOT_FOUND: Registration not found.';
  end if;
  return to_jsonb(v_reg);
end;
$$;

create or replace function public.coordinator_issue_gear(
  p_token uuid,
  p_reg_id uuid,
  p_item text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_reg public.registrations;
  v_item text := left(trim(coalesce(p_item, '')), 80);
begin
  v_sess := public._require_session(p_token, 'coordinator');
  if v_item = '' then
    raise exception 'INVALID_ITEM: Gear item name cannot be empty.';
  end if;
  update public.registrations r
     set gear_item = v_item,
         gear_issued_at = now(),
         gear_returned = false,
         gear_returned_at = null
   where r.id = p_reg_id
   returning * into v_reg;
  if not found then
    raise exception 'NOT_FOUND: Registration not found.';
  end if;
  return to_jsonb(v_reg);
end;
$$;

create or replace function public.coordinator_bump_score(
  p_token uuid,
  p_match_id uuid,
  p_side text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_match public.matches;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  if p_side not in ('a', 'b') then
    raise exception 'INVALID_SIDE: Side must be a or b.';
  end if;

  select m.* into v_match from public.matches m where m.id = p_match_id for update;
  if not found then
    raise exception 'NOT_FOUND: Match not found.';
  end if;
  if v_match.status = 'Completed' then
    raise exception 'MATCH_COMPLETED: Cannot update score of a completed match.';
  end if;

  if p_side = 'a' then
    update public.matches m
       set score_a = m.score_a + 1,
           status = case when m.status = 'Scheduled' then 'Live' else m.status end
     where m.id = p_match_id
     returning * into v_match;
  else
    update public.matches m
       set score_b = m.score_b + 1,
           status = case when m.status = 'Scheduled' then 'Live' else m.status end
     where m.id = p_match_id
     returning * into v_match;
  end if;

  return to_jsonb(v_match);
end;
$$;

create or replace function public.coordinator_update_match(
  p_token uuid,
  p_match_id uuid,
  p_status text,
  p_winner text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_match public.matches;
  v_winner text;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  if p_status not in ('Scheduled', 'Live', 'Completed') then
    raise exception 'INVALID_STATUS: Invalid match status.';
  end if;

  select m.* into v_match from public.matches m where m.id = p_match_id for update;
  if not found then
    raise exception 'NOT_FOUND: Match not found.';
  end if;

  if p_status = 'Completed' then
    v_winner := nullif(trim(coalesce(p_winner, '')), '');
    if v_winner is null then
      v_winner := case
        when v_match.score_a > v_match.score_b then v_match.team_a
        when v_match.score_b > v_match.score_a then v_match.team_b
        else 'Draw'
      end;
    end if;
    if v_winner not in (v_match.team_a, v_match.team_b, 'Draw') then
      raise exception 'INVALID_WINNER: Winner must be one of the match teams or Draw.';
    end if;
  end if;

  update public.matches m
     set status = p_status,
         winner = v_winner
   where m.id = p_match_id
   returning * into v_match;

  return to_jsonb(v_match);
end;
$$;

create or replace function public.coordinator_save_event(p_token uuid, p_event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_row public.events;
  v_existing public.events;
  v_id uuid := nullif(trim(coalesce(p_event->>'id', '')), '')::uuid;
  v_title text := left(trim(coalesce(p_event->>'title', '')), 140);
  v_category text := coalesce(nullif(trim(p_event->>'category'), ''), 'Outdoor');
  v_sport text := left(trim(coalesce(p_event->>'sport_type', '')), 80);
  v_venue text := left(trim(coalesce(p_event->>'venue', '')), 160);
  v_rules text := left(coalesce(p_event->>'rules', ''), 4000);
  v_date timestamptz := (p_event->>'event_date')::timestamptz;
  v_max integer := coalesce((p_event->>'max_slots')::integer, 40);
  v_team integer := coalesce((p_event->>'team_size')::integer, 1);
  v_status text := coalesce(nullif(trim(p_event->>'status'), ''), 'Open');
  v_duration integer := coalesce((p_event->>'duration_minutes')::integer, 60);
  v_meta jsonb := coalesce(p_event->'metadata', '{}'::jsonb);
begin
  v_sess := public._require_session(p_token, 'coordinator');

  if v_title = '' or v_sport = '' or v_venue = '' or p_event->>'event_date' is null then
    raise exception 'INVALID_EVENT: Title, sport, venue, and date are required.';
  end if;
  if v_category not in ('Outdoor', 'Indoor', 'Athletics') then
    raise exception 'INVALID_CATEGORY: Category must be Outdoor, Indoor, or Athletics.';
  end if;
  if v_status not in ('Open', 'Closed') then
    raise exception 'INVALID_STATUS: Status must be Open or Closed.';
  end if;
  if v_max < 1 or v_team < 1 or v_team > 50 then
    raise exception 'INVALID_SLOTS: Max slots must be >= 1 and team size between 1 and 50.';
  end if;
  if v_duration < 1 or v_duration > 1440 then
    raise exception 'INVALID_DURATION: Duration must be between 1 and 1440 minutes.';
  end if;

  v_meta := v_meta || jsonb_build_object('duration_minutes', v_duration);

  if v_id is not null then
    select e.* into v_existing from public.events e where e.id = v_id for update;
    if not found then
      raise exception 'EVENT_NOT_FOUND: Event not found.';
    end if;
    if v_max < v_existing.registered_count then
      raise exception 'INVALID_SLOTS: Max slots cannot be lower than the % students already registered.', v_existing.registered_count;
    end if;
    update public.events e
       set title = v_title,
           category = v_category,
           sport_type = v_sport,
           event_date = v_date,
           venue = v_venue,
           rules = v_rules,
           max_slots = v_max,
           team_size = v_team,
           status = v_status,
           duration_minutes = v_duration,
           metadata = v_meta
     where e.id = v_id
     returning * into v_row;
  else
    insert into public.events (
      title, category, sport_type, event_date, venue, rules,
      max_slots, registered_count, team_size, status, duration_minutes, metadata
    )
    values (
      v_title, v_category, v_sport, v_date, v_venue, v_rules,
      v_max, 0, v_team, v_status, v_duration, v_meta
    )
    returning * into v_row;
  end if;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.coordinator_set_event_status(
  p_token uuid,
  p_event_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_row public.events;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  if p_status not in ('Open', 'Closed') then
    raise exception 'INVALID_STATUS: Status must be Open or Closed.';
  end if;
  update public.events e
     set status = p_status
   where e.id = p_event_id
   returning * into v_row;
  if not found then
    raise exception 'EVENT_NOT_FOUND: Event not found.';
  end if;
  return to_jsonb(v_row);
end;
$$;

create or replace function public.coordinator_generate_fixtures(
  p_token uuid,
  p_event_id uuid,
  p_squads jsonb default '[]'::jsonb,
  p_matches jsonb default '[]'::jsonb,
  p_announcement_title text default null,
  p_announcement_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_squad jsonb;
  v_created integer := 0;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  if not exists (select 1 from public.events e where e.id = p_event_id) then
    raise exception 'EVENT_NOT_FOUND: Event not found.';
  end if;

  for v_squad in select value from jsonb_array_elements(coalesce(p_squads, '[]'::jsonb))
  loop
    update public.registrations r
       set team_name = left(v_squad->>'team_name', 80),
           team_code = upper(left(v_squad->>'team_code', 24)),
           is_free_agent = false
     where r.event_id = p_event_id
       and r.id in (
         select value::uuid
           from jsonb_array_elements_text(coalesce(v_squad->'member_ids', '[]'::jsonb)) as t(value)
       );
  end loop;

  delete from public.matches m
   where m.event_id = p_event_id and m.status = 'Scheduled';

  if jsonb_array_length(coalesce(p_matches, '[]'::jsonb)) > 0 then
    insert into public.matches (event_id, team_a, team_b, score_a, score_b, status, match_time, winner)
    select p_event_id, left(x.team_a, 120), left(x.team_b, 120), 0, 0, 'Scheduled', x.match_time, null
      from jsonb_to_recordset(p_matches) as x(team_a text, team_b text, match_time timestamptz);
    get diagnostics v_created = row_count;
  end if;

  if p_announcement_title is not null and length(trim(p_announcement_title)) > 0 then
    insert into public.announcements (title, message)
    values (left(p_announcement_title, 120), left(coalesce(p_announcement_message, ''), 2000));
  end if;

  return jsonb_build_object('created', v_created);
end;
$$;

create or replace function public.coordinator_publish_announcement(
  p_token uuid,
  p_title text,
  p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
  v_row public.announcements;
  v_title text := left(trim(coalesce(p_title, '')), 120);
  v_message text := left(trim(coalesce(p_message, '')), 2000);
begin
  v_sess := public._require_session(p_token, 'coordinator');
  if v_title = '' or v_message = '' then
    raise exception 'INVALID_ANNOUNCEMENT: Title and message are required.';
  end if;
  insert into public.announcements (title, message)
  values (v_title, v_message)
  returning * into v_row;
  return to_jsonb(v_row);
end;
$$;

create or replace function public.coordinator_delete_announcement(
  p_token uuid,
  p_announcement_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.app_sessions;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  delete from public.announcements a where a.id = p_announcement_id;
  return jsonb_build_object('ok', true);
end;
$$;

alter table public.events enable row level security;
alter table public.registrations enable row level security;
alter table public.matches enable row level security;
alter table public.announcements enable row level security;
alter table public.users enable row level security;
alter table public.app_sessions enable row level security;
alter table public.login_security enable row level security;

drop policy if exists campusplay_read_events on public.events;
create policy campusplay_read_events on public.events
  for select to anon, authenticated using (true);

drop policy if exists campusplay_read_registrations on public.registrations;
create policy campusplay_read_registrations on public.registrations
  for select to anon, authenticated using (true);

drop policy if exists campusplay_read_matches on public.matches;
create policy campusplay_read_matches on public.matches
  for select to anon, authenticated using (true);

drop policy if exists campusplay_read_announcements on public.announcements;
create policy campusplay_read_announcements on public.announcements
  for select to anon, authenticated using (true);

revoke all on public.users, public.app_sessions, public.login_security from anon, authenticated;
grant select on public.events, public.registrations, public.matches, public.announcements to anon, authenticated;
revoke insert, update, delete, truncate on public.events, public.registrations, public.matches, public.announcements from anon, authenticated;

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'users'
  ) then
    execute 'alter publication supabase_realtime drop table public.users';
  end if;
end $$;

revoke all on function
  public._build_auth_response(uuid),
  public._create_session(text, uuid, text, text, text),
  public._require_session(uuid, text),
  public._assert_not_locked(text),
  public._register_login_failure(text)
from public, anon, authenticated;

revoke all on function
  public.register_student(text, text, text, text),
  public.login_student(text, text),
  public.login_coordinator(text, text),
  public.demo_login(text),
  public.validate_session(uuid),
  public.logout_session(uuid),
  public.change_password(uuid, text, text),
  public.register_for_event(uuid, uuid, text, text, text, text, boolean, boolean),
  public.coordinator_set_attendance(uuid, uuid, boolean),
  public.coordinator_set_gear(uuid, uuid, boolean),
  public.coordinator_issue_gear(uuid, uuid, text),
  public.coordinator_bump_score(uuid, uuid, text),
  public.coordinator_update_match(uuid, uuid, text, text),
  public.coordinator_save_event(uuid, jsonb),
  public.coordinator_set_event_status(uuid, uuid, text),
  public.coordinator_generate_fixtures(uuid, uuid, jsonb, jsonb, text, text),
  public.coordinator_publish_announcement(uuid, text, text),
  public.coordinator_delete_announcement(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.register_student(text, text, text, text),
  public.login_student(text, text),
  public.login_coordinator(text, text),
  public.demo_login(text),
  public.validate_session(uuid),
  public.logout_session(uuid),
  public.change_password(uuid, text, text),
  public.register_for_event(uuid, uuid, text, text, text, text, boolean, boolean),
  public.coordinator_set_attendance(uuid, uuid, boolean),
  public.coordinator_set_gear(uuid, uuid, boolean),
  public.coordinator_issue_gear(uuid, uuid, text),
  public.coordinator_bump_score(uuid, uuid, text),
  public.coordinator_update_match(uuid, uuid, text, text),
  public.coordinator_save_event(uuid, jsonb),
  public.coordinator_set_event_status(uuid, uuid, text),
  public.coordinator_generate_fixtures(uuid, uuid, jsonb, jsonb, text, text),
  public.coordinator_publish_announcement(uuid, text, text),
  public.coordinator_delete_announcement(uuid, uuid)
to anon, authenticated;

notify pgrst, 'reload schema';
