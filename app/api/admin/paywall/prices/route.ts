export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { getPrices, updatePrices, PaywallAdminError } from '@/lib/admin-paywall'

function requireAdmin(request: NextRequest) {
  const user = getCurrentUser(request)
  if (!user || (user.role !== 'admin' && user.role !== 'super_admin')) return null
  return user
}

export async function GET(request: NextRequest) {
  try {
    const admin = requireAdmin(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const prices = await getPrices()
    return NextResponse.json(prices)
  } catch (error: any) {
    console.error('getPrices error:', error)
    return NextResponse.json({ error: 'Failed to get prices' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = requireAdmin(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await request.json()
    await updatePrices({
      // Accept onetimePkr; fall back to the old yearlyPkr field for older clients.
      onetimePkr: Number(body.onetimePkr ?? body.yearlyPkr),
      actorId: admin.userId,
    })
    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error instanceof PaywallAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('updatePrices error:', error)
    return NextResponse.json({ error: 'Failed to update prices' }, { status: 500 })
  }
}
