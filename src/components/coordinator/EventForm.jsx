import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from '@/components/common/Modal'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'

function toLocalInputValue(isoString) {
  if (!isoString) return ''
  const d = new Date(isoString)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function EventForm({ initialEvent = null, onClose, inline = false }) {
  const { applyLocalChange, notify, session } = useCampus()
  const isEdit = Boolean(initialEvent)
  const myCollegeCode = session?.college_code || 'KSRCE'

  const [title, setTitle] = useState(initialEvent?.title || '')
  const [category, setCategory] = useState(initialEvent?.category || 'Outdoor')
  const [sportType, setSportType] = useState(initialEvent?.sport_type || '')
  const [eventDate, setEventDate] = useState(
    toLocalInputValue(
      initialEvent?.event_date || new Date(Date.now() + 86400000).toISOString()
    )
  )
  const [venue, setVenue] = useState(initialEvent?.venue || '')
  const [rules, setRules] = useState(initialEvent?.rules || '')
  const [maxSlots, setMaxSlots] = useState(initialEvent?.max_slots ?? 40)
  const [teamSize, setTeamSize] = useState(initialEvent?.team_size ?? 1)
  const [durationMinutes, setDurationMinutes] = useState(
    initialEvent?.duration_minutes ?? initialEvent?.metadata?.duration_minutes ?? 60
  )
  const [status, setStatus] = useState(initialEvent?.status || 'Open')
  const [isInterCollege, setIsInterCollege] = useState(
    Boolean(initialEvent?.is_inter_college)
  )
  const [format, setFormat] = useState(
    initialEvent?.metadata?.format || 'Knockout'
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    const parsedMax = Number(maxSlots)
    const parsedTeam = Number(teamSize)
    const registered = initialEvent?.registered_count || 0

    if (!title.trim() || !sportType.trim() || !venue.trim() || !eventDate) {
      setError('Please fill in title, sport, venue, and event date.')
      return
    }
    if (!Number.isFinite(parsedMax) || parsedMax < 1) {
      setError('Max slots must be at least 1.')
      return
    }
    if (parsedMax < registered) {
      setError(
        `Max slots cannot be lower than the ${registered} students already registered.`
      )
      return
    }
    if (!Number.isFinite(parsedTeam) || parsedTeam < 1) {
      setError('Team size must be at least 1 (use 1 for solo sports).')
      return
    }
    const parsedDuration = Number(durationMinutes)
    if (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 1440) {
      setError('Duration must be between 1 and 1440 minutes.')
      return
    }

    const payload = {
      title: title.trim(),
      category,
      sport_type: sportType.trim(),
      event_date: new Date(eventDate).toISOString(),
      venue: venue.trim(),
      rules: rules.trim(),
      max_slots: parsedMax,
      team_size: parsedTeam,
      duration_minutes: parsedDuration,
      status,
      college_code: isEdit
        ? initialEvent.college_code || myCollegeCode
        : myCollegeCode,
      is_inter_college: isInterCollege,
      metadata: {
        ...(initialEvent?.metadata || {}),
        format: format.trim() || 'Knockout',
      },
    }

    setSaving(true)
    try {
      const saved = await callProtectedRpc('coordinator_save_event', {
        p_event: {
          ...payload,
          id: isEdit ? initialEvent.id : undefined,
        },
      })

      applyLocalChange('events', saved)
      notify(
        isEdit ? 'Event updated successfully.' : 'New sports event published live!',
        'success'
      )
      onClose?.()
    } catch (err) {
      setError(err.message || 'Could not save event.')
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none'

  const formContent = (
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Event Title *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Inter-Department Cricket League"
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Sport Type *</label>
            <input
              type="text"
              value={sportType}
              onChange={(e) => setSportType(e.target.value)}
              placeholder="Cricket / Volleyball / Chess"
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              <option value="Outdoor">Outdoor</option>
              <option value="Indoor">Indoor</option>
              <option value="Athletics">Athletics</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Event Date &amp; Time *</label>
            <input
              type="datetime-local"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Venue *</label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Main Ground"
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Max Slots *</label>
            <input
              type="number"
              min={1}
              value={maxSlots}
              onChange={(e) => setMaxSlots(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Team Size (1 = Solo)
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={teamSize}
              onChange={(e) => setTeamSize(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Duration (minutes, for clash checks)</label>
            <input
              type="number"
              min={1}
              max={1440}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Match Format (metadata)</label>
            <input
              type="text"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              placeholder="Knockout / League / Swiss"
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Registration Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-violet-500/25 bg-violet-500/5 p-4 transition hover:border-violet-500/40">
          <div>
            <span className="block text-sm font-bold text-white">
              Open to All Colleges (Inter-College)
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-slate-400">
              Shows this event in every onboarded college&apos;s Student Portal with a purple INTER-COLLEGE badge.
            </span>
          </div>
          <input
            type="checkbox"
            aria-label="Open to All Colleges (Inter-College)"
            checked={isInterCollege}
            onChange={(e) => setIsInterCollege(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-violet-500"
          />
        </label>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-300">Rules</label>
          <textarea
            rows={3}
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            placeholder="Eligibility, equipment, match duration, reporting time..."
            className={inputClass}
          />
        </div>

        {error ? (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 sm:text-sm">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => onClose?.()}
            className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-slate-800"
          >
            {inline ? 'Reset Form' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {isEdit ? 'Save Changes' : 'Create Event'}
          </button>
        </div>
      </form>
  )

  if (inline) {
    return (
      <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
        {formContent}
      </div>
    )
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? 'Edit Sports Event' : 'Create Sports Event'}
      subtitle={isEdit ? `Editing: ${initialEvent.title}` : 'Publish live to your campus network'}
      maxWidth="max-w-2xl"
    >
      {formContent}
    </Modal>
  )
}
