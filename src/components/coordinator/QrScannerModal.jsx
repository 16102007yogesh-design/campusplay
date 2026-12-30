import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, CheckCircle2, Loader2, Pause, Play, ScanLine } from 'lucide-react'
import Modal from '@/components/common/Modal'
import { useCampus } from '@/hooks/useCampus'
import { callProtectedRpc } from '@/utils/rpc'
import { parseQrPayload } from '@/utils/qrPayload'
import { normalizeRoll } from '@/utils/helpers'

const RESULT_TONES = {
  emerald: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
  sky: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  amber: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  rose: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
}

export default function QrScannerModal({ onClose }) {
  const { registrations, events, applyLocalChange, notify } = useCampus()
  const [cameraState, setCameraState] = useState('starting')
  const [cameraMessage, setCameraMessage] = useState('Starting camera...')
  const [paused, setPaused] = useState(false)
  const [lastResult, setLastResult] = useState(null)
  const [manualRoll, setManualRoll] = useState('')
  const [manualEventId, setManualEventId] = useState('all')
  const [busy, setBusy] = useState(false)

  const videoRef = useRef(null)
  const rafRef = useRef(null)
  const streamRef = useRef(null)
  const pausedRef = useRef(false)
  const scanningRef = useRef(false)
  const lastScanRef = useRef({ text: '', at: 0 })

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  const eventTitleById = useRef({})
  eventTitleById.current = Object.fromEntries(events.map((e) => [e.id, e.title]))

  const verifyAttendanceFor = useCallback(
    async (rollValue, eventIdHint = null) => {
      const roll = normalizeRoll(rollValue)
      if (!roll || roll.length < 4) {
        setLastResult({ tone: 'amber', title: 'Invalid roll number', detail: 'Enter a valid student roll number.' })
        return false
      }

      let matches = registrations.filter((r) => normalizeRoll(r.roll_no) === roll)
      if (eventIdHint) {
        matches = matches.filter((r) => r.event_id === eventIdHint)
      }

      if (matches.length === 0) {
        const label = eventIdHint
          ? `${roll} in ${eventTitleById.current[eventIdHint] || 'the selected event'}`
          : roll
        setLastResult({ tone: 'amber', title: 'Registration not found', detail: `No registration found for ${label}.` })
        return false
      }

      const pending = matches.find((r) => !r.attendance_verified) || matches[0]
      const evTitle = eventTitleById.current[pending.event_id] || 'Event'

      if (pending.attendance_verified) {
        setLastResult({
          tone: 'sky',
          title: 'Already verified',
          detail: `${pending.student_name} (${pending.roll_no}) is already checked in for ${evTitle}.`,
        })
        return true
      }

      setBusy(true)
      scanningRef.current = true
      try {
        const updated = await callProtectedRpc('coordinator_set_attendance', {
          p_reg_id: pending.id,
          p_value: true,
        })
        applyLocalChange('registrations', updated)
        setLastResult({
          tone: 'emerald',
          title: 'Attendance Verified',
          detail: `${pending.student_name} (${pending.roll_no}) checked in for ${evTitle}.`,
        })
        notify(`Checked in ${pending.student_name} (${pending.roll_no}) via QR/roll scan.`, 'success')
        return true
      } catch (err) {
        setLastResult({
          tone: 'rose',
          title: 'Check-in failed',
          detail: err.message || 'Could not verify attendance.',
        })
        return false
      } finally {
        setBusy(false)
        setTimeout(() => {
          scanningRef.current = false
        }, 1200)
      }
    },
    [registrations, applyLocalChange, notify]
  )

  const verifyRef = useRef(verifyAttendanceFor)
  verifyRef.current = verifyAttendanceFor

  useEffect(() => {
    let cancelled = false
    const videoElement = videoRef.current

    async function start() {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if (!cancelled) {
          setCameraState('unsupported')
          setCameraMessage('Camera API is not available in this browser. Use the manual roll check-in below.')
        }
        return
      }

      try {
        const { default: jsQR } = await import('jsqr')
        if (cancelled) return

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }

        streamRef.current = stream
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()

        setCameraState('active')
        setCameraMessage('Camera live — hold a student QR pass in front of the camera.')

        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })

        const tick = () => {
          if (cancelled) return
          const v = videoRef.current
          if (
            v &&
            v.readyState >= 2 &&
            v.videoWidth > 0 &&
            !pausedRef.current &&
            !scanningRef.current &&
            ctx
          ) {
            canvas.width = v.videoWidth
            canvas.height = v.videoHeight
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
            try {
              const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
              const code = jsQR(frame.data, frame.width, frame.height, {
                inversionAttempts: 'dontInvert',
              })
              if (code && code.data) {
                const now = Date.now()
                const last = lastScanRef.current
                if (!last.text || last.text !== code.data || now - last.at > 3000) {
                  lastScanRef.current = { text: code.data, at: now }
                  const parsed = parseQrPayload(code.data)
                  if (parsed) {
                    verifyRef.current(parsed.roll, parsed.eventId)
                  } else {
                    setLastResult({
                      tone: 'amber',
                      title: 'Unrecognized QR code',
                      detail: 'That QR code is not a CampusPlay pass. Only scan CampusPlay student passes.',
                    })
                  }
                }
              }
            } catch (frameErr) {
              void frameErr
            }
          }
          rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)
      } catch (err) {
        if (cancelled) return
        const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
        setCameraState(denied ? 'denied' : 'unavailable')
        setCameraMessage(
          denied
            ? 'Camera permission was denied. Allow camera access in your browser settings, or check in students by roll number below.'
            : 'No camera could be opened on this device. Use the manual roll check-in below.'
        )
      }
    }

    start()

    return () => {
      cancelled = true
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
      if (videoElement) videoElement.srcObject = null
    }
  }, [])

  async function handleManualSubmit(e) {
    e.preventDefault()
    const ok = await verifyAttendanceFor(manualRoll, manualEventId === 'all' ? null : manualEventId)
    if (ok) setManualRoll('')
  }

  const inputClass =
    'w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none'

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="QR Gate Check-in"
      subtitle="Scan a student's CampusPlay pass QR code or enter their roll number manually"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <div className="relative aspect-square max-h-72 w-full overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full object-cover ${cameraState === 'active' ? 'block' : 'hidden'}`}
          />
          {cameraState !== 'active' ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              {cameraState === 'starting' ? (
                <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
              ) : (
                <CameraOff className="h-8 w-8 text-slate-500" />
              )}
              <p className="text-xs leading-relaxed text-slate-300">{cameraMessage}</p>
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-44 w-44 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_999px_rgba(2,6,23,0.25)]" />
            </div>
          )}
        </div>

        {cameraState === 'active' ? (
          <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5 text-emerald-400" />
              {paused ? 'Camera paused' : 'Scanning continuously...'}
            </span>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        ) : null}

        {lastResult ? (
          <div className={`rounded-2xl border px-4 py-3 text-xs ${RESULT_TONES[lastResult.tone] || RESULT_TONES.sky}`}>
            <p className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {lastResult.title}
            </p>
            <p className="mt-1 leading-relaxed">{lastResult.detail}</p>
          </div>
        ) : null}

        <form onSubmit={handleManualSubmit} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <ScanLine className="h-3.5 w-3.5" /> Manual Roll Check-in
          </p>
          <select
            value={manualEventId}
            onChange={(e) => setManualEventId(e.target.value)}
            className={inputClass}
          >
            <option value="all">Match Any Registered Event</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={manualRoll}
              onChange={(e) => setManualRoll(e.target.value.toUpperCase())}
              placeholder="Enter Roll Number e.g. 23CSE101"
              className={`${inputClass} font-mono uppercase`}
            />
            <button
              type="submit"
              disabled={busy || manualRoll.trim().length < 4}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Verify &amp; Check In
            </button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
