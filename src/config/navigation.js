import { Building2, Compass, Radio, ShieldCheck, Ticket } from 'lucide-react'
import { lazy } from 'react'
import EventDiscovery from '@/components/student/EventDiscovery'
import MyPasses from '@/components/student/MyPasses'
import LiveAndLeaderboard from '@/components/public/LiveAndLeaderboard'

const CoordinatorDashboard = lazy(
  () => import('@/components/coordinator/CoordinatorDashboard')
)

const SuperAdminDashboard = lazy(
  () => import('@/components/SuperAdminDashboard')
)

export const STUDENT_TABS = [
  {
    id: 'events',
    label: 'Sports Events',
    shortLabel: 'Sports Events',
    icon: Compass,
    component: EventDiscovery,
  },
  {
    id: 'passes',
    label: 'My Passes',
    shortLabel: 'My Passes',
    icon: Ticket,
    component: MyPasses,
  },
  {
    id: 'live-board',
    label: 'Live & Leaderboard',
    shortLabel: 'Live & Leaderboard',
    icon: Radio,
    component: LiveAndLeaderboard,
  },
]

export const COORDINATOR_TABS = [
  {
    id: 'admin',
    label: 'Coordinator Dashboard',
    shortLabel: 'Coordinator Dashboard',
    icon: ShieldCheck,
    component: CoordinatorDashboard,
  },
  {
    id: 'live-board',
    label: 'Live & Leaderboard',
    shortLabel: 'Live & Leaderboard',
    icon: Radio,
    component: LiveAndLeaderboard,
  },
  {
    id: 'events',
    label: 'Sports Events',
    shortLabel: 'Sports Events',
    icon: Compass,
    component: EventDiscovery,
  },
]

export const OWNER_TABS = [
  {
    id: 'owner-console',
    label: 'Owner Console',
    shortLabel: 'Owner Console',
    icon: Building2,
    component: SuperAdminDashboard,
  },
]

export function getTabsForRole(role) {
  if (role === 'owner') return OWNER_TABS
  return role === 'coordinator' ? COORDINATOR_TABS : STUDENT_TABS
}

export function getDefaultTabForRole(role) {
  if (role === 'owner') return 'owner-console'
  return role === 'coordinator' ? 'admin' : 'events'
}
