import { prisma } from '@/lib/prisma'
import { getCached, setCached, invalidateCache } from '@/lib/cache'

const CACHE_KEY = 'paywall:enforced'
const CACHE_TTL_SECONDS = 15
const SETTINGS_KEY = 'paywall_enforced'

function envDefault(): boolean {
  return process.env.PAYWALL_ENFORCED === 'true'
}

/**
 * Beta feature flag for the new-user paywall.
 *
 * The admin toggle writes `paywall_enforced` to the settings table; that value
 * wins over the `PAYWALL_ENFORCED` env var so the feature can be enabled or
 * disabled at runtime without a redeploy. If the settings row does not exist,
 * we fall back to the env var (current production behaviour).
 *
 * Cached in-memory for 15s to avoid a DB round-trip on every test start.
 */
export async function isPaywallEnforced(): Promise<boolean> {
  const cached = getCached<boolean>(CACHE_KEY)
  if (cached !== null) return cached

  let value = envDefault()
  try {
    const row = await prisma.settings.findUnique({ where: { key: SETTINGS_KEY } })
    if (row) value = row.value === 'true'
  } catch (error) {
    console.error('[paywall] failed to read enforcement flag, using env default:', error)
  }

  setCached(CACHE_KEY, value, CACHE_TTL_SECONDS)
  return value
}

/** Uncached read for the admin UI (shows the real current state). */
export async function getPaywallFlag(): Promise<{ enabled: boolean; source: 'settings' | 'env' }> {
  try {
    const row = await prisma.settings.findUnique({ where: { key: SETTINGS_KEY } })
    if (row) return { enabled: row.value === 'true', source: 'settings' }
  } catch (error) {
    console.error('[paywall] failed to read enforcement flag:', error)
  }
  return { enabled: envDefault(), source: 'env' }
}

/** Persist the beta flag and audit the toggle. */
export async function setPaywallEnforced(enabled: boolean, actorId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.settings.upsert({
      where: { key: SETTINGS_KEY },
      create: { key: SETTINGS_KEY, value: enabled ? 'true' : 'false' },
      update: { value: enabled ? 'true' : 'false' },
    })
    await tx.accessAudit.create({
      data: {
        userId: 'system',
        action: 'toggle_paywall',
        actorId,
        note: `enabled=${enabled}`,
      },
    })
  })
  invalidateCache(CACHE_KEY)
}
