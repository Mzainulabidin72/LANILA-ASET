import type { Asset, AssetCondition, Employee, Location, Loan, Maintenance } from '@/types/database'

export const DEMO_MODE_KEY = 'lanila.demoMode'
export const DEMO_DATA_KEY = 'lanila.demoData.v1'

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
  version: 1
  generatedAt: string
  categories: DemoCategory[]
  locations: Location[]
  employees: Employee[]
  assets: DemoAsset[]
  loans: DemoLoan[]
  maintenances: DemoMaintenance[]
}

export function isDemoMode(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(DEMO_MODE_KEY) === 'demo'
}

export function setDemoMode(demo: boolean) {
  window.localStorage.setItem(DEMO_MODE_KEY, demo ? 'demo' : 'real')
  if (demo) ensureDemoData()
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

  const sampleNames = [
    ['Lenovo ThinkPad E14', 'Lenovo', 'E14'], ['Dell Latitude 5440', 'Dell', 'Latitude 5440'],
    ['Epson L3210 Printer', 'Epson', 'L3210'], ['Epson EB-X06 Projector', 'Epson', 'EB-X06'],
    ['LG 24-inch Monitor', 'LG', '24MK430'], ['Daikin 1 PK Air Conditioner', 'Daikin', 'FTC25NV14'],
    ['Canon EOS Camera', 'Canon', 'EOS 1500D'], ['Toyota Avanza Operational Vehicle', 'Toyota', 'Avanza G'],
    ['APC 1200VA UPS', 'APC', 'BX1200MI'], ['Office Meeting Table', 'Olympic', 'Meeting 240'],
  ]
  const assetNames = [...sampleNames]
  for (let i = 10; i < 128; i++) {
    const category = i % 7
    const variants = [
      ['Laptop Lenovo', 'Lenovo', `V14-${i}`], ['Laptop Dell', 'Dell', `Inspiron ${i}`],
      ['Printer LaserJet', 'HP', `LaserJet ${i}`], ['Proyektor Kantor', 'Epson', `X${i}`],
      ['Monitor Kantor', 'Samsung', `LS24-${i}`], ['AC Split 1 PK', 'Daikin', `FTC-${i}`],
      ['Kursi Kerja', 'Chitose', `CK-${i}`], ['Meja Kerja', 'Olympic', `MK-${i}`],
    ]
    assetNames.push(variants[category])
  }

  const assets: DemoAsset[] = assetNames.map((item, i) => {
    const n = i + 1
    const categoryIndex = i < 10 ? i % 7 : i % 7
    const category = categories[categoryIndex]
    const location = locations[i % locations.length]
    const employee = employees[i % employees.length]
    const condition: AssetCondition = i < 105 ? 'baik' : i < 120 ? 'rusak_ringan' : i < 126 ? 'rusak_berat' : 'hilang'
    const status = i >= 126 ? 'dihapus' : i < 12 ? 'dipinjam' : i >= 40 && i < 48 ? 'perawatan' : 'aktif'
    const acquisition = addDays(now, -(365 + (i * 29) % 1460))
    const acquisitionPrice = i % 7 === 2 ? 220000000 : i % 7 === 5 ? 8500000 : 1800000 + (i % 18) * 850000
    const currentValue = Math.round(acquisitionPrice * (0.62 + (i % 30) / 100))
    const assetClass = i % 7 === 2 ? 'vehicle' : i % 7 === 6 ? 'valuable' : i % 7 === 5 ? 'property' : 'valuable'
    return {
      id: id('asset', n),
      asset_code: `LAN-${String(n).padStart(4, '0')}`,
      name: item[0],
      category_id: category.id,
      brand: item[1],
      model: item[2],
      serial_number: `SN-LAN-${2024}${String(n).padStart(4, '0')}`,
      acquisition_date: iso(acquisition),
      acquisition_price: acquisitionPrice,
      location_id: location.id,
      responsible_employee_id: employee.id,
      condition,
      status,
      photo_path: null,
      notes: `Aset ${item[0]} digunakan untuk mendukung operasional ${departmentNames[i % departmentNames.length]}.`,
      created_by: 'demo-admin',
      created_at: iso(acquisition),
      updated_at: iso(now),
      asset_class: assetClass,
      visibility: 'shared',
      owner_id: null,
      currency: 'IDR',
      institution: null,
      symbol: null,
      account_last4: null,
      quantity: 1,
      fees: 0,
      current_unit_price: null,
      current_value: currentValue,
      fx_rate: 1,
      valuation_source: 'manual',
      valued_at: iso(now),
      valuation_note: 'Estimasi nilai demo',
      interest_rate: null,
      maturity_date: null,
      extra: { demo: true },
      category: { name: category.name },
      location: { name: location.name },
      employee: { full_name: employee.full_name },
    }
  })

  const loans: DemoLoan[] = []
  for (let i = 0; i < 25; i++) {
    const asset = assets[i % 40]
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
  for (let i = 0; i < 32; i++) {
    const asset = i < 8 ? assets[40 + i] : assets[48 + ((i - 8) * 3) % 78]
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
        performed_by: employees[i % employees.length].full_name,
        responsible_employee_id: employees[i % employees.length].id,
        created_by: 'demo-admin',
        created_at: iso(addDays(completed, -7)),
        asset: { asset_code: asset.asset_code, name: asset.name },
      })
    }
  }

  return { version: 1, generatedAt: iso(now), categories, locations, employees, assets, loans, maintenances }
}

