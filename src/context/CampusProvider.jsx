import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CampusContext } from './CampusContext'
import { isSupabaseConfigured, supabase } from '@/supabaseClient'
import { DEFAULT_COLLEGE_CODE, SESSION_CHANGED_EVENT } from '@/config/constants'
import { getStoredSession } from '@/utils/auth'
import { getReadableError, normalizeRoll } from '@/utils/helpers'

const TABLE_SORTERS = {
  events: (a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime(),
  registrations: (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  matches: (a, b) => new Date(a.match_time).getTime() - new Date(b.match_time).getTime(),
  announcements: (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
}

function upsertSorted(prev, row, sorter) {
  if (!row || !row.id) return prev
  const idx = prev.findIndex((item) => item.id === row.id)
  const next = idx === -1 ? [row, ...prev] : prev.map((item, i) => (i === idx ? { ...item, ...row } : item))
  return [...next].sort(sorter).slice(0, 2000)
}

function removeById(prev, id) {
  if (!id) return prev
  return prev.filter((item) => item.id !== id)
}

export default function CampusProvider({ children }) {
  const [allEvents, setAllEvents] = useState([])
  const [allRegistrations, setAllRegistrations] = useState([])
  const [allMatches, setAllMatches] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [colleges, setColleges] = useState([])
  const [session, setSession] = useState(() => getStoredSession())

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [realtimeConnected, setRealtimeConnected] = useState(false)
  const [toasts, setToasts] = useState([])
  const toastIdRef = useRef(0)

  const setters = useMemo(
    () => ({
      events: setAllEvents,
      registrations: setAllRegistrations,
      matches: setAllMatches,
      announcements: setAnnouncements,
    }),
    []
  )

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const notify = useCallback(
    (message, type = 'success') => {
      const id = ++toastIdRef.current
      setToasts((prev) => [...prev.slice(-3), { id, message, type }])
      setTimeout(() => dismissToast(id), 4500)
    },
    [dismissToast]
  )

  const applyLocalChange = useCallback(
    (table, row) => {
      const setter = setters[table]
      if (!setter || !row || !row.id) return
      setter((prev) => upsertSorted(prev, row, TABLE_SORTERS[table]))
    },
    [setters]
  )

  const removeLocalRow = useCallback(
    (table, id) => {
      const setter = setters[table]
      if (!setter) return
      setter((prev) => removeById(prev, id))
    },
    [setters]
  )

  const refreshColleges = useCallback(async () => {
    if (!isSupabaseConfigured) return null
    const { data, error: collegeError } = await supabase
      .from('colleges')
      .select('*')
      .order('name', { ascending: true })
    if (collegeError) return null
    const rows = data || []
    setColleges(rows)
    return rows
  }, [])

  const fetchAllData = useCallback(async (isInitial = false) => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    if (isInitial) setLoading(true)
    else setRefreshing(true)

    try {
      const [eventsRes, regRes, matchesRes, annRes, collegesRes] = await Promise.all([
        supabase.from('events').select('*').order('event_date', { ascending: true }),
        supabase
          .from('registrations')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('matches').select('*').order('match_time', { ascending: true }),
        supabase
          .from('announcements')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30),
        supabase.from('colleges').select('*').order('name', { ascending: true }),
      ])

      const failed = [eventsRes, regRes, matchesRes, annRes].find((r) => r.error)
      if (failed) throw failed.error

      setAllEvents(eventsRes.data || [])
      setAllRegistrations(regRes.data || [])
      setAllMatches(matchesRes.data || [])
      setAnnouncements(annRes.data || [])
      if (!collegesRes.error) setColleges(collegesRes.data || [])
      setError(null)
    } catch (err) {
      setError(getReadableError(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    function syncSession() {
      setSession(getStoredSession())
    }
    window.addEventListener(SESSION_CHANGED_EVENT, syncSession)
    window.addEventListener('storage', syncSession)
    return () => {
      window.removeEventListener(SESSION_CHANGED_EVENT, syncSession)
      window.removeEventListener('storage', syncSession)
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    fetchAllData(true)

    const handleChange = (table, payload) => {
      if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
        applyLocalChange(table, payload.new)
      } else if (payload.eventType === 'DELETE') {
        removeLocalRow(table, payload.old?.id)
      }
    }

    let channel = supabase.channel('campusplay-live-sync')
    for (const table of ['events', 'registrations', 'matches', 'announcements']) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        (payload) => handleChange(table, payload)
      )
    }
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'colleges' },
      () => {
        refreshColleges()
      }
    )
    channel.subscribe((status) => {
      setRealtimeConnected(status === 'SUBSCRIBED')
    })

    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchAllData(false)
    }, 45000)

    return () => {
      clearInterval(pollInterval)
      supabase.removeChannel(channel)
    }
  }, [fetchAllData, applyLocalChange, removeLocalRow, refreshColleges])

  const scoped = useMemo(() => {
    const role = session?.role
    if (role !== 'student' && role !== 'coordinator') {
      return { events: allEvents, registrations: allRegistrations, matches: allMatches }
    }

    const myCollege = String(session.college_code || DEFAULT_COLLEGE_CODE).toUpperCase()
    const collegeMap = new Map(colleges.map((c) => [String(c.code || '').toUpperCase(), c]))
    const isInterAllowed = (hostCode) => {
      const host = collegeMap.get(hostCode)
      if (!host) return true
      return host.status !== 'Suspended' && host.inter_college_enabled !== false
    }

    if (role === 'student') {
      const studentEvents = allEvents.filter((e) => {
        const ec = String(e.college_code || DEFAULT_COLLEGE_CODE).toUpperCase()
        if (ec === myCollege) return true
        return Boolean(e.is_inter_college) && isInterAllowed(ec)
      })
      const visibleIds = new Set(studentEvents.map((e) => e.id))
      const cleanRoll = normalizeRoll(session.roll_no)
      const studentRegs = allRegistrations.filter(
        (r) =>
          String(r.college_code || DEFAULT_COLLEGE_CODE).toUpperCase() === myCollege ||
          (cleanRoll && normalizeRoll(r.roll_no) === cleanRoll)
      )
      const studentMatches = allMatches.filter(
        (m) =>
          String(m.college_code || DEFAULT_COLLEGE_CODE).toUpperCase() === myCollege ||
          visibleIds.has(m.event_id)
      )
      return { events: studentEvents, registrations: studentRegs, matches: studentMatches }
    }

    const ownEvents = allEvents.filter(
      (e) => String(e.college_code || DEFAULT_COLLEGE_CODE).toUpperCase() === myCollege
    )
    const ownIds = new Set(ownEvents.map((e) => e.id))
    const coordRegs = allRegistrations.filter(
      (r) =>
        ownIds.has(r.event_id) ||
        String(r.college_code || DEFAULT_COLLEGE_CODE).toUpperCase() === myCollege
    )
    const coordMatches = allMatches.filter(
      (m) =>
        String(m.college_code || DEFAULT_COLLEGE_CODE).toUpperCase() === myCollege ||
        ownIds.has(m.event_id)
    )
    return { events: ownEvents, registrations: coordRegs, matches: coordMatches }
  }, [allEvents, allRegistrations, allMatches, colleges, session])

  const value = useMemo(
    () => ({
      events: scoped.events,
      registrations: scoped.registrations,
      matches: scoped.matches,
      announcements,
      colleges,
      session,
      loading,
      refreshing,
      error,
      realtimeConnected,
      isSupabaseConfigured,
      refreshAll: () => fetchAllData(false),
      refreshColleges,
      applyLocalChange,
      removeLocalRow,
      notify,
      toasts,
      dismissToast,
    }),
    [
      scoped,
      announcements,
      colleges,
      session,
      loading,
      refreshing,
      error,
      realtimeConnected,
      fetchAllData,
      refreshColleges,
      applyLocalChange,
      removeLocalRow,
      notify,
      toasts,
      dismissToast,
    ]
  )

  return <CampusContext.Provider value={value}>{children}</CampusContext.Provider>
}
