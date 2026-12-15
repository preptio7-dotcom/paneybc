export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { effectiveAccess } from '@/lib/access'

function requireAdmin(request: NextRequest) {
  const user = getCurrentUser(request)
  if (!user || (user.role !== 'admin' && user.role !== 'super_admin')) return null
  return user
}

export async function GET(request: NextRequest) {
  try {
    const admin = requireAdmin(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const filter = searchParams.get('filter') || 'pending_payment'
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const pageSize = Math.min(50, Math.max(1, parseInt(searchParams.get('pageSize') || '20', 10)))
    const now = new Date()

    // Build where clause based on filter
    let where: any = {}
    if (filter === 'locked') {
      where.status = 'locked'
    } else if (filter === 'pending_payment') {
      where.status = 'pending_payment'
    } else if (filter === 'paid') {
      where.paidUntil = { gt: now }
    } else if (filter === 'expired_unpaid') {
      // no current paid, not locked, and either grandfathered expired or was active before
      where.status = { notIn: ['locked'] }
      where.OR = [
        { paidUntil: null },
        { paidUntil: { lte: now } },
      ]
      // also exclude those still grandfathered
      where.AND = [
        {
          OR: [
            { status: { not: 'grandfathered' } },
            { grandfatheredUntil: { lte: now } },
          ],
        },
      ]
    } else {
      where.status = 'pending_payment'
    }

    const [total, rows] = await Promise.all([
      prisma.userAccess.count({ where }),
      prisma.userAccess.findMany({
        where,
        include: { user: { select: { id: true, name: true, email: true, createdAt: true } } },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])

    const items = rows.map((r) => ({
      userId: r.userId,
      name: r.user.name,
      email: r.user.email,
      status: r.status,
      paidUntil: r.paidUntil,
      grandfatheredUntil: r.grandfatheredUntil,
      createdAt: r.user.createdAt,
      effectiveAccess: effectiveAccess(
        { status: r.status as any, paidUntil: r.paidUntil, grandfatheredUntil: r.grandfatheredUntil },
        now,
        r.user.createdAt
      ),
    }))

    return NextResponse.json({ items, total, page, pageSize })
  } catch (error: any) {
    console.error('paywall queue error:', error)
    return NextResponse.json({ error: 'Failed to load queue' }, { status: 500 })
  }
}
