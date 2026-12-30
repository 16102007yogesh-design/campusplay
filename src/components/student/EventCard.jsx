import {
  Activity,
  ArrowRight,
  Building2,
  Calendar,
  Lock,
  MapPin,
  MessageCircle,
  Trees,
  User,
  Users,
} from 'lucide-react'
import Badge from '@/components/common/Badge'
import { buildEventShareText, formatDateTime, getEventAvailability, getEventDurationMinutes } from '@/utils/helpers'

const CATEGORY_ICONS = {
  Outdoor: Trees,
  Indoor: Building2,
  Athletics: Activity,
}

export default function EventCard({ event, onRegister, session = null }) {
  const avail = getEventAvailability(event)
  const isCoordinator = session?.role === 'coordinator'
  const duration = getEventDurationMinutes(event)
  const CatIcon = CATEGORY_ICONS[event.category] || Activity
  const isTeam = (event.team_size ?? 1) > 1

  const statusTone =
    avail.label === 'Open'
      ? 'emerald'
      : avail.label === 'Filling Fast'
        ? 'amber'
        : 'rose'

  return (
    <article className="group flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40 hover:shadow-xl hover:shadow-emerald-500/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200">
            <CatIcon className="h-3.5 w-3.5 text-emerald-400" />
            {event.category}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            {isTeam ? (
              <>
                <Users className="h-3.5 w-3.5" /> Team · {event.team_size}
              </>
            ) : (
              <>
                <User className="h-3.5 w-3.5" /> Solo
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {event.is_inter_college ? (
            <Badge tone="violet" className="border-violet-400/40 font-bold tracking-wide">
              INTER-COLLEGE
            </Badge>
          ) : null}
          <Badge tone={statusTone} pulse={avail.label === 'Filling Fast'}>
            {avail.label}
          </Badge>
        </div>
      </div>

      <h3 className="mt-4 text-lg font-bold leading-snug text-white group-hover:text-emerald-200">
        {event.title}
      </h3>
      <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-emerald-400/90">
        {event.sport_type}
      </p>
      {event.is_inter_college && (event.college_code || 'KSRCE') !== (session?.college_code || 'KSRCE') ? (
        <p className="mt-1.5 text-[11px] font-semibold text-violet-300">
          Hosted by {event.college_code} · Open to athletes from all colleges
        </p>
      ) : null}

      <div className="mt-4 space-y-2 text-xs text-slate-300 sm:text-sm">
        <div className="flex items-start gap-2.5">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <span>
            {formatDateTime(event.event_date)}
            <span className="ml-1.5 text-xs text-slate-500">({duration} min)</span>
          </span>
        </div>
        <div className="flex items-start gap-2.5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <span>{event.venue}</span>
        </div>
      </div>

      {event.rules ? (
        <details className="mt-4 rounded-xl bg-slate-950/60 px-3 py-2 text-xs text-slate-400 open:bg-slate-950/90">
          <summary className="cursor-pointer font-semibold text-slate-300 select-none">
            Rules &amp; Format
          </summary>
          <p className="mt-2 leading-relaxed text-slate-400">{event.rules}</p>
          {event.metadata?.format ? (
            <p className="mt-2 text-[11px] font-semibold text-emerald-400">
              Format: {event.metadata.format}
            </p>
          ) : null}
        </details>
      ) : null}

      {/* Live Slots Left counter */}
      <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-400">Slots Left</span>
          <span className="text-slate-300">
            <strong className="text-base font-bold text-emerald-400">
              {avail.slotsLeft}
            </strong>
            <span className="text-slate-500"> / {event.max_slots}</span>
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${avail.barClass}`}
            style={{ width: `${avail.percentFull}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          {event.registered_count} registered · {avail.percentFull}% filled
        </p>
      </div>

      <div className="mt-auto pt-4">
        {avail.canRegister ? (
          <button
            type="button"
            onClick={() => onRegister(event)}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              isCoordinator
                ? 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {isCoordinator ? 'Register (Students Only)' : 'Register Now'}
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-800/60 px-4 py-2.5 text-sm font-semibold text-slate-400"
          >
            <Lock className="h-4 w-4" />
            {event.status === 'Closed' ? 'Registrations Closed' : 'Slots Full — Locked'}
          </button>
        )}

        <a
          href={`https://wa.me/?text=${encodeURIComponent(
            buildEventShareText(event, window.location.origin)
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Share on WhatsApp
        </a>
      </div>
    </article>
  )
}
