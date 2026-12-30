import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react'
import Modal from '@/components/common/Modal'
import { LAST_ROLL_STORAGE_KEY } from '@/config/constants'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import {
  findScheduleClashes,
  formatDateTime,
  generateTeamCode,
  getEventAvailability,
  getReadableError,
  getTeamsForEvent,
  normalizeRoll,
} from '@/utils/helpers'

export default function RegistrationModal({ event, onClose, onGoToPasses, session }) {
  const { events, registrations, applyLocalChange, refreshAll, notify } = useCampus()

  const isTeamSport = (event.team_size ?? 1) > 1
  const avail = getEventAvailability(event)
  const isStudentSession = session?.role === 'student'

  const [studentName, setStudentName] = useState(() =>
    isStudentSession ? session.full_name || session.name || '' : ''
  )
  const [rollNo, setRollNo] = useState(() =>
    isStudentSession && session.roll_no
      ? normalizeRoll(session.roll_no)
      : localStorage.getItem(LAST_ROLL_STORAGE_KEY) || ''
  )
  const [department, setDepartment] = useState(() =>
    isStudentSession && session.department ? session.department : 'CSE'
  )
  const [teamMode, setTeamMode] = useState('create')
  const [teamName, setTeamName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [clashAcknowledged, setClashAcknowledged] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [successInfo, setSuccessInfo] = useState(null)
  const [codeCopied, setCodeCopied] = useState(false)

  const cleanRoll = normalizeRoll(rollNo)

  const clashes = useMemo(
    () => findScheduleClashes(cleanRoll, event.id, registrations, events),
    [cleanRoll, event.id, registrations, events]
  )

  const alreadyRegistered = useMemo(
    () =>
      cleanRoll.length > 0 &&
      registrations.some(
        (r) => r.event_id === event.id && normalizeRoll(r.roll_no) === cleanRoll
      ),
    [cleanRoll, event.id, registrations]
  )

  const existingTeams = useMemo(
    () => getTeamsForEvent(event.id, registrations),
    [event.id, registrations]
  )

  const targetJoinTeam = useMemo(
    () =>
      existingTeams.find(
        (t) => t.teamCode && t.teamCode === joinCode.trim().toUpperCase()
      ),
    [existingTeams, joinCode]
  )

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!avail.canRegister) {
      setError(
        event.status === 'Closed'
          ? 'Registrations are closed for this event.'
          : 'Registrations are locked because all slots are filled.'
      )
      return
    }

    if (!studentName.trim()) {
      setError('Please enter your full name.')
      return
    }
    if (!cleanRoll || cleanRoll.length < 4) {
      setError('Please enter a valid roll number (e.g. 23CSE101).')
      return
    }
    if (alreadyRegistered) {
      setError('Duplicate registration blocked: this roll number is already registered for this event.')
      return
    }
    if (clashes.length > 0 && !clashAcknowledged) {
      setError('Please acknowledge the time-clash warning before submitting.')
      return
    }

    let payloadTeamName = null
    let payloadTeamCode = null
    let isFreeAgent = false

    if (isTeamSport) {
      if (teamMode === 'create') {
        if (!teamName.trim()) {
          setError('Please enter a name for your new team.')
          return
        }
        const usedCodes = new Set(
          registrations.map((r) => r.team_code).filter(Boolean)
        )
        let code = generateTeamCode()
        while (usedCodes.has(code)) code = generateTeamCode()
        payloadTeamName = teamName.trim()
        payloadTeamCode = code
      } else if (teamMode === 'join') {
        if (!targetJoinTeam) {
          setError('Team code not found for this event. Double-check the code or create a team.')
          return
        }
        if (targetJoinTeam.members.length >= event.team_size) {
          setError(
            `"${targetJoinTeam.teamName}" is already full (${targetJoinTeam.members.length}/${event.team_size} players).`
          )
          return
        }
        payloadTeamName = targetJoinTeam.teamName
        payloadTeamCode = targetJoinTeam.teamCode
      } else {
        isFreeAgent = true
      }
    }

    if (!isStudentSession) {
      setError('Only student accounts can register for events. Please log in with a student account.')
      return
    }

    setSubmitting(true)
    try {
      const created = await callProtectedRpc(
        'register_for_event',
        {
          p_event_id: event.id,
          p_student_name: studentName.trim(),
          p_department: department,
          p_team_name: payloadTeamName,
          p_team_code: payloadTeamCode,
          p_is_free_agent: isFreeAgent,
          p_clash_acknowledged: clashAcknowledged,
          p_college_code: session?.college_code || 'KSRCE',
        },
        session.token
      )

      localStorage.setItem(LAST_ROLL_STORAGE_KEY, created.roll_no)
      applyLocalChange('registrations', created)
      await refreshAll()
      notify('Registration confirmed! Your QR pass is ready in My Passes.', 'success')
      setSuccessInfo({
        teamCode: created.team_code,
        teamName: created.team_name,
        isFreeAgent: created.is_free_agent,
        studentName: created.student_name,
        rollNo: created.roll_no,
      })
    } catch (err) {
      setError(getReadableError(err))
    } finally {
      setSubmitting(false)
    }
  }

  function copyTeamCode(code) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).then(() => {
        setCodeCopied(true)
        setTimeout(() => setCodeCopied(false), 2000)
      })
    }
  }

  if (!isStudentSession) {
    return (
      <Modal
        isOpen
        onClose={onClose}
        title="Student Registration Only"
        subtitle={event.title}
      >
        <div className="space-y-4 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
          <p className="text-sm leading-relaxed text-slate-200">
            You are signed in as a <strong className="text-sky-300">Coordinator</strong>. Coordinators manage events, rosters, and fixtures rather than registering as players.
          </p>
          <p className="text-xs text-slate-400">
            To register yourself for a sport, log out and sign in with a Student account. Student entries must use their own verified roll number.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            Back to Event Details
          </button>
        </div>
      </Modal>
    )
  }

  if (successInfo) {
    return (
      <Modal
        isOpen
        onClose={onClose}
        title="Registration Confirmed!"
        subtitle={event.title}
      >
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <h3 className="mt-4 text-xl font-bold text-white">You&apos;re In, {successInfo.studentName}!</h3>
          <p className="mt-1 text-sm text-slate-400">
            Roll No <span className="font-mono font-semibold text-slate-200">{successInfo.rollNo}</span> is registered.
          </p>

          {successInfo.teamCode ? (
            <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                {successInfo.teamName} — Team Join Code
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tracking-widest text-white">
                {successInfo.teamCode}
              </p>
              <button
                type="button"
                onClick={() => copyTeamCode(successInfo.teamCode)}
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-slate-800"
              >
                {codeCopied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {codeCopied ? 'Copied!' : 'Copy Code to Share'}
              </button>
              <p className="mt-2 text-[11px] text-slate-400">
                Share this code with teammates so they can join your team.
              </p>
            </div>
          ) : successInfo.isFreeAgent ? (
            <p className="mt-5 rounded-xl bg-slate-800/70 p-3 text-xs text-slate-300">
              You have joined the <strong>Free Agent Pool</strong>. The coordinator will auto-match you into a squad when fixtures are generated.
            </p>
          ) : (
            <p className="mt-5 rounded-xl bg-slate-800/70 p-3 text-xs text-slate-300">
              Your digital QR entry pass and OD slip are ready in My Passes.
            </p>
          )}

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onGoToPasses}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Ticket className="h-4 w-4" />
              View My Pass
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="1-Tap Event Registration"
      subtitle={`${event.title} · ${formatDateTime(event.event_date)}`}
    >
      {!avail.canRegister ? (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 sm:text-sm">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Registrations are currently locked ({event.status === 'Closed' ? 'closed by coordinator' : 'all slots full'}).
          </span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        {isStudentSession ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
            <Ticket className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              Linked to your logged-in student account ({normalizeRoll(session.roll_no)}). Roll number and department are linked to your campus ID.
            </span>
          </div>
        ) : null}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-300">
            Full Name *
          </label>
          <input
            type="text"
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="e.g. Aarav Sharma"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Roll Number *
            </label>
            <input
              type="text"
              required
              readOnly={isStudentSession}
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value.toUpperCase())}
              placeholder="23CSE101"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none read-only:bg-slate-900 read-only:text-emerald-300"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Department *
            </label>
            <select
              value={department}
              disabled={isStudentSession}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none disabled:bg-slate-900 disabled:text-emerald-300 disabled:opacity-100"
            >
              {['CSE', 'ECE', 'MECH', 'IT', 'AIDS'].map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        {alreadyRegistered ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>
              This roll number (<strong>{cleanRoll}</strong>) is already registered for this event. Duplicate entries are blocked.
            </span>
          </div>
        ) : null}

        {clashes.length > 0 ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-bold text-amber-300">Time-Clash Warning!</p>
                <p className="mt-1 leading-relaxed">
                  Roll number <strong className="font-mono">{cleanRoll}</strong> is already registered for:
                </p>
                <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-amber-100/90">
                  {clashes.map((c) => (
                    <li key={c.id}>{c.title} ({formatDateTime(c.event_date)})</li>
                  ))}
                </ul>
                <label className="mt-3 flex cursor-pointer items-start gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={clashAcknowledged}
                    onChange={(e) => setClashAcknowledged(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald-500"
                  />
                  <span>I understand these events overlap and still want to register.</span>
                </label>
              </div>
            </div>
          </div>
        ) : null}

        {isTeamSport ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Users className="h-4 w-4 text-emerald-400" />
              Team Options (Squad Size: {event.team_size})
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { id: 'create', label: 'Create Team' },
                { id: 'join', label: 'Join Team' },
                { id: 'free', label: 'Free Agent' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTeamMode(opt.id)}
                  className={`rounded-xl px-2 py-2.5 text-xs font-semibold transition ${
                    teamMode === opt.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {teamMode === 'create' ? (
              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Team Name *
                </label>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder={`e.g. ${department} Titans`}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <p className="mt-2 text-[11px] text-slate-400">
                  A unique <span className="font-mono text-emerald-300">TEAM-XXXX</span> join code will be auto-generated for your teammates.
                </p>
              </div>
            ) : null}

            {teamMode === 'join' ? (
              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Team Join Code *
                </label>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="TEAM-XXXX"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                {joinCode.trim().length >= 9 ? (
                  targetJoinTeam ? (
                    <p
                      className={`mt-2 text-xs font-medium ${
                        targetJoinTeam.members.length >= event.team_size
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      Found: {targetJoinTeam.teamName} ({targetJoinTeam.members.length}/
                      {event.team_size} members)
                      {targetJoinTeam.members.length >= event.team_size ? ' — Team full' : ''}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-amber-300">
                      No team with this code registered yet for this event.
                    </p>
                  )
                ) : null}
              </div>
            ) : null}

            {teamMode === 'free' ? (
              <p className="mt-3 rounded-xl bg-slate-900 p-3 text-xs leading-relaxed text-slate-300">
                Register as a <strong className="text-emerald-300">Free Agent</strong>. You&apos;ll enter the Free Agent Pool and be auto-matched into a balanced squad by the coordinator before fixtures are drawn.
              </p>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 sm:text-sm">
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-between rounded-xl bg-slate-800/50 px-3.5 py-2.5 text-xs text-slate-300">
          <span>Live availability</span>
          <span className="font-semibold text-emerald-300">
            {avail.slotsLeft} slots left of {event.max_slots}
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting || !avail.canRegister || alreadyRegistered}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Confirming Slot...
            </>
          ) : (
            'Confirm Registration'
          )}
        </button>
      </form>
    </Modal>
  )
}
