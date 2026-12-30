import { useState } from 'react'
import { Calendar, Loader2, Lock, MapPin, Pencil, Plus, Unlock, Users } from 'lucide-react'
import EventForm from './EventForm'
import Badge from '@/components/common/Badge'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import { SkeletonGrid } from '@/components/common/LoadingState'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import { formatDateTime, getEventAvailability } from '@/utils/helpers'

export default function EventManager() {
  const { events, loading, error, refreshAll, applyLocalChange, notify } = useCampus()
  const [showCreate, setShowCreate] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [togglingId, setTogglingId] = useState(null)
  const [actionError, setActionError] = useState(null)

  async function toggleEventStatus(event) {
    setTogglingId(event.id)
    setActionError(null)
    const nextStatus = event.status === 'Closed' ? 'Open' : 'Closed'
    try {
      const updated = await callProtectedRpc('coordinator_set_event_status', {
        p_event_id: event.id,
        p_status: nextStatus,
      })
      applyLocalChange('events', updated)
      notify(
        nextStatus === 'Closed'
          ? `Closed registrations for "${event.title}".`
          : `Reopened registrations for "${event.title}".`,
        nextStatus === 'Closed' ? 'info' : 'success'
      )
    } catch (err) {
      setActionError(err.message || 'Could not update event status.')
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Event Manager</h1>
          <p className="mt-1 text-sm text-slate-400">
            Create, edit, or close sports events for your college campus.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" />
          Create Event
        </button>
      </div>

      <ErrorBanner message={actionError || error} onRetry={refreshAll} />

      {loading ? (
        <SkeletonGrid count={3} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No sports events created yet"
          description="Click 'Create Event' to publish your first tournament."
          action={
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Create Event
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((event) => {
            const avail = getEventAvailability(event)
            const isClosed = event.status === 'Closed'
            return (
              <div
                key={event.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="slate">{event.category}</Badge>
                      <Badge tone={isClosed ? 'rose' : 'emerald'}>
                        {isClosed ? 'Closed' : 'Registrations Open'}
                      </Badge>
                      {event.is_inter_college ? (
                        <Badge tone="violet">INTER-COLLEGE</Badge>
                      ) : null}
                    </div>
                    <span className="text-xs font-semibold text-emerald-400">
                      {avail.slotsLeft} / {event.max_slots} slots left
                    </span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-white">{event.title}</h3>
                  <p className="text-xs font-medium text-slate-400">
                    {event.sport_type} · {event.team_size > 1 ? `Team of ${event.team_size}` : 'Solo'}
                    {event.metadata?.format ? ` · ${event.metadata.format}` : ''}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDateTime(event.event_date)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {event.venue}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      {event.registered_count} registered
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingEvent(event)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleEventStatus(event)}
                    disabled={togglingId === event.id}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                      isClosed
                        ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                    }`}
                  >
                    {togglingId === event.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isClosed ? (
                      <Unlock className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    {isClosed ? 'Reopen Registrations' : 'Close Registrations'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showCreate ? <EventForm onClose={() => setShowCreate(false)} /> : null}
      {editingEvent ? (
        <EventForm
          initialEvent={events.find((e) => e.id === editingEvent.id) || editingEvent}
          onClose={() => setEditingEvent(null)}
        />
      ) : null}
    </div>
  )
}
