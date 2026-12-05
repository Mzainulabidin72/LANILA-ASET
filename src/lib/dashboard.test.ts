import { describe, it, expect } from 'vitest'
import { acquisitionInfo, attentionSummary, conditionBreakdown, currentValueInfo, dashboardDateRange, describeActivity, isAvailable, isDamaged, isInventory, type DashAsset } from './dashboard.ts'

const a = (id: string, o: Partial<DashAsset> = {}): DashAsset => ({ id, asset_class: 'valuable', status: 'aktif', condition: 'baik', acquisition_price: 0, currency: 'IDR', ...o })

describe('cakupan inventaris', () => {
  it('hanya aset fisik yang belum diarsipkan; aset keuangan dan arsip dikecualikan', () => {
    expect(isInventory(a('1'))).toBe(true)
    expect(isInventory(a('2', { asset_class: 'cash' }))).toBe(false)
    expect(isInventory(a('3', { asset_class: 'stock' }))).toBe(false)
    expect(isInventory(a('4', { status: 'dihapus' }))).toBe(false)
  })
})

describe('Aset Tersedia', () => {
  it('status aktif + kondisi layak (baik / rusak ringan)', () => {
    expect(isAvailable(a('1'))).toBe(true)
    expect(isAvailable(a('2', { condition: 'rusak_ringan' }))).toBe(true)
  })
  it('aktif TIDAK otomatis tersedia: hilang atau rusak berat tidak dihitung', () => {
    expect(isAvailable(a('1', { condition: 'hilang' }))).toBe(false)
    expect(isAvailable(a('2', { condition: 'rusak_berat' }))).toBe(false)
  })
  it('dipinjam, perawatan, dan arsip tidak tersedia', () => {
    expect(isAvailable(a('1', { status: 'dipinjam' }))).toBe(false)
    expect(isAvailable(a('2', { status: 'perawatan' }))).toBe(false)
    expect(isAvailable(a('3', { status: 'dihapus' }))).toBe(false)
    expect(isAvailable(a('4', { asset_class: 'cash' }))).toBe(false)
  })
})

describe('conditionBreakdown', () => {
  const assets = [a('1'), a('2'), a('3', { condition: 'rusak_ringan' }), a('4', { condition: 'hilang' }), a('5', { asset_class: 'cash' }), a('6', { status: 'dihapus' })]
  const r = conditionBreakdown(assets)
  it('total hanya aset inventaris aktif; persentase dari data nyata dan berjumlah 100', () => {
    expect(r.total).toBe(4)
    expect(r.slices.map((s) => s.count)).toEqual([2, 1, 0, 1])
    expect(r.slices.reduce((s, x) => s + x.pct, 0)).toBeCloseTo(100, 6)
    expect(r.slices[0].pct).toBe(50)
  })
  it('tanpa aset: total 0 dan tidak ada NaN', () => {
    const e = conditionBreakdown([])
    expect(e.total).toBe(0)
    expect(e.slices.every((s) => s.count === 0 && s.pct === 0)).toBe(true)
  })
  it('isDamaged = rusak berat atau hilang', () => {
    expect(isDamaged(a('1', { condition: 'rusak_berat' }))).toBe(true)
    expect(isDamaged(a('2', { condition: 'hilang' }))).toBe(true)
    expect(isDamaged(a('3', { condition: 'rusak_ringan' }))).toBe(false)
  })
})

describe('attentionSummary: aset unik', () => {
  it('aset yang bermasalah di beberapa hal dihitung sekali', () => {
    const s = attentionSummary(['A', 'B'], ['B', 'C'], ['C', 'D'])
    expect(s.unique).toBe(4)
    expect(s.loans).toBe(2)
    expect(s.maintenance).toBe(2)
    expect(s.damaged).toBe(2)
  })
  it('aset dengan dua peminjaman terlambat tetap satu', () => {
    expect(attentionSummary(['A', 'A'], [], []).unique).toBe(1)
    expect(attentionSummary([], [], []).unique).toBe(0)
  })
})

describe('acquisitionInfo', () => {
  it('menjumlah hanya IDR dengan harga > 0; yang lain dilaporkan terpisah', () => {
    const r = acquisitionInfo([
      a('1', { acquisition_price: 1_000_000 }), a('2', { acquisition_price: '2500000.50' }), a('3', { acquisition_price: 0 }),
      a('4', { acquisition_price: 100, currency: 'USD' }), a('5', { asset_class: 'cash', acquisition_price: 9_999_999 }), a('6', { status: 'dihapus', acquisition_price: 5 }),
    ])
    expect(r.total).toBe(3_500_000.5)
    expect(r.counted).toBe(2)
    expect(r.missing).toBe(1)
    expect(r.foreign).toBe(1)
  })
})

