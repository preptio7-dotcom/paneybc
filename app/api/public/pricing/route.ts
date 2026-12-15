export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withCache } from '@/lib/cache'
import { isPaywallEnforced } from '@/lib/paywall-flag'

const TTL = 300 // 5 min — prices rarely change
const KEY = 'public:pricing'

export async function GET() {
  try {
    const rows = await withCache(
      KEY,
      TTL,
      async () => {
        return prisma.settings.findMany({
          where: { key: { in: ['onetime_price_pkr', 'monthly_price_pkr', 'yearly_price_pkr'] } },
        })
      }
    )

    const map = new Map(rows.map((r) => [r.key, r.value]))
    const parse = (raw?: string) => {
      const n = Number(raw)
      return raw !== undefined && Number.isFinite(n) && n >= 0 ? n : undefined
    }
    const onetimePkr =
      parse(map.get('onetime_price_pkr')) ??
      parse(map.get('yearly_price_pkr')) ??
      parse(map.get('monthly_price_pkr')) ??
      300

    return NextResponse.json({
      onetimePkr,
      // Legacy fields kept so older clients don't show stale/hard-coded values mid-deploy.
      monthlyPkr: onetimePkr,
      yearlyPkr: onetimePkr,
      // Lets public pages hide grandfather countdown banners when the beta
      // paywall is switched off.
      paywallEnabled: await isPaywallEnforced(),
    })
  } catch {
    // Fallback defaults if settings table not yet migrated
    return NextResponse.json({
      onetimePkr: 300,
      monthlyPkr: 300,
      yearlyPkr: 300,
      paywallEnabled: await isPaywallEnforced(),
    })
  }
}
