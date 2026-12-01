import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { masterSearchClause, type MasterKey, type Usage } from '@/lib/master'
import { ensureDemoData, isDemoMode } from '@/lib/demo'
import { DEMO_DATA_KEY } from '@/lib/demo'

export type MasterTable = 'aset_categories' | 'aset_locations' | 'aset_employees'
export const MASTER_PAGE_SIZE = 20

export const TABLE_OF: Record<MasterKey, MasterTable> = {
  categories: 'aset_categories',
  locations: 'aset_locations',
  employees: 'aset_employees',
}
const KEY_OF: Record<MasterTable, MasterKey> = {
  aset_categories: 'categories',
  aset_locations: 'locations',
  aset_employees: 'employees',
}
const orderCol = (t: MasterTable) => (t === 'aset_employees' ? 'full_name' : 'name')

export type ActiveFilter = '' | 'active' | 'inactive'
export interface MasterFilters { q: string; active: ActiveFilter }
export const NO_MASTER_FILTERS: MasterFilters = { q: '', active: '' }

// ---------------------------------------------------------------- baca

export async function fetchMasterPage(table: MasterTable, page: number, f: MasterFilters) {
  if (isDemoMode()) {
    const demo = ensureDemoData()
    let items: Record<string, unknown>[] = table === 'aset_categories'
      ? demo.categories as unknown as Record<string, unknown>[]
      : table === 'aset_locations'
        ? demo.locations as unknown as Record<string, unknown>[]
        : demo.employees as unknown as Record<string, unknown>[]
    const term = f.q.trim().toLowerCase()
    if (term) items = items.filter((row) => Object.values(row).some((v) => typeof v === 'string' && v.toLowerCase().includes(term)))
    if (table === 'aset_employees' && f.active) items = items.filter((row) => row.is_active === (f.active === 'active'))
    items = [...items].sort((a, b) => String(a.name ?? a.full_name ?? '').localeCompare(String(b.name ?? b.full_name ?? ''), 'id'))
    const from = (page - 1) * MASTER_PAGE_SIZE
    return { items: items.slice(from, from + MASTER_PAGE_SIZE), total: items.length }
  }
  let q = supabase.from(table).select('*', { count: 'exact' })
  const clause = masterSearchClause(KEY_OF[table], f.q)
  if (clause) q = q.or(clause)
  if (table === 'aset_employees' && f.active) q = q.eq('is_active', f.active === 'active')
  const from = (page - 1) * MASTER_PAGE_SIZE
  const { data, count, error } = await q.order(orderCol(table)).order('id').range(from, from + MASTER_PAGE_SIZE - 1)
  if (error) throw error
  return { items: (data ?? []) as Record<string, unknown>[], total: count ?? 0 }
}

/** Satu halaman data (pencarian & pagination dilakukan di server). */
export function useMasterPage(table: MasterTable, page: number, f: MasterFilters) {
  return useQuery({
    queryKey: ['master', 'list', table, page, f],
    placeholderData: keepPreviousData,
    queryFn: () => fetchMasterPage(table, page, f),
  })
}

export interface MasterTotals { categories: number; locations: number; employees: number }

/** Jumlah seluruh data (tanpa filter) untuk badge tab. Tidak mengunduh baris. */
export function useMasterTotals() {
  return useQuery({
    queryKey: ['master', 'totals'],
    queryFn: async (): Promise<MasterTotals> => {
      if (isDemoMode()) {
        const demo = ensureDemoData()
        return { categories: demo.categories.length, locations: demo.locations.length, employees: demo.employees.length }
      }
      const count = async (t: MasterTable) => {
        const { count: c, error } = await supabase.from(t).select('id', { count: 'exact', head: true })
        if (error) throw error
        return c ?? 0
      }
      const [categories, locations, employees] = await Promise.all([count('aset_categories'), count('aset_locations'), count('aset_employees')])
      return { categories, locations, employees }
    },
  })
}

export type UsageMap = Record<string, Usage>

