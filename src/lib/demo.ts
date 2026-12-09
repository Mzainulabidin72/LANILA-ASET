import type { Asset, AssetCondition, Employee, Location, Loan, Maintenance } from '@/types/database'

export const DEMO_MODE_KEY = 'lanila.demoMode'
export const DEMO_DATA_KEY = 'lanila.demoData.v2'

export interface DemoCategory {
  id: string
  name: string
  description: string
  created_at: string
}

export interface DemoAsset extends Asset {
  category: { name: string } | null
  location: { name: string } | null
  employee: { full_name: string } | null
}

export interface DemoLoan extends Loan {
  asset: { asset_code: string; name: string } | null
  employee: { full_name: string; department?: string | null; position: string | null; phone: string | null } | null
}

export interface DemoMaintenance extends Maintenance {
  asset: { asset_code: string; name: string } | null
}

export interface DemoState {
  version: 2
  generatedAt: string
  categories: DemoCategory[]
  locations: Location[]
  employees: Employee[]
  assets: DemoAsset[]
  loans: DemoLoan[]
  maintenances: DemoMaintenance[]
}

interface DemoAssetSpec {
  name: string
  brand: string | null
  model: string | null
  cls: Asset['asset_class']
  cat: number | null
  price: number
  value?: number
  institution?: string
  symbol?: string
  quantity?: number
  unitPrice?: number
  extra?: Record<string, string>
}

export function isDemoMode(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(DEMO_MODE_KEY) === 'demo'
}

export function setDemoMode(demo: boolean) {
  window.localStorage.setItem(DEMO_MODE_KEY, demo ? 'demo' : 'real')
  if (demo) ensureDemoData()
}

/** Seed data demo terisolasi di database melalui RPC Supabase yang dibatasi admin. */
export async function seedDemoDatabase(reset = true): Promise<Record<string, unknown>> {
  const { supabase } = await import('@/lib/supabase')
  const { data, error } = await supabase.rpc('aset_demo_seed', { p_reset: reset })
  if (error) throw error
  return (data ?? {}) as Record<string, unknown>
}

/** Hapus hanya entitas demo yang tercatat pada batch Lanila, bukan data pengguna. */
export async function resetDemoDatabase(batch = 'lanila-demo-v1'): Promise<number> {
  const { supabase } = await import('@/lib/supabase')
  const { data, error } = await supabase.rpc('aset_demo_reset', { p_batch: batch })
  if (error) throw error
  return Number(data ?? 0)
}

const iso = (date: Date) => date.toISOString().slice(0, 10)
const addDays = (base: Date, days: number) => {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return d
}
const id = (prefix: string, n: number) => `demo-${prefix}-${String(n).padStart(3, '0')}`

