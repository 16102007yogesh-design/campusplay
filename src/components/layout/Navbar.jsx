import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  Crown,
  GraduationCap,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react'
import AnnouncementTicker from './AnnouncementTicker'
import Badge from '@/components/common/Badge'
import { useCampus } from '@/hooks/useCampus'
import { timeAgo } from '@/utils/helpers'

const LAST_SEEN_KEY = 'campusplay:lastSeenAnnouncement'

export default function Navbar({
  user,
  onLogout,
  onOpenPasswordChange,
  tabs,
  activeTab,
  onTabChange,
}) {
  const { announcements, realtimeConnected } = useCampus()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [bellOpen, setBellOpen] = useState(false)
  const [lastSeen, setLastSeen] = useState(
    () => localStorage.getItem(LAST_SEEN_KEY) || ''
  )
  const bellRef = useRef(null)

  const role =
    user?.role === 'owner' ? 'owner' : user?.role === 'coordinator' ? 'coordinator' : 'student'
  const RoleIcon = role === 'owner' ? Crown : role === 'coordinator' ? ShieldCheck : GraduationCap
  const roleLabel = role === 'owner' ? 'Owner' : role === 'coordinator' ? 'Coordinator' : 'Student'
  const roleTone = role === 'owner' ? 'amber' : role === 'coordinator' ? 'sky' : 'emerald'
  const iconBoxClass =
    role === 'owner'
      ? 'bg-amber-500/15 text-amber-300'
      : role === 'coordinator'
        ? 'bg-sky-500/15 text-sky-300'
        : 'bg-emerald-500/15 text-emerald-300'
  const displayName =
    user?.full_name || user?.name || (role === 'owner' ? 'Platform Owner' : role === 'coordinator' ? 'Coordinator' : 'Student')
  const collegeName =
    user?.college_name ||
    (role === 'owner'
      ? 'CampusPlay Network'
      : role === 'coordinator'
        ? 'K.S. Rangasamy College of Technology'
        : user?.college_code || 'KSRCE')
  const subLabel =
    role === 'student'
      ? `${user?.department || 'CSE'} · ${user?.roll_no || ''}`
      : displayName

  const unreadCount = announcements.filter((a) =>
    lastSeen ? new Date(a.created_at) > new Date(lastSeen) : true
  ).length

  useEffect(() => {
    function handleClickOutside(e) {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function handleBellClick() {
    const nextOpen = !bellOpen
    setBellOpen(nextOpen)
    if (nextOpen) {
      const nowIso = new Date().toISOString()
      setLastSeen(nowIso)
      localStorage.setItem(LAST_SEEN_KEY, nowIso)
    }
  }

  function handleTabClick(id) {
    onTabChange(id)
    setMobileOpen(false)
  }

  function handleLogoutClick() {
    setMobileOpen(false)
    onLogout()
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleTabClick(tabs[0].id)}
            className="flex shrink-0 items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Trophy className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <div>
              <span className="block font-display text-lg font-bold leading-none tracking-tight text-white sm:text-xl">
                Campus<span className="text-emerald-400">Play</span>
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
                College Sports Hub
              </span>
            </div>
          </button>

          <nav className="hidden items-center gap-1.5 lg:flex">
            {tabs.map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabClick(tab.id)}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition xl:text-sm ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {tab.label}
                </button>
              )
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              title={realtimeConnected ? 'Live sync connected' : 'Polling mode'}
              className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-slate-300 xl:inline-flex"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  realtimeConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {realtimeConnected ? 'LIVE' : 'SYNC'}
            </span>

            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={handleBellClick}
                aria-label="Announcements"
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-slate-950">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>

              {bellOpen ? (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl sm:w-96">
                  <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                    <p className="text-sm font-bold text-white">Live Announcements</p>
                    <span className="text-xs text-slate-400">{announcements.length} posts</span>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-800">
                    {announcements.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-slate-400">
                        No announcements yet. Match alerts will appear here.
                      </p>
                    ) : (
                      announcements.map((item) => (
                        <div key={item.id} className="px-4 py-3 hover:bg-slate-800/40">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-emerald-300">{item.title}</p>
                            <span className="shrink-0 text-[10px] text-slate-500">
                              {timeAgo(item.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">
                            {item.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <div
              className="hidden items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 sm:flex"
              data-testid="navbar-college-badge"
            >
              <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconBoxClass}`}>
                <RoleIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="max-w-[150px] truncate text-xs font-bold text-white xl:max-w-[240px]" title={collegeName}>
                  {collegeName}
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <Badge tone={roleTone} className="px-2 py-0 text-[10px] leading-4">
                    {roleLabel}
                  </Badge>
                  <span className="max-w-[120px] truncate font-mono text-[10px] text-slate-400" title={subLabel}>
                    {subLabel}
                  </span>
                </div>
              </div>
            </div>

            {role !== 'owner' ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  onOpenPasswordChange?.()
                }}
                aria-label="Change password"
                title="Change password"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <KeyRound className="h-4 w-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleLogoutClick}
              title="Log out of CampusPlay"
              className="hidden items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 sm:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>

            <button
              type="button"
              onClick={handleLogoutClick}
              aria-label="Logout"
              title="Logout"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:border-rose-500/40 hover:text-rose-300 sm:hidden"
            >
              <LogOut className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-t border-slate-800 py-4 lg:hidden">
            <div className="mb-3 flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBoxClass}`}>
                <RoleIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{collegeName}</p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge tone={roleTone} className="px-2 py-0 text-[10px]">
                    {roleLabel}
                  </Badge>
                  <span className="truncate font-mono text-xs text-slate-400">{subLabel}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
              {tabs.map((tab) => {
                const Icon = tab.icon
                const active = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleTabClick(tab.id)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold sm:flex-1 ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-900/60 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                    {active ? <CheckCircle2 className="ml-auto h-4 w-4" /> : null}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={handleLogoutClick}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20 sm:hidden"
            >
              <LogOut className="h-4 w-4" />
              Logout ({displayName})
            </button>
          </div>
        ) : null}
      </div>

      <AnnouncementTicker />
    </header>
  )
}
