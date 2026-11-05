import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Boxes, CheckCircle2, HandCoins, PackageOpen, Plus, RefreshCw } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useDashboardActivity, useDashboardLoans, useDashboardMaintenance } from '@/hooks/useDashboard'
import { usePortfolio } from '@/hooks/useWealth'
import { attentionSummary, isAvailable, isDamaged, isInventory } from '@/lib/dashboard'
import { formatDateTime } from '@/lib/format'
import ActivityFeed from '@/components/dashboard/ActivityFeed'
import AssetValueInfo from '@/components/dashboard/AssetValueInfo'
import AttentionSection from '@/components/dashboard/AttentionSection'
import ConditionOverview from '@/components/dashboard/ConditionOverview'
import KpiCard from '@/components/dashboard/KpiCard'
import { LoansPanel, MaintenancePanel } from '@/components/dashboard/OpsPanel'
import { PrivacyToggle } from '@/components/ui/Money'
import EmptyState from '@/components/ui/EmptyState'
import ErrorMessage from '@/components/ui/ErrorMessage'
import { Skeleton } from '@/components/ui/Skeleton'

type CardState = 'loading' | 'error' | 'ready'
const stateOf = (q: { isLoading: boolean; isError: boolean }): CardState => (q.isError ? 'error' : q.isLoading ? 'loading' : 'ready')
const worst = (...s: CardState[]): CardState => (s.includes('error') ? 'error' : s.includes('loading') ? 'loading' : 'ready')

export default function DashboardPage() {
  const navigate = useNavigate()
  const { profile, user, can } = useAuth()
  const canSeeActivity = can('admin', 'staff')
  const portfolio = usePortfolio()
  const loans = useDashboardLoans()
  const maint = useDashboardMaintenance()
  const activity = useDashboardActivity(canSeeActivity, { isAdmin: can('admin'), userId: user?.id })

  // Cakupan dashboard: aset fisik/inventaris yang belum diarsipkan (definisi di lib/dashboard.ts)
  const inventory = useMemo(() => (portfolio.data ?? []).filter(isInventory), [portfolio.data])
  const available = useMemo(() => inventory.filter(isAvailable), [inventory])
  const damaged = useMemo(() => inventory.filter(isDamaged), [inventory])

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
  const updatedAt = Math.max(portfolio.dataUpdatedAt, loans.dataUpdatedAt, maint.dataUpdatedAt)

  const noAssets = portfolio.isSuccess && inventory.length === 0
  const truncated = !!(loans.data?.truncated || maint.data?.truncated)

  const total = inventory.length
  const borrowed = loans.data ? loans.data.onLoan + loans.data.overdue : null
  const attentionState = worst(stateOf(portfolio), stateOf(loans), stateOf(maint))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Halo, {profile?.full_name?.split(' ')[0] || 'Pengguna'} 👋</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">Pantau kondisi, ketersediaan, dan aktivitas aset perusahaan Anda.</p>
          {updatedAt > 0 && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Diperbarui {formatDateTime(new Date(updatedAt))}</p>}
        </div>
        <div className="flex gap-2">
          <PrivacyToggle />
          <button onClick={refresh} disabled={refreshing} className="btn-secondary !px-3" aria-label="Muat ulang data dashboard" title="Muat ulang data">
            <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {noAssets ? (
        <EmptyState
          icon={PackageOpen}
          title="Belum ada aset"
          description="Mulai daftarkan aset perusahaan untuk memantau inventaris, peminjaman, kondisi, dan perawatannya dalam satu tempat."
          action={<button className="btn-primary" onClick={() => navigate('/assets/new')}><Plus size={18} aria-hidden="true" /> Tambah Aset</button>}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard icon={Boxes} label="Total Aset" state={stateOf(portfolio)} value={total} to="/assets?grp=inventory"
              hint="Terdaftar, tidak termasuk yang diarsipkan." />
            <KpiCard icon={CheckCircle2} tone="green" label="Aset Tersedia" state={stateOf(portfolio)} value={available.length} to="/assets?grp=inventory&avail=1"
              hint={total > 0 ? `${((available.length / total) * 100).toFixed(0)}% dari total. Aktif dan kondisi layak pakai.` : 'Aktif dan kondisi layak pakai.'} />
            <KpiCard icon={HandCoins} tone="violet" label="Sedang Dipinjam" state={stateOf(loans)} value={borrowed} to="/loans"
              hint={loans.data ? `${loans.data.onLoan} berjalan · ${loans.data.overdue} terlambat` : ''} />
            <KpiCard icon={AlertTriangle} tone="amber" label="Perlu Perhatian" state={attentionState} value={attention.unique} href="#perlu-perhatian"
              hint={attention.unique === 0 ? 'Tidak ada aset yang perlu ditangani.' : `${attention.loans} pinjaman · ${attention.maintenance} perawatan · ${attention.damaged} rusak/hilang${truncated ? ' (perkiraan)' : ''}`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              {portfolio.isError ? (
                <ErrorMessage message="Data aset gagal dimuat. Periksa koneksi internet Anda." onRetry={() => portfolio.refetch()} />
              ) : portfolio.isLoading ? (
                <div className="card p-4" aria-busy="true" aria-label="Memuat kondisi aset"><Skeleton className="mb-3 h-4 w-28" /><Skeleton className="h-48 w-full" /></div>
              ) : <ConditionOverview assets={inventory} />}
            </div>
            {portfolio.isSuccess && <AssetValueInfo assets={inventory} />}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <LoansPanel data={loans.data} loading={loans.isLoading} error={loans.isError} onRetry={() => loans.refetch()} />
            <MaintenancePanel data={maint.data} loading={maint.isLoading} error={maint.isError} onRetry={() => maint.refetch()} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <AttentionSection
              loans={loans.data}
              maintenance={maint.data}
              damaged={portfolio.isSuccess ? damaged : undefined}
              summary={attention}
              failed={failed}
              loading={portfolio.isLoading || loans.isLoading || maint.isLoading}
            />
            <ActivityFeed items={activity.data} loading={activity.isLoading} error={activity.isError} allowed={canSeeActivity} onRetry={() => activity.refetch()} />
          </div>
        </>
      )}
    </div>
  )
}
