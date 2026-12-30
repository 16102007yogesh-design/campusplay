import { describe, it, expect } from 'vitest'
import {
  buildEventShareText,
  eventsOverlap,
  findScheduleClashes,
  getEventAvailability,
  getEventDurationMinutes,
  getReadableError,
} from '@/utils/helpers'

const baseIso = '2026-12-20T10:00:00.000Z'

function makeEvent(id, startOffsetMinutes, durationMinutes, extra = {}) {
  return {
    id,
    title: `Event ${id}`,
    sport_type: 'Football',
    category: 'Outdoor',
    venue: 'Main Ground',
    max_slots: 30,
    registered_count: 5,
    team_size: 5,
    status: 'Open',
    event_date: new Date(new Date(baseIso).getTime() + startOffsetMinutes * 60000).toISOString(),
    duration_minutes: durationMinutes,
    ...extra,
  }
}

describe('getEventDurationMinutes', () => {
  it('uses duration_minutes, then metadata fallback, then 60', () => {
    expect(getEventDurationMinutes({ duration_minutes: 90 })).toBe(90)
    expect(getEventDurationMinutes({ metadata: { duration_minutes: 45 } })).toBe(45)
    expect(getEventDurationMinutes({ metadata: { match_minutes: 35 } })).toBe(35)
    expect(getEventDurationMinutes({})).toBe(60)
    expect(getEventDurationMinutes({ duration_minutes: -5 })).toBe(60)
    expect(getEventDurationMinutes({ duration_minutes: 5000 })).toBe(1440)
  })
})

describe('eventsOverlap and findScheduleClashes', () => {
  it('treats intervals as half-open [start, end)', () => {
    const a = makeEvent('a', 0, 60)
    const touching = makeEvent('b', 60, 60)
    const overlapping = makeEvent('c', 30, 60)
    const nested = makeEvent('d', 10, 10)

    expect(eventsOverlap(a, touching)).toBe(false)
    expect(eventsOverlap(touching, a)).toBe(false)
    expect(eventsOverlap(a, overlapping)).toBe(true)
    expect(eventsOverlap(a, nested)).toBe(true)
    expect(eventsOverlap(a, makeEvent('bad', 0, 60, { event_date: 'invalid' }))).toBe(false)
    expect(eventsOverlap(null, a)).toBe(false)
  })

  it('detects clashes only for the same normalized roll on overlapping different events', () => {
    const target = makeEvent('target', 30, 60)
    const other = makeEvent('other', 0, 60)
    const adjacent = makeEvent('adjacent', 90, 60)
    const events = [target, other, adjacent]

    const registrations = [
      { roll_no: '23cse101', event_id: 'other' },
      { roll_no: '23CSE101', event_id: 'adjacent' },
      { roll_no: '25ECE099', event_id: 'other' },
    ]

    const clashes = findScheduleClashes(' 23cse 101 ', 'target', registrations, events)
    expect(clashes.map((e) => e.id)).toEqual(['other'])
    expect(findScheduleClashes('', 'target', registrations, events)).toEqual([])
    expect(findScheduleClashes('23CSE101', 'missing', registrations, events)).toEqual([])
  })
})

describe('getEventAvailability', () => {
  it('labels events Open below 70%, Filling Fast at 70%+, and Full / Closed when full or closed', () => {
    expect(getEventAvailability(makeEvent('e1', 0, 60, { max_slots: 10, registered_count: 0 }))).toMatchObject({
      label: 'Open',
      canRegister: true,
    })
    expect(getEventAvailability(makeEvent('e2', 0, 60, { max_slots: 10, registered_count: 6 })).label).toBe('Open')
    expect(getEventAvailability(makeEvent('e3', 0, 60, { max_slots: 100, registered_count: 69 })).label).toBe('Open')

    const fast = getEventAvailability(makeEvent('e4', 0, 60, { max_slots: 10, registered_count: 7 }))
    expect(fast).toMatchObject({ label: 'Filling Fast', canRegister: true })
    expect(getEventAvailability(makeEvent('e5', 0, 60, { max_slots: 100, registered_count: 70 })).label).toBe('Filling Fast')

    const full = getEventAvailability(makeEvent('e6', 0, 60, { max_slots: 10, registered_count: 10 }))
    expect(full).toMatchObject({ label: 'Full / Closed', canRegister: false, slotsLeft: 0 })

    const closed = getEventAvailability(
      makeEvent('e7', 0, 60, { max_slots: 10, registered_count: 2, status: 'Closed' })
    )
    expect(closed).toMatchObject({ label: 'Full / Closed', canRegister: false, slotsLeft: 8 })
  })
})

describe('getReadableError', () => {
  it('maps known database error codes and prefixes to actionable messages', () => {
    expect(getReadableError({ code: '23505', message: 'duplicate key value' })).toMatch(/Duplicate registration blocked/)
    expect(getReadableError({ message: 'EVENT_FULL: no slots' })).toMatch(/slots for this event/)
    expect(getReadableError({ message: 'EVENT_CLOSED: closed' })).toMatch(/Registrations are closed/)
    expect(getReadableError({ message: 'SCHEDULE_CLASH: overlaps' })).toMatch(/Time clash/)
    expect(getReadableError({ message: 'FORBIDDEN: coordinator only' })).toMatch(/do not have permission/)
    expect(getReadableError({ message: 'INVALID_SESSION: revoked' })).toMatch(/session has expired/)
    expect(getReadableError({ code: '42501', message: 'row-level security' })).toMatch(/database security rules/)
    expect(getReadableError({ message: 'WEAK_PASSWORD: At least 6 characters' })).toBe('At least 6 characters')
    expect(getReadableError(null)).toMatch(/Something went wrong/)
  })
})

describe('buildEventShareText', () => {
  it('includes venue, duration, slots, and link', () => {
    const text = buildEventShareText(makeEvent('x', 0, 75, { metadata: { format: '7v7' } }), 'http://localhost:5173')
    expect(text).toContain('Event x')
    expect(text).toContain('Main Ground')
    expect(text).toContain('Duration: 75 min')
    expect(text).toContain('Slots Left: 25 of 30')
    expect(text).toContain('Match Format: 7v7')
    expect(text).toContain('http://localhost:5173')
  })
})
