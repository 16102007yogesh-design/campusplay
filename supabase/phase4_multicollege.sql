create extension if not exists pgcrypto with schema extensions;

create table if not exists public.colleges (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  code text unique not null,
  coordinator_passcode text,
  plan text default 'Pro',
  total_students integer default 0,
  active_events integer default 0,
  inter_college_enabled boolean default true,
  status text default 'Active',
  created_at timestamptz default now()
);

insert into public.colleges (
  name, city, code, coordinator_passcode, plan, total_students, active_events, inter_college_enabled, status
)
values
  ('K.S. Rangasamy College of Technology', 'Tiruchengode', 'KSRCE', 'ADMIN2026', 'Pro', 2450, 6, true, 'Active'),
  ('PSG College of Technology', 'Coimbatore', 'PSGTECH', 'PSG2026', 'Pro', 3850, 4, true, 'Active'),
  ('Coimbatore Institute of Technology', 'Coimbatore', 'CIT', 'CIT2026', 'Pro', 2600, 3, true, 'Active'),
  ('Sri Sivasubramaniya Nadar College of Engineering', 'Chennai', 'SSN', 'SSN2026', 'Pro', 4100, 5, true, 'Active'),
  ('Sri Krishna College of Engineering and Technology', 'Coimbatore', 'SKCET', 'SKCET2026', 'Pro', 2950, 4, true, 'Active')
on conflict (code) do nothing;

alter table public.events add column if not exists college_code text default 'KSRCE';
alter table public.events add column if not exists is_inter_college boolean default false;
alter table public.registrations add column if not exists college_code text default 'KSRCE';
alter table public.users add column if not exists college_code text default 'KSRCE';
alter table public.matches add column if not exists college_code text default 'KSRCE';
alter table public.app_sessions add column if not exists college_code text;

update public.events set college_code = 'KSRCE' where college_code is null;
update public.events set is_inter_college = false where is_inter_college is null;
update public.registrations set college_code = 'KSRCE' where college_code is null;
update public.users set college_code = 'KSRCE' where college_code is null;
update public.matches set college_code = 'KSRCE' where college_code is null;

create index if not exists idx_events_college_code on public.events(college_code);
create index if not exists idx_registrations_college_code on public.registrations(college_code);
create index if not exists idx_matches_college_code on public.matches(college_code);
create index if not exists idx_events_inter_college on public.events(is_inter_college) where is_inter_college = true;

update public.events set status = 'Open' where title = 'Badminton Singles Open';

update public.registrations
   set gear_returned = true,
       gear_returned_at = coalesce(gear_returned_at, now())
 where id in (
   select r.id
     from public.registrations r
    order by r.created_at asc nulls last, r.id asc
    limit 5
 );

create or replace function public._set_match_college_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if new.event_id is not null then
    select e.college_code into v_code
      from public.events e
     where e.id = new.event_id;
    if v_code is not null then
      new.college_code := v_code;
    end if;
  end if;
  new.college_code := coalesce(new.college_code, 'KSRCE');
  return new;
end;
$$;

drop trigger if exists trg_matches_college_code on public.matches;
create trigger trg_matches_college_code
  before insert or update of event_id on public.matches
  for each row execute function public._set_match_college_code();

update public.matches m
   set college_code = coalesce(e.college_code, 'KSRCE')
  from public.events e
 where e.id = m.event_id
   and m.college_code is distinct from coalesce(e.college_code, 'KSRCE');

create or replace function public._build_auth_response(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.app_sessions;
  v_college_code text;
  v_college_name text;
begin
  select s.* into v_row from public.app_sessions s where s.token = p_token;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'INVALID_SESSION', 'message', 'Session not found.');
  end if;

  v_college_code := coalesce(
    nullif(v_row.college_code, ''),
    (select u.college_code from public.users u where u.id = v_row.user_id),
    'KSRCE'
  );

  select c.name into v_college_name from public.colleges c where c.code = v_college_code;
  if v_college_name is null then
    v_college_name := case
      when v_college_code = 'KSRCE' then 'K.S. Rangasamy College of Technology'
      else v_college_code
    end;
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
      'department', v_row.department,
      'college_code', v_college_code,
      'college_name', v_college_name
    )
  );
end;
$$;

create or replace function public.login_college_coordinator(
  p_college_code text,
  p_passcode text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_college_code, '')));
  v_pass text := trim(coalesce(p_passcode, ''));
  v_college public.colleges;
  v_admin_id uuid;
  v_token uuid;
