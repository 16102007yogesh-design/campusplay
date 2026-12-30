import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarClock, Dices, Info, Layers, Sparkles, Trophy, Users } from 'lucide-react'
import Badge from '@/components/common/Badge'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import {
  formatDateTime,
  generateTeamCode,
  getFreeAgentsForEvent,
  getTeamsForEvent,
} from '@/utils/helpers'

function shuffle(items) {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export default function FixtureGenerator() {
  const { events, registrations, matches, refreshAll, notify } = useCampus()
  const [selectedEventId, setSelectedEventId] = useState('')
  const [format, setFormat] = useState('Knockout')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [byeNote, setByeNote] = useState('')

  const activeEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || events[0] || null,
    [events, selectedEventId]
  )

  const teams = useMemo(
    () => (activeEvent ? getTeamsForEvent(activeEvent.id, registrations) : []),
    [activeEvent, registrations]
  )

  const freeAgents = useMemo(
    () => (activeEvent ? getFreeAgentsForEvent(activeEvent.id, registrations) : []),
    [activeEvent, registrations]
  )

  const eventMatches = useMemo(
    () =>
      activeEvent
        ? matches
            .filter((m) => m.event_id === activeEvent.id)
            .sort((a, b) => new Date(a.match_time) - new Date(b.match_time))
        : [],
    [activeEvent, matches]
  )

  const isSolo = activeEvent ? activeEvent.team_size <= 1 : true

  // Preview of who will enter the draw before committing to the database.
  const previewEntries = useMemo(() => {
    if (!activeEvent) return []
    if (isSolo) {
      return registrations
        .filter((r) => r.event_id === activeEvent.id)
        .map((r) => ({
          label: `${r.student_name} (${r.roll_no})`,
          isNewSquad: false,
          memberIds: [r.id],
          isFreeAgent: r.is_free_agent,
        }))
    }

    const entries = teams.map((t) => ({
      label: t.teamName,
      code: t.teamCode,
      isNewSquad: false,
      memberIds: t.members.map((m) => m.id),
    }))

    const shuffledFree = shuffle(freeAgents)
    for (let i = 0; i < shuffledFree.length; i += activeEvent.team_size) {
      const chunk = shuffledFree.slice(i, i + activeEvent.team_size)
      const letter = String.fromCharCode(65 + Math.floor(i / activeEvent.team_size))
      entries.push({
        label: `Free Agents Squad ${letter}`,
        isNewSquad: true,
        memberIds: chunk.map((r) => r.id),
      })
    }
    return entries
  }, [activeEvent, isSolo, registrations, teams, freeAgents])

  const incompleteSquads = useMemo(() => {
    if (!activeEvent || isSolo) return []
    return previewEntries.filter((entry) => entry.memberIds.length < activeEvent.team_size)
  }, [activeEvent, isSolo, previewEntries])

  async function handleGenerate() {
    if (!activeEvent) return
    setError(null)
    setByeNote('')

    if (previewEntries.length < 2) {
      setError(
        `Need at least 2 participants to generate a draw — currently only ${previewEntries.length} ${
          isSolo ? 'player' : 'team'
        }. Register more players or keep Free Agents enabled.`
      )
      return
    }

    const scheduledCount = eventMatches.filter((m) => m.status === 'Scheduled').length
    if (scheduledCount > 0) {
      const ok = window.confirm(
        `This will replace the ${scheduledCount} existing "Scheduled" fixture(s) for "${activeEvent.title}" (Live and Completed matches are kept). Continue?`
      )
      if (!ok) return
    }

    setBusy(true)
    try {
      const usedCodes = new Set(registrations.map((r) => r.team_code).filter(Boolean))
      const squadsPayload = []
      const entryLabels = []

      for (const entry of previewEntries) {
        if (entry.isNewSquad) {
          let code = generateTeamCode()
          while (usedCodes.has(code)) code = generateTeamCode()
          usedCodes.add(code)
          squadsPayload.push({
            team_name: entry.label,
            team_code: code,
            member_ids: entry.memberIds,
          })
        }
        entryLabels.push(entry.label)
      }

      const draw = shuffle(entryLabels)
      const pairs = []
      let bye = null

      if (format === 'Knockout') {
        for (let i = 0; i < draw.length - 1; i += 2) {
          pairs.push([draw[i], draw[i + 1]])
        }
        if (draw.length % 2 === 1) {
          bye = draw[draw.length - 1]
          setByeNote(bye)
        }
      } else {
        for (let i = 0; i < draw.length; i += 1) {
          for (let j = i + 1; j < draw.length; j += 1) {
            pairs.push([draw[i], draw[j]])
          }
        }
      }

      const startMs = Math.max(
        new Date(activeEvent.event_date).getTime(),
        Date.now() + 10 * 60 * 1000
      )

      const matchRows = pairs.map(([team_a, team_b], idx) => ({
        team_a,
        team_b,
        match_time: new Date(startMs + idx * 30 * 60 * 1000).toISOString(),
      }))

      await callProtectedRpc('coordinator_generate_fixtures', {
        p_event_id: activeEvent.id,
        p_squads: squadsPayload,
        p_matches: matchRows,
        p_announcement_title: `Fixtures Released: ${activeEvent.title}`,
        p_announcement_message: `${matchRows.length} ${format} matches scheduled starting ${formatDateTime(
          new Date(startMs).toISOString()
        )}.${bye ? ` First-round bye: ${bye}.` : ''} Check Live Match Center!`,
      })

      await refreshAll()
      notify(
        `Generated ${matchRows.length} ${format} fixtures for "${activeEvent.title}"${
          freeAgents.length && !isSolo ? ` and placed ${freeAgents.length} free agents into squads` : ''
        }.`,
        'success'
      )
    } catch (err) {
      setError(err.message || 'Could not generate fixtures.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Auto-Fixture Generator</h1>
        <p className="mt-1 text-sm text-slate-400">
          Build Knockout or League draws automatically. Unassigned Free Agents are bundled into squads of the event&apos;s team size.
        </p>
      </div>

      <ErrorBanner message={error} onRetry={() => setError(null)} />

      {events.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No events available"
          description="Create a sports event first before generating fixtures."
        />
      ) : (
        <>
          <div className="grid gap-5 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-1">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">Select Event</label>
                <select
                  value={activeEvent?.id || ''}
                  onChange={(e) => {
                    setSelectedEventId(e.target.value)
                    setByeNote('')
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.sport_type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-300">Draw Format</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'Knockout', desc: 'Round 1 elimination' },
                    { id: 'League', desc: 'Round robin (all vs all)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormat(opt.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        format === opt.id
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <p className="text-xs font-bold">{opt.id}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3.5 text-xs leading-relaxed text-sky-100/80">
                <p className="flex items-center gap-1.5 font-semibold text-sky-300">
                  <Info className="h-3.5 w-3.5" /> How this works
                </p>
                {isSolo ? (
                  <p className="mt-1.5">
                    This is a solo event. Each registered student enters the draw individually. Free Agents in solo sports compete as regular individual entries.
                  </p>
                ) : (
                  <p className="mt-1.5">
                    Existing named teams are locked in. <strong>{freeAgents.length}</strong> free agent{freeAgents.length === 1 ? '' : 's'} will be auto-grouped into squads of{' '}
                    <strong>{activeEvent.team_size}</strong> players and saved with new join codes.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={busy || previewEntries.length < 2}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Dices className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
                {busy
                  ? 'Generating...'
                  : `Generate ${format} Draw (${previewEntries.length} ${isSolo ? 'players' : 'teams'})`}
              </button>
            </div>

            {/* Draw preview */}
            <div className="lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">Draw Pool Preview</h2>
                <div className="flex flex-wrap gap-2">
                  {isSolo ? (
                    <Badge tone="sky">{previewEntries.length} Individual Entries</Badge>
                  ) : (
                    <>
                      <Badge tone="emerald">{teams.length} Teams</Badge>
                      {freeAgents.length > 0 ? (
                        <Badge tone="amber">
                          <Sparkles className="h-3 w-3" /> {freeAgents.length} Free Agents
                        </Badge>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              {!isSolo && incompleteSquads.length > 0 ? (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>
                    <strong>Incomplete squad warning:</strong>{' '}
                    {incompleteSquads.map((s) => `${s.label} (${s.memberIds.length}/${activeEvent.team_size})`).join(', ')} — below the required team size of {activeEvent.team_size}. Add more players or Free Agents to fill them.
                  </span>
                </div>
              ) : null}

              {previewEntries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
                  No participants registered for this event yet.
                </div>
              ) : (
                <div className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {previewEntries.map((entry) => {
                    const shortSquad = !isSolo && entry.memberIds.length < activeEvent.team_size
                    return (
                      <div
                        key={entry.label}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                          shortSquad
                            ? 'border-amber-500/50 bg-amber-500/10 text-amber-100'
                            : entry.isNewSquad
                              ? 'border-amber-500/30 bg-amber-500/5 text-amber-100'
                              : 'border-slate-800 bg-slate-950 text-slate-200'
                        }`}
                      >
                        <span className="truncate font-medium">{entry.label}</span>
                        <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                          {shortSquad
                            ? `${entry.memberIds.length}/${activeEvent.team_size} short`
                            : entry.isNewSquad
                              ? `${entry.memberIds.length} free agents`
                              : entry.code || (isSolo ? 'Individual' : `${entry.memberIds.length} players`)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}

              {byeNote ? (
                <p className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-300">
                  <strong>{byeNote}</strong> receives a first-round bye (odd number of entries in Knockout).
                </p>
              ) : null}
            </div>
          </div>

          {/* Current fixtures for selected event */}
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-white">
              <CalendarClock className="h-4 w-4 text-emerald-400" />
              Fixtures for {activeEvent.title} ({eventMatches.length})
            </h2>
            {eventMatches.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No fixtures generated yet"
                description="Use the Auto-Fixture Generator above to create Knockout or League matchups for this event."
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {eventMatches.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <Badge
                        tone={
                          m.status === 'Live'
                            ? 'rose'
                            : m.status === 'Completed'
                              ? 'emerald'
                              : 'slate'
                        }
                        pulse={m.status === 'Live'}
                      >
                        {m.status}
                      </Badge>
                      <span className="text-slate-400">{formatDateTime(m.match_time)}</span>
                    </div>
                    <div className="mt-3 space-y-1.5 text-sm font-semibold text-white">
                      <p className="flex items-center justify-between gap-2">
                        <span className="truncate">{m.team_a}</span>
                        <span className="font-mono text-emerald-400">{m.score_a}</span>
                      </p>
                      <p className="flex items-center justify-between gap-2">
                        <span className="truncate">{m.team_b}</span>
                        <span className="font-mono text-emerald-400">{m.score_b}</span>
                      </p>
                    </div>
                    {m.winner ? (
                      <p className="mt-2 flex items-center gap-1 text-[11px] text-amber-300">
                        <Trophy className="h-3 w-3" /> Winner: {m.winner}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
