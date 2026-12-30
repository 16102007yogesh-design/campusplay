import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  PackageCheck,
  QrCode,
  Sparkles,
  Users,
} from 'lucide-react'
import QrScannerModal from './QrScannerModal'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import LoadingState from '@/components/common/LoadingState'
import Badge from '@/components/common/Badge'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import { exportRegistrationsCsv } from '@/utils/csvExport'
import { formatDateTime } from '@/utils/helpers'

const PAGE_SIZE = 20

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'free', label: 'Free Agents' },
  { id: 'teams', label: 'Teams' },
  { id: 'unverified', label: 'Pending Attendance' },
  { id: 'gear-due', label: 'Gear Not Returned' },
  { id: 'incomplete', label: 'Incomplete Squads' },
]

const GEAR_ITEMS = [
  'Sports Kit',
  'Jersey & Bib',
  'Football',
  'Basketball',
  'Volleyball',
  'Rackets & Shuttles',
  'Protective Pads',
  'Track Kit',
]

export default function RosterManager({ compact = false }) {
  const { events, registrations, loading, error, refreshAll, applyLocalChange, notify } = useCampus()
  const [eventFilter, setEventFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [busyKey, setBusyKey] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [qrOpen, setQrOpen] = useState(false)

  useEffect(() => {
    setPage(1)
  }, [eventFilter, typeFilter, search])

  const eventTitleById = useMemo(() => {
    const map = {}
    events.forEach((e) => {
      map[e.id] = e.title
    })
    return map
  }, [events])

  const eventMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events])

  const squadCounts = useMemo(() => {
    const map = new Map()
    registrations.forEach((r) => {
      if (r.is_free_agent) return
      const keyName = r.team_code || r.team_name
      if (!keyName) return
      const key = `${r.event_id}::${keyName}`
      map.set(key, (map.get(key) || 0) + 1)
    })
    return map
  }, [registrations])

  const getSquadShortfall = useCallback(
    (reg) => {
      if (reg.is_free_agent) return null
      const keyName = reg.team_code || reg.team_name
      if (!keyName) return null
      const teamSize = Number(eventMap.get(reg.event_id)?.team_size || 1)
      if (teamSize <= 1) return null
      const count = squadCounts.get(`${reg.event_id}::${keyName}`) || 1
      if (count >= teamSize) return null
      return { count, target: teamSize }
    },
    [eventMap, squadCounts]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return registrations.filter((r) => {
      if (eventFilter !== 'all' && r.event_id !== eventFilter) return false
      if (typeFilter === 'free' && !r.is_free_agent) return false
      if (typeFilter === 'teams' && (!r.team_name || r.is_free_agent)) return false
      if (typeFilter === 'unverified' && r.attendance_verified) return false
      if (typeFilter === 'gear-due' && (r.gear_returned || !r.attendance_verified)) return false
      if (typeFilter === 'incomplete' && !getSquadShortfall(r)) return false
      if (
        q &&
        !`${r.student_name} ${r.roll_no} ${r.team_name || ''} ${r.team_code || ''} ${r.gear_item || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false
      }
      return true
    })
  }, [registrations, eventFilter, typeFilter, search, getSquadShortfall])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  async function toggleAttendance(reg) {
    setBusyKey(`${reg.id}:att`)
    setActionError(null)
    try {
      const nextVal = !reg.attendance_verified
      const updated = await callProtectedRpc('coordinator_set_attendance', {
        p_reg_id: reg.id,
        p_value: nextVal,
      })
      applyLocalChange('registrations', updated)
      notify(
        nextVal
          ? `Attendance verified for ${reg.student_name}. OD Slip marked VERIFIED.`
          : `Attendance verification removed for ${reg.student_name}.`,
        nextVal ? 'success' : 'info'
      )
    } catch (err) {
      setActionError(err.message || 'Could not update attendance.')
    } finally {
      setBusyKey(null)
    }
  }

  async function toggleGearReturned(reg) {
    setBusyKey(`${reg.id}:gear`)
    setActionError(null)
    try {
      const nextVal = !reg.gear_returned
      const updated = await callProtectedRpc('coordinator_set_gear', {
        p_reg_id: reg.id,
        p_value: nextVal,
      })
      applyLocalChange('registrations', updated)
      notify(
        nextVal
          ? `Gear marked as returned by ${reg.student_name}.`
          : `Gear return unmarked for ${reg.student_name}.`,
        nextVal ? 'success' : 'info'
      )
    } catch (err) {
      setActionError(err.message || 'Could not update gear status.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleIssueGear(reg, item) {
    if (!item) return
    setBusyKey(`${reg.id}:issue`)
    setActionError(null)
    try {
      const updated = await callProtectedRpc('coordinator_issue_gear', {
        p_reg_id: reg.id,
        p_item: item,
      })
      applyLocalChange('registrations', updated)
      notify(`Issued "${item}" to ${reg.student_name} (${reg.roll_no}).`, 'success')
    } catch (err) {
      setActionError(err.message || 'Could not issue gear item.')
    } finally {
      setBusyKey(null)
    }
  }

  function handleExport() {
    if (filtered.length === 0) {
      notify('No registrations to export for the selected filters.', 'info')
      return
    }
    exportRegistrationsCsv(filtered, eventTitleById)
    notify(`Exported ${filtered.length} registrations to CSV.`, 'success')
  }

  const verifiedInView = filtered.filter((r) => r.attendance_verified).length
  const gearReturnedInView = filtered.filter((r) => r.gear_returned).length

  return (
    <div className="space-y-6">
      <div className={`flex flex-col justify-between gap-4 sm:flex-row sm:items-center ${compact ? 'rounded-2xl border border-slate-800 bg-slate-900/60 p-5' : ''}`}>
        <div>
          {!compact ? (
            <h1 className="text-2xl font-bold text-white sm:text-3xl">Registrations &amp; Roster</h1>
          ) : null}
          <p className={`${compact ? '' : 'mt-1 '}text-sm text-slate-400`}>
            Scan QR passes or verify attendance, track issued gear items and returns, and export CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm font-bold text-emerald-300 hover:bg-emerald-500/20"
          >
            <QrCode className="h-4 w-4" />
            Scan QR Pass
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            <Download className="h-4 w-4" />
            Export CSV (1-Click)
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white focus:border-emerald-500 focus:outline-none sm:text-sm"
          >
            <option value="all">All Events ({registrations.length} entries)</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, roll no, team code, or gear..."
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none sm:text-sm md:col-span-2"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  typeFilter === f.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-400">
            {filtered.length} total · <span className="text-emerald-400">{verifiedInView} verified</span> ·{' '}
            <span className="text-sky-300">{gearReturnedInView} gear returned</span>
          </span>
        </div>
      </div>

      <ErrorBanner message={actionError || error} onRetry={refreshAll} />

      {loading ? (
        <LoadingState label="Loading student rosters..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No registrations match these filters"
          description="Try selecting a different event, clearing your search, or choosing a different category filter."
        />
      ) : (
        <div className="space-y-3">
          <div className="hidden grid-cols-12 gap-3 px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500 lg:grid">
            <span className="col-span-3">Student</span>
            <span className="col-span-2">Event</span>
            <span className="col-span-3">Team / Gear Item</span>
            <span className="col-span-4 text-right">Verify Attendance · Gear Returned</span>
          </div>

          {pageItems.map((reg) => {
            const attBusy = busyKey === `${reg.id}:att`
            const gearBusy = busyKey === `${reg.id}:gear`
            const issueBusy = busyKey === `${reg.id}:issue`
            const gearReturned = Boolean(reg.gear_returned)
            const shortfall = getSquadShortfall(reg)
            const gearOptions =
              reg.gear_item && !GEAR_ITEMS.includes(reg.gear_item)
                ? [reg.gear_item, ...GEAR_ITEMS]
                : GEAR_ITEMS

            return (
              <div
                key={reg.id}
                className="grid grid-cols-1 items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 lg:grid-cols-12 lg:px-5"
              >
                <div className="lg:col-span-3">
                  <p className="font-semibold text-white">{reg.student_name}</p>
                  <p className="font-mono text-xs text-emerald-300">
                    {reg.roll_no} <span className="text-slate-500">· {reg.department}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 lg:hidden">
                    {formatDateTime(reg.created_at)}
                  </p>
                </div>

                <div className="text-xs text-slate-300 lg:col-span-2">
                  <p className="line-clamp-2 font-medium">{eventTitleById[reg.event_id] || 'Event'}</p>
                  <p className="mt-0.5 hidden text-[11px] text-slate-500 lg:block">
                    {formatDateTime(reg.created_at)}
                  </p>
                </div>

                <div className="space-y-2 lg:col-span-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {reg.is_free_agent ? (
                      <Badge tone="amber">
                        <Sparkles className="h-3 w-3" /> Free Agent
                      </Badge>
                    ) : reg.team_name ? (
                      <div>
                        <p className="text-xs font-semibold text-slate-100">{reg.team_name}</p>
                        {reg.team_code ? (
                          <p className="font-mono text-[11px] text-emerald-300">{reg.team_code}</p>
                        ) : null}
                      </div>
                    ) : (
                      <Badge tone="sky">Solo Entry</Badge>
                    )}
                    {shortfall ? (
                      <Badge tone="amber">
                        <AlertTriangle className="h-3 w-3" /> Short {shortfall.count}/{shortfall.target}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`Gear item for ${reg.roll_no}`}
                      value={reg.gear_item || ''}
                      disabled={Boolean(busyKey)}
                      onChange={(e) => handleIssueGear(reg, e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-200 focus:border-sky-500 focus:outline-none"
                    >
                      <option value="" disabled>
                        {issueBusy ? 'Issuing...' : 'Issue gear item...'}
                      </option>
                      {gearOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(reg.gear_issued_at || reg.gear_returned_at) ? (
                    <p className="text-[10px] leading-snug text-slate-500">
                      {reg.gear_issued_at ? `Issued ${formatDateTime(reg.gear_issued_at)}` : ''}
                      {reg.gear_returned_at ? ` · Returned ${formatDateTime(reg.gear_returned_at)}` : ''}
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:col-span-4">
                  <button
                    type="button"
                    onClick={() => toggleAttendance(reg)}
                    disabled={Boolean(busyKey)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                      reg.attendance_verified
                        ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300'
                    }`}
                  >
                    {attBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : reg.attendance_verified ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <QrCode className="h-3.5 w-3.5" />
                    )}
                    {reg.attendance_verified ? 'Verified · Unmark' : 'Verify Attendance'}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleGearReturned(reg)}
                    disabled={Boolean(busyKey)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                      gearReturned
                        ? 'border border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                        : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-sky-500/50 hover:text-sky-300'
                    }`}
                  >
                    {gearBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <PackageCheck className="h-3.5 w-3.5" />
                    )}
                    {gearReturned ? 'Gear Returned' : 'Mark Gear Returned'}
                  </button>
                </div>
              </div>
            )
          })}

          {totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-400">
              <span>
                Showing <strong className="text-slate-200">{(currentPage - 1) * PAGE_SIZE + 1}</strong>–
                <strong className="text-slate-200">{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> of{' '}
                <strong className="text-slate-200">{filtered.length}</strong> entries
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <span className="px-2 font-semibold text-slate-200">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {qrOpen ? <QrScannerModal onClose={() => setQrOpen(false)} /> : null}
    </div>
  )
}
