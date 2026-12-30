import { getEventDurationMinutes } from '@/utils/helpers'

function pad2(n) {
  return String(n).padStart(2, '0')
}

function toIcsUtc(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(d.getTime())) throw new Error('Invalid date for calendar export.')
  return (
    `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`
  )
}

export function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

export function buildIcsContent({ registration, event }) {
  const start = new Date(event.event_date)
  const durationMs = getEventDurationMinutes(event) * 60000
  const end = new Date(start.getTime() + durationMs)
  const uid = `${registration.id || `${registration.roll_no}-${event.id}`}@campusplay`
  const summary = `${event.title} (${event.sport_type})`
  const description = [
    `CampusPlay Sports Event`,
    `Student: ${registration.student_name}`,
    `Roll No: ${registration.roll_no}`,
    `Department: ${registration.department}`,
    `Attendance Status: ${registration.attendance_verified ? 'Verified' : 'Pending verification'}`,
    `Venue: ${event.venue}`,
  ].join('\n')

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CampusPlay//College Sports Hub//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(event.venue || '')}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return `${lines.join('\r\n')}\r\n`
}

export function downloadEventIcs({ registration, event }) {
  const ics = buildIcsContent({ registration, event })
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `campusplay-${String(registration.roll_no).toLowerCase()}-${event.id.slice(0, 8)}.ics`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
