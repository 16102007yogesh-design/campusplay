import { DEPARTMENTS } from '@/config/constants'

const dateTimeFmt = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const shortTimeFmt = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDateTime(iso) {
  if (!iso) return '—'
  return dateTimeFmt.format(new Date(iso))
}

export function formatTime(iso) {
  if (!iso) return '—'
  return shortTimeFmt.format(new Date(iso))
}

export function timeAgo(iso) {
  if (!iso) return ''
  const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (diffSec < 60) return 'just now'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

// Derives live availability badge: Open, Filling Fast, or Full / Closed.
export function getEventAvailability(event) {
  const registered = event.registered_count ?? 0
  const maxSlots = event.max_slots ?? 0
  const slotsLeft = Math.max(0, maxSlots - registered)
  const percentFull =
    maxSlots > 0
      ? Math.min(100, Math.round((registered / maxSlots) * 100))
      : 100

  if (event.status === 'Closed') {
    return {
      label: 'Full / Closed',
      canRegister: false,
      slotsLeft,
      percentFull,
      badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      barClass: 'bg-rose-500',
    }
  }

  if (slotsLeft <= 0 || registered >= maxSlots) {
    return {
      label: 'Full / Closed',
      canRegister: false,
      slotsLeft: 0,
      percentFull: 100,
      badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      barClass: 'bg-rose-500',
    }
  }

  if (maxSlots > 0 && registered >= maxSlots * 0.7) {
    return {
      label: 'Filling Fast',
      canRegister: true,
      slotsLeft,
      percentFull,
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      barClass: 'bg-amber-400',
    }
  }

  return {
    label: 'Open',
    canRegister: true,
    slotsLeft,
    percentFull,
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    barClass: 'bg-emerald-500',
  }
}

// Generates a TEAM-XXXX code (4 unambiguous chars after the TEAM- prefix).
export function generateTeamCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let suffix = ''
  const randomValues = new Uint32Array(4)
  crypto.getRandomValues(randomValues)
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[randomValues[i] % chars.length]
  }
  return `TEAM-${suffix}`
}

export function normalizeRoll(value) {
  return (value || '').toUpperCase().replace(/\s+/g, '')
}

export function getEventDurationMinutes(event) {
  const raw =
    event?.duration_minutes ??
    event?.metadata?.duration_minutes ??
    event?.metadata?.match_minutes ??
    60
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.min(1440, n) : 60
}

export function eventsOverlap(a, b) {
  if (!a || !b) return false
  const startA = new Date(a.event_date).getTime()
  const startB = new Date(b.event_date).getTime()
  if (Number.isNaN(startA) || Number.isNaN(startB)) return false
  const endA = startA + getEventDurationMinutes(a) * 60000
  const endB = startB + getEventDurationMinutes(b) * 60000
  return startA < endB && startB < endA
}

export function findScheduleClashes(rollNo, currentEventId, registrations, events) {
  const cleanRoll = normalizeRoll(rollNo)
  if (!cleanRoll) return []

  const currentEvent = events.find((e) => e.id === currentEventId)
  if (!currentEvent) return []

  const otherEventIds = new Set(
    registrations
      .filter(
        (r) =>
          normalizeRoll(r.roll_no) === cleanRoll && r.event_id !== currentEventId
      )
      .map((r) => r.event_id)
  )

  return events.filter(
    (e) => otherEventIds.has(e.id) && eventsOverlap(e, currentEvent)
  )
}

export function getReadableError(error) {
  if (!error) return 'Something went wrong. Please try again.'
  const raw = error.message || String(error)
  if (error.code === '23505' || raw.includes('registrations_event_roll_unique') || raw.includes('Duplicate registration blocked')) {
    return 'Duplicate registration blocked: this roll number is already registered for this event.'
  }
  if (raw.includes('EVENT_FULL')) {
    return 'Registrations locked: all slots for this event have just filled up.'
  }
  if (raw.includes('EVENT_CLOSED')) {
    return 'Registrations are closed by the sports coordinator for this event.'
  }
  if (raw.includes('SCHEDULE_CLASH')) {
    return 'Time clash: this event overlaps with another event on your schedule. Please tick the acknowledgement box to continue.'
  }
  if (raw.includes('TEAM_FULL')) {
    return 'This team is already full. Choose another team or join as a Free Agent.'
  }
  if (raw.includes('MATCH_COMPLETED')) {
    return 'This match is already marked as completed.'
  }
  if (raw.includes('only open to students of its host college')) {
    return 'This event is only open to students of its host college.'
  }
  if (raw.includes('FORBIDDEN')) {
    return 'You do not have permission to perform this action with your current account role.'
  }
  if (raw.includes('INVALID_SESSION')) {
    return 'Your session has expired or is invalid. Please log in again.'
  }
  if (raw.includes('42501') || raw.toLowerCase().includes('permission denied') || raw.toLowerCase().includes('row-level security')) {
    return 'This action is protected by database security rules. Please log in with an authorized account.'
  }
  if (error.code === '42P01') {
    return 'Campus network data is not available yet. Please contact your campus administrator.'
  }
  if (raw.includes('Failed to fetch')) {
    return 'Network error: could not reach the CampusPlay server. Check your internet connection and try again.'
  }
  return raw.replace(/^[A-Z_]{3,}:\s*/, '')
}

// Groups team registrations for an event by team code (or name when code missing).
export function getTeamsForEvent(eventId, registrations) {
  const map = new Map()
  registrations
    .filter(
      (r) => r.event_id === eventId && !r.is_free_agent && (r.team_code || r.team_name)
    )
    .forEach((r) => {
      const key = r.team_code || `name:${r.team_name}`
      if (!map.has(key)) {
        map.set(key, {
          key,
          teamName: r.team_name || 'Unnamed Team',
          teamCode: r.team_code || '',
          members: [],
        })
      }
      map.get(key).members.push(r)
    })
  return Array.from(map.values())
}

export function getFreeAgentsForEvent(eventId, registrations) {
  return registrations.filter(
    (r) => r.event_id === eventId && r.is_free_agent === true
  )
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export function buildEventShareText(event, origin = '') {
  const avail = getEventAvailability(event)
  const duration = getEventDurationMinutes(event)
  const formatLabel = (event.team_size ?? 1) > 1 ? `Team of ${event.team_size}` : 'Solo'
  const lines = [
    'CAMPUSPLAY INTER-DEPARTMENTAL SPORTS CHAMPIONSHIP',
    `Event: ${event.title} (${event.sport_type})`,
    `Category: ${event.category} | Format: ${formatLabel} | Duration: ${duration} min`,
    `Date & Time: ${formatDateTime(event.event_date)}`,
    `Venue: ${event.venue}`,
    `Slots Left: ${avail.slotsLeft} of ${event.max_slots} (${avail.label === 'Open' || avail.label === 'Filling Fast' ? 'Registrations Open' : avail.label})`,
  ]
  if (event.metadata?.format) lines.push(`Match Format: ${event.metadata.format}`)
  if (event.rules) lines.push(`Rules: ${String(event.rules).slice(0, 180)}`)
  if (origin) lines.push(`Register on CampusPlay: ${origin}`)
  return lines.join('\n')
}

export function isValidDepartment(dept) {
  return DEPARTMENTS.includes(dept)
}
