import { useState } from 'react'
import {
  Calendar,
  CalendarPlus,
  Check,
  Copy,
  Download,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import Badge from '@/components/common/Badge'
import { useCampus } from '@/hooks/useCampus'
import { printOdSlip } from '@/utils/printOdSlip'
import { generateOdSlipPdf } from '@/utils/odPdf'
import { downloadEventIcs } from '@/utils/calendarExport'
import { formatDateTime } from '@/utils/helpers'

export default function DigitalPassCard({ registration, event }) {
  const { notify } = useCampus()
  const [copied, setCopied] = useState(false)
  const [busyAction, setBusyAction] = useState(null)

  const qrValue = `CAMPUSPLAY|${registration.roll_no}|${event.id}`
  const verified = registration.attendance_verified

  const participationLabel = registration.is_free_agent
    ? 'Free Agent Pool'
    : registration.team_name
      ? registration.team_name
      : 'Individual / Solo Entry'

  function copyCode() {
    if (!registration.team_code || !navigator.clipboard) return
    navigator.clipboard.writeText(registration.team_code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  async function handleDownloadPdf() {
    if (busyAction) return
    setBusyAction('pdf')
    try {
      const filename = await generateOdSlipPdf({ registration, event })
      notify(`OD Slip PDF downloaded (${filename}).`, 'success')
    } catch (err) {
      notify(err.message || 'Could not generate PDF OD slip.', 'error')
    } finally {
      setBusyAction(null)
    }
  }

  async function handlePrint() {
    if (busyAction) return
    setBusyAction('print')
    try {
      await printOdSlip({ registration, event })
      notify('Printable OD Slip with QR opened in print dialog.', 'info')
    } catch (err) {
      notify(err.message || 'Could not open OD Slip print view.', 'error')
    } finally {
      setBusyAction(null)
    }
  }

  function handleCalendar() {
    try {
      downloadEventIcs({ registration, event })
      notify('Calendar (.ics) file downloaded — open it to add this event to your calendar.', 'success')
    } catch (err) {
      notify(err.message || 'Could not export calendar file.', 'error')
    }
  }

  return (
    <article className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-500/15 via-slate-900 to-slate-900 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2">
          <QrCode className="h-5 w-5 text-emerald-400" />
          <span className="text-xs font-bold tracking-widest text-emerald-300 uppercase">
            Digital Entry Pass
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {registration.gear_returned ? (
            <Badge tone="sky">Gear Returned</Badge>
          ) : registration.gear_item ? (
            <Badge tone="amber">Gear: {registration.gear_item}</Badge>
          ) : null}
          <Badge tone={verified ? 'emerald' : 'amber'} pulse={verified}>
            {verified ? 'Attendance Verified' : 'Pending Verification'}
          </Badge>
        </div>
      </div>

      <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[1fr_auto] md:items-center">
        <div className="space-y-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              {event.sport_type} · {event.category}
            </span>
            <h3 className="mt-1 text-xl font-bold text-white">{event.title}</h3>
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-2 sm:text-sm">
            <div className="flex items-start gap-2 text-slate-300">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{formatDateTime(event.event_date)}</span>
            </div>
            <div className="flex items-start gap-2 text-slate-300">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{event.venue}</span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-950/70 p-4">
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-slate-500">Student</p>
                <p className="mt-0.5 font-semibold text-white">{registration.student_name}</p>
              </div>
              <div>
                <p className="text-slate-500">Roll No</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-300">
                  {registration.roll_no}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Department</p>
                <p className="mt-0.5 font-semibold text-white">{registration.department}</p>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <p className="text-slate-500 flex items-center gap-1">
                  <Users className="h-3 w-3" /> Squad / Entry Type
                </p>
                <p className="mt-0.5 font-semibold text-slate-200">{participationLabel}</p>
              </div>
            </div>
          </div>

          {registration.team_code ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  Team Join Code (Share with teammates)
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tracking-widest text-white">
                  {registration.team_code}
                </p>
              </div>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-slate-800"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-center">
          <div className="rounded-2xl bg-white p-2 shadow-lg">
            <QRCodeSVG
              value={qrValue}
              size={152}
              bgColor="#ffffff"
              fgColor="#020617"
              level="M"
            />
          </div>
          <p className="mt-3 max-w-[170px] text-[11px] leading-snug text-slate-400">
            Show this QR at the ground gate for check-in
          </p>
          <p className="mt-1 font-mono text-[10px] text-slate-500">{registration.roll_no}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-dashed border-slate-700 bg-slate-950/60 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <p className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className={`h-4 w-4 shrink-0 ${verified ? 'text-emerald-400' : 'text-slate-500'}`} />
          {verified
            ? 'OD Slip marked as ground-verified by coordinator.'
            : 'OD Slip updates automatically once attendance is verified.'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCalendar}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs font-bold text-sky-300 transition hover:bg-sky-500/20"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Add to Calendar (.ics)
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            {busyAction === 'print' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
            Print Slip
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 sm:text-sm"
          >
            {busyAction === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Download OD Slip
          </button>
        </div>
      </div>
    </article>
  )
}
