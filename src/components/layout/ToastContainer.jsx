import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useCampus } from '@/hooks/useCampus'

export default function ToastContainer() {
  const { toasts, dismissToast } = useCampus()

  if (toasts.length === 0) return null

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 left-4 z-[60] flex flex-col items-end gap-2 sm:left-auto sm:w-96">
      {toasts.map((toast) => {
        const isError = toast.type === 'error'
        const isInfo = toast.type === 'info'
        const Icon = isError ? AlertCircle : isInfo ? Info : CheckCircle2
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex w-full items-start gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur ${
              isError
                ? 'border-rose-500/40 bg-slate-900/95 text-rose-100'
                : isInfo
                  ? 'border-sky-500/40 bg-slate-900/95 text-sky-100'
                  : 'border-emerald-500/40 bg-slate-900/95 text-emerald-100'
            }`}
          >
            <Icon
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                isError
                  ? 'text-rose-400'
                  : isInfo
                    ? 'text-sky-400'
                    : 'text-emerald-400'
              }`}
            />
            <p className="flex-1 text-xs leading-relaxed sm:text-sm">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
