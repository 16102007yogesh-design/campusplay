import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Trophy } from 'lucide-react'
import CampusProvider from '@/context/CampusProvider'
import { isSupabaseConfigured, supabase } from '@/supabaseClient'
import Navbar from '@/components/layout/Navbar'
import ToastContainer from '@/components/layout/ToastContainer'
import SetupScreen from '@/components/common/SetupScreen'
import LoadingState from '@/components/common/LoadingState'
import ChangePasswordModal from '@/components/common/ChangePasswordModal'
import Login from '@/components/Login'
import { getDefaultTabForRole, getTabsForRole } from '@/config/navigation'
import { clearSession, getStoredSession, saveSession } from '@/utils/auth'
import { SESSION_EXPIRED_EVENT } from '@/utils/rpc'
import { useCampus } from '@/hooks/useCampus'

function CampusShell() {
  const { notify } = useCampus()
  const [user, setUser] = useState(() => getStoredSession())
  const [checkingSession, setCheckingSession] = useState(() => Boolean(getStoredSession()))
  const [passwordModalOpen, setPasswordModalOpen] = useState(false)
  const [activeTab, setActiveTab] = useState(() =>
    getDefaultTabForRole(user?.role || 'student')
  )
  const expiryNoticeAt = useRef(0)

  const role =
    user?.role === 'owner' ? 'owner' : user?.role === 'coordinator' ? 'coordinator' : 'student'
  const tabs = useMemo(() => getTabsForRole(role), [role])
  const resolvedTab = tabs.some((t) => t.id === activeTab)
    ? activeTab
    : getDefaultTabForRole(role)
  const ActiveComponent =
    tabs.find((t) => t.id === resolvedTab)?.component || tabs[0].component

  useEffect(() => {
    let cancelled = false
    const stored = getStoredSession()
    if (!stored || !stored.token || stored.role === 'owner' || !isSupabaseConfigured) {
      setCheckingSession(false)
      return undefined
    }

    supabase
      .rpc('validate_session', { p_token: stored.token })
      .then(({ data, error }) => {
        if (cancelled) return
        if (!error && data?.valid === false) {
          clearSession()
          setUser(null)
          setActiveTab('events')
        } else if (!error && data?.valid && data.user) {
          const refreshed = saveSession(
            {
              user: {
                ...data.user,
                college_code: data.user.college_code || stored.college_code,
                college_name: data.user.college_name || stored.college_name,
              },
            },
            stored.token
          )
          setUser(refreshed)
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setCheckingSession(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    function handleExpired() {
      clearSession()
      setPasswordModalOpen(false)
      setUser(null)
      setActiveTab('events')
      const now = Date.now()
      if (now - expiryNoticeAt.current > 4000) {
        expiryNoticeAt.current = now
        notify('Your session expired or was revoked. Please log in again.', 'info')
      }
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired)
  }, [notify])

  function handleLogin(session) {
    setUser(session)
    setActiveTab(getDefaultTabForRole(session.role))
  }

  function handleLogout() {
    const token = user?.role === 'owner' ? null : getStoredSession()?.token || user?.token
    if (token && isSupabaseConfigured) {
      supabase.rpc('logout_session', { p_token: token }).then(
        () => undefined,
        () => undefined
      )
    }
    clearSession()
    setPasswordModalOpen(false)
    setUser(null)
    setActiveTab('events')
  }

  if (checkingSession && user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-100">
        <LoadingState label="Verifying secure session..." />
      </div>
    )
  }

  if (!user) {
    return (
      <>
        <Login onLogin={handleLogin} />
        <ToastContainer />
      </>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Navbar
        user={user}
        onLogout={handleLogout}
        onOpenPasswordChange={() => setPasswordModalOpen(true)}
        tabs={tabs}
        activeTab={resolvedTab}
        onTabChange={setActiveTab}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {!isSupabaseConfigured ? (
          <SetupScreen />
        ) : (
          <Suspense fallback={<LoadingState label="Loading module..." />}>
            <ActiveComponent
              session={user}
              onNavigateTab={setActiveTab}
              onBrowseEvents={() => setActiveTab('events')}
            />
          </Suspense>
        )}
      </main>

      <footer className="border-t border-slate-800/80 bg-slate-950 py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p className="flex items-center gap-2">
            <Trophy className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              <strong className="text-slate-300">CampusPlay</strong> · College Sports Management Platform
            </span>
          </p>
          <p className="text-center sm:text-right">
            Signed in as{' '}
            <span className="font-semibold text-emerald-300">
              {user.full_name || user.name}
            </span>{' '}
            <span className="text-slate-400">
              {role === 'owner'
                ? '· Platform Owner'
                : role === 'coordinator'
                  ? `· Coordinator · ${user.college_name}`
                  : `· ${user.college_name} · ${user.roll_no}`}
            </span>
          </p>
        </div>
      </footer>

      {role !== 'owner' ? (
        <ChangePasswordModal
          isOpen={passwordModalOpen}
          onClose={() => setPasswordModalOpen(false)}
          token={user.token}
        />
      ) : null}
      <ToastContainer />
    </div>
  )
}

export default function App() {
  return (
    <CampusProvider>
      <CampusShell />
    </CampusProvider>
  )
}