export function createDemoState(): DemoState {
  const now = new Date()
  const created = iso(addDays(now, -420))

  const categories: DemoCategory[] = [
    ['Elektronik', 'Perangkat elektronik operasional'],
    ['Furniture', 'Mebel dan perlengkapan ruang kerja'],
    ['Kendaraan', 'Mobil dan kendaraan operasional'],
    ['Peralatan Kantor', 'Peralatan pendukung administrasi'],
    ['Mesin', 'Mesin operasional dan produksi'],
    ['Infrastruktur IT', 'Server, jaringan, dan perangkat IT'],
    ['Aset Lainnya', 'Aset operasional lainnya'],
  ].map((v, i) => ({ id: id('category', i + 1), name: v[0], description: v[1], created_at: created }))

  const locations: Location[] = [
    ['Gedung Utama', 'Lantai 1, Lobby'],
    ['Gedung Utama', 'Lantai 2, Ruang Operasional'],
    ['Gedung Utama', 'Lantai 3, Ruang Meeting'],
    ['Gedung Utama', 'Lantai 4, Direksi'],
    ['Gudang Pusat', 'Lantai 1, Rak A'],
    ['Gudang Pusat', 'Lantai 1, Rak B'],
    ['Cabang Bandung', 'Lantai 2, Ruang IT'],
    ['Parkiran Utama', 'Area Kendaraan'],
  ].map((v, i) => ({
    id: id('location', i + 1),
    name: v[0],
    description: v[1],
    building: undefined,
    floor: undefined,
    room: undefined,
    created_at: created,
  })) as Location[]

  const departmentNames = ['Operasional', 'IT', 'Keuangan', 'HR', 'Produksi', 'Umum']
  const names = [
    'Ahmad Fauzi', 'Dewi Lestari', 'Rizky Pratama', 'Siti Nurhaliza', 'Bayu Saputra',
    'Nadia Putri', 'Arif Hidayat', 'Maya Kartika', 'Dimas Wijaya', 'Rina Amelia',
    'Fajar Maulana', 'Intan Permata', 'Yoga Setiawan', 'Lina Marlina', 'Galih Ramadhan',
    'Putri Ayu', 'Hendra Kusuma', 'Rani Safitri', 'Andi Prakoso', 'Sinta Dewi',
    'Taufik Rahman', 'Nabila Az Zahra', 'Reza Nugraha', 'Vina Oktaviani', 'Budi Santoso',
  ]
  const employees: Employee[] = names.map((full_name, i) => ({
    id: id('employee', i + 1),
    full_name,
    employee_number: `EMP-${202400 + i + 1}`,
    department: departmentNames[i % departmentNames.length],
    position: i % 4 === 0 ? 'Supervisor' : i % 3 === 0 ? 'Senior Staff' : 'Staff',
    phone: `0812-${String(10000000 + i * 731).padStart(8, '0')}`,
    email: `${full_name.toLowerCase().replace(/ /g, '.')}@lanila.id`,
    is_active: i < 23,
    created_at: created,
  })) as Employee[]

  const sampleAssets: DemoAssetSpec[] = [
    { name: 'Lenovo ThinkPad E14', brand: 'Lenovo', model: 'E14 Gen 5', cls: 'valuable', cat: 0, price: 14500000 },
    { name: 'HP ProBook 440', brand: 'HP', model: '440 G10', cls: 'valuable', cat: 0, price: 15800000 },
    { name: 'Epson Projector', brand: 'Epson', model: 'EB-X06', cls: 'valuable', cat: 0, price: 8200000 },
    { name: 'Canon Printer', brand: 'Canon', model: 'imageCLASS LBP6030w', cls: 'valuable', cat: 0, price: 2450000 },
    { name: 'Samsung Monitor', brand: 'Samsung', model: 'S24R350', cls: 'valuable', cat: 0, price: 2350000 },
    { name: 'Dell Latitude 5440', brand: 'Dell', model: 'Latitude 5440', cls: 'valuable', cat: 0, price: 18900000 },
    { name: 'ASUS ExpertBook B1', brand: 'ASUS', model: 'B1402CBA', cls: 'valuable', cat: 0, price: 11200000 },
    { name: 'APC Back-UPS 1200VA', brand: 'APC', model: 'BX1200MI', cls: 'valuable', cat: 0, price: 3150000 },
    { name: 'Meja Kerja Staf', brand: 'Olympic', model: 'MT 120', cls: 'valuable', cat: 1, price: 1850000 },
    { name: 'Kursi Ergonomis', brand: 'Ergotec', model: 'ET-09', cls: 'valuable', cat: 1, price: 2850000 },
    { name: 'Filing Cabinet 4 Laci', brand: 'Brother', model: 'FC-04', cls: 'valuable', cat: 1, price: 2350000 },
    { name: 'Meja Rapat 8 Orang', brand: 'Chitose', model: 'Meeting 240', cls: 'valuable', cat: 1, price: 6500000 },
    { name: 'Kursi Rapat', brand: 'Chitose', model: 'Futura', cls: 'valuable', cat: 1, price: 980000 },
    { name: 'Lemari Arsip', brand: 'Uno', model: 'Classic 2 Pintu', cls: 'valuable', cat: 1, price: 3200000 },
    { name: 'Toyota Avanza Operasional', brand: 'Toyota', model: 'Avanza G 2022', cls: 'vehicle', cat: 2, price: 245000000 },
    { name: 'Honda Vario Operasional', brand: 'Honda', model: 'Vario 160 2023', cls: 'vehicle', cat: 2, price: 27500000 },
    { name: 'Mitsubishi Xpander', brand: 'Mitsubishi', model: 'Xpander GLS 2021', cls: 'vehicle', cat: 2, price: 218000000 },
    { name: 'Motor Operasional Bandung', brand: 'Yamaha', model: 'NMAX 2022', cls: 'vehicle', cat: 2, price: 31500000 },
    { name: 'Suzuki Carry Pickup', brand: 'Suzuki', model: 'Carry 2020', cls: 'vehicle', cat: 2, price: 148000000 },
    { name: 'Tabungan Operasional BCA', brand: null, model: null, cls: 'cash', cat: null, price: 0, value: 185000000, institution: 'BCA', extra: { account_type: 'Tabungan' } },
    { name: 'Rekening Payroll BRI', brand: null, model: null, cls: 'cash', cat: null, price: 0, value: 92500000, institution: 'BRI', extra: { account_type: 'Giro' } },
    { name: 'Rekening Bisnis Mandiri', brand: null, model: null, cls: 'cash', cat: null, price: 0, value: 132000000, institution: 'Bank Mandiri', extra: { account_type: 'Giro' } },
    { name: 'Kas Kecil Kantor', brand: null, model: null, cls: 'cash', cat: null, price: 0, value: 12500000, institution: 'Kas Kantor', extra: { account_type: 'Uang tunai' } },
    { name: 'Saldo Operasional BNI', brand: null, model: null, cls: 'cash', cat: null, price: 0, value: 78000000, institution: 'BNI', extra: { account_type: 'Tabungan' } },
    { name: 'Portofolio Saham Indonesia', brand: null, model: null, cls: 'stock', cat: null, price: 26500000, value: 29400000, institution: 'Stockbit', symbol: 'IDX', quantity: 150, unitPrice: 196000 },
    { name: 'Saham BCA', brand: null, model: null, cls: 'stock', cat: null, price: 18200000, value: 20100000, institution: 'Ajaib', symbol: 'BBCA', quantity: 100, unitPrice: 201000 },
    { name: 'Saham Telkom Indonesia', brand: null, model: null, cls: 'stock', cat: null, price: 10800000, value: 9750000, institution: 'Stockbit', symbol: 'TLKM', quantity: 500, unitPrice: 19500 },
    { name: 'Saham Bank Mandiri', brand: null, model: null, cls: 'stock', cat: null, price: 16400000, value: 17100000, institution: 'Ajaib', symbol: 'BMRI', quantity: 200, unitPrice: 85500 },
    { name: 'Saham Aneka Tambang', brand: null, model: null, cls: 'stock', cat: null, price: 7200000, value: 8100000, institution: 'Stockbit', symbol: 'ANTM', quantity: 300, unitPrice: 27000 },
    { name: 'Reksa Dana Pasar Uang', brand: null, model: null, cls: 'fund', cat: null, price: 25000000, value: 26300000, institution: 'Bareksa', quantity: 25000, unitPrice: 1052 },
    { name: 'Reksa Dana Pendapatan Tetap', brand: null, model: null, cls: 'fund', cat: null, price: 35000000, value: 36400000, institution: 'Bibit', quantity: 35000, unitPrice: 1040 },
    { name: 'Portofolio Obligasi Pemerintah', brand: null, model: null, cls: 'fund', cat: null, price: 50000000, value: 52500000, institution: 'BRI Danareksa', quantity: 1, unitPrice: 52500000 },
    { name: 'Emas Antam 25 Gram', brand: 'Antam', model: 'Logam Mulia', cls: 'gold', cat: null, price: 26500000, value: 28750000, institution: 'Pegadaian', quantity: 25, unitPrice: 1150000 },
    { name: 'Tabungan Emas Pegadaian', brand: null, model: null, cls: 'gold', cat: null, price: 8500000, value: 9100000, institution: 'Pegadaian', quantity: 8, unitPrice: 1137500 },
    { name: 'Emas UBS 10 Gram', brand: 'UBS', model: 'Gold Bar', cls: 'gold', cat: null, price: 10900000, value: 11800000, institution: 'Toko Emas Semar', quantity: 10, unitPrice: 1180000 },
    { name: 'Rumah Dinas Bandung', brand: null, model: null, cls: 'property', cat: null, price: 875000000, value: 1025000000, extra: { location_text: 'Jl. Asia Afrika, Bandung', ownership: 'PT Lanila Aset' } },
    { name: 'Tanah Operasional Bekasi', brand: null, model: null, cls: 'property', cat: null, price: 650000000, value: 720000000, extra: { location_text: 'Kawasan Industri Jababeka, Bekasi', ownership: 'PT Lanila Aset' } },
    { name: 'Server Rack Kantor', brand: 'Dell', model: 'PowerEdge R350', cls: 'valuable', cat: 3, price: 38500000 },
    { name: 'Mesin Penghancur Dokumen', brand: 'Fellowes', model: 'Powershred 99Ci', cls: 'valuable', cat: 3, price: 6400000 },
    { name: 'Scanner Dokumen A3', brand: 'Fujitsu', model: 'fi-7480', cls: 'valuable', cat: 3, price: 48500000 },
  ] as const
  const assetSpecs: DemoAssetSpec[] = [...sampleAssets]
  for (let i = assetSpecs.length; i < 128; i++) {
    const categoryIndex = [0, 1, 3][i % 3]
    const variants = [
      ['Laptop Lenovo ThinkBook', 'Lenovo', `ThinkBook ${14 + i % 3}`],
      ['Kursi Kerja Staf', 'Chitose', `CK-${i}`],
      ['Printer LaserJet Kantor', 'HP', `LaserJet ${i}`],
    ]
    const item = variants[i % variants.length]
    assetSpecs.push({ name: item[0], brand: item[1], model: item[2], cls: 'valuable', cat: categoryIndex, price: 3200000 + (i % 12) * 650000 })
  }

  const assets: DemoAsset[] = assetSpecs.map((item, i) => {
    const n = i + 1
    const category = item.cat === null ? null : categories[item.cat]
    const location = locations[i % locations.length]
    const employee = employees[i % employees.length]
    const condition: AssetCondition = i >= 126 ? 'hilang' : i >= 120 ? 'rusak_berat' : i >= 105 || i % 17 === 8 ? 'rusak_ringan' : 'baik'
    const status = i >= 126 ? 'dihapus' : i < 12 ? 'dipinjam' : i >= 12 && i < 19 || i === 37 ? 'perawatan' : 'aktif'
    const acquisition = addDays(now, -(365 + (i * 29) % 1460))
    const acquisitionPrice = item.price
    const currentValue = item.value ?? Math.round(acquisitionPrice * (0.62 + (i % 30) / 100))
    const assetClass = item.cls
    const physical = ['property', 'vehicle', 'valuable', 'other'].includes(assetClass)
    const isUnitValued = ['stock', 'fund', 'gold'].includes(assetClass)
    return {
      id: id('asset', n),
      asset_code: `LAN-${String(n).padStart(4, '0')}`,
      name: item.name,
      category_id: category?.id ?? null,
      brand: item.brand,
      model: item.model,
      serial_number: physical ? `SN-LAN-${2024}${String(n).padStart(4, '0')}` : null,
      acquisition_date: iso(acquisition),
      acquisition_price: acquisitionPrice,
      location_id: physical ? location.id : null,
      responsible_employee_id: physical ? employee.id : null,
      condition,
      status,
      photo_path: null,
      notes: `Aset ${item.name} digunakan untuk mendukung operasional ${departmentNames[i % departmentNames.length]}.`,
      created_by: 'demo-admin',
      created_at: iso(acquisition),
      updated_at: iso(now),
      asset_class: assetClass as Asset['asset_class'],
      visibility: physical ? 'shared' : 'private',
      owner_id: physical ? null : 'demo-owner',
      currency: 'IDR',
      institution: item.institution ?? null,
      symbol: item.symbol ?? null,
      account_last4: assetClass === 'cash' ? String(1000 + n).slice(-4) : null,
      quantity: assetClass === 'cash' ? null : item.quantity ?? (isUnitValued ? 1 : physical ? 1 : null),
      fees: 0,
      current_unit_price: item.unitPrice ?? null,
      current_value: assetClass === 'cash' || !isUnitValued ? currentValue : null,
      fx_rate: 1,
      valuation_source: 'manual',
      valued_at: iso(now),
      valuation_note: 'Estimasi nilai demo',
      interest_rate: assetClass === 'fund' && item.name.includes('Obligasi') ? 6.5 : null,
      maturity_date: null,
      extra: { ...(item.extra ?? {}), demo: true },
      category: category ? { name: category.name } : null,
      location: physical ? { name: location.name } : null,
      employee: physical ? { full_name: employee.full_name } : null,
    }
  })

  const loans: DemoLoan[] = []
  for (let i = 0; i < 25; i++) {
    const asset = assets[i % 19]
    const employee = employees[(i * 3) % employees.length]
    let loanDate: Date
    let dueDate: Date
    let returnDate: Date | null = null
    let status: Loan['status'] = 'dikembalikan'
    if (i < 12) {
      loanDate = addDays(now, -(i % 8 + 2))
      dueDate = i < 3 ? addDays(now, -(i + 2)) : addDays(now, 3 + i)
      status = i < 3 ? 'terlambat' : 'dipinjam'
    } else {
      loanDate = addDays(now, -(100 + i * 7))
      dueDate = addDays(loanDate, 7)
      returnDate = addDays(dueDate, i % 4)
    }
    loans.push({
      id: id('loan', i + 1),
      asset_id: asset.id,
      employee_id: employee.id,
      loan_date: iso(loanDate),
      due_date: iso(dueDate),
      return_date: returnDate ? iso(returnDate) : null,
      status,
      condition_out: 'baik',
      condition_in: returnDate ? (i % 11 === 0 ? 'rusak_ringan' : 'baik') : null,
      notes: i < 3 ? 'Prioritas pengembalian karena melewati tenggat.' : 'Peminjaman untuk mendukung kebutuhan operasional.',
      created_by: 'demo-admin',
      created_at: iso(loanDate),
      asset: { asset_code: asset.asset_code, name: asset.name },
      employee: { full_name: employee.full_name, position: employee.position, phone: employee.phone },
    })
  }

  const maintenances: DemoMaintenance[] = []
  const maintenanceAssets = [assets[12], assets[13], assets[14], assets[15], assets[16], assets[17], assets[18], assets[37]]
  for (let i = 0; i < 32; i++) {
    const asset = i < 8 ? maintenanceAssets[i] : assets[40 + ((i - 8) * 3) % 88]
    if (i < 8) {
      const scheduled = i < 2 ? addDays(now, -(i + 3)) : addDays(now, i * 4 + 2)
      maintenances.push({
        id: id('maintenance', i + 1),
        asset_id: asset.id,
        title: i % 2 === 0 ? 'Pemeriksaan berkala' : 'Perawatan preventif',
        description: 'Inspeksi, pembersihan, dan pengujian fungsi aset.',
        scheduled_date: iso(scheduled),
        completed_date: null,
        interval_days: 90,
        cost: 500000 + i * 125000,
        status: 'terjadwal',
        maintenance_number: `MT-DEMO-${String(i + 1).padStart(4, '0')}`,
        maintenance_type: i % 2 === 0 ? 'inspeksi' : 'preventif',
        priority: i < 2 ? 'kritis' : i % 3 === 0 ? 'tinggi' : 'normal',
        work_status: i % 3 === 0 ? 'in_progress' : i % 3 === 1 ? 'assigned' : 'draft',
        expected_completion_date: iso(addDays(scheduled, 2)),
        department: employees[i % employees.length].department ?? null,
        notes: 'Data demonstrasi terisolasi; tidak terkait aset produksi.',
        performed_by: employees[i % employees.length].full_name,
        responsible_employee_id: employees[i % employees.length].id,
        created_by: 'demo-admin',
        created_at: iso(addDays(now, -12)),
        asset: { asset_code: asset.asset_code, name: asset.name },
      })
    } else {
      const completed = addDays(now, -(i * 11 + 5))
      maintenances.push({
        id: id('maintenance', i + 1),
        asset_id: asset.id,
        title: i % 3 === 0 ? 'Perbaikan koruptif' : i % 3 === 1 ? 'Inspeksi keselamatan' : 'Penggantian komponen',
        description: 'Pekerjaan perawatan telah diselesaikan dan hasil pengujian dinyatakan layak.',
        scheduled_date: iso(addDays(completed, -3)),
        completed_date: iso(completed),
        interval_days: i % 2 === 0 ? 180 : 90,
        cost: 750000 + i * 180000,
        status: 'selesai',
        maintenance_number: `MT-DEMO-${String(i + 1).padStart(4, '0')}`,
        maintenance_type: i % 3 === 0 ? 'corrective' : i % 3 === 1 ? 'inspeksi' : 'preventif',
        priority: i % 4 === 0 ? 'tinggi' : 'normal',
        work_status: 'completed',
        final_condition: 'baik',
        diagnosis: 'Hasil pemeriksaan dicatat pada data demonstrasi.',
        repair_actions: 'Pembersihan, pemeriksaan fungsi, dan pengujian akhir.',
        completion_notes: 'Pekerjaan demonstrasi selesai.',
        performed_by: employees[i % employees.length].full_name,
        responsible_employee_id: employees[i % employees.length].id,
        created_by: 'demo-admin',
        created_at: iso(addDays(completed, -7)),
        asset: { asset_code: asset.asset_code, name: asset.name },
      })
    }
  }

  return { version: 2, generatedAt: iso(now), categories, locations, employees, assets, loans, maintenances }
}

