import { Radio } from 'lucide-react'
import { useCampus } from '@/hooks/useCampus'

export default function AnnouncementTicker() {
  const { announcements } = useCampus()

  if (announcements.length === 0) return null

  const items = announcements.slice(0, 8)
  const doubled = [...items, ...items]

  return (
    <div className="overflow-hidden border-b border-emerald-500/15 bg-emerald-500/5 py-2">
      <div className="flex items-center">
        <div className="z-10 flex shrink-0 items-center gap-1.5 bg-slate-950 px-3 text-xs font-bold uppercase tracking-wider text-emerald-400 sm:px-4">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          Live Alerts
        </div>
        <div className="relative flex-1 overflow-hidden">
          <div className="animate-marquee text-xs text-slate-200 sm:text-sm">
            {doubled.map((item, idx) => (
              <span key={`${item.id}-${idx}`} className="mx-6 inline-flex items-center gap-2">
                <span className="font-semibold text-emerald-300">{item.title}:</span>
                <span>{item.message}</span>
                <span className="ml-4 text-slate-600">•</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
