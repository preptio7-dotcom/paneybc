export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { getPaywallFlag, setPaywallEnforced } from '@/lib/paywall-flag'

function requireAdmin(request: NextRequest) {
  const user = getCurrentUser(request)
  if (!user || (user.role !== 'admin' && user.role !== 'super_admin')) return null
  return user
}

export async function GET(request: NextRequest) {
  try {
    const admin = requireAdmin(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const flag = await getPaywallFlag()
    return NextResponse.json(flag)
  } catch (error: any) {
    console.error('getPaywallFlag error:', error)
    return NextResponse.json({ error: 'Failed to read paywall flag' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = requireAdmin(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json()
    if (typeof body.enabled !== 'boolean') {
      return NextResponse.json({ error: 'enabled must be a boolean' }, { status: 400 })
    }

    await setPaywallEnforced(body.enabled, admin.userId)
    return NextResponse.json({ success: true, enabled: body.enabled })
  } catch (error: any) {
    console.error('setPaywallEnforced error:', error)
    return NextResponse.json({ error: 'Failed to update paywall flag' }, { status: 500 })
  }
}