begin
  select c.* into v_college
    from public.colleges c
   where upper(c.code) = v_code;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'INVALID_COLLEGE',
      'message', 'Please select a valid college from the dropdown.'
    );
  end if;

  if v_college.status = 'Suspended' then
    return jsonb_build_object(
      'ok', false,
      'code', 'COLLEGE_SUSPENDED',
      'message', format('%s is currently suspended by the platform owner.', v_college.name)
    );
  end if;

  if v_college.coordinator_passcode is null or v_college.coordinator_passcode <> v_pass or v_pass = '' then
    return jsonb_build_object(
      'ok', false,
      'code', 'INVALID_CREDENTIALS',
      'message', format('Incorrect coordinator passcode for %s.', v_college.name)
    );
  end if;

  select u.id into v_admin_id
    from public.users u
   where u.role = 'coordinator'
   order by case when u.roll_no = 'ADMIN001' then 0 else 1 end
   limit 1;

  if v_admin_id is null then
    raise exception 'CONFIG_ERROR: Coordinator staff account not found.';
  end if;

  v_token := public._create_session(
    'coordinator',
    v_admin_id,
    'ADMIN001',
    v_college.name || ' Coordinator',
    null
  );

  update public.app_sessions s
     set college_code = v_college.code
   where s.token = v_token;

  return public._build_auth_response(v_token);
end;
$$;

create or replace function public.student_college_signin(
  p_full_name text,
  p_roll_no text,
  p_department text,
  p_password text,
  p_college_code text default 'KSRCE'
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
  v_college_code text := upper(trim(coalesce(p_college_code, 'KSRCE')));
  v_key text := 'student:' || v_roll;
  v_college public.colleges;
  v_user public.users;
  v_valid boolean := false;
  v_token uuid;
  v_final_name text;
  v_final_dept text;
begin
  select c.* into v_college from public.colleges c where upper(c.code) = v_college_code;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'INVALID_COLLEGE', 'message', 'Please select your college from the dropdown.');
  end if;

  if v_college.status = 'Suspended' then
    return jsonb_build_object(
      'ok', false,
      'code', 'COLLEGE_SUSPENDED',
      'message', format('%s is currently suspended by the platform owner.', v_college.name)
    );
  end if;

  if length(v_roll) < 4 or length(v_roll) > 30 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_ROLL', 'message', 'Please enter a valid roll number (4 to 30 characters).');
  end if;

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

    if not v_valid then
      return public._register_login_failure(v_key);
    end if;

    v_final_name := case when length(v_name) >= 2 then v_name else v_user.full_name end;
    v_final_dept := case when v_dept in ('CSE', 'ECE', 'MECH', 'IT', 'AIDS') then v_dept else coalesce(v_user.department, 'CSE') end;

    update public.users u
       set full_name = v_final_name,
           department = v_final_dept,
           college_code = v_college.code,
           password = case
             when u.password not like '$2%' then extensions.crypt(p_password, extensions.gen_salt('bf', 10))
             else u.password
           end
     where u.id = v_user.id
     returning u.* into v_user;

    delete from public.login_security s where s.lookup_key = v_key;

    v_token := public._create_session('student', v_user.id, upper(v_user.roll_no), v_user.full_name, v_user.department);
    update public.app_sessions s
       set college_code = v_college.code,
           full_name = v_user.full_name,
           department = v_user.department
     where s.token = v_token;

    return public._build_auth_response(v_token);
  end if;

  if length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_NAME', 'message', 'New student: please enter your Full Name (at least 2 characters).');
  end if;
  if v_dept not in ('CSE', 'ECE', 'MECH', 'IT', 'AIDS') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_DEPT', 'message', 'New student: please choose a valid department.');
  end if;
  if length(coalesce(p_password, '')) < 6
     or p_password !~ '[A-Za-z]'
     or p_password !~ '[0-9]' then
    return jsonb_build_object('ok', false, 'code', 'WEAK_PASSWORD', 'message', 'New student password must be at least 6 characters and contain both letters and numbers.');
  end if;

  insert into public.users (role, roll_no, full_name, department, password, college_code)
  values ('student', v_roll, v_name, v_dept, extensions.crypt(p_password, extensions.gen_salt('bf', 10)), v_college.code)
  returning * into v_user;

  v_token := public._create_session('student', v_user.id, v_user.roll_no, v_user.full_name, v_user.department);
  update public.app_sessions s
     set college_code = v_college.code
   where s.token = v_token;

  return public._build_auth_response(v_token);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'ROLL_EXISTS', 'message', format('An account for roll number %s already exists. Enter its password to log in.', v_roll));
end;
$$;

drop function if exists public.register_for_event(uuid, uuid, text, text, text, text, boolean, boolean);
drop function if exists public.register_for_event(uuid, uuid, text, text, text, text, boolean, boolean, text);

