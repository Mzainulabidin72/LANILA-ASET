import { describe, expect, it } from 'vitest'
import { createDemoState, resetDemoData, saveDemoLoan, returnDemoLoan, saveDemoMaintenance, completeDemoMaintenance, cancelDemoMaintenance, deleteDemoMaintenance } from './demo'
import { loanState } from './loans'
import { maintState } from './maintenance'

describe('demo data foundation', () => {
  it('generates the required interconnected dataset', () => {
    const state = createDemoState()
    expect(state.assets).toHaveLength(128)
    expect(state.categories).toHaveLength(7)
    expect(state.locations).toHaveLength(8)
    expect(state.employees.length).toBeGreaterThanOrEqual(25)
    expect(state.loans).toHaveLength(25)
    expect(state.maintenances).toHaveLength(32)
  })

  it('has valid demo relationships and monetary/date values', () => {
    const state = createDemoState()
    const categoryIds = new Set(state.categories.map((x) => x.id))
    const locationIds = new Set(state.locations.map((x) => x.id))
    const employeeIds = new Set(state.employees.map((x) => x.id))

    for (const asset of state.assets) {
      if (asset.category_id) expect(categoryIds.has(asset.category_id)).toBe(true)
      if (asset.location_id) expect(locationIds.has(asset.location_id)).toBe(true)
      if (asset.responsible_employee_id) expect(employeeIds.has(asset.responsible_employee_id)).toBe(true)
      expect(Number(asset.acquisition_price)).toBeGreaterThanOrEqual(0)
      expect(asset.acquisition_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    for (const loan of state.loans) {
      expect(state.assets.some((a) => a.id === loan.asset_id)).toBe(true)
      expect(employeeIds.has(loan.employee_id)).toBe(true)
      expect(loan.loan_date <= (loan.due_date ?? loan.loan_date)).toBe(true)
      if (loan.return_date) expect(loan.loan_date <= loan.return_date).toBe(true)
    }
    for (const maintenance of state.maintenances) {
      expect(state.assets.some((a) => a.id === maintenance.asset_id)).toBe(true)
      expect(Number(maintenance.cost)).toBeGreaterThanOrEqual(0)
    }
  })

  it('includes the requested Indonesian asset mix in its first 40 named samples', () => {
    const samples = createDemoState().assets.slice(0, 40)
    const count = (assetClass: string) => samples.filter((asset) => asset.asset_class === assetClass).length
    const categoryCount = (name: string) => samples.filter((asset) => asset.category?.name === name).length

    expect(count('cash')).toBe(5)
    expect(count('stock')).toBe(5)
    expect(count('fund')).toBe(3)
    expect(count('gold')).toBe(3)
    expect(count('property')).toBe(2)
    expect(count('vehicle')).toBe(5)
    expect(categoryCount('Elektronik')).toBe(8)
    expect(categoryCount('Furniture')).toBe(6)
    expect(categoryCount('Peralatan Kantor')).toBe(3)
    expect(samples.some((asset) => asset.name === 'Lenovo ThinkPad E14')).toBe(true)
    expect(samples.some((asset) => asset.name === 'Toyota Avanza Operasional')).toBe(true)
    expect(samples.filter((asset) => asset.asset_class === 'cash').every((asset) => asset.visibility === 'private')).toBe(true)
    expect(samples.filter((asset) => ['vehicle', 'valuable'].includes(asset.asset_class)).every((asset) => asset.visibility === 'shared')).toBe(true)
  })

  it('contains 12 active loans, 3 overdue loans, 8 scheduled and 24 completed maintenance records', () => {
    const state = createDemoState()
    const today = state.generatedAt
    const active = state.loans.filter((l) => loanState(l, today) === 'dipinjam').length
    const overdue = state.loans.filter((l) => loanState(l, today) === 'terlambat').length
    expect(active).toBe(9)
    expect(overdue).toBe(3)
    expect(state.loans.filter((l) => l.return_date === null)).toHaveLength(12)

    const scheduled = state.maintenances.filter((m) => maintState(m, today) === 'terjadwal').length
    const overdueMaintenance = state.maintenances.filter((m) => maintState(m, today) === 'terlambat').length
    expect(scheduled).toBe(6)
    expect(overdueMaintenance).toBe(2)
    expect(state.maintenances.filter((m) => m.status === 'selesai')).toHaveLength(24)
  })

  it('keeps active loan and maintenance asset statuses consistent', () => {
    const state = createDemoState()
    const borrowed = state.assets.filter((a) => a.status === 'dipinjam')
    const inMaintenance = state.assets.filter((a) => a.status === 'perawatan')
    expect(borrowed).toHaveLength(12)
    expect(inMaintenance).toHaveLength(8)
  })

  it('enforces borrowing and returning asset availability in demo workflows', () => {
    let stored: string | null = null
    ;(globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => key === 'lanila.demoData.v2' ? stored : null,
        setItem: (_key: string, value: string) => { stored = value },
      },
    }
    resetDemoData()
    const state = JSON.parse(stored as string) as ReturnType<typeof createDemoState>
    const asset = state.assets.find((a) => a.status === 'aktif')
    const employee = state.employees[0]
    expect(asset).toBeTruthy()
    if (!asset) return
    saveDemoLoan({
      id: 'demo-workflow-loan',
      asset_id: asset.id,
      employee_id: employee.id,
      loan_date: '2026-12-01',
      due_date: '2026-12-08',
      condition_out: 'baik',
      notes: 'Workflow test',
    })
    let persisted = JSON.parse(stored as string) as ReturnType<typeof createDemoState>
    expect(persisted.assets.find((a) => a.id === asset.id)?.status).toBe('dipinjam')
    expect(persisted.loans.filter((loan) => loan.asset_id === asset.id && loan.return_date === null)).toHaveLength(1)

    expect(() => saveDemoLoan({
      id: 'demo-workflow-duplicate',
      asset_id: asset.id,
      employee_id: employee.id,
      loan_date: '2026-12-02',
      due_date: '2026-12-09',
      condition_out: 'baik',
      notes: 'Duplicate test',
    })).toThrow(/berstatus Aktif|peminjaman aktif/)

    returnDemoLoan({
      id: 'demo-workflow-loan',
      return_date: '2026-12-05',
      condition_in: 'baik',
      notes: 'Returned',
    })
    persisted = JSON.parse(stored as string) as ReturnType<typeof createDemoState>
    expect(persisted.assets.find((a) => a.id === asset.id)?.status).toBe('aktif')

    saveDemoMaintenance({
      id: 'demo-workflow-maintenance',
      asset_id: asset.id,
      title: 'Workflow maintenance',
      description: null,
      scheduled_date: '2026-12-10',
      interval_days: 90,
      cost: 500000,
      performed_by: employee.full_name,
    })
    persisted = JSON.parse(stored as string) as ReturnType<typeof createDemoState>
    expect(persisted.assets.find((a) => a.id === asset.id)?.status).toBe('perawatan')

    completeDemoMaintenance({
      id: 'demo-workflow-maintenance',
      completed_date: '2026-12-10',
      cost: 500000,
      performed_by: employee.full_name,
    })
    persisted = JSON.parse(stored as string) as ReturnType<typeof createDemoState>
    expect(persisted.assets.find((a) => a.id === asset.id)?.status).toBe('aktif')

    ;(globalThis as { window?: unknown }).window = undefined
  })
})
