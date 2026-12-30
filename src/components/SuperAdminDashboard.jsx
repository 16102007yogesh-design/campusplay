import { useMemo, useState } from 'react'
import {
  Building2,
  CalendarDays,
  Check,
  Copy,
  Crown,
  Globe,
  IndianRupee,
  Loader2,
  Power,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react'
import Modal from '@/components/common/Modal'
import Badge from '@/components/common/Badge'
import LoadingState from '@/components/common/LoadingState'
import { useCampus } from '@/hooks/useCampus'
import { supabase } from '@/supabaseClient'
import { getReadableError } from '@/utils/helpers'

const REVENUE_PER_PRO = 15000

const INITIAL_FORM = {
  name: '',
  city: '',
  code: '',
  coordinator_passcode: '',
  plan: 'Pro',
}

export default function SuperAdminDashboard() {
  const { colleges, refreshColleges, loading, notify } = useCampus()
  const [search, setSearch] = useState('')
  const [onboardOpen, setOnboardOpen] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [pendingKey, setPendingKey] = useState(null)
  const [copiedCode, setCopiedCode] = useState(null)
  const [refreshingDir, setRefreshingDir] = useState(false)

  const kpis = useMemo(() => {
    const totalColleges = colleges.length
    const totalAthletes = colleges.reduce((sum, c) => sum + (Number(c.total_students) || 0), 0)
    const totalActiveEvents = colleges.reduce((sum, c) => sum + (Number(c.active_events) || 0), 0)
    const proCount = colleges.filter((c) => (c.plan || 'Pro') === 'Pro').length
    return {
      totalColleges,
      totalAthletes,
      totalActiveEvents,
      proCount,
      annualRevenue: proCount * REVENUE_PER_PRO,
    }
  }, [colleges])

  const filteredColleges = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return colleges
    return colleges.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        (c.code || '').toLowerCase().includes(q)
    )
  }, [colleges, search])

  async function handleRefreshDirectory() {
    setRefreshingDir(true)
    await refreshColleges()
    setRefreshingDir(false)
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleOnboardSubmit(e) {
    e.preventDefault()
    setFormError(null)

    const name = form.name.trim()
    const city = form.city.trim()
    const code = form.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    const passcode = form.coordinator_passcode.trim()

    if (!name) {
      setFormError('Enter the college name.')
      return
    }
    if (!city) {
      setFormError('Enter the college city.')
      return
    }
    if (code.length < 2) {
      setFormError('Enter a valid college code (at least 2 letters/numbers, e.g. PSGTECH).')
      return
    }
    if (!passcode) {
      setFormError('Enter a Coordinator Passcode for this college.')
      return
    }
    if (colleges.some((c) => String(c.code).toUpperCase() === code)) {
      setFormError(`College code ${code} is already onboarded. Choose a unique code.`)
      return
    }

    setSaving(true)
    try {
      const { data, error } = await supabase
        .from('colleges')
        .insert({
          name,
          city,
          code,
          coordinator_passcode: passcode,
          plan: form.plan,
          total_students: 0,
          active_events: 0,
          inter_college_enabled: true,
          status: 'Active',
        })
        .select()
        .single()

      if (error) {
        if (error.code === '23505') {
          setFormError(`College code ${code} is already onboarded.`)
        } else {
          setFormError(getReadableError(error))
        }
        return
      }

      await refreshColleges()
      notify(`${data.name} (${data.code}) onboarded — now live in the login college dropdown!`, 'success')
      setForm(INITIAL_FORM)
      setOnboardOpen(false)
    } catch (err) {
      setFormError(getReadableError(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleToggle(college, field) {
    const rowKey = `${college.id}:${field}`
    if (pendingKey) return
    setPendingKey(rowKey)

    const updates =
      field === 'inter_college_enabled'
        ? { inter_college_enabled: !college.inter_college_enabled }
        : { status: college.status === 'Suspended' ? 'Active' : 'Suspended' }

    try {
      const { error } = await supabase
        .from('colleges')
        .update(updates)
        .eq('id', college.id)

      if (error) {
        notify(getReadableError(error), 'error')
        return
      }

      await refreshColleges()
      if (field === 'inter_college_enabled') {
        notify(
          `${college.code} inter-college mode ${updates.inter_college_enabled ? 'enabled' : 'disabled'}.`,
          'success'
        )
      } else {
        notify(
          updates.status === 'Active'
            ? `${college.name} is now Active.`
            : `${college.name} has been Suspended.`,
          updates.status === 'Active' ? 'success' : 'info'
        )
      }
    } catch (err) {
      notify(getReadableError(err), 'error')
    } finally {
      setPendingKey(null)
    }
  }

  async function copyPasscode(college) {
    if (!college.coordinator_passcode || !navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(college.coordinator_passcode)
      setCopiedCode(college.code)
      notify(`Passcode for ${college.code} copied.`, 'info')
      setTimeout(() => setCopiedCode((prev) => (prev === college.code ? null : prev)), 1800)
    } catch {
      notify('Could not access clipboard on this browser.', 'info')
    }
  }

  const kpiCards = [
    {
      label: 'Total Onboarded Colleges',
      value: kpis.totalColleges.toLocaleString('en-IN'),
      hint: `${kpis.proCount} Pro · ${Math.max(0, kpis.totalColleges - kpis.proCount)} Basic`,
      icon: Building2,
      accent: 'text-emerald-400 bg-emerald-500/15',
    },
    {
      label: 'Total Athletes Across Network',
      value: kpis.totalAthletes.toLocaleString('en-IN'),
      hint: 'Combined student strength',
      icon: Users,
      accent: 'text-sky-300 bg-sky-500/15',
    },
    {
      label: 'Total Active Events',
      value: kpis.totalActiveEvents.toLocaleString('en-IN'),
      hint: 'Live tournaments across campuses',
      icon: CalendarDays,
      accent: 'text-violet-300 bg-violet-500/15',
    },
    {
      label: 'Estimated Annual Revenue',
      value: `₹${kpis.annualRevenue.toLocaleString('en-IN')}`,
      hint: '₹15,000 per Pro college / year',
      icon: IndianRupee,
      accent: 'text-amber-300 bg-amber-500/15',
    },
  ]

  const inputClass =
    'w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none'

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              Super Admin · Network Headquarters
            </span>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Super Admin Dashboard
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">
              Manage every onboarded campus from one place. All updates sync live across campus.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRefreshDirectory}
              disabled={refreshingDir}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-60 sm:text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${refreshingDir ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null)
                setOnboardOpen(true)
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 sm:text-sm"
            >
              + Onboard New College
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon
          return (
            <div
              key={kpi.label}
              className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-slate-700"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-400">{kpi.label}</span>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-black tracking-tight text-white">{kpi.value}</p>
              <p className="mt-1.5 text-xs text-slate-500">{kpi.hint}</p>
            </div>
          )
        })}
      </section>

      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-lg font-bold text-white">Colleges Directory</h2>
            <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
              Showing <strong className="text-slate-200">{filteredColleges.length}</strong> of{' '}
              <strong className="text-slate-200">{colleges.length}</strong> onboarded colleges · toggles save instantly.
            </p>
          </div>
          <div className="relative w-full md:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search college, city, or code..."
              aria-label="Search colleges"
              className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {loading && colleges.length === 0 ? (
          <div className="py-10">
            <LoadingState label="Loading colleges directory..." />
          </div>
        ) : filteredColleges.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/60 px-6 py-12 text-center">
            <Building2 className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-bold text-white">No colleges match your search</p>
            <p className="mt-1 text-xs text-slate-400">
              {colleges.length === 0
                ? 'Click "+ Onboard New College" to onboard your first campus.'
                : 'Try a different college name, city, or code.'}
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-800">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3.5 font-semibold">College Name</th>
                  <th className="px-3 py-3.5 font-semibold">City</th>
                  <th className="px-3 py-3.5 font-semibold">Code</th>
                  <th className="px-3 py-3.5 font-semibold">Passcode</th>
                  <th className="px-3 py-3.5 font-semibold">Plan</th>
                  <th className="px-3 py-3.5 text-right font-semibold">Students</th>
                  <th className="px-4 py-3.5 text-center font-semibold">Inter-College Mode</th>
                  <th className="px-4 py-3.5 text-center font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredColleges.map((c) => {
                  const isActive = c.status !== 'Suspended'
                  const interEnabled = c.inter_college_enabled !== false
                  const icBusy = pendingKey === `${c.id}:inter_college_enabled`
                  const statusBusy = pendingKey === `${c.id}:status`
                  return (
                    <tr key={c.id || c.code} className="bg-slate-900/40 transition hover:bg-slate-900/80">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-white">{c.name}</p>
                      </td>
                      <td className="px-3 py-3.5 text-slate-300">{c.city || '—'}</td>
                      <td className="px-3 py-3.5">
                        <span className="rounded-md bg-slate-800 px-2 py-1 font-mono text-[11px] font-bold text-emerald-300">
                          {c.code}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-xs font-semibold text-amber-300">
                            {c.coordinator_passcode || '—'}
                          </code>
                          {c.coordinator_passcode ? (
                            <button
                              type="button"
                              onClick={() => copyPasscode(c)}
                              aria-label={`Copy passcode for ${c.code}`}
                              title="Copy passcode"
                              className="rounded-md p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                            >
                              {copiedCode === c.code ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge tone={c.plan === 'Pro' ? 'emerald' : 'slate'}>{c.plan || 'Pro'}</Badge>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm font-semibold text-slate-200">
                        {(Number(c.total_students) || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={interEnabled}
                          aria-label={`Inter-college mode for ${c.code}`}
                          onClick={() => handleToggle(c, 'inter_college_enabled')}
                          disabled={Boolean(pendingKey)}
                          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-60 ${
                            interEnabled
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-700 bg-slate-800/80 text-slate-400'
                          }`}
                        >
                          {icBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded-full ${
                                interEnabled ? 'bg-emerald-400 text-slate-950' : 'bg-slate-600 text-transparent'
                              }`}
                            >
                              {interEnabled ? <Globe className="h-2.5 w-2.5" /> : null}
                            </span>
                          )}
                          <span>{interEnabled ? 'Enabled' : 'Disabled'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isActive}
                          aria-label={`Status for ${c.code}`}
                          onClick={() => handleToggle(c, 'status')}
                          disabled={Boolean(pendingKey)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition disabled:opacity-60 ${
                            isActive
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                          }`}
                        >
                          {statusBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Power className="h-3 w-3" />
                          )}
                          <span>{isActive ? 'Active' : 'Suspended'}</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        isOpen={onboardOpen}
        onClose={() => !saving && setOnboardOpen(false)}
        title="Onboard New College"
        subtitle="Creates the campus instantly and adds it to the Login college dropdown."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleOnboardSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="onboard-name" className="mb-1.5 block text-xs font-semibold text-slate-300">
              College Name *
            </label>
            <input
              id="onboard-name"
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="e.g. Kumaraguru College of Technology"
              className={inputClass}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="onboard-city" className="mb-1.5 block text-xs font-semibold text-slate-300">
                City *
              </label>
              <input
                id="onboard-city"
                type="text"
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
                placeholder="e.g. Coimbatore"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="onboard-code" className="mb-1.5 block text-xs font-semibold text-slate-300">
                College Code *
              </label>
              <input
                id="onboard-code"
                type="text"
                value={form.code}
                onChange={(e) => updateField('code', e.target.value.toUpperCase())}
                placeholder="e.g. KCT"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="onboard-passcode" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Coordinator Passcode *
            </label>
            <input
              id="onboard-passcode"
              type="text"
              value={form.coordinator_passcode}
              onChange={(e) => updateField('coordinator_passcode', e.target.value)}
              placeholder="e.g. KCT2026"
              className={`${inputClass} font-mono`}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Share this passcode with the college&apos;s sports coordinator so they can log in.
            </p>
          </div>

          <div>
            <label htmlFor="onboard-plan" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Plan
            </label>
            <select
              id="onboard-plan"
              value={form.plan}
              onChange={(e) => updateField('plan', e.target.value)}
              className={inputClass}
            >
              <option value="Pro">Pro — ₹15,000 / year</option>
              <option value="Basic">Basic — ₹0 / year</option>
            </select>
          </div>

          {formError ? (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setOnboardOpen(false)}
              disabled={saving}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {saving ? 'Onboarding...' : 'Onboard College'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
