import { useState } from 'react'
import { Archive, Trophy } from 'lucide-react'
import LiveMatchCenter from '@/components/public/LiveMatchCenter'
import Leaderboard from '@/components/public/Leaderboard'
import DigitalArchive from '@/components/public/DigitalArchive'

export default function LiveAndLeaderboard({ session }) {
  const [view, setView] = useState('live')

  return (
    <div className="space-y-8">
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/80 p-1.5">
        <button
          type="button"
          onClick={() => setView('live')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            view === 'live' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Trophy className="h-3.5 w-3.5" />
          Live &amp; Leaderboard
        </button>
        <button
          type="button"
          onClick={() => setView('archive')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            view === 'archive' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Archive className="h-3.5 w-3.5" />
          Digital Archive
        </button>
      </div>

      {view === 'archive' ? (
        <DigitalArchive />
      ) : (
        <div className="space-y-10">
          <LiveMatchCenter session={session} />

          <div className="flex items-center gap-4 pt-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                Inter-Departmental Cup Leaderboard
              </h2>
              <p className="text-xs text-slate-400">
                Auto-calculated standings across CSE, ECE, MECH, IT, and AIDS from registrations and match wins.
              </p>
            </div>
          </div>

          <Leaderboard compact />
        </div>
      )}
    </div>
  )
}
