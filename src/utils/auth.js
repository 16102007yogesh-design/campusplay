import {
  AUTH_STORAGE_KEY,
  COLLEGE_CODE_STORAGE_KEY,
  COLLEGE_NAME_STORAGE_KEY,
  DEFAULT_COLLEGE_CODE,
  DEFAULT_COLLEGE_NAME,
  LAST_ROLL_STORAGE_KEY,
  ROLE_STORAGE_KEY,
  SESSION_CHANGED_EVENT,
  SESSION_TOKEN_STORAGE_KEY,
} from '@/config/constants'
import { normalizeRoll } from '@/utils/helpers'

const VALID_ROLES = ['student', 'coordinator', 'owner']

function emitSessionChanged() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT))
  }
}

export function normalizeSession(user) {
  if (!user || !VALID_ROLES.includes(user.role)) return null
  const isOwner = user.role === 'owner'
  const fullName = String(user.full_name || user.name || (isOwner ? 'Platform Owner' : '')).trim()
  const roll = String(user.roll_no || user.identifier || (isOwner ? 'OWNER' : '')).trim().toUpperCase()
  if (!fullName || !roll) return null
  const collegeCode =
    String(user.college_code || '').trim().toUpperCase() ||
    (isOwner ? 'ALL' : DEFAULT_COLLEGE_CODE)
  const collegeName =
    String(user.college_name || '').trim() ||
    (isOwner
      ? 'CampusPlay Network'
      : collegeCode === DEFAULT_COLLEGE_CODE
        ? DEFAULT_COLLEGE_NAME
        : collegeCode)
  return {
    id: user.id || null,
    role: user.role,
    full_name: fullName,
    name: fullName,
    roll_no: roll,
    identifier: user.identifier || roll,
    department: user.role === 'student' ? user.department || 'CSE' : user.department || null,
    college_code: collegeCode,
    college_name: collegeName,
  }
}

export function getStoredToken() {
  try {
    return localStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || null
  } catch {
    return null
  }
}

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const session = normalizeSession(JSON.parse(raw))
    if (!session) return null
    if (session.role === 'owner') return session
    const token = getStoredToken()
    return token ? { ...session, token } : null
  } catch {
    return null
  }
}

export function saveSession(payload, explicitToken = null) {
  const rawUser =
    payload && typeof payload === 'object' && payload.user ? payload.user : payload
  const session = normalizeSession(rawUser)
  if (!session) throw new Error('Invalid user session object.')

  const token =
    session.role === 'owner'
      ? null
      : explicitToken || payload?.token || getStoredToken()
  if (!token && session.role !== 'owner') throw new Error('Missing server session token.')

  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
  if (token) {
    localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token)
  } else {
    localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY)
  }
  localStorage.setItem(ROLE_STORAGE_KEY, session.role)
  localStorage.setItem(COLLEGE_CODE_STORAGE_KEY, session.college_code)
  localStorage.setItem(COLLEGE_NAME_STORAGE_KEY, session.college_name)
  localStorage.removeItem('campusplay:role')
  if (session.role === 'student') {
    localStorage.setItem(LAST_ROLL_STORAGE_KEY, normalizeRoll(session.roll_no))
  }
  emitSessionChanged()
  return token ? { ...session, token } : session
}

export function clearSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY)
  localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY)
  localStorage.removeItem('campusplay:role')
  localStorage.removeItem(ROLE_STORAGE_KEY)
  localStorage.removeItem(COLLEGE_CODE_STORAGE_KEY)
  localStorage.removeItem(COLLEGE_NAME_STORAGE_KEY)
  emitSessionChanged()
}
