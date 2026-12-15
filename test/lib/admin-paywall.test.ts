import { describe, it, expect } from 'vitest'
import { computePaidUntil } from '@/lib/paywall-dates'

describe('computePaidUntil (markPaid date arithmetic)', () => {
  const now = new Date('2026-06-01T00:00:00Z')

  it('monthly with no current paid period starts from now', () => {
    const result = computePaidUntil(null, now, 1)
    expect(result.getTime()).toBeGreaterThanOrEqual(now.getTime())
    expect(result.getMonth()).toBe((now.getMonth() + 1) % 12)
    expect(result.getFullYear()).toBe(now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear())
  })

  it('yearly with no current paid period starts from now', () => {
    const result = computePaidUntil(null, now, 12)
    expect(result.getFullYear()).toBe(now.getFullYear() + 1)
    expect(result.getMonth()).toBe(now.getMonth())
  })

  it('early renewal extends from existing paid_until, not from now', () => {
    const existingPaidUntil = new Date('2026-07-15T00:00:00Z') // future relative to now
    const result = computePaidUntil(existingPaidUntil, now, 1)
    expect(result.getTime()).toBeGreaterThan(existingPaidUntil.getTime())
    expect(result.getMonth()).toBe(7) // August
    expect(result.getDate()).toBe(15)
  })

  it('expired paid period renews from now, not from the stale paid_until', () => {
    const stalePaidUntil = new Date('2026-01-01T00:00:00Z') // past relative to now
    const result = computePaidUntil(stalePaidUntil, now, 1)
    expect(result.getTime()).toBeGreaterThanOrEqual(now.getTime())
    expect(result.getTime()).toBeGreaterThan(stalePaidUntil.getTime())
  })

  it('boundary: paid_until exactly equal to now counts as not valid -> renews from now', () => {
    const result = computePaidUntil(new Date(now.getTime()), now, 1)
    expect(result.getMonth()).toBe((now.getMonth() + 1) % 12)
  })
})