export function ensureDemoData(): DemoState {
  if (typeof window === 'undefined') return createDemoState()
  const raw = window.localStorage.getItem(DEMO_DATA_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DemoState
      if (parsed.version === 2 && parsed.assets?.length >= 128) return parsed
    } catch {
      // Data rusak akan diganti oleh dataset baru.
    }
  }
  return resetDemoData()
}

export function resetDemoData(): DemoState {
  const state = createDemoState()
  if (typeof window !== 'undefined') window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(state))
  return state
}

function persist(state: DemoState) {
  if (typeof window !== 'undefined') window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(state))
  return state
}

function reconcileDemoAssetStatus(state: DemoState, assetId: string) {
  const asset = state.assets.find((a) => a.id === assetId)
  if (!asset || asset.status === 'dihapus') return
  const hasActiveLoan = state.loans.some((loan) => loan.asset_id === assetId && loan.return_date === null)
  const hasScheduledMaintenance = state.maintenances.some((maintenance) =>
    maintenance.asset_id === assetId && maintenance.status === 'terjadwal',
  )
  asset.status = hasActiveLoan ? 'dipinjam' : hasScheduledMaintenance ? 'perawatan' : 'aktif'
  asset.updated_at = iso(new Date())
}

export function saveDemoLoan(input: {
  id: string
  asset_id: string
  employee_id: string
  loan_date: string
  due_date: string | null
  condition_out: AssetCondition
  notes: string | null
}) {
  const state = ensureDemoData()
  const asset = state.assets.find((a) => a.id === input.asset_id)
  const employee = state.employees.find((e) => e.id === input.employee_id)
  if (!asset || !employee) throw new Error('Aset atau pegawai demo tidak ditemukan.')
  if (asset.status !== 'aktif') throw new Error('Aset tidak berstatus Aktif, tidak dapat dipinjam.')
  if (state.loans.some((loan) => loan.asset_id === input.asset_id && loan.return_date === null)) {
    throw new Error('Aset masih memiliki peminjaman aktif.')
  }
  state.loans.unshift({
    id: input.id,
    asset_id: input.asset_id,
    employee_id: input.employee_id,
    loan_date: input.loan_date,
    due_date: input.due_date,
    return_date: null,
    status: 'dipinjam',
    condition_out: input.condition_out,
    condition_in: null,
    notes: input.notes,
    created_by: 'demo-admin',
    created_at: iso(new Date()),
    asset: { asset_code: asset.asset_code, name: asset.name },
    employee: { full_name: employee.full_name, position: employee.position, phone: employee.phone },
  })
  asset.status = 'dipinjam'
  asset.updated_at = iso(new Date())
  persist(state)
  return { queued: false }
}

