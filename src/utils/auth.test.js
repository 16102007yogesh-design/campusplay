import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  clearSession,
  getStoredSession,
  getStoredToken,
  normalizeSession,
  saveSession,
} from '@/utils/auth'
import {
  AUTH_STORAGE_KEY,
  COLLEGE_CODE_STORAGE_KEY,
  COLLEGE_NAME_STORAGE_KEY,
  ROLE_STORAGE_KEY,
  SESSION_TOKEN_STORAGE_KEY,
} from '@/config/constants'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  }
}

const originalLocalStorage = globalThis.localStorage
let storage

beforeEach(() => {
  storage = createMemoryStorage()
  globalThis.localStorage = storage
})

afterEach(() => {
  if (originalLocalStorage === undefined) {
    delete globalThis.localStorage
  } else {
    globalThis.localStorage = originalLocalStorage
  }
})

describe('normalizeSession', () => {
  it('normalizes valid student and coordinator payloads and rejects invalid ones', () => {
    const student = normalizeSession({ id: 'u1', role: 'student', full_name: ' Aarav ', roll_no: '23cse101' })
    expect(student).toMatchObject({ role: 'student', full_name: 'Aarav', roll_no: '23CSE101', department: 'CSE' })

    const coord = normalizeSession({ role: 'coordinator', name: 'Prof. Rao', identifier: 'admin001' })
    expect(coord).toMatchObject({ role: 'coordinator', roll_no: 'ADMIN001' })

    expect(normalizeSession({ role: 'admin', full_name: 'X', roll_no: 'X1' })).toBeNull()
    expect(normalizeSession(null)).toBeNull()
  })
})

describe('session storage roundtrip', () => {
  const user = { id: 'u1', role: 'student', full_name: 'Aarav Sharma', roll_no: '23cse101', department: 'ECE' }

  it('stores and restores both user and server session token', () => {
    storage.setItem('campusplay:role', 'coordinator')
    const saved = saveSession({ ok: true, user, token: 'token-abc' })
    expect(saved.token).toBe('token-abc')
    expect(saved.roll_no).toBe('23CSE101')
    expect(getStoredToken()).toBe('token-abc')
    expect(getStoredSession()).toEqual(saved)
    expect(storage.getItem('campusplay:role')).toBeNull()
    expect(storage.getItem('campusplay:lastRollNo')).toBe('23CSE101')
  })

  it('supports explicit token argument and validate_session style user payloads', () => {
    const saved = saveSession(user, 'token-explicit')
    expect(saved.token).toBe('token-explicit')
    expect(JSON.parse(storage.getItem(AUTH_STORAGE_KEY)).role).toBe('student')
  })

  it('rejects legacy stored user objects that lack a server token', () => {
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(normalizeSession(user)))
    expect(getStoredSession()).toBeNull()
  })

  it('throws on missing token or invalid user', () => {
    expect(() => saveSession({ user })).toThrow(/Missing server session token/)
    expect(() => saveSession({ role: 'hacker', full_name: 'Bad', roll_no: 'X' }, 't')).toThrow(/Invalid user/)
  })

  it('clearSession wipes stored credentials and token', () => {
    saveSession({ user, token: 'tok' })
    clearSession()
    expect(getStoredSession()).toBeNull()
    expect(getStoredToken()).toBeNull()
    expect(storage.getItem(SESSION_TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('persists literal role and college keys and clears them on logout', () => {
    const saved = saveSession(
      { user: { ...user, college_code: 'psgtech', college_name: 'PSG College of Technology' }, token: 'tok-psg' }
    )
    expect(saved.college_code).toBe('PSGTECH')
    expect(storage.getItem(ROLE_STORAGE_KEY)).toBe('student')
    expect(storage.getItem(COLLEGE_CODE_STORAGE_KEY)).toBe('PSGTECH')
    expect(storage.getItem(COLLEGE_NAME_STORAGE_KEY)).toBe('PSG College of Technology')
    expect(getStoredSession().college_name).toBe('PSG College of Technology')

    clearSession()
    expect(storage.getItem(ROLE_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(COLLEGE_CODE_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(COLLEGE_NAME_STORAGE_KEY)).toBeNull()
  })

  it('supports tokenless owner sessions that survive reload and clear cleanly', () => {
    saveSession({ user, token: 'tok-old' })
    const owner = saveSession({ role: 'owner', full_name: 'Platform Owner' })
    expect(owner).not.toHaveProperty('token')
    expect(owner.college_code).toBe('ALL')
    expect(storage.getItem(SESSION_TOKEN_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(ROLE_STORAGE_KEY)).toBe('owner')
    expect(storage.getItem(COLLEGE_CODE_STORAGE_KEY)).toBe('ALL')
    expect(getStoredToken()).toBeNull()

    const restored = getStoredSession()
    expect(restored).not.toBeNull()
    expect(restored.role).toBe('owner')
    expect(restored.full_name).toBe('Platform Owner')
    expect(restored).not.toHaveProperty('token')

    clearSession()
    expect(getStoredSession()).toBeNull()
  })
})
