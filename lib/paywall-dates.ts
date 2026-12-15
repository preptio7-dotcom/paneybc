/** Pure date helpers for payroll/paywall date arithmetic. No DB dependency. */

/** Add calendar months to a date (handles month-end rollover like Date.setMonth). */
export function addMonths(d: Date, months: number): Date {
  const x = new Date(d.getTime())
  x.setMonth(x.getMonth() + months)
  return x
}

/**
 * Compute the new paid_until when marking a user paid.
 * Early renewal extends from current paid_until if it is still valid (in the future),
 * otherwise starts from now — so renewing early never loses days.
 */
export function computePaidUntil(currentPaidUntil: Date | null, now: Date, periodMonths: number): Date {
  const base = currentPaidUntil && currentPaidUntil.getTime() > now.getTime() ? currentPaidUntil : now
  return addMonths(base, periodMonths)
}
