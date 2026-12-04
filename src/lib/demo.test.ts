import { describe, expect, it } from 'vitest'
import { createDemoState } from './demo'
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
      expect(categoryIds.has(asset.category_id as string)).toBe(true)
      expect(locationIds.has(asset.location_id as string)).toBe(true)
      expect(employeeIds.has(asset.responsible_employee_id as string)).toBe(true)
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
})
