import { prisma } from '@/lib/prisma'
import { computePaidUntil } from '@/lib/paywall-dates'
import { invalidateCache } from '@/lib/cache'

export class PaywallAdminError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

const PLAN_MONTHS: Record<'onetime' | 'monthly' | 'yearly', number> = {
  onetime: 1200, // one-time purchase = lifetime access
  monthly: 1,
  yearly: 12,
}

const ONETIME_SETTING_KEY = 'onetime_price_pkr'

async function getSettingsPrices(): Promise<{ onetimePkr: number }> {
  const rows = await prisma.settings.findMany({
    where: { key: { in: [ONETIME_SETTING_KEY, 'yearly_price_pkr', 'monthly_price_pkr'] } },
  })
  const map = new Map(rows.map((r) => [r.key, r.value]))
  const parse = (raw?: string) => {
    const n = Number(raw)
    return raw !== undefined && Number.isFinite(n) && n >= 0 ? n : undefined
  }
  const onetimePkr =
    parse(map.get(ONETIME_SETTING_KEY)) ??
    parse(map.get('yearly_price_pkr')) ??
    parse(map.get('monthly_price_pkr')) ??
    300
  return { onetimePkr }
}

export async function markPaid(opts: {
  userId: string
  plan?: 'onetime' | 'monthly' | 'yearly'
  amountPkr?: number
  reference: string
  method: string
  actorId: string
  subscriptionRequestId?: string
}) {
  const reference = String(opts.reference || '').trim()
  if (!reference) throw new PaywallAdminError('Reference is required')

  const method = String(opts.method || '').trim()
  if (!method) throw new PaywallAdminError('Method is required')

  const plan: 'onetime' | 'monthly' | 'yearly' =
    opts.plan === 'monthly' || opts.plan === 'yearly' ? opts.plan : 'onetime'
  const periodMonths = PLAN_MONTHS[plan]

  const { onetimePkr } = await getSettingsPrices()
  const amountPkr =
    Number.isFinite(Number(opts.amountPkr)) && Number(opts.amountPkr) >= 0
      ? Number(opts.amountPkr)
      : onetimePkr

  // Duplicate (method, reference) rejection — unique index guards this too.
  const dup = await prisma.payment.findFirst({ where: { method, reference } })
  if (dup) throw new PaywallAdminError('Duplicate payment reference for this method', 409)

  const result = await prisma.$transaction(async (tx) => {
    const access = await tx.userAccess.findUnique({ where: { userId: opts.userId } })
    const now = new Date()
    const currentPaidUntil = access?.paidUntil ?? null

    // Manual lock overrides paid time — refuse to mark paid while locked.
    if (access?.status === 'locked') {
      throw new PaywallAdminError('User is locked. Unlock first before marking paid.', 400)
    }

    // Early renewal extends from current paid_until if still valid; paying during the
    // grandfather window extends from the end of that free window (payment never wasted).
    const newPaidUntil = computePaidUntil(currentPaidUntil, now, periodMonths, access?.grandfatheredUntil ?? null)

    await tx.payment.create({
      data: {
        userId: opts.userId,
        amountPkr,
        plan,
        periodMonths,
        method,
        reference,
        subscriptionRequestId: opts.subscriptionRequestId ?? null,
        confirmedBy: opts.actorId,
      },
    })

    await tx.userAccess.upsert({
      where: { userId: opts.userId },
      create: {
        userId: opts.userId,
        status: 'active',
        paidUntil: newPaidUntil,
        grandfatheredUntil: null,
      },
      update: {
        status: 'active',
        paidUntil: newPaidUntil,
      },
    })

    await tx.accessAudit.create({
      data: {
        userId: opts.userId,
        action: 'mark_paid',
        actorId: opts.actorId,
        note: `plan=${plan} amount=${amountPkr} method=${method} ref=${reference} paidUntil=${newPaidUntil.toISOString()}`,
      },
    })

    return { paidUntil: newPaidUntil, status: 'active' }
  })

  return result
}

export async function lockUser(opts: { userId: string; note: string; actorId: string }) {
  const note = String(opts.note || '').trim()
  if (!note) throw new PaywallAdminError('Note is required to lock a user')

  await prisma.$transaction(async (tx) => {
    await tx.userAccess.upsert({
      where: { userId: opts.userId },
      create: { userId: opts.userId, status: 'locked', paidUntil: null, grandfatheredUntil: null },
      update: { status: 'locked' },
    })
    await tx.accessAudit.create({
      data: { userId: opts.userId, action: 'lock', actorId: opts.actorId, note },
    })
  })
}

export async function unlockUser(opts: { userId: string; note: string; actorId: string }) {
  const note = String(opts.note || '').trim()
  if (!note) throw new PaywallAdminError('Note is required to unlock a user')

  await prisma.$transaction(async (tx) => {
    const access = await tx.userAccess.findUnique({ where: { userId: opts.userId } })
    const now = new Date()
    const paidUntil = access?.paidUntil ?? null
    const newStatus = paidUntil && paidUntil.getTime() > now.getTime() ? 'active' : 'pending_payment'

    await tx.userAccess.upsert({
      where: { userId: opts.userId },
      create: { userId: opts.userId, status: newStatus, paidUntil: null, grandfatheredUntil: null },
      update: { status: newStatus },
    })
    await tx.accessAudit.create({
      data: { userId: opts.userId, action: 'unlock', actorId: opts.actorId, note },
    })
  })
}

export async function updatePrices(opts: { onetimePkr: number; actorId: string }) {
  const onetime = Number(opts.onetimePkr)
  if (!Number.isFinite(onetime) || onetime < 0) throw new PaywallAdminError('Invalid price')

  const value = String(Math.round(onetime))
  await prisma.$transaction(async (tx) => {
    const keys = [ONETIME_SETTING_KEY, 'monthly_price_pkr', 'yearly_price_pkr']
    for (const key of keys) {
      await tx.settings.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })
    }
    await tx.accessAudit.create({
      data: {
        userId: 'system',
        action: 'update_prices',
        actorId: opts.actorId,
        note: `onetime=${Math.round(onetime)}`,
      },
    })
  })

  // Drop the public pricing cache so /pricing reflects the new values immediately.
  invalidateCache('public:pricing')
}

export async function getPrices() {
  return getSettingsPrices()
}

/** List users in the access queue with an optional filter. Paginated. */
export async function listAccessQueue(opts: { filter?: string; page?: number; pageSize?: number }) {
  const filter = opts.filter || 'pending_payment'
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 20))
  const now = new Date()

  let where: any = {}
  if (filter === 'locked') {
    where.status = 'locked'
  } else if (filter === 'pending_payment') {
    where.status = 'pending_payment'
  } else if (filter === 'paid') {
    where.paidUntil = { gt: now }
  } else if (filter === 'expired_unpaid') {
    where.status = { notIn: ['locked'] }
    where.OR = [
      { paidUntil: null },
      { paidUntil: { lte: now } },
    ]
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

  return { items: rows, total, page, pageSize }
}
