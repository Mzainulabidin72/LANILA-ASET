import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@/components/ui/Skeleton'

interface Props {
  icon: LucideIcon
  label: string
  value: number | null
  displayValue?: ReactNode
  hint: string
  state: 'loading' | 'error' | 'ready'
  /** rute di aplikasi; atau href="#id" untuk bagian di halaman yang sama */
  to?: string
  href?: string
  tone?: 'brand' | 'green' | 'violet' | 'amber'
  staggerIndex?: number
}

const TONE = {
  brand: 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300',
  green: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  amber: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
}

/** Kartu KPI yang bisa diklik. Angka tidak pernah ditampilkan saat data belum ada atau gagal dimuat. */
export default function KpiCard({ icon: Icon, label, value, displayValue, hint, state, to, href, tone = 'brand', staggerIndex = 0 }: Props) {
  const cls = 'card dashboard-enter block min-h-[112px] p-4 transition hover:border-brand-600/60 hover:shadow-md motion-reduce:transition-none'
  const style = { animationDelay: `${staggerIndex * 45}ms` }
  const body = (
    <>
      <div className="mb-2 flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <span className={`rounded-lg p-1.5 ${TONE[tone]}`}><Icon size={16} aria-hidden="true" /></span>
        {label}
      </div>
      {state === 'loading' ? <Skeleton className="h-8 w-16" /> : <p className={`text-3xl font-bold tabular-nums ${displayValue ? 'text-xl sm:text-2xl' : ''}`}>{state === 'error' || value === null ? '—' : displayValue ?? value}</p>}
      <p className="mt-1 text-xs leading-snug text-slate-600 dark:text-slate-400">{state === 'error' ? 'Data gagal dimuat.' : state === 'loading' ? '\u00a0' : hint}</p>
    </>
  )
  if (to) return <Link to={to} className={cls} style={style} aria-label={`${label}${value !== null && state === 'ready' ? `: ${value}` : ''}. Buka detail.`}>{body}</Link>
  return <a href={href} className={cls} style={style} aria-label={`${label}${value !== null && state === 'ready' ? `: ${value}` : ''}. Lihat rincian.`}>{body}</a>
}