export function returnDemoLoan(input: { id: string; return_date: string; condition_in: AssetCondition; notes: string | null }) {
  const state = ensureDemoData()
  const loan = state.loans.find((l) => l.id === input.id)
  if (!loan) throw new Error('Peminjaman demo tidak ditemukan.')
  loan.return_date = input.return_date
  loan.condition_in = input.condition_in
  loan.status = 'dikembalikan'
  loan.notes = input.notes
  const asset = state.assets.find((a) => a.id === loan.asset_id)
  if (asset) asset.condition = input.condition_in
  reconcileDemoAssetStatus(state, loan.asset_id)
  persist(state)
  return { queued: false }
}

export function saveDemoMaintenance(input: {
  id: string
  asset_id: string
  title: string
  description: string | null
  scheduled_date: string
  interval_days: number | null
  cost: number
  performed_by: string | null
}) {
  const state = ensureDemoData()
  const asset = state.assets.find((a) => a.id === input.asset_id)
  if (!asset) throw new Error('Aset demo tidak ditemukan.')
  const existing = state.maintenances.find((m) => m.id === input.id)
  if (existing) {
    Object.assign(existing, input)
  } else {
    state.maintenances.unshift({
      id: input.id,
      asset_id: input.asset_id,
      title: input.title,
      description: input.description,
      scheduled_date: input.scheduled_date,
      completed_date: null,
      interval_days: input.interval_days,
      cost: input.cost,
      status: 'terjadwal',
      performed_by: input.performed_by,
      responsible_employee_id: null,
      created_by: 'demo-admin',
      created_at: iso(new Date()),
      asset: { asset_code: asset.asset_code, name: asset.name },
    })
  }
  reconcileDemoAssetStatus(state, input.asset_id)
  persist(state)
  return { queued: false }
}

