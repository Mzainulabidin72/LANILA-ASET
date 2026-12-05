import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { todayISO } from '@/lib/dates'
import { describeActivity, type ActivityKind } from '@/lib/dashboard'
import { CONDITION_LABEL, type AssetCondition, type AuditLog } from '@/types/database'
import { ensureDemoData, isDemoMode } from '@/lib/demo'

export interface ChartDatum { name: string; value: number; key?: string }

export interface DashboardSummary {
  totalAssets: number
  totalValue: number
  loanedCount: number
  byCategory: ChartDatum[]
  byCondition: ChartDatum[]
  byLocation: ChartDatum[]
}

export interface MaintenanceDue {
  id: string
  asset_id: string
  asset_code: string
  asset_name: string
  title: string
  scheduled_date: string
  is_overdue: boolean
}

interface AssetRow {
  category_id: string | null
  location_id: string | null
  condition: AssetCondition
  status: string
  acquisition_price: number | string | null
}

/** Supabase membatasi 1000 baris per request, jadi diambil bertahap. */
async function fetchAllAssets(): Promise<AssetRow[]> {
  const pageSize = 1000
  const rows: AssetRow[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('aset_assets')
      .select('category_id, location_id, condition, status, acquisition_price')
      .neq('status', 'dihapus')
      .order('id')
      .range(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...(data as AssetRow[]))
    if (!data || data.length < pageSize) break
  }
  return rows
}

function countBy(rows: AssetRow[], pick: (r: AssetRow) => string, labelOf: (k: string) => string): ChartDatum[] {
  const map = new Map<string, number>()
  rows.forEach((r) => map.set(pick(r), (map.get(pick(r)) ?? 0) + 1))
  return [...map.entries()]
    .map(([key, value]) => ({ key, name: labelOf(key), value }))
    .sort((a, b) => b.value - a.value)
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: async (): Promise<DashboardSummary> => {
      if (isDemoMode()) {
        const demo = ensureDemoData()
        const assets = demo.assets.filter((a) => a.status !== 'dihapus')
        const catName = new Map(demo.categories.map((c) => [c.id, c.name]))
        const locName = new Map(demo.locations.map((l) => [l.id, l.name]))
        const countByDemo = (pick: (r: typeof assets[number]) => string, labelOf: (k: string) => string) => {
          const map = new Map<string, number>()
          assets.forEach((r) => map.set(pick(r), (map.get(pick(r)) ?? 0) + 1))
          return [...map.entries()].map(([key, value]) => ({ key, name: labelOf(key), value })).sort((a, b) => b.value - a.value)
        }
        return {
          totalAssets: assets.length,
          totalValue: assets.reduce((sum, a) => sum + Number(a.current_value ?? a.acquisition_price ?? 0), 0),
          loanedCount: assets.filter((a) => a.status === 'dipinjam').length,
          byCategory: countByDemo((a) => a.category_id ?? '-', (k) => catName.get(k) ?? 'Tanpa kategori'),
          byCondition: countByDemo((a) => a.condition, (k) => CONDITION_LABEL[k as AssetCondition] ?? k),
          byLocation: countByDemo((a) => a.location_id ?? '-', (k) => locName.get(k) ?? 'Tanpa lokasi'),
        }
      }
      const [assets, cats, locs] = await Promise.all([
        fetchAllAssets(),
        supabase.from('aset_categories').select('id, name'),
        supabase.from('aset_locations').select('id, name'),
      ])
      if (cats.error) throw cats.error
      if (locs.error) throw locs.error
      const catName = new Map((cats.data ?? []).map((c) => [c.id as string, c.name as string]))
      const locName = new Map((locs.data ?? []).map((l) => [l.id as string, l.name as string]))

      return {
        totalAssets: assets.length,
        totalValue: assets.reduce((sum, a) => sum + Number(a.acquisition_price ?? 0), 0),
        loanedCount: assets.filter((a) => a.status === 'dipinjam').length,
        byCategory: countBy(assets, (a) => a.category_id ?? '-', (k) => catName.get(k) ?? 'Tanpa kategori'),
        byCondition: countBy(assets, (a) => a.condition, (k) => CONDITION_LABEL[k as AssetCondition] ?? k),
        byLocation: countBy(assets, (a) => a.location_id ?? '-', (k) => locName.get(k) ?? 'Tanpa lokasi'),
      }
    },
  })
}

