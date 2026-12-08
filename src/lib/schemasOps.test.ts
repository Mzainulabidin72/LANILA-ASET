import { describe, expect, it } from 'vitest'
import { makeReturnSchema } from './schemasOps'

describe('makeReturnSchema', () => {
  const schema = makeReturnSchema('2026-10-01')
  const base = {
    return_date: '2026-10-20',
    condition_in: 'baik' as const,
    notes: '',
    damage_description: '',
  }

  it('accepts a good return without a damage description', () => {
    expect(schema.safeParse(base).success).toBe(true)
  })

  it('requires a description when damage or loss is recorded', () => {
    expect(schema.safeParse({ ...base, condition_in: 'rusak_ringan' }).success).toBe(false)
    expect(schema.safeParse({ ...base, condition_in: 'hilang' }).success).toBe(false)
    expect(schema.safeParse({
      ...base,
      condition_in: 'rusak_ringan',
      damage_description: 'Retak pada bagian casing',
    }).success).toBe(true)
  })
})