export function completeDemoMaintenance(input: {
  id: string; completed_date: string; cost: number; performed_by: string | null;
  final_condition?: Asset['condition'] | null
}) {
  const state = ensureDemoData()
  const maintenance = state.maintenances.find((m) => m.id === input.id)
  if (!maintenance) throw new Error('Perawatan demo tidak ditemukan.')
  maintenance.status = 'selesai'
  maintenance.completed_date = input.completed_date
  maintenance.cost = input.cost
  maintenance.performed_by = input.performed_by
  if (input.final_condition) {
    const asset = state.assets.find((a) => a.id === maintenance.asset_id)
    if (asset) {
      asset.condition = input.final_condition
      asset.updated_at = iso(new Date())
    }
  }
  reconcileDemoAssetStatus(state, maintenance.asset_id)
  persist(state)
  return { queued: false }
}

export function cancelDemoMaintenance(id: string) {
  const state = ensureDemoData()
  const maintenance = state.maintenances.find((m) => m.id === id)
  if (!maintenance) throw new Error('Perawatan demo tidak ditemukan.')
  maintenance.status = 'dibatalkan'
  reconcileDemoAssetStatus(state, maintenance.asset_id)
  persist(state)
  return { queued: false }
}

export function deleteDemoMaintenance(id: string) {
  const state = ensureDemoData()
  const maintenance = state.maintenances.find((m) => m.id === id)
  if (!maintenance) throw new Error('Perawatan demo tidak ditemukan.')
  state.maintenances = state.maintenances.filter((m) => m.id !== id)
  reconcileDemoAssetStatus(state, maintenance.asset_id)
  persist(state)
}

