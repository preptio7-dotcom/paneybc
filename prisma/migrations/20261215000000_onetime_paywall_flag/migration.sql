-- One-time pricing model + runtime paywall beta flag.

-- Seed the single one-time price from the previous yearly price (fallback 300).
INSERT INTO "settings" ("key", "value")
SELECT 'onetime_price_pkr', COALESCE((SELECT "value" FROM "settings" WHERE "key" = 'yearly_price_pkr'), '300')
WHERE NOT EXISTS (SELECT 1 FROM "settings" WHERE "key" = 'onetime_price_pkr');

-- Runtime beta flag. Falls back to PAYWALL_ENFORCED when this row is missing.
INSERT INTO "settings" ("key", "value") VALUES ('paywall_enforced', 'true')
ON CONFLICT ("key") DO NOTHING;
