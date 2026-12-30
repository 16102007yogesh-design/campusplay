import { describe, it, expect } from 'vitest'
import { buildPassQrValue, parseQrPayload } from '@/utils/qrPayload'

describe('buildPassQrValue', () => {
  it('normalizes the roll number into CAMPUSPLAY|roll|eventId format', () => {
    expect(buildPassQrValue({ roll_no: '23cse 101', event_id: 'evt-1' })).toBe('CAMPUSPLAY|23CSE101|evt-1')
  })
})

describe('parseQrPayload', () => {
  it('parses canonical pipe format and roundtrips buildPassQrValue', () => {
    const value = buildPassQrValue({ roll_no: '25ece042', event_id: 'evt-9' })
    expect(parseQrPayload(value)).toEqual({ roll: '25ECE042', eventId: 'evt-9' })
    expect(parseQrPayload('CAMPUSPLAY|23CSE101|')).toEqual({ roll: '23CSE101', eventId: null })
  })

  it('parses JSON pass payloads with roll_no or roll keys', () => {
    expect(parseQrPayload('{"roll_no":"25cse042","event_id":"evt-2"}')).toEqual({ roll: '25CSE042', eventId: 'evt-2' })
    expect(parseQrPayload('{"roll":"23MECH01"}')).toEqual({ roll: '23MECH01', eventId: null })
  })

  it('falls back to compact alphanumeric roll numbers and rejects garbage', () => {
    expect(parseQrPayload('23cse101')).toEqual({ roll: '23CSE101', eventId: null })
    expect(parseQrPayload('{"broken":')).toBeNull()
    expect(parseQrPayload('CAMPUSPLAY|ab|evt')).toBeNull()
    expect(parseQrPayload('https://example.com/abc')).toBeNull()
    expect(parseQrPayload('')).toBeNull()
    expect(parseQrPayload(null)).toBeNull()
  })
})
