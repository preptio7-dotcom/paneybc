-- Paid-access system with admin-controlled reactivation.

-- Access status enum: grandfathered | active | locked | pending_payment.
CREATE TYPE "AccessStatus" AS ENUM ('grandfathered', 'active', 'locked', 'pending_payment');

-- One row per user's access state. Access is computed from status + dates (no "disabled" boolean).
CREATE TABLE "user_access" (
    "user_id" TEXT NOT NULL,
    "status" "AccessStatus" NOT NULL DEFAULT 'pending_payment',
    "grandfathered_until" TIMESTAMPTZ(6),
    "paid_until" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_access_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "user_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE
);
CREATE INDEX "user_access_status_idx" ON "user_access"("status");

-- Payments recorded when an admin marks a user paid after verifying a transaction screenshot.
-- Links to the existing SubscriptionRequest when created via the subscription approval flow.
CREATE TABLE "payments" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "amount_pkr" INTEGER NOT NULL,
    "plan" TEXT NOT NULL,
    "period_months" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "subscription_request_id" TEXT UNIQUE,
    "confirmed_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE,
    CONSTRAINT "payments_subscription_request_id_fkey" FOREIGN KEY ("subscription_request_id") REFERENCES "subscription_requests"("id") ON DELETE SET NULL
);
CREATE INDEX "payments_user_id_idx" ON "payments"("user_id");
-- Unique (method, reference) for non-null references; multiple NULL references allowed.
CREATE UNIQUE INDEX "payments_method_reference_unique" ON "payments"("method", "reference") WHERE "reference" IS NOT NULL;

-- Audit trail for every admin access action.
CREATE TABLE "access_audit" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "access_audit_pkey" PRIMARY KEY ("id")
);

-- Key/value settings (default payment prices, editable by admin without a deploy).
CREATE TABLE "settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- Seed default prices.
INSERT INTO "settings" ("key", "value") VALUES ('monthly_price_pkr', '300'), ('yearly_price_pkr', '300');
