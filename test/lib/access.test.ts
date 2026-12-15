import { describe, it, expect } from 'vitest'
import { effectiveAccess } from '@/lib/access'
import { GRANDFATHER_UNTIL, LAUNCH_AT } from '@/lib/config'

describe('effectiveAccess', () => {
  const now = new Date('2026-06-01T00:00:00Z')

  it('locked => readonly', () => {
    expect(effectiveAccess({ status: 'locked', paidUntil: null, grandfatheredUntil: null }, now)).toBe('readonly')
    expect(effectiveAccess({ status: 'locked', paidUntil: new Date('2099-01-01'), grandfatheredUntil: null }, now)).toBe('readonly')
  })

  it('paid_until in future => full', () => {
    expect(effectiveAccess({ status: 'pending_payment', paidUntil: new Date('2026-07-01'), grandfatheredUntil: null }, now)).toBe('full')
  })

  it('grandfathered with future grandfatheredUntil => full', () => {
    expect(effectiveAccess({ status: 'grandfathered', paidUntil: null, grandfatheredUntil: new Date('2027-06-01') }, now)).toBe('full')
  })

  it('hasHistory but no access => readonly', () => {
    expect(effectiveAccess({ status: 'pending_payment', paidUntil: null, grandfatheredUntil: null, hasHistory: true }, now)).toBe('readonly')
  })

  it('otherwise => blocked', () => {
    expect(effectiveAccess({ status: 'pending_payment', paidUntil: null, grandfatheredUntil: null, hasHistory: false }, now)).toBe('blocked')
  })

  it('no row: created before LAUNCH_AT => grandfathered behavior', () => {
    const created = new Date(LAUNCH_AT.getTime() - 1000)
    // grandfathered until future
    expect(GRANDFATHER_UNTIL.getTime()).toBeGreaterThan(now.getTime())
    expect(effectiveAccess(null, now, created)).toBe('full')
  })

  it('no row: created after LAUNCH_AT => pending_payment => blocked', () => {
    const created = new Date(LAUNCH_AT.getTime() + 1000)
    expect(effectiveAccess(null, now, created)).toBe('blocked')
  })
})