export async function fetchMasterUsage(table: MasterTable): Promise<UsageMap> {
  if (isDemoMode()) {
    const demo = ensureDemoData()
    const map: UsageMap = {}
    if (table === 'aset_categories') {
      for (const category of demo.categories) map[category.id] = { assets: demo.assets.filter((a) => a.category_id === category.id).length, loans: 0 }
    } else if (table === 'aset_locations') {
      for (const location of demo.locations) map[location.id] = { assets: demo.assets.filter((a) => a.location_id === location.id).length, loans: 0 }
    } else {
      for (const employee of demo.employees) map[employee.id] = { assets: demo.assets.filter((a) => a.responsible_employee_id === employee.id).length, loans: demo.loans.filter((l) => l.employee_id === employee.id).length }
    }
    return map
  }
  const { data, error } = await supabase.rpc('aset_master_usage', { p_kind: KEY_OF[table] })
  if (error) throw error
  const map: UsageMap = {}
  for (const r of (data ?? []) as { id: string; asset_count: number; loan_count: number }[]) {
    map[r.id] = { assets: Number(r.asset_count), loans: Number(r.loan_count) }
  }
  return map
}

/** Jumlah pemakaian per baris (dihitung di database, mencakup semua aset). */
export function useMasterUsage(table: MasterTable) {
  return useQuery({ queryKey: ['master', 'usage', table], queryFn: () => fetchMasterUsage(table), staleTime: 30_000 })
}

// ---------------------------------------------------------------- tulis

function invalidate(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['master'] }) // daftar, total, pemakaian
  qc.invalidateQueries({ queryKey: ['lookups'] })
  qc.invalidateQueries({ queryKey: ['assets'] })
}

/** Gagal dengan jelas jika tidak ada baris yang berubah (mis. ditolak aturan akses), bukan "berhasil" palsu. */
const NOT_AFFECTED = Object.assign(new Error('Tidak ada data yang berubah.'), { code: '42501' })

export function useMasterSave(table: MasterTable) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: Record<string, unknown> }) => {
      if (isDemoMode()) {
        const demo = ensureDemoData()
        if (table === 'aset_categories') {
          if (id) Object.assign(demo.categories.find((x) => x.id === id) ?? {}, values)
          else demo.categories.push({ id: `demo-category-${Date.now()}`, name: String(values.name ?? ''), description: String(values.description ?? ''), created_at: new Date().toISOString() })
        } else if (table === 'aset_locations') {
          if (id) Object.assign(demo.locations.find((x) => x.id === id) ?? {}, values)
          else demo.locations.push({ id: `demo-location-${Date.now()}`, name: String(values.name ?? ''), description: String(values.description ?? ''), created_at: new Date().toISOString() } as (typeof demo.locations)[number])
        } else {
          if (id) Object.assign(demo.employees.find((x) => x.id === id) ?? {}, values)
          else demo.employees.push({ id: `demo-employee-${Date.now()}`, full_name: String(values.full_name ?? ''), employee_number: values.employee_number ? String(values.employee_number) : null, position: values.position ? String(values.position) : null, phone: values.phone ? String(values.phone) : null, email: values.email ? String(values.email) : null, is_active: values.is_active !== false, created_at: new Date().toISOString() } as (typeof demo.employees)[number])
        }
        window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(demo))
        return
      }
      if (id) {
        const { data, error } = await supabase.from(table).update(values).eq('id', id).select('id')
        if (error) throw error
        if (!data || data.length === 0) throw NOT_AFFECTED
      } else {
        const { error } = await supabase.from(table).insert(values)
        if (error) throw error
      }
    },
    onSuccess: () => invalidate(qc),
  })
}

/** Penghapusan dijaga trigger database: data yang masih dipakai ditolak (kode 23503) walau pemeriksaan layar terlewat. */
export function useMasterDelete(table: MasterTable) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode()) {
        const demo = ensureDemoData()
        if (table === 'aset_categories') {
          if (demo.assets.some((a) => a.category_id === id)) throw new Error('Kategori masih digunakan aset.')
          demo.categories = demo.categories.filter((x) => x.id !== id)
        } else if (table === 'aset_locations') {
          if (demo.assets.some((a) => a.location_id === id)) throw new Error('Lokasi masih digunakan aset.')
          demo.locations = demo.locations.filter((x) => x.id !== id)
        } else {
          if (demo.assets.some((a) => a.responsible_employee_id === id) || demo.loans.some((l) => l.employee_id === id)) throw new Error('Pegawai masih digunakan.')
          demo.employees = demo.employees.filter((x) => x.id !== id)
        }
        window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(demo))
        return
      }
      const { data, error } = await supabase.from(table).delete().eq('id', id).select('id')
      if (error) throw error
      if (!data || data.length === 0) throw NOT_AFFECTED
    },
    onSuccess: () => invalidate(qc),
  })
}
