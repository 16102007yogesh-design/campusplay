import { useMemo, useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  Radio,
  ShieldCheck,
  Trophy,
} from 'lucide-react'
import Badge from '@/components/common/Badge'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import { SkeletonGrid } from '@/components/common/LoadingState'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import { formatDateTime } from '@/utils/helpers'

const VIEWS = ['All', 'Live', 'Upcoming', 'Completed']

function MatchCard({ match, event, canScore }) {
  const { applyLocalChange, notify } = useCampus()
  const [busy, setBusy] = useState(false)
  const [winnerChoice, setWinnerChoice] = useState('auto')
  const isLive = match.status === 'Live'
  const isCompleted = match.status === 'Completed'

  async function runRpc(fnName, args) {
    setBusy(true)
    try {
      const updated = await callProtectedRpc(fnName, args)
      applyLocalChange('matches', updated)
      return updated
    } catch (err) {
      notify(err.message || 'Could not update match.', 'error')
      return null
    } finally {
      setBusy(false)
    }
  }

  async function handlePlusOne(side) {
    await runRpc('coordinator_bump_score', { p_match_id: match.id, p_side: side })
  }

  async function handleStart() {
    const updated = await runRpc('coordinator_update_match', {
      p_match_id: match.id,
      p_status: 'Live',
    })
    if (updated) notify(`${match.team_a} vs ${match.team_b} is now LIVE!`, 'success')
  }

  async function handleMarkWinner() {
    const winnerParam = winnerChoice === 'auto' ? null : winnerChoice === '__draw__' ? 'Draw' : winnerChoice
    const updated = await runRpc('coordinator_update_match', {
      p_match_id: match.id,
      p_status: 'Completed',
      p_winner: winnerParam,
    })
    if (updated) {
      const winner = updated.winner || 'Draw'
      notify(
        winner === 'Draw'
          ? `${match.team_a} vs ${match.team_b} recorded as Draw.`
          : `Winner marked: ${winner}. Leaderboard updated!`,
        'success'
      )
    }
  }

  return (
    <div
      className={`flex flex-col justify-between rounded-3xl border p-5 transition ${
        isLive
          ? 'border-emerald-500/50 bg-gradient-to-b from-emerald-500/10 to-slate-900 shadow-lg shadow-emerald-500/10'
          : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-emerald-400">
            {event?.title || 'CampusPlay Match'}
          </span>
          <Badge
            tone={isLive ? 'rose' : isCompleted ? 'emerald' : 'sky'}
            pulse={isLive}
          >
            {isLive ? 'Live' : isCompleted ? 'Completed' : 'Upcoming'}
          </Badge>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <CalendarClock className="h-3 w-3" />
          {formatDateTime(match.match_time)}
          {event?.venue ? ` · ${event.venue}` : ''}
        </p>
      </div>

      <div className="my-6 space-y-3">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-950/80 px-4 py-3">
          <span
            className={`truncate text-sm font-bold sm:text-base ${
              isCompleted && match.winner === match.team_a
                ? 'text-emerald-300'
                : 'text-white'
            }`}
          >
            {match.team_a}
          </span>
          <span
            className={`font-mono text-2xl font-black sm:text-3xl ${
              isLive ? 'text-emerald-400' : 'text-white'
            }`}
          >
            {match.score_a ?? 0}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-950/80 px-4 py-3">
          <span
            className={`truncate text-sm font-bold sm:text-base ${
              isCompleted && match.winner === match.team_b
                ? 'text-emerald-300'
                : 'text-white'
            }`}
          >
            {match.team_b}
          </span>
          <span
            className={`font-mono text-2xl font-black sm:text-3xl ${
              isLive ? 'text-emerald-400' : 'text-white'
            }`}
          >
            {match.score_b ?? 0}
          </span>
        </div>
      </div>

      <div className="border-t border-slate-800/80 pt-3 text-xs">
        {isCompleted ? (
          <p className="flex items-center gap-1.5 font-semibold text-amber-300">
            <Trophy className="h-3.5 w-3.5" />
            {match.winner === 'Draw' ? 'Result: Draw' : `Winner: ${match.winner}`}
          </p>
        ) : isLive ? (
          <p className="flex items-center gap-1.5 font-semibold text-emerald-400">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            Live scoring in progress
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Scheduled — check back for live updates
          </p>
        )}
      </div>

      {canScore && !isCompleted ? (
        <div className="mt-4 space-y-2.5 rounded-2xl border border-emerald-500/20 bg-slate-950/80 p-3">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            Coordinator Live Controls
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handlePlusOne('a')}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500 px-2.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              +1 Team A
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handlePlusOne('b')}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-500 px-2.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              +1 Team B
            </button>
          </div>

          {match.status === 'Scheduled' ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleStart}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
            >
              <Play className="h-3 w-3" />
              Start Match (Go Live)
            </button>
          ) : null}

          <div className="flex flex-col gap-2 pt-1">
            <select
              value={winnerChoice}
              onChange={(e) => setWinnerChoice(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-[11px] text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="auto">Auto (higher score wins)</option>
              <option value={match.team_a}>{match.team_a} wins</option>
              <option value={match.team_b}>{match.team_b} wins</option>
              <option value="__draw__">Draw</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={handleMarkWinner}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              <Trophy className="h-3.5 w-3.5" />
              Mark Winner
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default function LiveMatchCenter({ session = null }) {
  const { events, matches, loading, error, refreshAll } = useCampus()
  const [view, setView] = useState('All')
  const canScore = session?.role === 'coordinator'

  const eventMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events])

  const grouped = useMemo(() => {
    const live = []
    const upcoming = []
    const completed = []
    matches.forEach((m) => {
      if (m.status === 'Live') live.push(m)
      else if (m.status === 'Completed') completed.push(m)
      else upcoming.push(m)
    })
    completed.sort((a, b) => new Date(b.match_time) - new Date(a.match_time))
    upcoming.sort((a, b) => new Date(a.match_time) - new Date(b.match_time))
    return { Live: live, Upcoming: upcoming, Completed: completed }
  }, [matches])

  const sections = view === 'All' ? ['Live', 'Upcoming', 'Completed'] : [view]

  const titles = {
    Live: 'Live Now',
    Upcoming: 'Upcoming Fixtures',
    Completed: 'Completed Matches',
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-300">
            <Radio className="h-3.5 w-3.5" />
            Realtime Scoreboard · Live Campus Feed
          </span>
          <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">Live &amp; Leaderboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            {canScore
              ? 'Coordinator mode: use +1 Team A / +1 Team B and Mark Winner on match cards. Scores stream live to all devices.'
              : 'Follow live goals, points, and match winners synced in real time — student view is read-only.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {VIEWS.map((tab) => {
            const count =
              tab === 'All'
                ? matches.length
                : grouped[tab]?.length || 0
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setView(tab)}
                className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  view === tab
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {tab} ({count})
              </button>
            )
          })}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={refreshAll} />

      {loading ? (
        <SkeletonGrid count={3} />
      ) : matches.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No matches scheduled yet"
          description={
            canScore
              ? 'Generate fixtures from Coordinator Dashboard -> Auto-Fixtures to populate live matches.'
              : 'Fixtures will appear here once the sports coordinator generates draws.'
          }
        />
      ) : (
        sections.map((section) => {
          const list = grouped[section] || []
          return (
            <section key={section} className="space-y-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
                {section === 'Live' ? (
                  <Radio className="h-4 w-4 text-rose-400" />
                ) : section === 'Completed' ? (
                  <Trophy className="h-4 w-4 text-amber-400" />
                ) : (
                  <CalendarClock className="h-4 w-4 text-sky-400" />
                )}
                {titles[section]}
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
                  {list.length}
                </span>
              </h2>

              {list.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-6 text-center text-xs text-slate-400">
                  No {section.toLowerCase()} matches right now.
                </div>
              ) : (
                <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {list.map((match) => (
                    <MatchCard
                      key={match.id}
                      match={match}
                      event={eventMap.get(match.event_id)}
                      canScore={canScore}
                    />
                  ))}
                </div>
              )}
            </section>
          )
        })
      )}
    </div>
  )
}
