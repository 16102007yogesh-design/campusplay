import { useMemo, useState } from 'react'
import { Loader2, Play, Plus, Radio, Trophy } from 'lucide-react'
import Badge from '@/components/common/Badge'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import { formatDateTime } from '@/utils/helpers'

const STATUS_TABS = ['All', 'Live', 'Scheduled', 'Completed']

export default function LiveScoreUpdater() {
  const { events, matches, loading, error, refreshAll, applyLocalChange, notify } = useCampus()
  const [eventFilter, setEventFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('All')
  const [busyId, setBusyId] = useState(null)
  const [winnerChoice, setWinnerChoice] = useState({})
  const [actionError, setActionError] = useState(null)

  const eventMap = useMemo(
    () => new Map(events.map((e) => [e.id, e])),
    [events]
  )

  const filteredMatches = useMemo(() => {
    const order = { Live: 0, Scheduled: 1, Completed: 2 }
    return matches
      .filter((m) => {
        if (eventFilter !== 'all' && m.event_id !== eventFilter) return false
        if (statusFilter !== 'All' && m.status !== statusFilter) return false
        return true
      })
      .sort((a, b) => {
        const diff = (order[a.status] ?? 3) - (order[b.status] ?? 3)
        if (diff !== 0) return diff
        return new Date(a.match_time) - new Date(b.match_time)
      })
  }, [matches, eventFilter, statusFilter])

  async function runRpc(fnName, args) {
    const matchId = args.p_match_id
    setBusyId(matchId)
    setActionError(null)
    try {
      const updated = await callProtectedRpc(fnName, args)
      applyLocalChange('matches', updated)
      return updated
    } catch (err) {
      setActionError(err.message || 'Score update failed.')
      return null
    } finally {
      setBusyId(null)
    }
  }

  async function handlePlusOne(match, side) {
    await runRpc('coordinator_bump_score', { p_match_id: match.id, p_side: side })
  }

  async function handleStart(match) {
    const updated = await runRpc('coordinator_update_match', {
      p_match_id: match.id,
      p_status: 'Live',
    })
    if (updated) notify(`Match started: ${match.team_a} vs ${match.team_b} is now LIVE!`, 'success')
  }

  async function handleMarkWinner(match) {
    const choice = winnerChoice[match.id] || 'auto'
    const winnerParam = choice === 'auto' ? null : choice === '__draw__' ? 'Draw' : choice

    const updated = await runRpc('coordinator_update_match', {
      p_match_id: match.id,
      p_status: 'Completed',
      p_winner: winnerParam,
    })
    if (updated) {
      const winner = updated.winner || 'Draw'
      notify(
        winner === 'Draw'
          ? `${match.team_a} vs ${match.team_b} ended in a Draw. Standings updated!`
          : `Winner declared: ${winner}. Championship leaderboard updated!`,
        'success'
      )
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Live Score &amp; Result Updater</h1>
        <p className="mt-1 text-sm text-slate-400">
          Tap +1 for ground scoring — updates stream live to every spectator on campus.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:flex-row md:items-center md:justify-between">
        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white focus:border-emerald-500 focus:outline-none sm:text-sm md:max-w-sm"
        >
          <option value="all">All Events</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={actionError || error} onRetry={refreshAll} />

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : filteredMatches.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No matches found"
          description="Generate fixtures from the Auto-Fixture tab or change the status filter."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredMatches.map((match) => {
            const ev = eventMap.get(match.event_id)
            const isCompleted = match.status === 'Completed'
            const isBusy = busyId === match.id
            const choice = winnerChoice[match.id] || 'auto'

            return (
              <div
                key={match.id}
                className={`rounded-3xl border p-5 transition ${
                  match.status === 'Live'
                    ? 'border-emerald-500/40 bg-slate-900 shadow-lg shadow-emerald-500/5'
                    : 'border-slate-800 bg-slate-900/80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="line-clamp-1 text-xs font-semibold text-emerald-400">
                    {ev?.title || 'Match'}
                  </span>
                  <Badge
                    tone={
                      match.status === 'Live'
                        ? 'rose'
                        : match.status === 'Completed'
                          ? 'emerald'
                          : 'slate'
                    }
                    pulse={match.status === 'Live'}
                  >
                    {match.status}
                  </Badge>
                </div>

                <p className="mt-2 text-[11px] text-slate-400">
                  {formatDateTime(match.match_time)}
                </p>

                {/* Scoreboard */}
                <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl bg-slate-950 p-4">
                  <div className="text-center">
                    <p className="line-clamp-2 text-xs font-semibold text-slate-200 sm:text-sm">
                      {match.team_a}
                    </p>
                    <p className="mt-2 font-mono text-3xl font-bold text-white sm:text-4xl">
                      {match.score_a || 0}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-600">VS</span>
                  <div className="text-center">
                    <p className="line-clamp-2 text-xs font-semibold text-slate-200 sm:text-sm">
                      {match.team_b}
                    </p>
                    <p className="mt-2 font-mono text-3xl font-bold text-white sm:text-4xl">
                      {match.score_b || 0}
                    </p>
                  </div>
                </div>

                {isCompleted ? (
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3.5 py-2.5 text-xs text-emerald-300">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      {match.winner === 'Draw' ? 'Match Drawn' : `Winner: ${match.winner}`}
                    </span>
                    <span className="text-emerald-200/70">Points awarded</span>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePlusOne(match, 'a')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        Team A
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePlusOne(match, 'b')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        Team B
                      </button>
                    </div>

                    {match.status === 'Scheduled' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStart(match)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start Match (Set Live)
                      </button>
                    ) : null}

                    <div className="flex flex-col gap-2 border-t border-slate-800 pt-3 sm:flex-row">
                      <select
                        value={choice}
                        onChange={(e) =>
                          setWinnerChoice((prev) => ({ ...prev, [match.id]: e.target.value }))
                        }
                        className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="auto">Auto (higher score wins)</option>
                        <option value={match.team_a}>{match.team_a} wins</option>
                        <option value={match.team_b}>{match.team_b} wins</option>
                        <option value="__draw__">Draw (5 pts each)</option>
                      </select>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleMarkWinner(match)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        Mark Winner
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
