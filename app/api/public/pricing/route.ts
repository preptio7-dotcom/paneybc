export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withCache } from '@/lib/cache'

const TTL = 300 // 5 min — prices rarely change
const KEY = 'public:pricing'

export async function GET() {
  try {
    const rows = await withCache(
      KEY,
      TTL,
      async () => {
        return prisma.settings.findMany({
          where: { key: { in: ['monthly_price_pkr', 'yearly_price_pkr'] } },
        })
      }
    )

    const map = new Map(rows.map((r) => [r.key, r.value]))
    return NextResponse.json({
      monthlyPkr: Number(map.get('monthly_price_pkr') || '300'),
      yearlyPkr: Number(map.get('yearly_price_pkr') || '300'),
    })
  } catch {
    // Fallback defaults if settings table not yet migrated
    return NextResponse.json({
      monthlyPkr: 300,
      yearlyPkr: 300,
    })
  }
}
