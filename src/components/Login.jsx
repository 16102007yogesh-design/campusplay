import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Crown,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Zap,
} from 'lucide-react'
import { isSupabaseConfigured } from '@/supabaseClient'
import {
  DEFAULT_COLLEGE_CODE,
  DEFAULT_COLLEGE_NAME,
  DEPARTMENTS,
  OWNER_PASSCODE,
} from '@/config/constants'
import { normalizeRoll } from '@/utils/helpers'
import { saveSession } from '@/utils/auth'
import { callAuthRpc } from '@/utils/rpc'
import { useCampus } from '@/hooks/useCampus'

function buildOwnerUser() {
  return {
    role: 'owner',
    full_name: 'Platform Owner',
    roll_no: 'OWNER',
    identifier: 'OWNER',
    college_code: 'ALL',
    college_name: 'CampusPlay Network',
  }
}

export default function Login({ onLogin }) {
  const { colleges, refreshColleges, notify } = useCampus()
  const [roleMode, setRoleMode] = useState('student')
  const [collegeCode, setCollegeCode] = useState(DEFAULT_COLLEGE_CODE)
  const [fullName, setFullName] = useState('')
  const [rollNo, setRollNo] = useState('')
  const [department, setDepartment] = useState('CSE')
  const [password, setPassword] = useState('')
  const [coordPasscode, setCoordPasscode] = useState('')
  const [ownerPasscode, setOwnerPasscode] = useState('')
  const [busyAction, setBusyAction] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    refreshColleges()
    function handleFocus() {
      refreshColleges()
    }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [refreshColleges])

  useEffect(() => {
    if (colleges.length > 0 && !colleges.some((c) => c.code === collegeCode)) {
      setCollegeCode(colleges[0].code)
    }
  }, [colleges, collegeCode])

  const selectedCollege = colleges.find((c) => c.code === collegeCode) || null
  const ksrceCollege = colleges.find((c) => c.code === DEFAULT_COLLEGE_CODE) || null

  function switchRole(next) {
    setRoleMode(next)
    setError(null)
  }

  function finishLogin(rawSession, message) {
    const session = saveSession(rawSession)
    notify(message || `Welcome, ${session.full_name}!`, 'success')
    onLogin(session)
  }

  function assertCollegeUsable() {
    if (!isSupabaseConfigured) {
      setError('CampusPlay is connecting to the campus network. Please try again in a moment.')
      return false
    }
    if (!collegeCode) {
      setError('Please select your college from the dropdown.')
      return false
    }
    if (selectedCollege && selectedCollege.status === 'Suspended') {
      setError(`${selectedCollege.name} is currently suspended by the platform owner.`)
      return false
    }
    return true
  }

  async function handleStudentSubmit(e) {
    e.preventDefault()
    setError(null)
    if (!assertCollegeUsable()) return

    const cleanRoll = normalizeRoll(rollNo)
    if (!cleanRoll || cleanRoll.length < 4) {
      setError('Enter a valid Roll Number (at least 4 characters, e.g. 25CSE042).')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }

    setBusyAction('student')
    try {
      const data = await callAuthRpc('student_college_signin', {
        p_full_name: fullName.trim(),
        p_roll_no: cleanRoll,
        p_department: department,
        p_password: password,
        p_college_code: collegeCode,
      })
      const collegeName = data.user.college_name || selectedCollege?.name || DEFAULT_COLLEGE_NAME
      finishLogin(
        {
          ...data,
          user: {
            ...data.user,
            college_code: data.user.college_code || collegeCode,
            college_name: collegeName,
          },
        },
        `Welcome, ${data.user.full_name} · ${collegeName}!`
      )
    } catch (err) {
      setError(err.message || 'Student sign-in failed. Please try again.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleCoordinatorSubmit(e) {
    e.preventDefault()
    setError(null)
    if (!assertCollegeUsable()) return
    if (!coordPasscode.trim()) {
      setError('Enter your Coordinator Passcode.')
      return
    }

    if (selectedCollege && selectedCollege.coordinator_passcode !== coordPasscode.trim()) {
      setError(`Incorrect coordinator passcode for ${selectedCollege.name}.`)
      return
    }

    setBusyAction('coordinator')
    try {
      const data = await callAuthRpc('login_college_coordinator', {
        p_college_code: collegeCode,
        p_passcode: coordPasscode.trim(),
      })
      const collegeName = data.user.college_name || selectedCollege?.name || collegeCode
      finishLogin(
        {
          ...data,
          user: {
            ...data.user,
            college_code: data.user.college_code || collegeCode,
            college_name: collegeName,
          },
        },
        `Coordinator verified. Welcome to ${collegeName}!`
      )
    } catch (err) {
      setError(err.message || 'Coordinator sign-in failed. Please try again.')
    } finally {
      setBusyAction(null)
    }
  }

  function handleOwnerSubmit(e) {
    e.preventDefault()
    setError(null)
    if (ownerPasscode !== OWNER_PASSCODE) {
      setError('Incorrect Owner Passcode. Please check and try again.')
      return
    }
    finishLogin({ user: buildOwnerUser() }, 'Welcome, Platform Owner!')
  }

  async function handleDemoLogin(role) {
    if (busyAction) return
    setError(null)

    if (role === 'owner') {
      setBusyAction('demo-owner')
      try {
        finishLogin({ user: buildOwnerUser() }, 'Demo Owner logged in — full network access!')
      } catch (err) {
        setError(err.message || 'Demo sign-in failed. Please try again.')
      } finally {
        setBusyAction(null)
      }
      return
    }

    setBusyAction(`demo-${role}`)
    try {
      const data = await callAuthRpc('demo_login', { p_role: role })
      const collegeName = ksrceCollege?.name || DEFAULT_COLLEGE_NAME
      finishLogin(
        {
          ...data,
          user: {
            ...data.user,
            college_code: DEFAULT_COLLEGE_CODE,
            college_name: collegeName,
          },
        },
        role === 'student'
          ? `Demo Student logged in (${data.user.roll_no}) — instant access!`
          : `Demo Coordinator logged in · ${collegeName} — instant access!`
      )
    } catch (err) {
      setError(err.message || 'Demo sign-in failed. Please check your connection.')
    } finally {
      setBusyAction(null)
    }
  }

  const inputClass =
    'w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-3 text-sm text-white placeholder-slate-500 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/15'

  function renderCollegeSelect(id, label = 'College') {
    return (
      <div>
        <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-300">
          {label}
        </label>
        <div className="relative">
          <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <select
            id={id}
            value={collegeCode}
            onChange={(e) => setCollegeCode(e.target.value)}
            className={`${inputClass} pl-10`}
          >
            {colleges.length === 0 ? (
              <option value={DEFAULT_COLLEGE_CODE}>{DEFAULT_COLLEGE_NAME}</option>
            ) : (
              colleges.map((c) => (
                <option key={c.id || c.code} value={c.code}>
                  {c.name}
                </option>
              ))
            )}
          </select>
        </div>
        {selectedCollege ? (
          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
            <MapPin className="h-3 w-3 text-emerald-400/80" />
            {selectedCollege.city ? `${selectedCollege.city} · ` : ''}
            Code <span className="font-mono text-slate-400">{selectedCollege.code}</span>
          </p>
        ) : null}
      </div>
    )
  }

  function renderError() {
    if (!error) return null
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        <span>{error}</span>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-slate-100">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-4 py-10 sm:px-6 lg:py-12">
        <div className="mb-8 flex items-center justify-center gap-3 lg:justify-start">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 shadow-lg shadow-emerald-500/25">
            <Trophy className="h-6 w-6" strokeWidth={2.5} />
          </div>
          <div>
            <p className="font-display text-2xl font-black tracking-tight text-white">
              Campus<span className="text-emerald-400">Play</span>
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              College Sports Hub · OFFICIAL CAMPUS EDITION
            </p>
          </div>
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div className="hidden lg:block">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              OFFICIAL CAMPUS EDITION · Multi-College Network
            </span>
            <h1 className="mt-5 text-4xl font-black leading-tight tracking-tight text-white xl:text-5xl">
              Every campus. Every sport.{' '}
              <span className="text-emerald-400">One connected network.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-400">
              One network for every campus. Students register, download OD slips, and share events on WhatsApp — coordinators run rosters, gear, and live scores, while owners onboard new colleges in seconds.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <GraduationCap className="h-6 w-6 text-emerald-400" />
                <p className="mt-3 font-bold text-white">Students</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  1-tap registration, QR digital passes, OD slip PDFs, and inter-college invites.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <ShieldCheck className="h-6 w-6 text-sky-400" />
                <p className="mt-3 font-bold text-white">Coordinators</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  College-isolated events, rosters, gear, fixtures, and live match scoring.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <Crown className="h-6 w-6 text-amber-400" />
                <p className="mt-3 font-bold text-white">Platform Owner</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Onboard colleges, manage plans, toggle inter-college mode, and track network KPIs.
                </p>
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-md">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl shadow-black/40 backdrop-blur sm:p-8">
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                <p className="mb-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  <Zap className="h-3.5 w-3.5 text-emerald-400" />
                  1-Second Pitch Demo — One Click
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('student')}
                    disabled={Boolean(busyAction)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2 py-3 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                  >
                    {busyAction === 'demo-student' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <GraduationCap className="h-4 w-4" />
                    )}
                    <span>Demo Student</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('coordinator')}
                    disabled={Boolean(busyAction)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2 py-3 text-xs font-bold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
                  >
                    {busyAction === 'demo-coordinator' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    <span>Demo Coordinator</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('owner')}
                    disabled={Boolean(busyAction)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2 py-3 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
                  >
                    {busyAction === 'demo-owner' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Crown className="h-4 w-4" />
                    )}
                    <span>Demo Owner</span>
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-800 bg-slate-950 p-1.5">
                <button
                  type="button"
                  onClick={() => switchRole('student')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${
                    roleMode === 'student'
                      ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => switchRole('coordinator')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${
                    roleMode === 'coordinator'
                      ? 'bg-sky-500 text-slate-950 shadow-lg shadow-sky-500/20'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Coordinator
                </button>
                <button
                  type="button"
                  onClick={() => switchRole('owner')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${
                    roleMode === 'owner'
                      ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Crown className="h-4 w-4" />
                  Owner
                </button>
              </div>

              {roleMode === 'student' ? (
                <div className="mt-6">
                  <h2 className="text-xl font-bold text-white">Student Campus Login</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Returning students sign in with their password. New roll numbers create a campus account automatically.
                  </p>

                  <form onSubmit={handleStudentSubmit} className="mt-5 space-y-4" noValidate>
                    {renderCollegeSelect('student-college')}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="student-roll" className="mb-1.5 block text-xs font-semibold text-slate-300">
                          Roll Number
                        </label>
                        <input
                          id="student-roll"
                          type="text"
                          value={rollNo}
                          onChange={(e) => setRollNo(e.target.value.toUpperCase())}
                          placeholder="25CSE042"
                          autoCapitalize="characters"
                          className={`${inputClass} font-mono uppercase tracking-wider`}
                        />
                      </div>
                      <div>
                        <label htmlFor="student-department" className="mb-1.5 block text-xs font-semibold text-slate-300">
                          Department
                        </label>
                        <select
                          id="student-department"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className={inputClass}
                        >
                          {DEPARTMENTS.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="student-fullname" className="mb-1.5 block text-xs font-semibold text-slate-300">
                        Full Name
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          id="student-fullname"
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Priya Nair"
                          autoComplete="name"
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="student-password" className="mb-1.5 block text-xs font-semibold text-slate-300">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          id="student-password"
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="New accounts: 6+ chars, letters & numbers"
                          autoComplete="current-password"
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                    </div>

                    {renderError()}

                    <button
                      type="submit"
                      disabled={Boolean(busyAction)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                    >
                      {busyAction === 'student' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Enter Student Portal
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              ) : null}

              {roleMode === 'coordinator' ? (
                <div className="mt-6">
                  <h2 className="text-xl font-bold text-white">Coordinator Access</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Select your college and enter its issued Coordinator Passcode to manage campus sports.
                  </p>

                  <form onSubmit={handleCoordinatorSubmit} className="mt-5 space-y-4" noValidate>
                    {renderCollegeSelect('coordinator-college')}

                    <div>
                      <label htmlFor="coordinator-passcode" className="mb-1.5 block text-xs font-semibold text-slate-300">
                        Coordinator Passcode
                      </label>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          id="coordinator-passcode"
                          type="password"
                          value={coordPasscode}
                          onChange={(e) => setCoordPasscode(e.target.value)}
                          placeholder="Enter college coordinator passcode"
                          className={`${inputClass} pl-10 font-mono`}
                        />
                      </div>
                    </div>

                    {renderError()}

                    <button
                      type="submit"
                      disabled={Boolean(busyAction)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
                    >
                      {busyAction === 'coordinator' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Unlock Coordinator Dashboard
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              ) : null}

              {roleMode === 'owner' ? (
                <div className="mt-6">
                  <h2 className="text-xl font-bold text-white">Platform Owner Access</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Full multi-college control: onboard campuses, plans, and network-wide switches.
                  </p>

                  <form onSubmit={handleOwnerSubmit} className="mt-5 space-y-4" noValidate>
                    <div>
                      <label htmlFor="owner-passcode" className="mb-1.5 block text-xs font-semibold text-slate-300">
                        Owner Passcode
                      </label>
                      <div className="relative">
                        <Crown className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          id="owner-passcode"
                          type="password"
                          value={ownerPasscode}
                          onChange={(e) => setOwnerPasscode(e.target.value)}
                          placeholder="Enter platform owner passcode"
                          className={`${inputClass} pl-10 font-mono`}
                        />
                      </div>
                    </div>

                    {renderError()}

                    <button
                      type="submit"
                      disabled={Boolean(busyAction)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
                    >
                      {busyAction === 'owner' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Unlock Owner Console
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              ) : null}
            </div>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500">
              Passcodes — KSRCE Coordinator:{' '}
              <span className="font-mono text-slate-300">ADMIN2026</span> · Owner:{' '}
              <span className="font-mono text-slate-300">OWNER2026</span> · Demo students{' '}
              <span className="font-mono text-slate-300">23CSE101</span> /{' '}
              <span className="font-mono text-slate-300">25CSE042</span> password{' '}
              <span className="font-mono text-slate-300">123456</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
