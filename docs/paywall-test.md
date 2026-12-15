# Paywall manual test checklist

## Integration with existing payment system

The codebase already has a payment system:
1. **Payment Methods** (`/admin/payment-methods`): Admin configures Nayapay/Easypaisa/Bank accounts shown to users
2. **Subscription Requests** (`/admin/subscriptions`): Users pay, send screenshots via email/WhatsApp, submit `paymentProofUrl`; admin approves/rejects

**Integration:** When an admin approves a subscription request via `/api/admin/subscriptions/requests` (POST, action=`approve`), the system now automatically:
- Creates a `Payment` record linked to the `SubscriptionRequest`
- Creates/updates `UserAccess` with `status='active'` and `paid_until` (1 month for one_month, far future for lifetime)
- Writes an `AccessAudit` row
- Sets `adsFreeUntil` on the user (existing behavior, unchanged)

When a subscription is cancelled, `UserAccess` is set to `pending_payment` and an audit row is written.

## Seed data (suggested)
Create (or ensure) three test users:
1. **Grandfathered, expired**: `user_access.status='grandfathered'`, `grandfathered_until` in the past. User should be **readonly** on test start; past results visible.
2. **Pending payment**: `user_access.status='pending_payment'` (or no row and created after LAUNCH_AT). Should be **blocked** from starting/submitting tests; UI should show payment instructions.
3. **Active, expiring soon**: `user_access.status='active'`, `paid_until` set to ~2 minutes from now. Should have **full** access; after expiry, access becomes **readonly/blocked** per rules on next request.

> Note: With `PAYWALL_ENFORCED` unset/false, all users get full access (shadow mode). Set `PAYWALL_ENFORCED=true` to enforce.

## Checklist
- [ ] Admin approves a subscription request (existing `/admin/subscriptions` flow) → user's `UserAccess` becomes active with correct `paid_until`; user can start tests on next request.
- [ ] Admin **markPaid** (monthly and yearly) via `/api/admin/paywall/mark-paid` flips a blocked/pending user to full on the next request.
- [ ] Early renewal extends from existing `paid_until` (not from now) when renewing before expiry.
- [ ] **Lock** overrides paid time immediately (user becomes readonly per `effectiveAccess`).
- [ ] **Unlock** returns to correct state based on `paid_until` (active if still valid, else pending_payment).
- [ ] Duplicate `(method, reference)` is rejected (unique index + app-level check).
- [ ] Subscription cancellation sets `UserAccess` to `pending_payment`.
- [ ] Every admin action creates an `access_audit` row (mark_paid, lock, unlock, update_prices, subscription_approved, subscription_cancelled).
- [ ] With `PAYWALL_ENFORCED` unset, all three seed users can take/start tests (shadow mode).
- [ ] With `PAYWALL_ENFORCED=true`:
  - grandfathered-expired user: cannot start new tests (readonly), can still view past results.
  - pending_payment user: blocked with `ACCESS_REQUIRED` response.
  - active user with future `paid_until`: can start/submit tests.

## API error codes (from test access enforcement)
- `403` JSON `{ "code": "READONLY", "message": "...", "title": "..." }` for readonly users.
- `403` JSON `{ "code": "ACCESS_REQUIRED", "message": "...", "title": "..." }` for blocked users.

## Routes gated by `requireTestAccess` (only when `PAYWALL_ENFORCED=true`)
- `POST /api/mock-tests/[mockKey]/start`
- `POST /api/mock-tests/session/[id]/submit`
- `POST /api/bae-mock/start`
- `POST /api/financial-statements/start`
- `POST /api/financial-statements/submit`

Read routes (e.g. `GET /api/demo/questions`, `GET /api/results/[id]`) are NOT gated — readonly users can view past results.