describe('currentValueInfo', () => {
  it('menjumlah nilai IDR terkini tanpa mengganti nilai yang belum tersedia dengan harga perolehan', () => {
    const r = currentValueInfo([
      a('1', { acquisition_price: 2_000_000, current_value: 1_500_000 }),
      a('2', { acquisition_price: 3_000_000, current_value: null }),
      a('3', { current_value: 100, currency: 'USD' }),
      a('4', { asset_class: 'cash', current_value: 9_000_000 }),
      a('5', { current_value: 0 }),
    ])
    expect(r).toEqual({ total: 1_500_000, counted: 2, missing: 1, foreign: 1 })
  })
})

describe('rentang tanggal dashboard', () => {
  it('memakai 7 hari kalender termasuk hari ini', () => {
    expect(dashboardDateRange('7', '2026-12-05', '', '')).toEqual({ from: '2026-11-29', to: '2026-12-05' })
  })
  it('mempertahankan rentang kustom untuk validasi di UI', () => {
    expect(dashboardDateRange('custom', '2026-12-05', '2026-12-01', '2026-12-04')).toEqual({ from: '2026-12-01', to: '2026-12-04' })
  })
})

describe('describeActivity', () => {
  const asset = { asset_class: 'valuable', name: 'Laptop', status: 'aktif', condition: 'baik' }
  it('aset: ditambahkan / diperbarui / diarsipkan / dipulihkan', () => {
    expect(describeActivity({ entity_type: 'aset_assets', action: 'INSERT', old_data: null, new_data: asset })?.text).toBe('Aset baru ditambahkan')
    expect(describeActivity({ entity_type: 'aset_assets', action: 'UPDATE', old_data: asset, new_data: { ...asset, name: 'Laptop 2' } })?.text).toBe('Aset diperbarui')
    expect(describeActivity({ entity_type: 'aset_assets', action: 'UPDATE', old_data: asset, new_data: { ...asset, status: 'dihapus' } })?.text).toBe('Aset diarsipkan')
    expect(describeActivity({ entity_type: 'aset_assets', action: 'UPDATE', old_data: { ...asset, status: 'dihapus' }, new_data: asset })?.text).toBe('Aset dipulihkan')
  })
  it('perubahan status aktif<->dipinjam akibat peminjaman tidak ditampilkan dobel', () => {
    expect(describeActivity({ entity_type: 'aset_assets', action: 'UPDATE', old_data: asset, new_data: { ...asset, status: 'dipinjam' } })).toBeNull()
    expect(describeActivity({ entity_type: 'aset_assets', action: 'UPDATE', old_data: { ...asset, status: 'dipinjam' }, new_data: { ...asset, condition: 'rusak_ringan' } })).toBeNull()
  })
  it('aset keuangan tidak muncul di aktivitas operasional', () => {
    expect(describeActivity({ entity_type: 'aset_assets', action: 'INSERT', old_data: null, new_data: { ...asset, asset_class: 'cash' } })).toBeNull()
  })
  it('peminjaman: dibuat vs dikembalikan', () => {
    expect(describeActivity({ entity_type: 'aset_loans', action: 'INSERT', old_data: null, new_data: { return_date: null } })?.text).toBe('Peminjaman dibuat')
    expect(describeActivity({ entity_type: 'aset_loans', action: 'UPDATE', old_data: { return_date: null }, new_data: { return_date: '2026-10-20' } })?.text).toBe('Aset dikembalikan')
  })
  it('perawatan: dijadwalkan, diselesaikan, dibatalkan', () => {
    const m = { title: 'Servis AC', status: 'terjadwal' }
    expect(describeActivity({ entity_type: 'aset_maintenances', action: 'INSERT', old_data: null, new_data: m })?.text).toBe('Perawatan dijadwalkan')
    expect(describeActivity({ entity_type: 'aset_maintenances', action: 'UPDATE', old_data: m, new_data: { ...m, status: 'selesai' } })?.text).toBe('Perawatan diselesaikan')
    expect(describeActivity({ entity_type: 'aset_maintenances', action: 'UPDATE', old_data: m, new_data: { ...m, status: 'dibatalkan' } })?.text).toBe('Perawatan dibatalkan')
    expect(describeActivity({ entity_type: 'aset_maintenances', action: 'INSERT', old_data: null, new_data: m })?.name).toBe('Servis AC')
  })
})
