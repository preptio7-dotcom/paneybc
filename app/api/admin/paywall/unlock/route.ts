export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { unlockUser, PaywallAdminError } from '@/lib/admin-paywall'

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
    const note = String(body.note || '').trim()
    if (!userId) return NextResponse.json({ error: 'userId required' }, { status: 400 })
    if (!note) return NextResponse.json({ error: 'note required' }, { status: 400 })
    await unlockUser({ userId, note, actorId: admin.userId })
    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error instanceof PaywallAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('unlockUser error:', error)
    return NextResponse.json({ error: 'Failed to unlock user' }, { status: 500 })
  }
}