export function useMaintenanceDue() {
  return useQuery({
    queryKey: ['dashboard', 'maintenance-due'],
    queryFn: async () => {
      const { data, count, error } = await supabase
        .from('aset_v_maintenance_due')
        .select('*', { count: 'exact' })
        .order('scheduled_date', { ascending: true })
        .limit(5)
      if (error) throw error
      return { items: (data ?? []) as MaintenanceDue[], total: count ?? 0 }
    },
  })
}

/** Audit log hanya boleh dibaca Admin & Staf (lihat RLS), jadi Viewer tidak memanggilnya. */
export function useRecentActivity(enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'activity'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('aset_audit_logs')
        .select('id, asset_id, entity_type, entity_id, action, old_data, new_data, created_at')
        .order('created_at', { ascending: false })
        .limit(8)
      if (error) throw error
      return (data ?? []) as AuditLog[]
    },
  })
}

// =====================================================================================
// Dashboard operasional (peminjaman, perawatan, aktivitas). Setiap bagian punya query sendiri
// supaya kegagalan satu bagian tidak mematikan bagian lain.
// =====================================================================================

const LIST_CAP = 500 // batas baris yang diambil untuk menghitung aset unik bermasalah

export interface OpsLoan {
  id: string
  asset_id: string
  loan_date: string
  due_date: string | null
  return_date?: string | null
  asset: { name: string; asset_code: string } | null
  employee: { full_name: string; department?: string | null } | null
}
export interface OpsMaint {
  id: string
  asset_id: string
  title: string
  scheduled_date: string
  completed_date?: string | null
  asset: { name: string; asset_code: string } | null
  responsible: { full_name: string } | null
}

export interface DashboardLoans {
  /** sedang dipinjam & belum lewat jatuh tempo */
  onLoan: number
  /** belum kembali & lewat jatuh tempo */
  overdue: number
  overdueList: OpsLoan[]
  upcomingList: OpsLoan[]
  returnedList: OpsLoan[]
  overdueAssetIds: string[]
  /** true jika daftar terlambat melebihi batas pengambilan (hitungan aset unik bisa kurang) */
  truncated: boolean
}

export interface DashboardMaintenance {
  scheduled: number
  overdue: number
  done: number
  overdueList: OpsMaint[]
  upcomingList: OpsMaint[]
  doneList: OpsMaint[]
  overdueAssetIds: string[]
  truncated: boolean
}

const LOAN_SEL = 'id, asset_id, loan_date, due_date, return_date, asset:aset_assets(name, asset_code), employee:aset_employees(full_name, department)'
const MAINT_SEL = 'id, asset_id, title, scheduled_date, completed_date, responsible_employee_id, asset:aset_assets(name, asset_code), responsible:aset_employees!aset_maintenances_responsible_employee_id_fkey(full_name)'

