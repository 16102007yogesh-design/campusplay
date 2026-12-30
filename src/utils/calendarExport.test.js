import { describe, it, expect } from 'vitest'
import { buildIcsContent, escapeIcsText } from '@/utils/calendarExport'

describe('escapeIcsText', () => {
  it('escapes backslashes, commas, semicolons, and newlines in RFC 5545 order', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne')
  })
})

describe('buildIcsContent', () => {
  it('produces CRLF-terminated VCALENDAR with correct DTSTART/DTEND duration math', () => {
    const ics = buildIcsContent({
      registration: {
        id: 'reg-123',
        student_name: 'Aarav, Sharma',
        roll_no: '23CSE101',
        department: 'CSE',
        attendance_verified: true,
      },
      event: {
        id: '11111111-1111-1111-1111-111111111101',
        title: 'Football; Finals',
        sport_type: 'Football',
        venue: 'Main, Ground',
        event_date: '2026-12-20T10:00:00Z',
        duration_minutes: 90,
      },
    })

    expect(ics).toContain('BEGIN:VCALENDAR\r\n')
    expect(ics).toContain('BEGIN:VEVENT\r\n')
    expect(ics).toContain('END:VEVENT\r\nEND:VCALENDAR\r\n')
    expect(ics).toContain('UID:reg-123@campusplay\r\n')
    expect(ics).toContain('DTSTART:20261220T100000Z\r\n')
    expect(ics).toContain('DTEND:20261220T113000Z\r\n')
    expect(ics).toContain('SUMMARY:Football\\; Finals (Football)\r\n')
    expect(ics).toContain('LOCATION:Main\\, Ground\r\n')
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n')
  })
})