export function saveDemoAsset(input: { id: string; row: Record<string, unknown>; isNew: boolean }) {
  const state = ensureDemoData()
  const existing = state.assets.find((a) => a.id === input.id)
  const category = state.categories.find((c) => c.id === input.row.category_id)
  const location = state.locations.find((l) => l.id === input.row.location_id)
  const employee = state.employees.find((e) => e.id === input.row.responsible_employee_id)
  if (existing) {
    Object.assign(existing, input.row)
    existing.category = category ? { name: category.name } : null
    existing.location = location ? { name: location.name } : null
    existing.employee = employee ? { full_name: employee.full_name } : null
    existing.updated_at = iso(new Date())
  } else {
    const acquisitionPrice = Number(input.row.acquisition_price ?? 0)
    const assetClass = String(input.row.asset_class ?? 'valuable') as Asset['asset_class']
    const visibility = input.row.visibility === 'private' ? 'private' : 'shared'
    const currency = String(input.row.currency ?? 'IDR')
    const currentValue = input.row.current_value === null || input.row.current_value === undefined ? null : Number(input.row.current_value)
    const currentUnitPrice = input.row.current_unit_price === null || input.row.current_unit_price === undefined ? null : Number(input.row.current_unit_price)
    state.assets.unshift({
      id: input.id,
      asset_code: String(input.row.asset_code ?? `LAN-${state.assets.length + 1}`),
      name: String(input.row.name ?? 'Aset Baru'),
      category_id: input.row.category_id ? String(input.row.category_id) : category?.id ?? null,
      brand: input.row.brand ? String(input.row.brand) : null,
      model: input.row.model ? String(input.row.model) : null,
      serial_number: input.row.serial_number ? String(input.row.serial_number) : null,
      acquisition_date: input.row.acquisition_date ? String(input.row.acquisition_date) : iso(new Date()),
      acquisition_price: acquisitionPrice,
      location_id: input.row.location_id ? String(input.row.location_id) : null,
      responsible_employee_id: input.row.responsible_employee_id ? String(input.row.responsible_employee_id) : null,
      condition: (input.row.condition as AssetCondition) ?? 'baik',
      status: (input.row.status as Asset['status']) ?? 'aktif',
      photo_path: null,
      notes: input.row.notes ? String(input.row.notes) : null,
      created_by: 'demo-admin',
      created_at: iso(new Date()),
      updated_at: iso(new Date()),
      asset_class: assetClass,
      visibility,
      owner_id: input.row.owner_id ? String(input.row.owner_id) : visibility === 'private' ? 'demo-owner' : null,
      currency,
      institution: input.row.institution ? String(input.row.institution) : null,
      symbol: input.row.symbol ? String(input.row.symbol) : null,
      account_last4: input.row.account_last4 ? String(input.row.account_last4) : null,
      quantity: input.row.quantity === null || input.row.quantity === undefined ? null : Number(input.row.quantity),
      fees: input.row.fees === null || input.row.fees === undefined ? null : Number(input.row.fees),
      current_unit_price: currentUnitPrice,
      current_value: currentValue,
      fx_rate: input.row.fx_rate === null || input.row.fx_rate === undefined ? null : Number(input.row.fx_rate),
      valuation_source: 'manual',
      valued_at: input.row.valued_at ? String(input.row.valued_at) : iso(new Date()),
      valuation_note: input.row.valuation_note ? String(input.row.valuation_note) : null,
      interest_rate: input.row.interest_rate === null || input.row.interest_rate === undefined ? null : Number(input.row.interest_rate),
      maturity_date: input.row.maturity_date ? String(input.row.maturity_date) : null,
      extra: { ...((input.row.extra as Record<string, unknown> | undefined) ?? {}), demo: true },
      category: category ? { name: category.name } : null,
      location: location ? { name: location.name } : null,
      employee: employee ? { full_name: employee.full_name } : null,
    })
  }
  persist(state)
  return { queued: false }
}

export function setDemoAssetStatus(id: string, status: Asset['status']) {
  const state = ensureDemoData()
  const asset = state.assets.find((a) => a.id === id)
  if (!asset) throw new Error('Aset demo tidak ditemukan.')
  asset.status = status
  asset.updated_at = iso(new Date())
  persist(state)
  return { queued: false }
}
