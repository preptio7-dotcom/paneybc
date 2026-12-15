/** Pure date helpers for payroll/paywall date arithmetic. No DB dependency. */

/** Add calendar months to a date (handles month-end rollover like Date.setMonth). */
export function addMonths(d: Date, months: number): Date {
  const x = new Date(d.getTime())
  x.setMonth(x.getMonth() + months)
  return x
}

/**
 * Compute the new paid_until when marking a user paid.
 *
 * The paid period starts from the latest of:
 *  - now
 *  - the current paid_until, if it is still valid (early renewal never loses days)
 *  - grandfathered_until, if the user still has free grandfathered access
 *    (paying early must not be wasted by starting before the free window ends)
 */
export function computePaidUntil(
  currentPaidUntil: Date | null,
  now: Date,
  periodMonths: number,
  grandfatheredUntil?: Date | null
): Date {
  let base = now
  if (currentPaidUntil && currentPaidUntil.getTime() > base.getTime()) base = currentPaidUntil
  if (grandfatheredUntil && grandfatheredUntil.getTime() > base.getTime()) base = grandfatheredUntil
  return addMonths(base, periodMonths)
}
