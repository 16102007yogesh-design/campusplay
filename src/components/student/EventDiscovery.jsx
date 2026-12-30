import { useMemo, useState } from 'react'
import { Search, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import EventCard from './EventCard'
import RegistrationModal from './RegistrationModal'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import { SkeletonGrid } from '@/components/common/LoadingState'
import { useCampus } from '@/hooks/useCampus'
import { CATEGORIES } from '@/config/constants'

export default function EventDiscovery({ onNavigateTab, session }) {
  const { events, matches, loading, error, refreshAll, refreshing, notify } = useCampus()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [selectedEvent, setSelectedEvent] = useState(null)

  function handleRegisterClick(event) {
    if (session?.role === 'coordinator') {
      notify('Coordinators cannot register as players. Use a student account to register for an event.', 'info')
      return
    }
    setSelectedEvent(event)
  }

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return events.filter((event) => {
      const matchesCategory = category === 'All' || event.category === category
      const matchesSearch =
        !q ||
        event.title.toLowerCase().includes(q) ||
        event.sport_type.toLowerCase().includes(q) ||
        event.venue.toLowerCase().includes(q) ||
        (event.rules || '').toLowerCase().includes(q)
      return matchesCategory && matchesSearch
    })
  }, [events, category, search])

  const liveCount = matches.filter((m) => m.status === 'Live').length

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Inter-Departmental Championship
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
              Play for your <span className="text-emerald-400">department.</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-400 sm:text-base">
              Discover outdoor, indoor, and athletics events. Register in one tap, grab your digital QR entry pass, and track live championship scores.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:min-w-[320px]">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-center">
              <p className="text-2xl font-bold text-white">{events.length}</p>
              <p className="text-[11px] text-slate-400">Events</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-center">
              <p className="text-2xl font-bold text-emerald-400">{liveCount}</p>
              <p className="text-[11px] text-slate-400">Live Now</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-center">
              <p className="text-2xl font-bold text-white">
                {events.reduce((sum, e) => sum + (e.registered_count || 0), 0)}
              </p>
              <p className="text-[11px] text-slate-400">Entries</p>
            </div>
          </div>
        </div>
      </section>

      {/* Search + Category Filter Chips */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 md:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, sports, or venues..."
              className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-500" />
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  category === cat
                    ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      <ErrorBanner message={error} onRetry={refreshAll} />

      {loading ? (
        <SkeletonGrid count={6} />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching events found"
          description={
            events.length === 0
              ? 'The sports coordinator hasn’t published events yet. Check back soon!'
              : 'Try a different keyword or category filter to find your sport.'
          }
          action={
            search || category !== 'All' ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setCategory('All')
                }}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-slate-700"
              >
                Clear filters
              </button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Showing <strong className="text-slate-200">{filteredEvents.length}</strong> of{' '}
              {events.length} events
            </span>
            {refreshing ? <span className="text-emerald-400">Syncing live...</span> : null}
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                session={session}
                onRegister={handleRegisterClick}
              />
            ))}
          </div>
        </>
      )}

      {selectedEvent ? (
        <RegistrationModal
          event={events.find((e) => e.id === selectedEvent.id) || selectedEvent}
          session={session}
          onClose={() => setSelectedEvent(null)}
          onGoToPasses={() => {
            setSelectedEvent(null)
            onNavigateTab('passes')
          }}
        />
      ) : null}
    </div>
  )
}