/** Aturan sama dengan halaman Peminjaman (lib/loans.ts): terlambat = belum kembali & jatuh tempo sebelum hari ini. */
export function useDashboardLoans() {
  return useQuery({
    queryKey: ['dashboard', 'loans'],
    queryFn: async (): Promise<DashboardLoans> => {
      const today = todayISO()
      if (isDemoMode()) {
        const loans = ensureDemoData().loans
        const overdueList = loans.filter((l) => l.return_date === null && !!l.due_date && l.due_date < today).map((l) => ({
          id: l.id, asset_id: l.asset_id, loan_date: l.loan_date, due_date: l.due_date, return_date: l.return_date,
          asset: l.asset, employee: l.employee ? { full_name: l.employee.full_name, department: l.employee.department } : null,
        })) as OpsLoan[]
        const upcomingList = loans.filter((l) => l.return_date === null && (!l.due_date || l.due_date >= today)).slice(0, 5).map((l) => ({
          id: l.id, asset_id: l.asset_id, loan_date: l.loan_date, due_date: l.due_date, return_date: l.return_date,
          asset: l.asset, employee: l.employee ? { full_name: l.employee.full_name, department: l.employee.department } : null,
        })) as OpsLoan[]
        const returnedList = loans.filter((l) => l.return_date !== null)
          .sort((a, b) => (b.return_date ?? '').localeCompare(a.return_date ?? '')).slice(0, 4)
          .map((l) => ({
            id: l.id, asset_id: l.asset_id, loan_date: l.loan_date, due_date: l.due_date, return_date: l.return_date,
            asset: l.asset, employee: l.employee ? { full_name: l.employee.full_name, department: l.employee.department } : null,
          })) as OpsLoan[]
        return {
          onLoan: loans.filter((l) => l.return_date === null && (!l.due_date || l.due_date >= today)).length,
          overdue: overdueList.length,
          overdueList,
          upcomingList,
          returnedList,
          overdueAssetIds: overdueList.map((l) => l.asset_id),
          truncated: false,
        }
      }
      const [late, upcoming, returned] = await Promise.all([
        supabase.from('aset_loans').select(LOAN_SEL, { count: 'exact' }).is('return_date', null).lt('due_date', today).order('due_date', { ascending: true }).limit(LIST_CAP),
        supabase.from('aset_loans').select(LOAN_SEL, { count: 'exact' }).is('return_date', null).or(`due_date.is.null,due_date.gte.${today}`)
          .order('due_date', { ascending: true, nullsFirst: false }).range(0, 4),
        supabase.from('aset_loans').select(LOAN_SEL).not('return_date', 'is', null).order('return_date', { ascending: false }).limit(4),
      ])
      if (late.error) throw late.error
      if (upcoming.error) throw upcoming.error
      if (returned.error) throw returned.error
      const overdueList = (late.data ?? []) as unknown as OpsLoan[]
      return {
        onLoan: upcoming.count ?? 0,
        overdue: late.count ?? 0,
        overdueList,
        upcomingList: (upcoming.data ?? []) as unknown as OpsLoan[],
        returnedList: (returned.data ?? []) as unknown as OpsLoan[],
        overdueAssetIds: overdueList.map((l) => l.asset_id),
        truncated: (late.count ?? 0) > overdueList.length,
      }
    },
  })
}

/** Aturan sama dengan halaman Perawatan (lib/maintenance.ts): terlambat = masih terjadwal & tanggal jadwal sebelum hari ini. */
export function useDashboardMaintenance() {
  return useQuery({
    queryKey: ['dashboard', 'maintenance'],
    queryFn: async (): Promise<DashboardMaintenance> => {
      const today = todayISO()
      if (isDemoMode()) {
        const items = ensureDemoData().maintenances
        const overdueList = items.filter((m) => m.status === 'terjadwal' && m.scheduled_date < today).map((m) => ({
          id: m.id, asset_id: m.asset_id, title: m.title, scheduled_date: m.scheduled_date, asset: m.asset,
          responsible: m.responsible_employee_id ? { full_name: ensureDemoData().employees.find((e) => e.id === m.responsible_employee_id)?.full_name ?? '' } : null,
        })) as OpsMaint[]
        const upcomingList = items.filter((m) => m.status === 'terjadwal' && m.scheduled_date >= today).slice(0, 5).map((m) => ({
          id: m.id, asset_id: m.asset_id, title: m.title, scheduled_date: m.scheduled_date, asset: m.asset,
          responsible: m.responsible_employee_id ? { full_name: ensureDemoData().employees.find((e) => e.id === m.responsible_employee_id)?.full_name ?? '' } : null,
        })) as OpsMaint[]
        const doneList = items.filter((m) => m.status === 'selesai')
          .sort((a, b) => (b.completed_date ?? '').localeCompare(a.completed_date ?? '')).slice(0, 4).map((m) => ({
            id: m.id, asset_id: m.asset_id, title: m.title, scheduled_date: m.scheduled_date, completed_date: m.completed_date, asset: m.asset,
            responsible: m.responsible_employee_id ? { full_name: ensureDemoData().employees.find((e) => e.id === m.responsible_employee_id)?.full_name ?? '' } : null,
          })) as OpsMaint[]
        const scheduledCount = items.filter((m) => m.status === 'terjadwal' && m.scheduled_date >= today).length
        return {
          scheduled: scheduledCount,
          overdue: overdueList.length,
          done: items.filter((m) => m.status === 'selesai').length,
          overdueList,
          upcomingList,
          doneList,
          overdueAssetIds: overdueList.map((m) => m.asset_id),
          truncated: false,
        }
      }
      const [late, upcoming, done] = await Promise.all([
        supabase.from('aset_maintenances').select(MAINT_SEL, { count: 'exact' }).eq('status', 'terjadwal').lt('scheduled_date', today).order('scheduled_date', { ascending: true }).limit(LIST_CAP),
        supabase.from('aset_maintenances').select(MAINT_SEL, { count: 'exact' }).eq('status', 'terjadwal').gte('scheduled_date', today).order('scheduled_date', { ascending: true }).range(0, 4),
        supabase.from('aset_maintenances').select(MAINT_SEL, { count: 'exact' }).eq('status', 'selesai').order('completed_date', { ascending: false, nullsFirst: false }).limit(4),
      ])
      if (late.error) throw late.error
      if (upcoming.error) throw upcoming.error
      if (done.error) throw done.error
      const overdueList = (late.data ?? []) as unknown as OpsMaint[]
      return {
        scheduled: upcoming.count ?? 0,
        overdue: late.count ?? 0,
        done: done.count ?? 0,
        overdueList,
        upcomingList: (upcoming.data ?? []) as unknown as OpsMaint[],
        doneList: (done.data ?? []) as unknown as OpsMaint[],
        overdueAssetIds: overdueList.map((m) => m.asset_id),
        truncated: (late.count ?? 0) > overdueList.length,
      }
    },
  })
}

