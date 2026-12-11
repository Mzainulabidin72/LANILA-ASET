import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { FileSearch } from 'lucide-react'
import { fetchCategoryOptions, fetchLocationOptions } from '@/hooks/useAssets'
import { errorMessage } from '@/lib/errors'
import { isValidRange } from '@/lib/loans'
import {
  exportAssetReport, exportLoanReport, exportMaintenanceReport, fetchAssetReportRows, fetchLoanReportRows, fetchMaintenanceReportRows,
  type AssetReportFilters, type LoanReportFilters, type MaintenanceReportFilters,
} from '@/lib/reports'
import { REPORT_LABEL, groupAssets, pageSlice, periodText, type ExportFormat, type ReportKind } from '@/lib/reportData'
import { CONDITION_LABEL, STATUS_LABEL } from '@/types/database'
import { formatRupiah } from '@/lib/format'
import ReportFilters, { type LookupState } from '@/components/reports/ReportFilters'
import { AssetPreview, GroupedPreview, LoanPreview, MaintenancePreview } from '@/components/reports/ReportPreviews'
import ReportSummary from '@/components/reports/ReportSummary'
import ReportTypeCards from '@/components/reports/ReportTypeCards'
import ErrorMessage from '@/components/ui/ErrorMessage'
import Pagination from '@/components/ui/Pagination'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const KINDS: ReportKind[] = ['overview', 'assets', 'valuation', 'by_location', 'by_condition', 'loans', 'maintenance']
const LOAN_STATES = ['active', 'overdue', 'returned'] as const
const LOAN_STATE_LABEL = { active: 'Sedang dipinjam', overdue: 'Terlambat', returned: 'Sudah dikembalikan' } as const
const MAINT_STATES = ['scheduled', 'ongoing', 'overdue', 'completed'] as const
const MAINT_STATE_LABEL = { scheduled: 'Terjadwal', ongoing: 'Sedang berlangsung', overdue: 'Terlambat', completed: 'Selesai' } as const
const PREVIEW_PAGE = 20
const STALE = 30_000

const asLookup = (q: { data: { id: string; name: string }[] | undefined; isLoading: boolean; isError: boolean; refetch: () => unknown }): LookupState => ({
  data: q.data, isLoading: q.isLoading, isError: q.isError, refetch: () => { void q.refetch() },
})

