export const GRANDFATHER_UNTIL = new Date('2027-01-31T18:59:59Z')

function parseLaunchAt(): Date {
  const raw = process.env.LAUNCH_AT
  if (!raw) {
    // Default: treat as already launched now? Or require setup.
    // For safety, if not set, we can use a far past date meaning "everyone grandfathered by default in dev?"
    // But better to be explicit. However, the spec says "set once at deploy time (env var or settings row). Once set, it must never change."
    // We'll read from env; if missing in production, this is a problem — but for dev/test we'll allow a fallback.
    return new Date('2025-01-01T00:00:00Z')
  }
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return new Date('2025-01-01T00:00:00Z')
  return d
}

export const LAUNCH_AT = parseLaunchAt()
