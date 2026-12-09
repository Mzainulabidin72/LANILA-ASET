import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDate } from '@/lib/format'
import { maintState } from '@/lib/maintenance'
import type { MaintenanceWithRefs } from '@/hooks/useMaintenance'

interface Props {
  items: MaintenanceWithRefs[]
  today: string
  onDetail: (item: MaintenanceWithRefs) => void
}

export default function MaintenanceCalendar({ items, today, onDetail }: Props) {
  const [cursor, setCursor] = useState(() => new Date(`${today}T00:00:00`))
  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const title = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(cursor)
  const days = useMemo(() => {
    const first = new Date(year, month, 1)
    const start = new Date(year, month, 1 - first.getDay())
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  }, [year, month])
  const move = (offset: number) => setCursor(new Date(year, month + offset, 1))

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b p-3 dark:border-slate-800">
        <button type="button" className="btn-ghost !min-h-[40px] !px-3" onClick={() => move(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button>
        <h2 className="font-semibold capitalize">{title}</h2>
        <button type="button" className="btn-ghost !min-h-[40px] !px-3" onClick={() => move(1)} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 border-b text-center text-xs font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-400">
        {['Min','Sen','Sel','Rab','Kam','Jum','Sab'].map((d) => <div key={d} className="p-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`
          const events = items.filter((m) => m.scheduled_date === date)
          const outside = day.getMonth() !== month
          return (
            <div key={date} className={`min-h-24 border-b border-r p-1.5 dark:border-slate-800 ${outside ? 'bg-slate-50/50 text-slate-400 dark:bg-slate-900/30' : ''}`}>
              <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${date === today ? 'bg-brand-700 text-white' : ''}`}>{day.getDate()}</span>
              <div className="mt-1 space-y-1">
                {events.slice(0,3).map((m) => {
                  const state = maintState(m, today)
                  const tone = state === 'selesai' ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                    : state === 'terlambat' ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                    : state === 'dibatalkan' ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    : 'bg-brand-100 text-brand-800 dark:bg-brand-900/40 dark:text-brand-300'
                  return (
                    <button key={m.id} type="button" onClick={() => onDetail(m)} title={formatDate(m.scheduled_date)} className={`block w-full truncate rounded px-1.5 py-1 text-left text-[11px] font-medium ${tone}`}>
                      {m.title}
                    </button>
                  )
                })}
                {events.length > 3 && <p className="text-[11px] text-slate-600 dark:text-slate-400">+{events.length - 3} lagi</p>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
