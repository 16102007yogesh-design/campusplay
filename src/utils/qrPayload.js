import { normalizeRoll } from '@/utils/helpers'

export function buildPassQrValue(registration, eventId = registration?.event_id) {
  return `CAMPUSPLAY|${normalizeRoll(registration?.roll_no)}|${eventId || ''}`
}

export function parseQrPayload(rawText) {
  const raw = String(rawText || '').trim()
  if (!raw) return null

  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && (parsed.roll_no || parsed.roll)) {
        const roll = normalizeRoll(parsed.roll_no || parsed.roll)
        if (roll.length >= 4) return { roll, eventId: parsed.event_id || null }
      }
    } catch {
      return null
    }
  }

  if (raw.toUpperCase().startsWith('CAMPUSPLAY|')) {
    const parts = raw.split('|')
    const roll = normalizeRoll(parts[1])
    if (roll.length < 4) return null
    return { roll, eventId: parts[2] || null }
  }

  const compact = normalizeRoll(raw)
  if (compact.length >= 4 && /^[A-Z0-9]+$/.test(compact)) {
    return { roll: compact, eventId: null }
  }
  return null
}
