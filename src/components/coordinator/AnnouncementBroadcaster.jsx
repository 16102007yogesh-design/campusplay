import { useState } from 'react'
import { Loader2, Megaphone, Send, Trash2, Zap } from 'lucide-react'
import EmptyState from '@/components/common/EmptyState'
import ErrorBanner from '@/components/common/ErrorBanner'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import { formatDateTime, timeAgo } from '@/utils/helpers'

const PRESETS = [
  {
    label: 'Starting in 15 mins',
    title: 'Reporting Time Reminder',
    message: 'Matches begin in 15 minutes! All registered players report to their assigned venue with college ID.',
  },
  {
    label: 'Venue Changed',
    title: 'Venue Change Alert',
    message: 'Due to ground conditions, today’s matches have been shifted to Indoor Sports Complex. Please update your team!',
  },
  {
    label: 'Rain / Weather Delay',
    title: 'Weather Delay Notice',
    message: 'Match proceedings are temporarily paused due to rain. Please stay in sheltered areas until further notice.',
  },
]

export default function AnnouncementBroadcaster() {
  const { announcements, applyLocalChange, removeLocalRow, notify } = useCampus()
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    if (!title.trim() || !message.trim()) {
      setError('Please provide both a title and a message.')
      return
    }

    setSending(true)
    try {
      const created = await callProtectedRpc('coordinator_publish_announcement', {
        p_title: title.trim(),
        p_message: message.trim(),
      })
      applyLocalChange('announcements', created)
      setTitle('')
      setMessage('')
      notify('Announcement broadcast live to all students (ticker + bell)!', 'success')
    } catch (err) {
      setError(err.message || 'Could not publish announcement.')
    } finally {
      setSending(false)
    }
  }

  async function handleDelete(id) {
    setDeletingId(id)
    setError(null)
    try {
      await callProtectedRpc('coordinator_delete_announcement', { p_announcement_id: id })
      removeLocalRow('announcements', id)
      notify('Announcement removed.', 'info')
    } catch (err) {
      setError(err.message || 'Could not delete announcement.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Announcement Broadcaster</h1>
        <p className="mt-1 text-sm text-slate-400">
          Push instant updates to the top ticker and notification bell for every connected student.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Megaphone className="h-4 w-4 text-emerald-400" />
            New Broadcast
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Zap className="h-3 w-3 text-amber-400" /> Quick Presets (1-tap fill)
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setTitle(preset.title)
                    setMessage(preset.message)
                  }}
                  className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1.5 text-[11px] font-medium text-emerald-300 hover:border-emerald-500/50 hover:bg-slate-900"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Headline *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Basketball Final Schedule Update"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              maxLength={120}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Message *</label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write clear instructions for all participants..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <ErrorBanner message={error} onRetry={() => setError(null)} />

          <button
            type="submit"
            disabled={sending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sending ? 'Broadcasting...' : 'Broadcast Announcement'}
          </button>
        </form>

        <div className="space-y-3">
          <h2 className="text-sm font-bold text-white">
            Live Broadcast History ({announcements.length})
          </h2>
          {announcements.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No announcements sent yet"
              description="Messages you broadcast appear on the ticker bar and bell icon on every student's screen."
            />
          ) : (
            <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-white">{a.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">{a.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(a.id)}
                      disabled={deletingId === a.id}
                      aria-label="Delete announcement"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      {deletingId === a.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    {timeAgo(a.created_at)} · {formatDateTime(a.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
