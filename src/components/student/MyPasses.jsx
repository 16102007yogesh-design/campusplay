import { useMemo, useState } from 'react'
import { Ticket, Search, ShieldCheck, Sparkles, Lock } from 'lucide-react'
import DigitalPassCard from './DigitalPassCard'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import LoadingState from '@/components/common/LoadingState'
import { LAST_ROLL_STORAGE_KEY } from '@/config/constants'
import { useCampus } from '@/hooks/useCampus'
import { normalizeRoll } from '@/utils/helpers'

export default function MyPasses({ onBrowseEvents, session }) {
  const { events, registrations, loading, error, refreshAll } = useCampus()
  const isStudent = session?.role === 'student'
  const [rollInput, setRollInput] = useState(() =>
    isStudent && session.roll_no
      ? normalizeRoll(session.roll_no)
      : localStorage.getItem(LAST_ROLL_STORAGE_KEY) || ''
  )

  const cleanRoll = isStudent ? normalizeRoll(session.roll_no) : normalizeRoll(rollInput)

  const myRegistrations = useMemo(() => {
    if (!cleanRoll) return []
    const eventMap = new Map(events.map((e) => [e.id, e]))
    return registrations
      .filter((r) => normalizeRoll(r.roll_no) === cleanRoll)
      .map((r) => ({ registration: r, event: eventMap.get(r.event_id) }))
      .filter((item) => Boolean(item.event))
      .sort(
        (a, b) =>
          new Date(a.event.event_date).getTime() -
          new Date(b.event.event_date).getTime()
      )
  }, [cleanRoll, registrations, events])

  const verifiedCount = myRegistrations.filter(
    (item) => item.registration.attendance_verified
  ).length

  function handleRollChange(value) {
    if (isStudent) return
    const upper = value.toUpperCase()
    setRollInput(upper)
    if (normalizeRoll(upper).length >= 4) {
      localStorage.setItem(LAST_ROLL_STORAGE_KEY, normalizeRoll(upper))
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Ticket className="h-3.5 w-3.5" />
              Personal Schedule &amp; Entry Passes
            </span>
            <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">My Passes</h1>
            <p className="mt-1 text-sm text-slate-400">
              {isStudent
                ? 'Showing passes belonging to your logged-in student account. Other students\' passes are private and cannot be looked up here.'
                : 'Your personal QR entry passes, team codes, and OD slips load automatically. Look up a roll number below.'}
            </p>
          </div>

          <div className="w-full md:max-w-sm">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              {isStudent ? <Lock className="h-3 w-3 text-emerald-400" /> : null}
              {isStudent ? 'Account Roll Number (Locked)' : 'Filter by Roll Number'}
            </label>
            <div className="relative">
              {isStudent ? (
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />
              ) : (
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              )}
              <input
                type="text"
                value={isStudent ? cleanRoll : rollInput}
                readOnly={isStudent}
                onChange={(e) => handleRollChange(e.target.value)}
                placeholder="e.g. 23CSE101"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-4 font-mono text-sm uppercase tracking-wider text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none read-only:border-emerald-500/30 read-only:bg-slate-950/80 read-only:text-emerald-300"
              />
            </div>
          </div>
        </div>

        {cleanRoll.length >= 4 ? (
          <div className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs sm:text-sm">
            <span className="text-slate-400">
              Showing passes for{' '}
              <strong className="font-mono text-emerald-300">{cleanRoll}</strong>
            </span>
            <span className="ml-auto flex items-center gap-4">
              <span className="text-slate-300">
                <strong className="text-white">{myRegistrations.length}</strong> events
              </span>
              <span className="flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                {verifiedCount} verified
              </span>
            </span>
          </div>
        ) : null}
      </section>

      <ErrorBanner message={error} onRetry={refreshAll} />

      {loading ? (
        <LoadingState label="Fetching your entry passes..." />
      ) : cleanRoll.length < 4 ? (
        <EmptyState
          icon={Ticket}
          title="Enter your Roll Number to view your passes"
          description="We use your roll number to find your registrations instantly. Try a seeded student roll like 23CSE101."
        />
      ) : myRegistrations.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={`No registrations found for ${cleanRoll}`}
          description="Register for an event first to generate your digital QR pass."
          action={
            <button
              type="button"
              onClick={onBrowseEvents}
              className="rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Browse Events &amp; Register
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          {myRegistrations.map(({ registration, event }) => (
            <DigitalPassCard
              key={registration.id}
              registration={registration}
              event={event}
            />
          ))}
        </div>
      )}
    </div>
  )
}
