import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { effectiveAccess, type EffectiveAccess } from '@/lib/access'
import { isPaywallEnforced } from '@/lib/paywall-flag'
import { PAYWALL_COPY } from '@/lib/copy'

export type TestAccessResult =
  | { ok: true; access: EffectiveAccess }
  | { ok: false; response: NextResponse }

export async function requireTestAccess(userId: string): Promise<TestAccessResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, createdAt: true },
  })
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    }
  }

  const [accessRow, hasResults, hasMockSessions, hasPayments] = await Promise.all([
    prisma.userAccess.findUnique({ where: { userId } }),
    prisma.testResult.findFirst({ where: { userId }, select: { id: true } }),
    prisma.baeMockSession.findFirst({ where: { userId, completed: true }, select: { id: true } }),
    prisma.payment.findFirst({ where: { userId }, select: { id: true } }),
  ])

  const hasHistory = Boolean(hasResults || hasMockSessions || hasPayments)

  const row = accessRow
    ? {
        status: accessRow.status as 'grandfathered' | 'active' | 'locked' | 'pending_payment',
        paidUntil: accessRow.paidUntil,
        grandfatheredUntil: accessRow.grandfatheredUntil,
        hasHistory,
      }
    : null

  const access = effectiveAccess(row, new Date(), user.createdAt)

  // Log when not enforced (as spec says: "When off, effectiveAccess is still computed and logged, but every user gets 'full'")
  if (!(await isPaywallEnforced())) {
    console.log(`[paywall:shadow] userId=${userId} access=${access} enforced=false`)
    return { ok: true, access: 'full' }
  }

  if (access === 'full') {
    return { ok: true, access }
  }

  if (access === 'readonly') {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'READONLY', message: PAYWALL_COPY.readonlyBody, title: PAYWALL_COPY.readonlyTitle },
        { status: 403 }
      ),
    }
  }

  // blocked
  return {
    ok: false,
    response: NextResponse.json(
      { code: 'ACCESS_REQUIRED', message: PAYWALL_COPY.blockedBody, title: PAYWALL_COPY.blockedTitle },
      { status: 403 }
    ),
  }
}
