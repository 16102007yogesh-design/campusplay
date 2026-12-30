# CampusPlay — 3-Tier Multi-College Sports SaaS Platform

A mobile-first, role-based college sports platform built with **React (Vite)**, **Tailwind CSS**, **Lucide React**, and **Supabase** (PostgreSQL + Realtime). Dark sports theme (`slate-950` background, `emerald-400/500` accents).

It supports three roles on one platform:
- **Platform Owner (Super Admin)** — cross-college KPIs, instant college onboarding, plans, inter-college and Active/Suspended switches.
- **College Coordinator** — manages events, rosters, attendance/gear, fixtures, live scoring, and announcements scoped to their own college.
- **Student** — browses own-college events plus Inter-College events, registers with QR passes, OD slips, and live leaderboard.

## 1. Run the App

```bash
npm install
npm run dev
```

- App URL: `http://localhost:5173`
- Production build: `npm run build`
- Lint: `npm run lint` (ESLint flat config)
- Unit tests: `npm run test` (Vitest)

Environment variables in `.env.local`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_PUBLIC_KEY
```

## 2. Supabase Setup (Run in Order)

Run these four SQL files in **Supabase SQL Editor** in this exact order (each script is idempotent and safe to re-run):

1. `supabase/schema.sql` — base `events`, `registrations`, `matches`, `announcements` tables, counter triggers, Realtime publication, seed demo events.
2. `supabase/phase2.sql` — `users` table, `registrations.gear_returned` column, match/gear helpers, demo accounts.
3. `supabase/phase3_security.sql` — `pgcrypto` bcrypt password hashing, `app_sessions`, `login_security` lockout protection, `SECURITY DEFINER` token-verified RPCs (`validate_session`, `register_for_event`, `coordinator_save_event`, etc.).
4. `supabase/phase4_multicollege.sql` — `public.colleges` table + 5 Tamil Nadu college seeds, `college_code` and `is_inter_college` columns, `app_sessions.college_code` persistence, `login_college_coordinator`, `student_college_signin`, multi-college-aware `register_for_event` and `coordinator_save_event`, grants, RLS settings, and `colleges` Realtime publication.

`phase4_multicollege.sql` is already applied to the configured Supabase project, so `npm run dev` works immediately.

## 3. Login, Roles & Passcodes

Login screen hero: **CampusPlay · OFFICIAL CAMPUS EDITION — Multi-College Network**.

At the top of the card are three 1-second pitch buttons:
- **Demo Student** — instant login as KSRCE demo student (`23CSE101`).
- **Demo Coordinator** — instant login as KSRCE Coordinator (`KSRCE` / `ADMIN2026`).
- **Demo Owner** — instant tokenless Platform Owner session (no backend round-trip needed).

Below them are three role tabs:

| Tab | Fields | Behaviour |
| --- | --- | --- |
| **Student** | College (dropdown), Roll Number, Department (`CSE`, `ECE`, `MECH`, `IT`, `AIDS`), Full Name, Password | Calls `student_college_signin`: signs in an existing roll (bcrypt-verified, lockout-protected) or **auto-creates** a new roll on first submit (password must be 6+ chars with letters and numbers). Blocked if selected college is `Suspended`. |
| **Coordinator** | College (dropdown), Coordinator Passcode | Verified against `colleges.coordinator_passcode` and `login_college_coordinator` RPC; creates a coordinator session bound to that college's `college_code`. |
| **Owner** | Owner Passcode | Passcode **`OWNER2026`** unlocks the tokenless Platform Owner session (`role='owner'`, `college_code='ALL'`). |

### Default Passcodes & Accounts

| Role / Scope | College | Code | Passcode / Password |
| --- | --- | --- | --- |
| Platform Owner | All campuses | `ALL` | `OWNER2026` (or `Demo Owner` button) |
| Coordinator | K.S. Rangasamy College of Technology | `KSRCE` | `ADMIN2026` |
| Coordinator | PSG College of Technology | `PSGTECH` | `PSG2026` |
| Coordinator | Coimbatore Institute of Technology | `CIT` | `CIT2026` |
| Coordinator | Sri Sivasubramaniya Nadar College of Engineering | `SSN` | `SSN2026` |
| Coordinator | Sri Krishna College of Engineering and Technology | `SKCET` | `SKCET2026` |
| Demo Student | KSRCE | `KSRCE` | Roll `23CSE101` / password `123456` (also `25CSE042` / `123456`) |

### Session Persistence

`saveSession` / `clearSession` in `src/utils/auth.js` manage `localStorage`:
- `campusplay:authUser` — normalized session user JSON (includes `college_code` and `college_name`).
- `campusplay:sessionToken` — server `app_sessions` UUID (student/coordinator only; removed for Owner).
- Literal keys `role` (`student` | `coordinator` | `owner`), `college_code`, and `college_name`.

Coordinator and student tokens are re-validated with `validate_session` on reload, which returns the session's `college_code` and `college_name` from `app_sessions`/`colleges`, so non-KSRCE coordinators stay logged into their own college after refresh. Tokenless Owner sessions restore directly from `localStorage`. Custom event `campusplay:session-changed` keeps `CampusProvider` scoped data reactive to login/logout.

## 4. Role Tabs & Multi-College Rules

| Role | Navbar Tabs |
| --- | --- |
| Owner | `Owner Console` (Super Admin Dashboard) |
| Student | `Sports Events`, `My Passes`, `Live & Leaderboard` |
| Coordinator | `Coordinator Dashboard`, `Live & Leaderboard`, `Sports Events` |

### Owner Console (`src/components/SuperAdminDashboard.jsx`)
- **4 KPI cards**: Total Onboarded Colleges, Total Athletes Across Network (sum of `total_students`), Total Active Events (sum of `active_events`), Estimated Annual Revenue (`₹15,000` per `Pro` college). Initially: **5** colleges, **15,950** athletes, **22** active events, **₹75,000** revenue.
- **`+ Onboard New College` modal**: Name, City, Code (auto-uppercased), Coordinator Passcode, Plan (`Pro` / `Basic`). Inserts into `public.colleges` and immediately calls `refreshColleges()`, so the new college appears in the directory, KPIs, and **Login dropdowns instantly without a page reload**.
- **Colleges Directory**: live search (name, city, code), passcode copy button, Plan badge, students count, and per-row toggles:
  - **Inter-College Mode** (`inter_college_enabled`): controls whether non-host students can see/register for that college's inter-college events.
  - **Status** (`Active` / `Suspended`): suspending a college blocks its coordinator and student logins immediately and blocks cross-college registration for its events.

### Coordinator Isolation & Inter-College Events
- `CampusProvider` scopes `events`, `registrations`, and `matches` by `college_code` for coordinators — a coordinator only sees and manages their own college's sports data.
- `EventForm` includes **`Open to All Colleges (Inter-College)`** checkbox -> sends `is_inter_college` and `college_code` in `coordinator_save_event`. `coordinator_save_event` blocks editing an event that belongs to another college.

### Student Portal & Availability Badges
- Students see:
  - Their **own college's** events (`event.college_code === session.college_code`).
  - Plus **inter-college** events (`is_inter_college = true`) from Active host colleges with `inter_college_enabled = true` — rendered with a purple **`INTER-COLLEGE`** badge (`Hosted by CODE` caption when cross-college).
  - Non-inter-college events from other colleges are hidden in UI and blocked by `register_for_event` (`FORBIDDEN: This event is only open to students of its host college.`).
- Availability badges on `EventCard` (`getEventAvailability` in `src/utils/helpers.js`):
  - **`Open`** (emerald, `canRegister: true`) — below 70% full.
  - **`Filling Fast`** (amber, `canRegister: true`) — 70% or more filled (`registered >= max_slots * 0.7`).
  - **`Full / Closed`** (rose, `canRegister: false`, button shows `Registrations Closed` or `Slots Full - Locked`) — event `status = 'Closed'` OR slots full.
- Cross-college registration passes `p_college_code` (student's own college) to `register_for_event`, which stamps `registrations.college_code` so both the student's home coordinator roster and the host event roster stay consistent.

## 5. Adding Another Tab (Modular Navbar Extensibility)

All tabs live in a single plug-in registry: `src/config/navigation.js`.

1. Create your component (for example `src/components/student/ClueBoard.jsx` with `export default function ClueBoard({ session }) { ... }`).
2. In `src/config/navigation.js`, import it (or lazy-load with `lazy(() => import(...))`) and append one entry to **`STUDENT_TABS`**, **`COORDINATOR_TABS`**, and/or **`OWNER_TABS`**:
   `{ id: 'clue', label: 'Afternoon Clue', shortLabel: 'Clue', icon: Compass, component: ClueBoard }`.
3. `Navbar` (`src/components/layout/Navbar.jsx`), `App.jsx` role routing (`getTabsForRole` / `getDefaultTabForRole`), mobile tab drawer (`flex-col sm:flex-row sm:flex-wrap`), and Suspense loading state pick it up automatically — no navbar layout edits needed.

## 6. Folder Structure

```text
campusplay/
├── supabase/
│   ├── schema.sql                     # Base tables, trigger, Realtime, RLS-off, seeds
│   ├── phase2.sql                     # users table, gear_returned, demo accounts
│   ├── phase3_security.sql            # bcrypt, app_sessions, lockouts, token RPCs
│   └── phase4_multicollege.sql        # colleges, multi-college RPCs & columns (idempotent)
└── src/
    ├── App.jsx                        # 3-tier session gate + role tab routing + validate_session
    ├── supabaseClient.js
    ├── config/
    │   ├── constants.js               # DEPARTMENTS, passcodes (OWNER_PASSCODE), storage keys
    │   └── navigation.js              # STUDENT_TABS, COORDINATOR_TABS, OWNER_TABS registries
    ├── context/
    │   ├── CampusContext.js
    │   └── CampusProvider.jsx         # colleges + refreshColleges + scoped events/regs/matches + Realtime
    ├── utils/
    │   ├── auth.js                    # 3-tier localStorage session (tokenless Owner supported)
    │   ├── rpc.js                     # callAuthRpc / callProtectedRpc helpers
    │   ├── helpers.js                 # getEventAvailability (Open / Filling Fast / Full / Closed), errors
    │   ├── helpers.test.js
    │   ├── auth.test.js
    │   └── ...
    └── components/
        ├── Login.jsx                  # 3 pitch demo buttons + Student / Coordinator / Owner tabs
        ├── SuperAdminDashboard.jsx    # Owner Console (KPIs, Onboard modal, Colleges Directory)
        ├── common/                    # Badge, EmptyState, ErrorBanner, LoadingState, Modal, SetupScreen
        ├── layout/                    # Navbar (college_name + role badge + Logout), ToastContainer
        ├── student/                   # EventDiscovery, EventCard (INTER-COLLEGE badge), RegistrationModal, MyPasses
        ├── coordinator/               # CoordinatorDashboard, EventForm (inter-college toggle), EventManager, etc.
        └── public/                    # LiveMatchCenter, LiveAndLeaderboard, Leaderboard, DigitalArchive