export function ensureDemoData(): DemoState {
  if (typeof window === 'undefined') return createDemoState()
  const raw = window.localStorage.getItem(DEMO_DATA_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DemoState
      if (parsed.version === 1 && parsed.assets?.length >= 128) return parsed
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
  if (asset) {
    asset.status = 'aktif'
    asset.condition = input.condition_in
    asset.updated_at = iso(new Date())
  }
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
  persist(state)
  return { queued: false }
}

export function completeDemoMaintenance(input: { id: string; completed_date: string; cost: number; performed_by: string | null }) {
  const state = ensureDemoData()
  const maintenance = state.maintenances.find((m) => m.id === input.id)
  if (!maintenance) throw new Error('Perawatan demo tidak ditemukan.')
  maintenance.status = 'selesai'
  maintenance.completed_date = input.completed_date
  maintenance.cost = input.cost
  maintenance.performed_by = input.performed_by
  const asset = state.assets.find((a) => a.id === maintenance.asset_id)
  if (asset) {
    asset.status = 'aktif'
    asset.updated_at = iso(new Date())
  }
  persist(state)
  return { queued: false }
}

export function cancelDemoMaintenance(id: string) {
  const state = ensureDemoData()
  const maintenance = state.maintenances.find((m) => m.id === id)
  if (!maintenance) throw new Error('Perawatan demo tidak ditemukan.')
  maintenance.status = 'dibatalkan'
  persist(state)
  return { queued: false }
}

export function deleteDemoMaintenance(id: string) {
  const state = ensureDemoData()
  state.maintenances = state.maintenances.filter((m) => m.id !== id)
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
    existing.category = category ? { name: category.name } : existing.category
    existing.location = location ? { name: location.name } : existing.location
    existing.employee = employee ? { full_name: employee.full_name } : existing.employee
    existing.updated_at = iso(new Date())
  } else {
    const acquisitionPrice = Number(input.row.acquisition_price ?? 0)
    state.assets.unshift({
      id: input.id,
      asset_code: String(input.row.asset_code ?? `LAN-${state.assets.length + 1}`),
      name: String(input.row.name ?? 'Aset Baru'),
      category_id: String(input.row.category_id ?? category?.id ?? ''),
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
      asset_class: 'valuable',
      visibility: 'shared',
      owner_id: null,
      currency: 'IDR',
      institution: null,
      symbol: null,
      account_last4: null,
      quantity: 1,
      fees: 0,
      current_unit_price: null,
      current_value: acquisitionPrice,
      fx_rate: 1,
      valuation_source: 'manual',
      valued_at: iso(new Date()),
      valuation_note: null,
      interest_rate: null,
      maturity_date: null,
      extra: { demo: true },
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
