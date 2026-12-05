import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, Banknote, Boxes, CheckCircle2, Clock3, HandCoins, PackageOpen, Plus, RefreshCw, ShieldAlert, Wrench } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useDashboardActivity, useDashboardLoans, useDashboardMaintenance } from '@/hooks/useDashboard'
import { usePortfolio } from '@/hooks/useWealth'
import { acquisitionInfo, attentionSummary, currentValueInfo, isDamaged, isInventory } from '@/lib/dashboard'
import { formatDateTime } from '@/lib/format'
import { ROLE_LABEL } from '@/types/database'
import ActivityFeed from '@/components/dashboard/ActivityFeed'
import AssetAnalytics from '@/components/dashboard/AssetAnalytics'
import AttentionSection from '@/components/dashboard/AttentionSection'
import KpiCard from '@/components/dashboard/KpiCard'
import { LoansPanel, MaintenancePanel } from '@/components/dashboard/OpsPanel'
import Money, { PrivacyToggle } from '@/components/ui/Money'
import EmptyState from '@/components/ui/EmptyState'
import ErrorMessage from '@/components/ui/ErrorMessage'
import { Skeleton } from '@/components/ui/Skeleton'
import { useDemo } from '@/contexts/DemoContext'

type CardState = 'loading' | 'error' | 'ready'
const stateOf = (q: { isLoading: boolean; isError: boolean }): CardState => (q.isError ? 'error' : q.isLoading ? 'loading' : 'ready')

