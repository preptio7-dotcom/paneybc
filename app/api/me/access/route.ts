export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { effectiveAccess, isPaywallEnforced } from '@/lib/access'
import { GRANDFATHER_UNTIL } from '@/lib/config'
import { PAYWALL_COPY } from '@/lib/copy'

export async function GET(request: Request) {
  try {
    const currentUser = getCurrentUser(request as any)
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const user = await prisma.user.findUnique({ where: { id: currentUser.userId }, select: { createdAt: true } })
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const [accessRow, hasResults, hasMockSessions, hasPayments] = await Promise.all([
      prisma.userAccess.findUnique({ where: { userId: currentUser.userId } }),
      prisma.testResult.findFirst({ where: { userId: currentUser.userId }, select: { id: true } }),
      prisma.baeMockSession.findFirst({ where: { userId: currentUser.userId, completed: true }, select: { id: true } }),
      prisma.payment.findFirst({ where: { userId: currentUser.userId }, select: { id: true } }),
    ])
    const hasHistory = Boolean(hasResults || hasMockSessions || hasPayments)
    const row = accessRow
      ? { status: accessRow.status as any, paidUntil: accessRow.paidUntil, grandfatheredUntil: accessRow.grandfatheredUntil, hasHistory }
      : null
    const access = effectiveAccess(row, new Date(), user.createdAt)
    const enforced = isPaywallEnforced()

    return NextResponse.json({
      access: enforced ? access : 'full',
      enforced,
      rawAccess: access,
      paidUntil: accessRow?.paidUntil ?? null,
      grandfatheredUntil: accessRow?.grandfatheredUntil ?? GRANDFATHER_UNTIL,
      copy: PAYWALL_COPY,
    })
  } catch (error: any) {
    console.error('me/access error:', error)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
