import { useMemo, useState } from 'react'
import { Archive, CheckCircle2, Download, Trophy } from 'lucide-react'
import Badge from '@/components/common/Badge'
import EmptyState from '@/components/common/EmptyState'
import { useCampus } from '@/hooks/useCampus'
import { exportRegistrationsCsv } from '@/utils/csvExport'
import { formatDateTime, normalizeRoll } from '@/utils/helpers'
import { DEPARTMENTS } from '@/config/constants'

export default function DigitalArchive() {
  const { events, registrations, matches, notify } = useCampus()
  const [tab, setTab] = useState('results')
  const [rollQuery, setRollQuery] = useState('')

  const eventMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events])

  const completedMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === 'Completed')
        .sort((a, b) => new Date(b.match_time) - new Date(a.match_time)),
    [matches]
  )

  const departmentSummary = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      const regs = registrations.filter((r) => r.department === dept)
      const verified = regs.filter((r) => r.attendance_verified).length
      const uniquePlayers = new Set(regs.map((r) => normalizeRoll(r.roll_no))).size
      return { dept, entries: regs.length, verified, uniquePlayers }
    }).sort((a, b) => b.entries - a.entries)
  }, [registrations])

  const studentHistory = useMemo(() => {
    const q = normalizeRoll(rollQuery)
    if (q.length < 4) return []
    return registrations
      .filter((r) => normalizeRoll(r.roll_no) === q)
      .map((r) => ({ reg: r, event: eventMap.get(r.event_id) }))
  }, [rollQuery, registrations, eventMap])

  const eventTitleById = useMemo(() => {
    const map = {}
    events.forEach((e) => {
      map[e.id] = e.title
    })
    return map
  }, [events])

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
            <Archive className="h-3.5 w-3.5" />
            Historical Records
          </span>
          <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">Digital Archive</h1>
          <p className="mt-1 text-sm text-slate-400">
            Complete record of match results, departmental participation, and student sporting history.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('results')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'results'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Match Results ({completedMatches.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('participation')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'participation'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Participation Records
          </button>
        </div>
      </div>

      {tab === 'results' ? (
        completedMatches.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No completed matches archived yet"
            description="Once coordinators mark winners on the Live Score Updater, match records are archived here permanently."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {completedMatches.map((m) => {
              const ev = eventMap.get(m.event_id)
              return (
                <div
                  key={m.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-emerald-400">
                      {ev?.title || 'Archived Match'}
                    </span>
                    <Badge tone="emerald">Archived</Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{formatDateTime(m.match_time)}</p>

                  <div className="mt-4 space-y-2 rounded-2xl bg-slate-950 p-4 text-sm font-semibold">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate ${
                          m.winner === m.team_a ? 'text-emerald-300' : 'text-slate-200'
                        }`}
                      >
                        {m.team_a}
                      </span>
                      <span className="font-mono text-lg text-white">{m.score_a}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate ${
                          m.winner === m.team_b ? 'text-emerald-300' : 'text-slate-200'
                        }`}
                      >
                        {m.team_b}
                      </span>
                      <span className="font-mono text-lg text-white">{m.score_b}</span>
                    </div>
                  </div>

                  <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-300">
                    <Trophy className="h-3.5 w-3.5" />
                    {m.winner === 'Draw' ? 'Result: Draw' : `Champion of match: ${m.winner}`}
                  </p>
                </div>
              )
            })}
          </div>
        )
      ) : (
        <div className="space-y-6">
          {/* Department summary */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Department Participation Summary</h2>
              <button
                type="button"
                onClick={() => {
                  exportRegistrationsCsv(registrations, eventTitleById)
                  notify('Full participation archive exported to CSV.', 'success')
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export Full CSV
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {departmentSummary.map((d) => (
                <div
                  key={d.dept}
                  className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                >
                  <p className="text-lg font-black text-white">{d.dept}</p>
                  <p className="mt-2 text-2xl font-bold text-emerald-400">{d.entries}</p>
                  <p className="text-[11px] text-slate-400">Total Entries</p>
                  <div className="mt-3 space-y-1 border-t border-slate-800 pt-2 text-[11px] text-slate-300">
                    <p>{d.uniquePlayers} unique students</p>
                    <p className="text-emerald-300">{d.verified} verified present</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Per-student lookup */}
          <div className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
            <div>
              <h2 className="text-base font-bold text-white">Student Participation History</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Look up any Roll Number to view their full event and attendance record.
              </p>
            </div>
            <input
              type="text"
              value={rollQuery}
              onChange={(e) => setRollQuery(e.target.value.toUpperCase())}
              placeholder="Enter Roll Number e.g. 23CSE101"
              className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs uppercase text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none sm:text-sm"
            />

            {normalizeRoll(rollQuery).length >= 4 &&
              (studentHistory.length === 0 ? (
                <p className="text-xs text-slate-400">No participation records for {rollQuery}.</p>
              ) : (
                <div className="space-y-2">
                  {studentHistory.map(({ reg, event }) => (
                    <div
                      key={reg.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">{event?.title || 'Event'}</p>
                        <p className="mt-0.5 text-slate-400">
                          {event ? formatDateTime(event.event_date) : ''} ·{' '}
                          {reg.team_name || (reg.is_free_agent ? 'Free Agent' : 'Individual')}
                        </p>
                      </div>
                      {reg.attendance_verified ? (
                        <Badge tone="emerald">
                          <CheckCircle2 className="h-3 w-3" /> Verified
                        </Badge>
                      ) : (
                        <Badge tone="slate">Registered</Badge>
                      )}
                    </div>
                  ))}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
