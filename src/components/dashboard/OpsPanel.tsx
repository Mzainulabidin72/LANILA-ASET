import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import ErrorMessage from '@/components/ui/ErrorMessage'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatDate } from '@/lib/format'
import { daysBetween, todayISO } from '@/lib/dates'
import type { DashboardLoans, DashboardMaintenance } from '@/hooks/useDashboard'

function Shell({ title, to, linkLabel, children }: { title: string; to: string; linkLabel: string; children: ReactNode }) {
  return (
    <section className="card p-4" aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Link to={to} className="inline-flex min-h-[32px] items-center text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">{linkLabel}</Link>
      </div>
      {children}
    </section>
  )
}

const Stat = ({ label, value, tone }: { label: string; value: number; tone?: 'red' }) => (
  <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
    <p className="text-xs text-slate-600 dark:text-slate-400">{label}</p>
    <p className={`text-xl font-bold tabular-nums ${tone === 'red' && value > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{value}</p>
  </div>
)

function Row({ to, title, sub, right, late }: { to: string; title: string; sub: string; right: string; late?: boolean }) {
  return (
    <li>
      <Link to={to} className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="block truncate text-xs text-slate-600 dark:text-slate-400">{sub}</span>
        </span>
        <span className={`shrink-0 text-right text-xs font-semibold ${late ? 'text-red-700 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}`}>{right}</span>
      </Link>
    </li>
  )
}

const Loading = () => <div className="space-y-2" aria-busy="true" aria-label="Memuat"><Skeleton className="h-14 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>

interface PanelProps<T> { data: T | undefined; loading: boolean; error: boolean; onRetry: () => void }

export function LoansPanel({ data, loading, error, onRetry }: PanelProps<DashboardLoans>) {
  const today = todayISO()
  return (
    <Shell title="Peminjaman" to="/loans" linkLabel="Lihat semua">
      {error ? <ErrorMessage message="Data peminjaman gagal dimuat." onRetry={onRetry} /> : loading || !data ? <Loading /> : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <Stat label="Sedang dipinjam" value={data.onLoan} />
            <Stat label="Terlambat" value={data.overdue} tone="red" />
          </div>
          {data.overdue + data.onLoan === 0 ? (
            <p className="py-4 text-center text-sm text-slate-600 dark:text-slate-400">Tidak ada peminjaman aktif.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.overdueList.slice(0, 3).map((l) => (
                <Row key={l.id} to={`/loans?tab=overdue&q=${encodeURIComponent(l.asset?.asset_code ?? '')}`} late
                  title={l.asset?.name ?? '-'} sub={`${l.employee?.full_name ?? '-'} · jatuh tempo ${formatDate(l.due_date)}`}
                  right={`Terlambat ${l.due_date ? daysBetween(l.due_date, today) : 0} hari`} />
              ))}
              {data.upcomingList.slice(0, 4).map((l) => {
                const d = l.due_date ? daysBetween(today, l.due_date) : null
                return (
                  <Row key={l.id} to={`/loans?q=${encodeURIComponent(l.asset?.asset_code ?? '')}`}
                    title={l.asset?.name ?? '-'} sub={l.employee?.full_name ?? '-'}
                    right={d === null ? 'Tanpa jatuh tempo' : d === 0 ? 'Jatuh tempo hari ini' : `${formatDate(l.due_date)} · ${d} hari lagi`} />
                )
              })}
            </ul>
          )}
        </>
      )}
    </Shell>
  )
}

export function MaintenancePanel({ data, loading, error, onRetry }: PanelProps<DashboardMaintenance>) {
  const today = todayISO()
  return (
    <Shell title="Perawatan" to="/maintenance" linkLabel="Lihat semua">
      {error ? <ErrorMessage message="Data perawatan gagal dimuat." onRetry={onRetry} /> : loading || !data ? <Loading /> : (
        <>
          <div className="mb-3 grid grid-cols-3 gap-2">
            <Stat label="Terjadwal" value={data.scheduled} />
            <Stat label="Terlambat" value={data.overdue} tone="red" />
            <Stat label="Selesai" value={data.done} />
          </div>
          {data.scheduled + data.overdue === 0 ? (
            <p className="py-4 text-center text-sm text-slate-600 dark:text-slate-400">{data.done > 0 ? 'Tidak ada jadwal perawatan yang akan datang.' : 'Belum ada jadwal perawatan.'}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.overdueList.slice(0, 3).map((m) => (
                <Row key={m.id} to={`/maintenance?tab=overdue&q=${encodeURIComponent(m.asset?.asset_code ?? '')}`} late
                  title={m.asset?.name ?? '-'} sub={`${m.title} · jadwal ${formatDate(m.scheduled_date)}`}
                  right={`Terlambat ${daysBetween(m.scheduled_date, today)} hari`} />
              ))}
              {data.upcomingList.slice(0, 4).map((m) => {
                const d = daysBetween(today, m.scheduled_date)
                return (
                  <Row key={m.id} to={`/maintenance?q=${encodeURIComponent(m.asset?.asset_code ?? '')}`}
                    title={m.asset?.name ?? '-'} sub={m.title}
                    right={d === 0 ? 'Hari ini' : `${formatDate(m.scheduled_date)} · ${d} hari lagi`} />
                )
              })}
            </ul>
          )}
        </>
      )}
    </Shell>
  )
}
