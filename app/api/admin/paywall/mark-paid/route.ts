export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { markPaid, PaywallAdminError } from '@/lib/admin-paywall'

function requireAdmin(request: NextRequest) {
  const user = getCurrentUser(request)
  if (!user || (user.role !== 'admin' && user.role !== 'super_admin')) return null
  return user
}

export async function POST(request: NextRequest) {
  try {
    const admin = requireAdmin(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json()
    const userId = String(body.userId || '').trim()
    const plan = body.plan === 'yearly' ? 'yearly' : body.plan === 'monthly' ? 'monthly' : null
    const method = String(body.method || '').trim()
    const reference = String(body.reference || '').trim()
    const amountPkr = body.amountPkr !== undefined && body.amountPkr !== null && body.amountPkr !== '' ? Number(body.amountPkr) : undefined

    if (!userId) return NextResponse.json({ error: 'userId required' }, { status: 400 })
    if (!plan) return NextResponse.json({ error: 'plan must be monthly or yearly' }, { status: 400 })
    if (!method) return NextResponse.json({ error: 'method required' }, { status: 400 })
    if (!reference) return NextResponse.json({ error: 'reference required' }, { status: 400 })

    const result = await markPaid({
      userId,
      plan,
      method,
      reference,
      amountPkr,
      actorId: admin.userId,
      subscriptionRequestId: body.subscriptionRequestId || undefined,
    })
    return NextResponse.json({ success: true, ...result })
  } catch (error: any) {
    if (error instanceof PaywallAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('markPaid error:', error)
    return NextResponse.json({ error: 'Failed to mark paid' }, { status: 500 })
  }
}