export default function ReportsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [busy, setBusy] = useState<ExportFormat | null>(null)

  // Filter disimpan di URL. Laporan aset dan peminjaman memakai filter masing-masing; yang tidak relevan tidak pernah dipakai.
  const kindParam = params.get('kind') as ReportKind | null
  const kind: ReportKind = kindParam && KINDS.includes(kindParam) ? kindParam : 'assets'
  const family = kind === 'loans' ? 'loans' : kind === 'maintenance' ? 'maintenance' : 'assets'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const condParam = params.get('cond') ?? ''
  const statusParam = params.get('status') ?? ''
  const stateParam = params.get('lstate') ?? ''
  const maintStateParam = params.get('mstate') ?? ''
  const assetFilters: AssetReportFilters = useMemo(() => ({
    category: params.get('cat') ?? '',
    location: params.get('loc') ?? '',
    condition: condParam in CONDITION_LABEL ? condParam : '',
    status: statusParam in STATUS_LABEL ? statusParam : '',
  }), [params, condParam, statusParam])
  const loanFilters: LoanReportFilters = useMemo(() => ({
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    state: (LOAN_STATES as readonly string[]).includes(stateParam) ? (stateParam as LoanReportFilters['state']) : '',
  }), [params, stateParam])
  const maintenanceFilters: MaintenanceReportFilters = useMemo(() => ({
    from: params.get('mfrom') ?? '',
    to: params.get('mto') ?? '',
    status: '',
    state: (MAINT_STATES as readonly string[]).includes(maintStateParam) ? (maintStateParam as MaintenanceReportFilters['state']) : '',
  }), [params, maintStateParam])
  const rangeOk = family === 'maintenance'
    ? isValidRange(maintenanceFilters.from, maintenanceFilters.to)
    : isValidRange(loanFilters.from, loanFilters.to)

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    next.delete('page')
    setParams(next, { replace: true })
  }
  const setKind = (k: ReportKind) => update('kind', k === 'assets' ? '' : k)

  // Opsi filter dari server (kunci sama dengan useLookups, jadi tidak diambil dua kali)
  const categories = useQuery({ queryKey: ['lookups', 'categories'], queryFn: fetchCategoryOptions, staleTime: 5 * 60_000 })
  const locations = useQuery({ queryKey: ['lookups', 'locations'], queryFn: fetchLocationOptions, staleTime: 5 * 60_000 })

  // Satu sumber data: dipakai pratinjau DAN ekspor. Tiga laporan aset berbagi satu query (pengelompokan dilakukan di klien).
  const assetsQ = useQuery({ queryKey: ['reports', 'assets', assetFilters], enabled: family === 'assets', staleTime: STALE, queryFn: () => fetchAssetReportRows(assetFilters) })
  const loansQ = useQuery({ queryKey: ['reports', 'loans', loanFilters], enabled: (family === 'loans' || kind === 'overview') && rangeOk, staleTime: STALE, queryFn: () => fetchLoanReportRows(loanFilters) })
  const maintenanceQ = useQuery({ queryKey: ['reports', 'maintenance', maintenanceFilters], enabled: (family === 'maintenance' || kind === 'overview') && rangeOk, staleTime: STALE, queryFn: () => fetchMaintenanceReportRows(maintenanceFilters) })
  const active = family === 'loans' ? loansQ : family === 'maintenance' ? maintenanceQ : assetsQ
  const assetRows = assetsQ.data
  const loanRows = loansQ.data
  const maintenanceRows = maintenanceQ.data
  const rows = family === 'loans' ? loanRows : family === 'maintenance' ? maintenanceRows : assetRows
  const total = rows?.length ?? 0

  const groups = useMemo(
    () => (assetRows && (kind === 'by_location' || kind === 'by_condition') ? groupAssets(assetRows, kind) : null),
    [assetRows, kind],
  )
  const valuationData = useMemo(() => {
    if (!assetRows || kind !== 'valuation') return null
    const categoryMap = new Map<string, { count: number; value: number }>()
    const locationMap = new Map<string, { count: number; value: number }>()
    const trendMap = new Map<string, { count: number; value: number }>()
    for (const r of assetRows) {
      const cat = r.category || 'Tanpa kategori'
      const loc = r.location || 'Tanpa lokasi'
      const catV = categoryMap.get(cat) ?? { count: 0, value: 0 }
      catV.count++; catV.value += r.acquisition_price
      categoryMap.set(cat, catV)
      const locV = locationMap.get(loc) ?? { count: 0, value: 0 }
      locV.count++; locV.value += r.acquisition_price
      locationMap.set(loc, locV)
      if (r.acquisition_date) {
        const month = r.acquisition_date.slice(0, 7)
        const trend = trendMap.get(month) ?? { count: 0, value: 0 }
        trend.count++; trend.value += r.acquisition_price
        trendMap.set(month, trend)
      }
    }
    return {
      category: [...categoryMap].map(([name, v]) => ({ name, count: v.count, value: v.value })),
      location: [...locationMap].map(([name, v]) => ({ name, count: v.count, value: v.value })),
      trend: [...trendMap].sort((a, b) => a[0].localeCompare(b[0])).map(([name, v]) => ({ name, count: v.count, value: v.value })),
      condition: groupAssets(assetRows, 'by_condition'),
    }
  }, [assetRows, kind])

  // Ringkasan filter aktif (chip) dan teks untuk berkas
  const chips: string[] = useMemo(() => {
    if (family === 'loans') {
      const c: string[] = []
      if (loanFilters.from || loanFilters.to) c.push(`Tanggal: ${periodText(loanFilters.from, loanFilters.to)}`)
      if (loanFilters.state) c.push(`Status: ${LOAN_STATE_LABEL[loanFilters.state]}`)
      return c
    }
    if (family === 'maintenance') {
      const c: string[] = []
      if (maintenanceFilters.from || maintenanceFilters.to) c.push(`Tanggal jadwal: ${periodText(maintenanceFilters.from, maintenanceFilters.to)}`)
      if (maintenanceFilters.state) c.push(`Status: ${MAINT_STATE_LABEL[maintenanceFilters.state]}`)
      return c
    }
    const c: string[] = []
    if (assetFilters.category) c.push(`Kategori: ${categories.data?.find((x) => x.id === assetFilters.category)?.name ?? '...'}`)
    if (assetFilters.location) c.push(`Lokasi: ${locations.data?.find((x) => x.id === assetFilters.location)?.name ?? '...'}`)
    if (assetFilters.condition) c.push(`Kondisi: ${CONDITION_LABEL[assetFilters.condition as keyof typeof CONDITION_LABEL]}`)
    if (assetFilters.status) c.push(`Status: ${STATUS_LABEL[assetFilters.status as keyof typeof STATUS_LABEL]}`)
    return c
  }, [family, loanFilters, maintenanceFilters, assetFilters, categories.data, locations.data])

  const clearFilters = () => {
    const next = new URLSearchParams(params)
    for (const k of family === 'loans'
      ? ['from', 'to', 'lstate']
      : family === 'maintenance'
        ? ['mfrom', 'mto', 'mstate']
        : ['cat', 'loc', 'cond', 'status']) next.delete(k)
    next.delete('page')
    setParams(next, { replace: true })
  }

  const slice = family === 'loans'
    ? pageSlice(loanRows ?? [], page, PREVIEW_PAGE)
    : family === 'maintenance'
      ? pageSlice(maintenanceRows ?? [], page, PREVIEW_PAGE)
      : kind === 'assets' ? pageSlice(assetRows ?? [], page, PREVIEW_PAGE) : null
  const canExport = !active.isLoading && !active.isError && !active.isFetching && total > 0

  const run = async (format: ExportFormat) => {
    if (busy || !canExport) return
    setBusy(format)
    try {
      const meta = { filterText: chips.join(', '), generatedAt: new Date() }
      if (kind === 'loans') {
        await exportLoanReport(format, loanRows ?? [], { ...meta, period: periodText(loanFilters.from, loanFilters.to) })
      } else if (kind === 'maintenance') {
        await exportMaintenanceReport(format, maintenanceRows ?? [], { ...meta, period: periodText(maintenanceFilters.from, maintenanceFilters.to) })
      } else {
        const assetKind = kind === 'by_location' || kind === 'by_condition' || kind === 'assets' ? kind : 'assets'
        await exportAssetReport(assetKind, format, assetRows ?? [], meta)
      }
      toast.success(`Berkas ${format === 'xlsx' ? 'Excel' : format === 'csv' ? 'CSV' : 'PDF'} dibuat dengan ${total} data. Periksa folder unduhan Anda.`)
    } catch (e) {
      toast.error(errorMessage(e, 'Berkas gagal dibuat. Coba lagi.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Laporan</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">Pilih jenis laporan, atur filter, lalu tinjau dan unduh hasilnya.</p>
      </div>

      <ReportTypeCards value={kind} onChange={setKind} />

      <ReportFilters
        family={family}
        asset={assetFilters}
        loan={loanFilters}
        maintenance={maintenanceFilters}
        categories={asLookup(categories)}
        locations={asLookup(locations)}
        onAsset={(k, v) => update({ category: 'cat', location: 'loc', condition: 'cond', status: 'status' }[k], v)}
        onLoan={(k, v) => update(k === 'state' ? 'lstate' : k, v)}
        onMaintenance={(k, v) => update(k === 'state' ? 'mstate' : k === 'from' ? 'mfrom' : 'mto', v)}
        activeCount={chips.length}
        onClear={clearFilters}
      />

      {(family === 'loans' || family === 'maintenance') && !rangeOk ? (
        <p className="card p-4 text-sm text-slate-700 dark:text-slate-300">Laporan akan tampil setelah rentang tanggal diperbaiki.</p>
      ) : active.isError ? (
        <ErrorMessage message={`${errorMessage(active.error, 'Data laporan gagal dimuat.')} Berkas tidak dibuat dari data yang tidak lengkap.`} onRetry={() => active.refetch()} />
      ) : active.isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Memuat laporan">
          <Skeleton className="h-28 w-full" />
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
        </div>
      ) : (
        <>
          {kind === 'valuation' && valuationData && (
            <section className="space-y-3" aria-label="Analisis kondisi dan nilai aset">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  ['Total aset', assetRows?.length ?? 0],
                  ['Total nilai perolehan', formatRupiah((assetRows ?? []).reduce((sum, r) => sum + r.acquisition_price, 0))],
                  ['Baik', valuationData.condition.find((g) => g.key === 'baik')?.count ?? 0],
                  ['Memerlukan perhatian', (assetRows ?? []).filter((r) => r.condition !== 'baik').length],
                ].map(([label, value]) => (
                  <div key={String(label)} className="card p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{value}</p></div>
                ))}
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <div className="card p-4">
                  <h3 className="mb-3 text-sm font-semibold">Nilai perolehan per kategori</h3>
                  <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={valuationData.category}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" name="Nilai perolehan" fill="#0e7490" /></BarChart></ResponsiveContainer></div>
                </div>
                <div className="card p-4">
                  <h3 className="mb-3 text-sm font-semibold">Nilai perolehan per lokasi</h3>
                  <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={valuationData.location}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" name="Nilai perolehan" fill="#7c3aed" /></BarChart></ResponsiveContainer></div>
                </div>
              </div>
            </section>
          )}
          {kind === 'overview' && (
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan indikator laporan">
              {[
                ['Total aset', assetRows?.length ?? 0],
                ['Nilai perolehan', formatRupiah((assetRows ?? []).reduce((sum, r) => sum + r.acquisition_price, 0))],
                ['Baik', (assetRows ?? []).filter((r) => r.condition === 'baik').length],
                ['Perlu diperbaiki', (assetRows ?? []).filter((r) => r.condition === 'rusak_ringan').length],
                ['Rusak berat', (assetRows ?? []).filter((r) => r.condition === 'rusak_berat').length],
                ['Hilang', (assetRows ?? []).filter((r) => r.condition === 'hilang').length],
                ['Sedang dipinjam', (loanRows ?? []).filter((r) => r.return_date === null).length],
                ['Peminjaman terlambat', (loanRows ?? []).filter((r) => (r.overdue_days ?? 0) > 0).length],
                ['Perawatan terjadwal', (maintenanceRows ?? []).filter((r) => r.status === 'terjadwal').length],
                ['Pengeluaran perawatan', formatRupiah((maintenanceRows ?? []).reduce((sum, r) => sum + r.cost, 0))],
              ].map(([label, value]) => (
                <div key={String(label)} className="card p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
                </div>
              ))}
            </section>
          )}
          <ReportSummary
            title={REPORT_LABEL[kind]}
            total={total}
            groups={groups?.length}
            shown={slice ? { from: slice.from, to: slice.to } : undefined}
            chips={chips}
            period={kind === 'loans'
              ? periodText(loanFilters.from, loanFilters.to)
              : kind === 'maintenance'
                ? periodText(maintenanceFilters.from, maintenanceFilters.to)
                : undefined}
            updatedAt={active.dataUpdatedAt}
            canExport={canExport}
            busy={busy}
            refreshing={active.isFetching}
            onExport={run}
            onRefresh={() => active.refetch()}
          />

          {total === 0 ? (
            <div className="card mx-auto flex max-w-xl flex-col items-center px-6 py-8 text-center">
              <span className="mb-3 rounded-2xl bg-brand-50 p-3 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"><FileSearch size={26} aria-hidden="true" /></span>
              <h2 className="text-base font-semibold">Tidak ada data untuk laporan ini</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">Filter yang dipilih mungkin tidak cocok dengan data apa pun.</p>
              {chips.length > 0 && <button className="btn-secondary mt-4" onClick={clearFilters}>Hapus filter</button>}
            </div>
          ) : (
            <div className={active.isFetching ? 'opacity-70 transition-opacity motion-reduce:transition-none' : ''}>
              {(kind === 'assets' || kind === 'overview' || kind === 'valuation') && slice && <AssetPreview rows={(slice.items as typeof assetRows) ?? []} />}
              {(kind === 'by_location' || kind === 'by_condition') && groups && <GroupedPreview groups={groups} kind={kind} />}
              {kind === 'loans' && slice && <LoanPreview rows={(slice.items as typeof loanRows) ?? []} startIndex={slice.from - 1} />}
              {kind === 'maintenance' && slice && <MaintenancePreview rows={(slice.items as typeof maintenanceRows) ?? []} />}
              {slice && slice.pages > 1 && (
                <div className="mt-4">
                  <Pagination page={slice.page} pageSize={PREVIEW_PAGE} total={slice.total} onChange={(p) => { const n = new URLSearchParams(params); if (p === 1) n.delete('page'); else n.set('page', String(p)); setParams(n, { replace: true }) }} />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
