import { useState } from 'react'
import {
  CalendarPlus,
  Dices,
  Megaphone,
  PackageCheck,
  PlusCircle,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react'
import EventForm from './EventForm'
import EventManager from './EventManager'
import RosterManager from './RosterManager'
import FixtureGenerator from './FixtureGenerator'
import LiveScoreUpdater from './LiveScoreUpdater'
import AnnouncementBroadcaster from './AnnouncementBroadcaster'
import { useCampus } from '@/hooks/useCampus'

const SECTIONS = [
  { id: 'events', label: 'Create & Manage Events', icon: CalendarPlus },
  { id: 'roster', label: 'Registrations & Roster', icon: Users },
  { id: 'fixtures', label: 'Auto-Fixtures', icon: Dices },
  { id: 'scores', label: 'Live Scoring', icon: Radio },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
]

export default function CoordinatorDashboard({ session }) {
  const { events, registrations, matches } = useCampus()
  const [section, setSection] = useState('events')
  const [formKey, setFormKey] = useState(0)

  const totalRegistrations = registrations.length
  const verifiedCount = registrations.filter((r) => r.attendance_verified).length
  const gearReturnedCount = registrations.filter((r) => r.gear_returned).length
  const liveCount = matches.filter((m) => m.status === 'Live').length

  const stats = [
    { label: 'Total Registrations', value: totalRegistrations, color: 'text-white', target: 'roster' },
    { label: 'Attendance Verified', value: verifiedCount, color: 'text-emerald-400', target: 'roster' },
    { label: 'Gear Returned', value: gearReturnedCount, color: 'text-sky-300', target: 'roster' },
    { label: 'Live Matches Now', value: liveCount, color: 'text-rose-300', target: 'scores' },
  ]

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Coordinator Command Center
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Coordinator Dashboard
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">
              Welcome, {session?.full_name || session?.name || 'Coordinator'} · Live updates for your college campus.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSection('events')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 sm:text-sm"
            >
              <PlusCircle className="h-4 w-4" />
              Create New Event
            </button>
            <button
              type="button"
              onClick={() => setSection('roster')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 sm:text-sm"
            >
              <PackageCheck className="h-4 w-4 text-emerald-400" />
              Roster, Gear &amp; CSV
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setSection(s.target)}
              className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-left transition hover:border-emerald-500/40"
            >
              <p className={`text-2xl font-black sm:text-3xl ${s.color}`}>{s.value}</p>
              <p className="mt-1 text-xs font-medium text-slate-400">{s.label}</p>
            </button>
          ))}
        </div>
      </section>

      <div className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70 p-2">
        {SECTIONS.map((item) => {
          const Icon = item.icon
          const active = section === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
                active
                  ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {item.id === 'roster' ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    active ? 'bg-slate-950/15 text-slate-950' : 'bg-slate-800 text-emerald-300'
                  }`}
                >
                  {totalRegistrations}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {section === 'events' ? (
        <div className="space-y-8">
          <section className="space-y-3">
            <div className="flex items-center gap-2.5 px-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <CalendarPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Create New Event Form</h2>
                <p className="text-xs text-slate-400">
                  Publish sports events to students at your college in real time.
                </p>
              </div>
            </div>
            <EventForm
              key={formKey}
              inline
              onClose={() => setFormKey((k) => k + 1)}
            />
          </section>

          <section className="space-y-3 border-t border-slate-800 pt-6">
            <p className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Published Events ({events.length}) — Edit or Lock Registrations
            </p>
            <EventManager />
          </section>
        </div>
      ) : null}

      {section === 'roster' ? <RosterManager compact /> : null}
      {section === 'fixtures' ? <FixtureGenerator /> : null}
      {section === 'scores' ? <LiveScoreUpdater /> : null}
      {section === 'announcements' ? <AnnouncementBroadcaster /> : null}
    </div>
  )
}
