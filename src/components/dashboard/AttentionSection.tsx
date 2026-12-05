import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, PackageX, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { daysBetween, todayISO } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { CONDITION_LABEL } from '@/types/database'
import type { DashboardLoans, DashboardMaintenance } from '@/hooks/useDashboard'
import type { AssetWithRefs } from '@/hooks/useAssets'
import type { AttentionSummary } from '@/lib/dashboard'

interface Props {
  loans: DashboardLoans | undefined
  maintenance: DashboardMaintenance | undefined
  damaged: AssetWithRefs[] | undefined
  inspection?: AssetWithRefs[]
  summary: AttentionSummary | null
  /** sumber yang gagal/belum selesai dimuat */
  failed: string[]
  loading: boolean
}

interface Alert { key: string; icon: typeof AlertTriangle; title: string; asset: string; meta: string; to: string; cta: string; severity: 'critical' | 'warning' | 'info' }

const MAX_EACH = 3

/** Peringatan operasional yang bisa ditindaklanjuti. Pesan "normal" hanya tampil jika SEMUA sumber berhasil diperiksa. */
export default function AttentionSection({ loans, maintenance, damaged, inspection = [], summary, failed, loading }: Props) {
  const today = todayISO()
  const alerts: Alert[] = [
    ...(loans?.overdueList ?? []).slice(0, MAX_EACH).map((l) => ({
      key: `l-${l.id}`, icon: AlertTriangle, title: 'Peminjaman terlambat dikembalikan', asset: l.asset?.name ?? '-', severity: 'critical' as const,
      meta: `${l.employee?.full_name ?? '-'} · jatuh tempo ${formatDate(l.due_date)} (${l.due_date ? daysBetween(l.due_date, today) : 0} hari)`,
      to: `/loans?tab=overdue&q=${encodeURIComponent(l.asset?.asset_code ?? '')}`, cta: 'Lihat peminjaman',
    })),
    ...(maintenance?.overdueList ?? []).slice(0, MAX_EACH).map((m) => ({
      key: `m-${m.id}`, icon: Wrench, title: 'Jadwal perawatan terlambat', asset: m.asset?.name ?? '-', severity: 'critical' as const,
      meta: `${m.title} · jadwal ${formatDate(m.scheduled_date)} (${daysBetween(m.scheduled_date, today)} hari)`,
      to: `/maintenance?tab=overdue&q=${encodeURIComponent(m.asset?.asset_code ?? '')}`, cta: 'Lihat jadwal',
    })),
    ...(maintenance?.upcomingList ?? []).slice(0, 2).map((m) => ({
      key: `mu-${m.id}`, icon: CalendarClock, title: 'Perawatan akan datang', asset: m.asset?.name ?? '-', severity: 'info' as const,
      meta: `${m.title} · jadwal ${formatDate(m.scheduled_date)}`,
      to: `/maintenance?q=${encodeURIComponent(m.asset?.asset_code ?? '')}`, cta: 'Lihat jadwal',
    })),
    ...(damaged ?? []).slice(0, MAX_EACH).map((a) => ({
      key: `d-${a.id}`, icon: PackageX, title: a.condition === 'hilang' ? 'Aset hilang' : 'Aset rusak berat', asset: a.name, severity: 'critical' as const,
      meta: `${a.asset_code} · kondisi ${CONDITION_LABEL[a.condition]}`, to: `/assets/${a.id}`, cta: 'Lihat aset',
    })),
    ...inspection.slice(0, MAX_EACH).map((a) => ({
      key: `i-${a.id}`, icon: ClipboardCheck, title: 'Aset perlu diperiksa', asset: a.name, severity: 'warning' as const,
      meta: `${a.asset_code} · kondisi ${CONDITION_LABEL[a.condition]}`, to: `/assets/${a.id}`, cta: 'Lihat aset',
    })),
  ]
  const totalAlerts = (loans?.overdue ?? summary?.loans ?? 0)
    + (maintenance?.overdue ?? summary?.maintenance ?? 0)
    + (maintenance?.scheduled ?? 0)
    + (damaged?.length ?? summary?.damaged ?? 0)
    + inspection.length
  const hidden = Math.max(0, totalAlerts - alerts.length)

  return (
    <section id="perlu-perhatian" className="card scroll-mt-4 p-4" aria-label="Perlu Perhatian">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Perlu Perhatian</h2>
        {summary && summary.unique > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">{summary.unique} aset</span>}
      </div>

      {failed.length > 0 && (
        <p role="alert" className="mb-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
          Sebagian data gagal dimuat ({failed.join(', ')}), jadi daftar ini mungkin belum lengkap.
        </p>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-slate-600 dark:text-slate-400" aria-busy="true">Memeriksa…</p>
      ) : alerts.length === 0 ? (
        failed.length === 0 ? (
          <p className="flex items-center justify-center gap-2 py-6 text-sm text-slate-700 dark:text-slate-300"><CheckCircle2 size={18} className="text-green-600" aria-hidden="true" /> Semua aktivitas operasional berjalan normal.</p>
        ) : null
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {alerts.map(({ key, icon: Icon, title, asset, meta, to, cta, severity }) => {
            const tone = severity === 'critical'
              ? 'bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300'
              : severity === 'warning'
                ? 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                : 'bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-300'
            return (
              <li key={key} className="flex items-start gap-3 py-3">
                <span className={`mt-0.5 rounded-lg p-1.5 ${tone}`}><Icon size={16} aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{title}</p>
                  <p className="truncate text-sm text-slate-800 dark:text-slate-200">{asset}</p>
                  <p className="truncate text-xs text-slate-600 dark:text-slate-400">{meta}</p>
                </div>
                <Link to={to} className="inline-flex min-h-[44px] shrink-0 items-center text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">{cta}</Link>
              </li>
            )
          })}
        </ul>
      )}
      {hidden > 0 && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Dan {hidden} lainnya. Buka Peminjaman, Perawatan, atau Aset untuk daftar lengkap.</p>}
      {summary && summary.unique > 0 && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{summary.loans} peminjaman terlambat · {summary.maintenance} perawatan terlambat · {summary.damaged} rusak berat/hilang</p>}
    </section>
  )
}