export interface ActivityItem {
  id: number
  kind: ActivityKind
  text: string
  assetName: string | null
  assetCode: string | null
  detail: string | null
  actor: string | null
  at: string
  assetId: string | null
}

interface RawLog {
  id: number
  asset_id: string | null
  entity_type: string
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  changed_by: string | null
  created_at: string
}

/**
 * Aktivitas dari log audit (urut terbaru). Hanya Admin/Staf yang boleh membaca log (aturan akses).
 * Nama pelaku hanya tersedia untuk Admin; selain itu hanya "Anda" untuk aksi sendiri.
 */
export function useDashboardActivity(enabled: boolean, who: { isAdmin: boolean; userId?: string }) {
  return useQuery({
    queryKey: ['dashboard', 'activity', who.isAdmin, who.userId],
    enabled,
    queryFn: async (): Promise<ActivityItem[]> => {
      const { data, error } = await supabase
        .from('aset_audit_logs')
        .select('id, asset_id, entity_type, action, old_data, new_data, changed_by, created_at')
        .order('created_at', { ascending: false })
        .limit(60)
      if (error) throw error

      const described = ((data ?? []) as RawLog[])
        .map((log) => ({ log, info: describeActivity(log) }))
        .filter((x): x is { log: RawLog; info: NonNullable<ReturnType<typeof describeActivity>> } => x.info !== null)
        .slice(0, 10)

      const assetIds = [...new Set(described.map((d) => d.log.asset_id).filter((x): x is string => !!x))]
      const actorIds = who.isAdmin ? [...new Set(described.map((d) => d.log.changed_by).filter((x): x is string => !!x))] : []
      const [assets, actors] = await Promise.all([
        assetIds.length ? supabase.from('aset_assets').select('id, name, asset_code').in('id', assetIds) : Promise.resolve({ data: [], error: null }),
        actorIds.length ? supabase.from('aset_profiles').select('id, full_name').in('id', actorIds) : Promise.resolve({ data: [], error: null }),
      ])
      // Gagal mengambil nama bukan alasan menggagalkan seluruh daftar: tampil tanpa nama
      const assetMap = new Map((assets.data ?? []).map((a) => [a.id as string, a as { name: string; asset_code: string }]))
      const actorMap = new Map((actors.data ?? []).map((p) => [p.id as string, (p as { full_name: string }).full_name]))

      return described.map(({ log, info }) => {
        const asset = log.asset_id ? assetMap.get(log.asset_id) : undefined
        const actor = log.changed_by === who.userId ? 'Anda' : log.changed_by ? (actorMap.get(log.changed_by) ?? null) : null
        return {
          id: log.id,
          kind: info.kind,
          text: info.text,
          assetName: asset?.name ?? (info.kind === 'asset' ? info.name : null),
          assetCode: asset?.asset_code ?? null,
          detail: info.kind === 'maintenance' ? info.name : null,
          actor,
          at: log.created_at,
          assetId: log.asset_id,
        }
      })
    },
  })
}