```

## 7. Security Note (Hackathon vs Production)

### What Phase 3 + Phase 4 protect today
- **Student passwords** are hashed with **bcrypt** (`pgcrypto` `crypt(..., gen_salt('bf'))`) and protected by login failure lockouts (`login_security` + `_assert_not_locked` / `_register_login_failure`).
- **Student/coordinator sessions** are server-backed UUID tokens in `app_sessions` verified inside `SECURITY DEFINER` RPCs (`_require_session`, `_require_coordinator`). Even though RLS is disabled, `anon`/`authenticated` roles are **explicitly `REVOKE ALL`'d** from `users`, `app_sessions`, and `login_security`, so password hashes and session tokens cannot be read over PostgREST.
- **Core data writes** (`events`, `registrations`, `matches`, `announcements`) are **SELECT-only** for `anon`/`authenticated`; all mutations go through token-verified RPCs (attendance, gear, scores, fixtures, announcements, `coordinator_save_event` with cross-college edit block, `register_for_event` with cross-college/eligibility/slots/clash checks).

### Intentional hackathon trade-offs (do NOT ship to production as-is)
- **RLS is disabled on all tables** per hackathon speed requirements; table `GRANT`s and RPC checks enforce access instead of Postgres row policies.
- **Owner passcode `OWNER2026` is hardcoded client-side** in `src/config/constants.js` and Owner uses a tokenless client session. `colleges` has `GRANT SELECT, INSERT, UPDATE, DELETE` to `anon, authenticated` so the Owner Console can onboard colleges and flip toggles directly from the browser. Anyone with the public anon key could call PostgREST directly to insert/update/delete `colleges`.
- **Coordinator passcodes (`ADMIN2026`, `PSG2026`, etc.) are stored as plaintext in `colleges.coordinator_passcode` and checked client-side too** (also verified in `login_college_coordinator`). Because `colleges` is anon-readable, anyone querying `colleges` via the public anon key can read those passcodes.
- **Some coordinator RPCs check role (`coordinator`) without per-college ownership**: `coordinator_set_attendance`, `coordinator_set_gear`, `coordinator_bump_score`, etc. validate a coordinator session token but rely on the client scoping `registrations`/`events`/`matches` by `college_code`. A malicious holder of a valid coordinator token could pass another college's row IDs to those RPCs. (`coordinator_save_event` does enforce per-college ownership.)

### Production hardening checklist
1. Move Platform Owner into Supabase Auth (or a dedicated `role = 'owner'` server session in `app_sessions`), remove `OWNER_PASSCODE` from frontend code, and replace direct `colleges` table writes with Owner-only RPCs.
2. Hash coordinator passcodes with `pgcrypto` and verify **only server-side** inside `login_college_coordinator`; never return `coordinator_passcode` to public SELECT.
3. Enable RLS on every table with policies keyed on `college_code` (JWT custom claims) and restrict `colleges` write privileges.
4. Enforce `college_code` ownership inside **all** coordinator RPCs by comparing target row's `college_code` against `app_sessions.college_code`.
5. Rotate all demo passcodes and revoke any Supabase personal access tokens shared during development.
