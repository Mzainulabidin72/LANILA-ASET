import { addDaysISO } from './dates'

// Definisi KPI dashboard operasional: fungsi MURNI (tanpa React/Supabase) supaya angkanya bisa diuji dan konsisten
// dengan halaman Aset, Peminjaman, dan Perawatan.
//
// Cakupan: ASET FISIK/inventaris (properti, kendaraan, barang berharga, lainnya) yang belum diarsipkan.
// Aset keuangan (rekening, saham, dst.) bukan bagian dashboard operasional.
export const INVENTORY_CLASSES = ['property', 'vehicle', 'valuable', 'other'] as const
export const CONDITION_ORDER = ['baik', 'rusak_ringan', 'rusak_berat', 'hilang'] as const
export type Condition = (typeof CONDITION_ORDER)[number]

export type DashboardRange = 'today' | '7' | '30' | '90' | 'custom'
export interface DateBounds { from: string; to: string }

export function dashboardDateRange(range: DashboardRange, today: string, customFrom: string, customTo: string): DateBounds {
  if (range === 'custom') return { from: customFrom, to: customTo }
  const days = range === 'today' ? 1 : Number(range)
  return { from: addDaysISO(today, -(days - 1)), to: today }
}

export interface DashAsset {
  id: string
  asset_class: string
  status: string
  condition: string
  acquisition_price?: number | string | null
  currency?: string | null
}

/** Termasuk inventaris: jenis fisik dan belum diarsipkan (status "dihapus"). */
export const isInventory = (a: DashAsset): boolean => (INVENTORY_CLASSES as readonly string[]).includes(a.asset_class) && a.status !== 'dihapus'

/**
 * Tersedia = status Aktif (tidak dipinjam, tidak dalam perawatan, tidak diarsipkan) DAN kondisi layak pakai
 * (Baik atau Rusak Ringan). Aset hilang / rusak berat tidak dihitung tersedia walau statusnya Aktif.
 */
export const isAvailable = (a: DashAsset): boolean => isInventory(a) && a.status === 'aktif' && (a.condition === 'baik' || a.condition === 'rusak_ringan')

/** Perlu perhatian karena kondisi: rusak berat atau hilang. */
export const isDamaged = (a: DashAsset): boolean => isInventory(a) && (a.condition === 'rusak_berat' || a.condition === 'hilang')

export interface ConditionSlice { key: Condition; count: number; pct: number }

/** Sebaran kondisi dari data nyata. Persentase = jumlah / total aset inventaris (berjumlah 100). Urutan tetap. */
export function conditionBreakdown(assets: DashAsset[]): { total: number; slices: ConditionSlice[] } {
  const inv = assets.filter(isInventory)
  const total = inv.length
  const slices = CONDITION_ORDER.map((key) => {
    const count = inv.filter((a) => a.condition === key).length
    return { key, count, pct: total > 0 ? (count / total) * 100 : 0 }
  })
  return { total, slices }
}

export interface AttentionSummary {
  /** jumlah ASET UNIK yang butuh perhatian (satu aset dengan beberapa masalah dihitung sekali) */
  unique: number
  loans: number
  maintenance: number
  damaged: number
}

/** Gabungkan tiga sumber masalah tanpa menghitung ganda aset yang sama. */
export function attentionSummary(overdueLoanAssetIds: string[], overdueMaintAssetIds: string[], damagedAssetIds: string[]): AttentionSummary {
  const set = new Set<string>([...overdueLoanAssetIds, ...overdueMaintAssetIds, ...damagedAssetIds])
  return {
    unique: set.size,
    loans: new Set(overdueLoanAssetIds).size,
    maintenance: new Set(overdueMaintAssetIds).size,
    damaged: new Set(damagedAssetIds).size,
  }
}

export interface AcquisitionInfo {
  /** total harga perolehan (IDR) dari aset yang punya harga */
  total: number
  counted: number
  /** aset tanpa harga perolehan (tidak dihitung) */
  missing: number
  /** aset bermata uang selain IDR (tidak dijumlahkan: tidak ada kurs) */
  foreign: number
}

/** Total harga perolehan aset inventaris. Hanya IDR dan harga > 0. Bukan nilai buku (penyusutan belum diterapkan). */
export function acquisitionInfo(assets: DashAsset[]): AcquisitionInfo {
  let total = 0, counted = 0, missing = 0, foreign = 0
  for (const a of assets.filter(isInventory)) {
    const p = Number(a.acquisition_price ?? 0)
    if (!(p > 0)) { missing++; continue }
    if ((a.currency || 'IDR') !== 'IDR') { foreign++; continue }
    total += p
    counted++
  }
  return { total: Math.round((total + Number.EPSILON) * 100) / 100, counted, missing, foreign }
}

