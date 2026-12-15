/* eslint-disable no-console */
import { PrismaClient } from '@prisma/client'
import { PrismaNeon } from '@prisma/adapter-neon'
import { neon } from '@neondatabase/serverless'
import { config as loadEnv } from 'dotenv'
import { existsSync, appendFileSync } from 'fs'
import { resolve } from 'path'
import { LAUNCH_AT, GRANDFATHER_UNTIL } from '../lib/config'

const envLocalPath = resolve(process.cwd(), '.env.local')
if (existsSync(envLocalPath)) {
  loadEnv({ path: envLocalPath })
} else {
  loadEnv()
}

if (!process.env.DATABASE_URL && existsSync(resolve(process.cwd(), '.env'))) {
  loadEnv({ path: resolve(process.cwd(), '.env') })
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing')
}

const databaseUrl = String(process.env.DATABASE_URL || '').trim().replace(/^"|"$/g, '')
process.env.DATABASE_URL = databaseUrl

const sql = neon(databaseUrl)
const prisma = new PrismaClient({ adapter: new PrismaNeon(sql as any) })

async function main() {
  const apply = process.argv.includes('--apply')
  console.log(`LAUNCH_AT=${LAUNCH_AT.toISOString()}`)
  console.log(`GRANDFATHER_UNTIL=${GRANDFATHER_UNTIL.toISOString()}`)
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY RUN'}`)

  const users = await prisma.user.findMany({
    where: { createdAt: { lt: LAUNCH_AT } },
    select: { id: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })

  const existing = await prisma.userAccess.findMany({
    where: { userId: { in: users.map((u) => u.id) } },
    select: { userId: true },
  })
  const existingSet = new Set(existing.map((e) => e.userId))
  const toInsert = users.filter((u) => !existingSet.has(u.id))

  console.log(`Total users created before LAUNCH_AT: ${users.length}`)
  console.log(`UserAccess rows already present (for these users): ${existing.length}`)
  console.log(`Rows to insert: ${toInsert.length}`)

  if (!apply) {
    console.log('Dry run complete. Re-run with --apply to write.')
    await prisma.$disconnect()
    return
  }

  const logPath = resolve(process.cwd(), `backfill-grandfather-${Date.now()}.log`)
  for (const u of toInsert) {
    await prisma.userAccess.create({
      data: {
        userId: u.id,
        status: 'grandfathered',
        grandfatheredUntil: GRANDFATHER_UNTIL,
        paidUntil: null,
      },
    })
    appendFileSync(logPath, `${u.id}\n`, 'utf8')
  }

  console.log(`Applied. Inserted ${toInsert.length} rows. Log: ${logPath}`)
  await prisma.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
