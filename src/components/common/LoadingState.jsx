import { Loader2 } from 'lucide-react'

export default function LoadingState({ label = 'Loading live campus data...' }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/50 px-6 py-16 text-center">
      <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
      <p className="mt-4 text-sm font-medium text-slate-300">{label}</p>
    </div>
  )
}

export function SkeletonGrid({ count = 6 }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
        >
          <div className="flex items-center justify-between">
            <div className="h-6 w-20 rounded-full bg-slate-800" />
            <div className="h-5 w-16 rounded-full bg-slate-800" />
          </div>
          <div className="mt-4 h-6 w-3/4 rounded bg-slate-800" />
          <div className="mt-3 h-4 w-full rounded bg-slate-800/80" />
          <div className="mt-2 h-4 w-2/3 rounded bg-slate-800/80" />
          <div className="mt-6 h-10 w-full rounded-xl bg-slate-800" />
        </div>
      ))}
    </div>
  )
}
