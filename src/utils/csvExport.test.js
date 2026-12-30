import { describe, it, expect } from 'vitest'
import { buildRegistrationsCsv, CSV_HEADERS, csvEscape } from '@/utils/csvExport'

describe('csvEscape', () => {
  it('escapes double quotes, commas, newlines, and nullish values', () => {
    expect(csvEscape('plain')).toBe('"plain"')
    expect(csvEscape('A, "B"\nC')).toBe('"A, ""B""\nC"')
    expect(csvEscape(null)).toBe('""')
    expect(csvEscape(undefined)).toBe('""')
    expect(csvEscape(0)).toBe('"0"')
  })
})

describe('buildRegistrationsCsv', () => {
  it('emits BOM, CRLF rows, and gear columns with escaped values', () => {
    const rows = [
      {
        id: 'r1',
        student_name: 'Sharma, Aarav "Ace"',
        roll_no: '23CSE101',
        department: 'CSE',
        event_id: 'e1',
        team_name: 'Team One',
        team_code: 'T-1',
        is_free_agent: false,
        attendance_verified: true,
        gear_item: 'Jersey & Bib',
        gear_issued_at: '2026-12-20T09:00:00Z',
        gear_returned: true,
        gear_returned_at: '2026-12-20T12:00:00Z',
        created_at: '2026-12-19T08:00:00Z',
      },
      {
        id: 'r2',
        student_name: 'Solo Free',
        roll_no: '23ECE102',
        department: 'ECE',
        event_id: 'e2',
        team_name: '',
        team_code: '',
        is_free_agent: true,
        attendance_verified: false,
        gear_item: null,
        gear_issued_at: null,
        gear_returned: false,
        gear_returned_at: null,
        created_at: '2026-12-19T09:00:00Z',
      },
    ]

    const csv = buildRegistrationsCsv(rows, { e1: 'Football', e2: 'Kabaddi' })
    expect(csv.charCodeAt(0)).toBe(0xfeff)

    const lines = csv.split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toBe(`\uFEFF${CSV_HEADERS.map(csvEscape).join(',')}`)
    expect(CSV_HEADERS).toContain('Gear Item')
    expect(lines[1]).toContain('"Sharma, Aarav ""Ace"""')
    expect(lines[1]).toContain('"Jersey & Bib"')
    expect(lines[1]).toContain('"Team Member"')
    expect(lines[2]).toContain('"Free Agent"')
    expect(lines[2]).toContain('"Not Assigned"')
  })
})
