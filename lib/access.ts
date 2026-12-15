import { GRANDFATHER_UNTIL, LAUNCH_AT } from '@/lib/config'

export type EffectiveAccess = 'full' | 'readonly' | 'blocked'

export type AccessRowLike = {
  status: 'grandfathered' | 'active' | 'locked' | 'pending_payment'
  paidUntil: Date | string | null
  grandfatheredUntil: Date | string | null
}

export type AccessContext = AccessRowLike & {
  // true if user has any past results or payment history (used for rule 4)
  hasHistory?: boolean
}

function toDate(v: Date | string | null): Date | null {
  if (!v) return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

export function effectiveAccess(row: AccessContext | null, now: Date = new Date(), userCreatedAt?: Date | string | null): EffectiveAccess {
  const n = now.getTime()

  // Derive default if no row
  let status = row?.status
  let paidUntil = row ? toDate(row.paidUntil) : null
  let grandfatheredUntil = row ? toDate(row.grandfatheredUntil) : null

  if (!row) {
    const created = userCreatedAt ? (userCreatedAt instanceof Date ? userCreatedAt : new Date(userCreatedAt)) : null
    if (created && !Number.isNaN(created.getTime()) && created.getTime() < LAUNCH_AT.getTime()) {
      status = 'grandfathered'
      grandfatheredUntil = GRANDFATHER_UNTIL
      paidUntil = null
    } else {
      status = 'pending_payment'
      grandfatheredUntil = null
      paidUntil = null
    }
  }

  if (!status) status = 'pending_payment'

  // 1. status === 'locked' → 'readonly'
  if (status === 'locked') {
    return 'readonly'
  }

  // 2. paid_until > now → 'full'
  if (paidUntil && paidUntil.getTime() > n) {
    return 'full'
  }

  // 3. status === 'grandfathered' AND grandfathered_until > now → 'full'
  if (status === 'grandfathered' && grandfatheredUntil && grandfatheredUntil.getTime() > n) {
    return 'full'
  }

  // 4. User has past results or payment history but no current access → 'readonly'
  if (row?.hasHistory) {
    return 'readonly'
  }

  // 5. Otherwise → 'blocked'
  return 'blocked'
}

export function isPaywallEnforced(): boolean {
  return process.env.PAYWALL_ENFORCED === 'true'
}