export default function DashboardPage() {
  const navigate = useNavigate()
  const { profile, user, can } = useAuth()
  const { demoMode } = useDemo()
  const canSeeActivity = can('admin', 'staff')
  const canEdit = can('admin', 'staff')
  const portfolio = usePortfolio()
  const loans = useDashboardLoans()
  const maint = useDashboardMaintenance()
  const activity = useDashboardActivity(canSeeActivity, { isAdmin: can('admin'), userId: user?.id })

  // Cakupan dashboard: aset fisik/inventaris yang belum diarsipkan (definisi di lib/dashboard.ts)
  const inventory = useMemo(() => (portfolio.data ?? []).filter(isInventory), [portfolio.data])
  const damaged = useMemo(() => inventory.filter(isDamaged), [inventory])
  const inspection = useMemo(() => inventory.filter((asset) => asset.condition === 'rusak_ringan'), [inventory])
  const assetsUnderMaintenance = useMemo(() => inventory.filter((asset) => asset.status === 'perawatan'), [inventory])
  const acquisition = useMemo(() => acquisitionInfo(inventory), [inventory])
  const estimatedValue = useMemo(() => currentValueInfo(inventory), [inventory])

  // Aset unik yang butuh perhatian; sumber yang gagal tidak ikut dihitung (dan diberitahukan)
  const attention = useMemo(
    () => attentionSummary(loans.data?.overdueAssetIds ?? [], maint.data?.overdueAssetIds ?? [], damaged.map((a) => a.id)),
    [loans.data, maint.data, damaged],
  )
  const failed = [portfolio.isError && 'aset', loans.isError && 'peminjaman', maint.isError && 'perawatan'].filter((x): x is string => !!x)

  const refreshing = portfolio.isFetching || loans.isFetching || maint.isFetching || activity.isFetching
  const refresh = () => {
    if (refreshing) return // cegah permintaan ganda saat sedang memuat
    void Promise.all([portfolio.refetch(), loans.refetch(), maint.refetch(), canSeeActivity ? activity.refetch() : Promise.resolve()])
  }
  const updatedAt = Math.max(portfolio.dataUpdatedAt, loans.dataUpdatedAt, maint.dataUpdatedAt, activity.dataUpdatedAt)

  const noAssets = portfolio.isSuccess && inventory.length === 0

  const total = inventory.length
  const active = inventory.filter((asset) => asset.status === 'aktif').length
  const borrowed = loans.data ? loans.data.onLoan + loans.data.overdue : null
  const todayLabel = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())
  const roleLabel = profile?.role ? ROLE_LABEL[profile.role] : 'Pengguna'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">Selamat datang, {profile?.full_name?.split(' ')[0] || 'Pengguna'}</h1>
            {demoMode && <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">DEMO DATA</span>}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">{roleLabel} · {todayLabel}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {updatedAt > 0 ? `Data terakhir disinkronkan ${formatDateTime(new Date(updatedAt))}` : 'Sinkronisasi data belum tersedia'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PrivacyToggle />
          <button onClick={refresh} disabled={refreshing} className="btn-secondary !px-3" aria-label="Muat ulang data dashboard" title="Muat ulang data">
            <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => navigate('/assets/new')} className="btn-primary !min-h-10 !px-3"><Plus size={16} aria-hidden="true" />Tambah Aset</button>
              <button onClick={() => navigate('/loans?new=1')} className="btn-secondary !min-h-10 !px-3"><HandCoins size={16} aria-hidden="true" />Catat Peminjaman</button>
              <button onClick={() => navigate('/maintenance?new=1')} className="btn-secondary !min-h-10 !px-3"><Wrench size={16} aria-hidden="true" />Jadwalkan Perawatan</button>
            </div>
          )}
        </div>
      </div>

      {noAssets && <EmptyState
        icon={PackageOpen}
        title="Belum ada aset"
        description="Daftarkan aset perusahaan untuk mulai memantau inventaris, peminjaman, dan perawatan."
        action={canEdit ? <button className="btn-primary" onClick={() => navigate('/assets/new')}><Plus size={18} aria-hidden="true" /> Tambah Aset</button> : undefined}
      />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard icon={Boxes} label="Total Aset" state={stateOf(portfolio)} value={portfolio.isSuccess ? total : null} to="/assets?grp=inventory" staggerIndex={0}
          hint="Snapshot inventaris aktif; tidak termasuk arsip." />
        <KpiCard icon={Banknote} label="Total Harga Perolehan" state={stateOf(portfolio)} value={portfolio.isSuccess ? acquisition.total : null} displayValue={portfolio.isSuccess ? <Money value={acquisition.total} /> : undefined} to="/reports" staggerIndex={1}
          hint={`${acquisition.counted} IDR dihitung · ${acquisition.missing} tanpa harga · ${acquisition.foreign} mata uang asing.`} />
        <KpiCard icon={Activity} label="Estimasi Nilai Saat Ini" state={stateOf(portfolio)} value={portfolio.isSuccess ? estimatedValue.total : null} displayValue={portfolio.isSuccess ? <Money value={estimatedValue.total} /> : undefined} to="/reports" staggerIndex={2}
          hint={`${estimatedValue.counted} snapshot IDR · ${estimatedValue.missing} belum dinilai · ${estimatedValue.foreign} mata uang asing.`} />
        <KpiCard icon={CheckCircle2} tone="green" label="Aset Aktif" state={stateOf(portfolio)} value={portfolio.isSuccess ? active : null} to="/assets?grp=inventory&st=aktif" staggerIndex={3}
          hint="Status aktif saat ini." />
        <KpiCard icon={HandCoins} tone="violet" label="Sedang Dipinjam" state={stateOf(loans)} value={borrowed} to="/loans" staggerIndex={4}
          hint={loans.data ? `${loans.data.onLoan} tepat waktu · ${loans.data.overdue} terlambat` : 'Termasuk seluruh pinjaman yang belum dikembalikan.'} />
        <KpiCard icon={Wrench} tone="amber" label="Dalam Perawatan" state={stateOf(portfolio)} value={portfolio.isSuccess ? assetsUnderMaintenance.length : null} to="/maintenance" staggerIndex={5}
          hint="Status aset saat ini." />
        <KpiCard icon={ShieldAlert} tone="amber" label="Rusak / Hilang" state={stateOf(portfolio)} value={portfolio.isSuccess ? damaged.length : null} to="/assets?grp=inventory" staggerIndex={6}
          hint="Rusak berat atau hilang." />
        <KpiCard icon={Clock3} tone="amber" label="Peminjaman Terlambat" state={stateOf(loans)} value={loans.data?.overdue ?? null} to="/loans?tab=overdue" staggerIndex={7}
          hint="Belum dikembalikan dan melewati tanggal jatuh tempo." />
      </div>

      {portfolio.isError ? (
        <ErrorMessage message="Data aset gagal dimuat. Periksa koneksi internet Anda." onRetry={() => portfolio.refetch()} />
      ) : portfolio.isLoading ? (
        <div className="card p-4" aria-busy="true" aria-label="Memuat analitik aset"><Skeleton className="mb-3 h-4 w-40" /><Skeleton className="h-56 w-full" /></div>
      ) : <AssetAnalytics assets={portfolio.data ?? []} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <LoansPanel data={loans.data} loading={loans.isLoading} error={loans.isError} onRetry={() => loans.refetch()} />
        <MaintenancePanel data={maint.data} loading={maint.isLoading} error={maint.isError} onRetry={() => maint.refetch()} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <AttentionSection
          loans={loans.data}
          maintenance={maint.data}
          damaged={portfolio.isSuccess ? damaged : undefined}
          inspection={portfolio.isSuccess ? inspection : []}
          summary={attention}
          failed={failed}
          loading={portfolio.isLoading || loans.isLoading || maint.isLoading}
        />
        <ActivityFeed items={activity.data} loading={activity.isLoading} error={activity.isError} allowed={canSeeActivity} onRetry={() => activity.refetch()} />
      </div>
    </div>
  )
}
