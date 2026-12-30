import { Crown, Medal, Trophy } from 'lucide-react'
import Badge from '@/components/common/Badge'
import { useCampus } from '@/hooks/useCampus'
import { computeLeaderboard } from '@/utils/leaderboard'
import { POINTS_SYSTEM } from '@/config/constants'

export default function Leaderboard({ compact = false }) {
  const { registrations, matches } = useCampus()
  const standings = computeLeaderboard(registrations, matches)

  if (compact) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-400">
          <span>Standings update automatically from live event registrations and match results.</span>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <Badge tone="emerald">Win: +{POINTS_SYSTEM.WIN} pts</Badge>
            <Badge tone="sky">Draw: +{POINTS_SYSTEM.DRAW} pts</Badge>
            <Badge tone="amber">Registration: +{POINTS_SYSTEM.VERIFIED_STUDENT} pts</Badge>
          </div>
        </div>
        <StandingsContent standings={standings} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/20 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300">
              <Trophy className="h-3.5 w-3.5" />
              Inter-Departmental Championship
            </span>
            <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">Department Leaderboard</h1>
            <p className="mt-1 text-sm text-slate-400">
              Live standings calculated automatically from match results and event participation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <Badge tone="emerald">Win: +{POINTS_SYSTEM.WIN} pts</Badge>
            <Badge tone="sky">Draw: +{POINTS_SYSTEM.DRAW} pts</Badge>
            <Badge tone="amber">Registration: +{POINTS_SYSTEM.VERIFIED_STUDENT} pts</Badge>
          </div>
        </div>
      </section>

      <StandingsContent standings={standings} />
    </div>
  )
}

function StandingsContent({ standings }) {
  return (
    <>
      {/* Top 3 podium-style cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {standings.slice(0, 3).map((row) => {
          const accent =
            row.rank === 1
              ? 'border-amber-400/40 from-amber-400/15 to-slate-900'
              : row.rank === 2
                ? 'border-slate-400/40 from-slate-400/10 to-slate-900'
                : 'border-orange-500/40 from-orange-500/10 to-slate-900'
          return (
            <div
              key={row.department}
              className={`rounded-3xl border bg-gradient-to-b p-5 ${accent}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
                  Rank #{row.rank}
                </span>
                {row.rank === 1 ? (
                  <Crown className="h-5 w-5 text-amber-400" />
                ) : (
                  <Medal
                    className={`h-5 w-5 ${row.rank === 2 ? 'text-slate-300' : 'text-orange-400'}`}
                  />
                )}
              </div>
              <p className="mt-2 text-3xl font-black text-white">{row.department}</p>
              <p className="mt-2 text-2xl font-bold text-emerald-400">
                {row.totalPoints}{' '}
                <span className="text-xs font-medium text-slate-400">pts</span>
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {row.wins}W · {row.draws}D · {row.losses}L · {row.registrationCount} registered
              </p>
            </div>
          )
        })}
      </div>

      {/* Full standings table */}
      <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900/80">
        <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-5 py-4">Rank</th>
              <th className="px-5 py-4">Department</th>
              <th className="px-5 py-4 text-center">W</th>
              <th className="px-5 py-4 text-center">D</th>
              <th className="px-5 py-4 text-center">L</th>
              <th className="px-5 py-4 text-center">Registrations</th>
              <th className="px-5 py-4 text-center">Match Pts</th>
              <th className="px-5 py-4 text-center">Participation Pts</th>
              <th className="px-5 py-4 text-right">Total Points</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {standings.map((row) => (
              <tr key={row.department} className="hover:bg-slate-800/30">
                <td className="px-5 py-4 font-bold text-slate-300">#{row.rank}</td>
                <td className="px-5 py-4 font-bold text-white">{row.department}</td>
                <td className="px-5 py-4 text-center text-emerald-400">{row.wins}</td>
                <td className="px-5 py-4 text-center text-sky-300">{row.draws}</td>
                <td className="px-5 py-4 text-center text-slate-400">{row.losses}</td>
                <td className="px-5 py-4 text-center text-slate-200">{row.registrationCount}</td>
                <td className="px-5 py-4 text-center text-slate-300">{row.matchPoints}</td>
                <td className="px-5 py-4 text-center text-slate-300">{row.participationPoints}</td>
                <td className="px-5 py-4 text-right">
                  <span className="inline-block rounded-lg bg-emerald-500/10 px-2.5 py-1 font-mono text-sm font-bold text-emerald-300">
                    {row.totalPoints}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