export interface CurrentValueInfo {
  total: number
  counted: number
  missing: number
  foreign: number
}

/** Nilai estimasi terkini hanya menjumlahkan snapshot IDR yang benar-benar tersedia. */
export function currentValueInfo(assets: (DashAsset & { current_value?: number | string | null })[]): CurrentValueInfo {
  let total = 0, counted = 0, missing = 0, foreign = 0
  for (const a of assets.filter(isInventory)) {
    if (a.current_value === null || a.current_value === undefined) { missing++; continue }
    const value = Number(a.current_value)
    if (!Number.isFinite(value) || value < 0) { missing++; continue }
    if ((a.currency || 'IDR') !== 'IDR') { foreign++; continue }
    total += value
    counted++
  }
  return { total: Math.round((total + Number.EPSILON) * 100) / 100, counted, missing, foreign }
}

// ---------------------------------------------------------------- aktivitas dari log audit

export interface LogLike {
  entity_type: string
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
}

export type ActivityKind = 'asset' | 'loan' | 'maintenance'
export interface ActivityInfo { kind: ActivityKind; text: string; name: string | null }

const TRACKED = ['name', 'category_id', 'location_id', 'responsible_employee_id', 'brand', 'model', 'serial_number', 'acquisition_price', 'acquisition_date', 'notes', 'photo_path']

/** Perubahan status aktif<->dipinjam tanpa perubahan data lain = efek samping peminjaman (sudah tercatat sebagai peminjaman). */
function isLoanSideEffect(o: Record<string, unknown>, n: Record<string, unknown>): boolean {
  const pair = (o.status === 'aktif' && n.status === 'dipinjam') || (o.status === 'dipinjam' && n.status === 'aktif')
  return pair && TRACKED.every((k) => String(o[k] ?? '') === String(n[k] ?? ''))
}

/** Ubah satu baris audit menjadi kalimat aktivitas. null = tidak ditampilkan (bukan aset fisik, atau efek samping). */
export function describeActivity(log: LogLike): ActivityInfo | null {
  const o = log.old_data ?? {}
  const n = log.new_data ?? {}
  const row = log.new_data ?? log.old_data ?? {}

  if (log.entity_type === 'aset_assets') {
    if (!(INVENTORY_CLASSES as readonly string[]).includes(String(row.asset_class))) return null
    const name = (row.name as string | undefined) ?? null
    if (log.action === 'INSERT') return { kind: 'asset', text: 'Aset baru ditambahkan', name }
    if (log.action === 'DELETE') return { kind: 'asset', text: 'Aset dihapus', name }
    if (o.status !== 'dihapus' && n.status === 'dihapus') return { kind: 'asset', text: 'Aset diarsipkan', name }
    if (o.status === 'dihapus' && n.status !== 'dihapus') return { kind: 'asset', text: 'Aset dipulihkan', name }
    if (isLoanSideEffect(o, n)) return null
    return { kind: 'asset', text: 'Aset diperbarui', name }
  }
  if (log.entity_type === 'aset_loans') {
    if (log.action === 'INSERT') return { kind: 'loan', text: 'Peminjaman dibuat', name: null }
    if (log.action === 'DELETE') return { kind: 'loan', text: 'Peminjaman dihapus', name: null }
    if (!o.return_date && n.return_date) return { kind: 'loan', text: 'Aset dikembalikan', name: null }
    return { kind: 'loan', text: 'Peminjaman diperbarui', name: null }
  }
  if (log.entity_type === 'aset_maintenances') {
    const title = (row.title as string | undefined) ?? null
    if (log.action === 'INSERT') return { kind: 'maintenance', text: 'Perawatan dijadwalkan', name: title }
    if (log.action === 'DELETE') return { kind: 'maintenance', text: 'Perawatan dihapus', name: title }
    if (o.status !== 'selesai' && n.status === 'selesai') return { kind: 'maintenance', text: 'Perawatan diselesaikan', name: title }
    if (o.status !== 'dibatalkan' && n.status === 'dibatalkan') return { kind: 'maintenance', text: 'Perawatan dibatalkan', name: title }
    return { kind: 'maintenance', text: 'Perawatan diperbarui', name: title }
  }
  return null
}
