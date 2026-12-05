import { ClipboardCheck, HandCoins, Package } from 'lucide-react'
import ErrorMessage from '@/components/ui/ErrorMessage'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatDateTime } from '@/lib/format'
import type { ActivityItem } from '@/hooks/useDashboard'

const ICON = { asset: Package, loan: HandCoins, maintenance: ClipboardCheck }

interface Props { items: ActivityItem[] | undefined; loading: boolean; error: boolean; allowed: boolean; onRetry: () => void }

/** Aktivitas terbaru dari log audit, terbaru dulu. Hanya untuk Admin/Staf (aturan akses log). */
export default function ActivityFeed({ items, loading, error, allowed, onRetry }: Props) {
  return (
    <section className="card p-4" aria-label="Aktivitas Terbaru">
      <h2 className="mb-1 text-sm font-semibold">Aktivitas Terbaru</h2>
      {!allowed ? (
        <p className="py-6 text-center text-sm text-slate-600 dark:text-slate-400">Aktivitas hanya tersedia untuk Admin dan Staf.</p>
      ) : error ? (
        <ErrorMessage message="Aktivitas gagal dimuat." onRetry={onRetry} />
      ) : loading || !items ? (
        <div className="space-y-3 py-3" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-600 dark:text-slate-400">Belum ada aktivitas.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((it, index) => {
            const Icon = ICON[it.kind]
            return (
              <li key={it.id} className="dashboard-enter flex items-start gap-3 py-3" style={{ animationDelay: `${index * 35}ms` }}>
                <span className="mt-0.5 rounded-lg bg-brand-50 p-1.5 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"><Icon size={14} aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{it.text}</p>
                  <p className="truncate text-xs text-slate-700 dark:text-slate-300">
                    {[it.assetName, it.assetCode].filter(Boolean).join(' · ') || '—'}{it.detail ? ` · ${it.detail}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{formatDateTime(it.at)}{it.actor ? ` · oleh ${it.actor}` : ''}</p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