create function public.register_for_event(
  p_token uuid,
  p_event_id uuid,
  p_student_name text default null,
  p_department text default null,
  p_team_name text default null,
  p_team_code text default null,
  p_is_free_agent boolean default false,
  p_clash_acknowledged boolean default false,
  p_college_code text default null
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
  v_host public.colleges;
  v_roll text;
  v_name text;
  v_dept text;
  v_team_name text;
  v_team_code text;
  v_reg_college text;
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

  v_reg_college := coalesce(
    nullif(upper(trim(coalesce(p_college_code, ''))), ''),
    nullif(v_sess.college_code, ''),
    (select u.college_code from public.users u where u.id = v_sess.user_id),
    'KSRCE'
  );

  select e.* into v_event from public.events e where e.id = p_event_id for update;
  if not found then
    raise exception 'EVENT_NOT_FOUND: Event not found.';
  end if;

  if coalesce(v_event.college_code, 'KSRCE') <> v_reg_college then
    if not coalesce(v_event.is_inter_college, false) then
      raise exception 'FORBIDDEN: This event is only open to students of its host college.';
    end if;

    select c.* into v_host from public.colleges c where c.code = v_event.college_code;
    if found and (v_host.status = 'Suspended' or not coalesce(v_host.inter_college_enabled, true)) then
      raise exception 'EVENT_CLOSED: This inter-college event is currently closed to students from other colleges.';
    end if;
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
    team_name, team_code, is_free_agent, attendance_verified, college_code
  )
  values (
    p_event_id, v_sess.user_id, v_name, v_roll, v_dept,
    v_team_name, v_team_code, v_free, false, v_reg_college
  )
  returning * into v_reg;

  return to_jsonb(v_reg);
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
  v_college_code text;
  v_inter_college boolean;
begin
  v_sess := public._require_session(p_token, 'coordinator');
  v_college_code := coalesce(nullif(upper(trim(coalesce(p_event->>'college_code', ''))), ''), nullif(v_sess.college_code, ''), 'KSRCE');
  v_inter_college := case
    when p_event ? 'is_inter_college' then coalesce((p_event->>'is_inter_college')::boolean, false)
    else false
  end;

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
    if v_sess.college_code is not null and coalesce(v_existing.college_code, 'KSRCE') <> v_sess.college_code then
      raise exception 'FORBIDDEN: This event belongs to another college.';
    end if;
    if v_max < v_existing.registered_count then
      raise exception 'INVALID_SLOTS: Max slots cannot be lower than the % students already registered.', v_existing.registered_count;
    end if;
    if not (p_event ? 'is_inter_college') then
      v_inter_college := coalesce(v_existing.is_inter_college, false);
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
           metadata = v_meta,
           college_code = coalesce(v_existing.college_code, v_college_code),
           is_inter_college = v_inter_college
     where e.id = v_id
     returning * into v_row;
  else
    insert into public.events (
      title, category, sport_type, event_date, venue, rules,
      max_slots, registered_count, team_size, status, duration_minutes, metadata,
      college_code, is_inter_college
    )
    values (
      v_title, v_category, v_sport, v_date, v_venue, v_rules,
      v_max, 0, v_team, v_status, v_duration, v_meta,
      v_college_code, v_inter_college
    )
    returning * into v_row;
  end if;

  return to_jsonb(v_row);
end;
$$;

alter table public.colleges disable row level security;
alter table public.events disable row level security;
alter table public.registrations disable row level security;
alter table public.matches disable row level security;
alter table public.announcements disable row level security;
alter table public.users disable row level security;
alter table public.app_sessions disable row level security;
alter table public.login_security disable row level security;

revoke all on public.users, public.app_sessions, public.login_security from anon, authenticated;
revoke all on public.colleges from anon, authenticated;
grant select, insert, update, delete on public.colleges to anon, authenticated;
grant select on public.events, public.registrations, public.matches, public.announcements to anon, authenticated;
revoke insert, update, delete, truncate on public.events, public.registrations, public.matches, public.announcements from anon, authenticated;

revoke all on function public._set_match_college_code() from public, anon, authenticated;
revoke all on function public._build_auth_response(uuid) from public, anon, authenticated;

revoke all on function public.login_college_coordinator(text, text) from public, anon, authenticated;
grant execute on function public.login_college_coordinator(text, text) to anon, authenticated;

revoke all on function public.student_college_signin(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.student_college_signin(text, text, text, text, text) to anon, authenticated;

revoke all on function public.register_for_event(uuid, uuid, text, text, text, text, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.register_for_event(uuid, uuid, text, text, text, text, boolean, boolean, text) to anon, authenticated;

revoke all on function public.coordinator_save_event(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.coordinator_save_event(uuid, jsonb) to anon, authenticated;

grant execute on function
  public.register_student(text, text, text, text),
  public.login_student(text, text),
  public.login_coordinator(text, text),
  public.demo_login(text),
  public.validate_session(uuid),
  public.logout_session(uuid),
  public.change_password(uuid, text, text),
  public.coordinator_set_attendance(uuid, uuid, boolean),
  public.coordinator_set_gear(uuid, uuid, boolean),
  public.coordinator_issue_gear(uuid, uuid, text),
  public.coordinator_bump_score(uuid, uuid, text),
  public.coordinator_update_match(uuid, uuid, text, text),
  public.coordinator_set_event_status(uuid, uuid, text),
  public.coordinator_generate_fixtures(uuid, uuid, jsonb, jsonb, text, text),
  public.coordinator_publish_announcement(uuid, text, text),
  public.coordinator_delete_announcement(uuid, uuid)
to anon, authenticated;

do $do$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'colleges'
  ) then
    alter publication supabase_realtime add table public.colleges;
  end if;
end
$do$;

notify pgrst, 'reload schema';
notify pgrst, 'reload config';
