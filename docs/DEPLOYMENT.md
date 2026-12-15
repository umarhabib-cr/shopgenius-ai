# Production deployment checklist

## Before deployment

- Use a dedicated PostgreSQL instance and persistent storage for the API `/app/uploads` volume.
- Set `APP_ENV=production`, a unique random `JWT_SECRET_KEY` (32+ characters), `REQUIRE_EMAIL_VERIFICATION=true`, exact `CORS_ORIGINS`, public HTTPS `APP_URL`, correct `FRONTEND_URL` and `FRONTEND_PUBLIC_URL`.
- Configure SMTP host, credentials, sender and TLS. Production startup refuses to enforce email verification without SMTP host/from.
- Configure Shopify app OAuth callback and webhook URLs, then supply `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET` and approved scopes including `write_inventory` if stock write-back is needed. Reauthorize the app after adding scopes.
- Configure Stripe secret/webhook keys, currency and success/cancel URLs. Subscribe to `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_failed` and `refund.updated`.
- Configure `SHIPPO_API_TOKEN` if you want automated carrier tracking refresh; shipment records can also be maintained manually.\n- Keep all credentials in the deployment secret manager. Never commit them or paste them into chat.

## Start and verify

1. Build and start with `docker compose up -d --build`.
2. Confirm `/health` and `/health/ready` return healthy responses.
3. Confirm the API migration completed in container logs.
4. Register an account, verify email and sign in. Confirm refresh rotation and logout.
5. Connect a Shopify development store, sync catalogue/orders, then test product and inventory webhooks.
6. Use Stripe test mode and verify checkout, signed webhook payment state and failed/expired sessions.
7. Confirm workspace isolation, invitations, CSV import/export, product images, reviews, AI provider fallbacks and order lifecycle.

## Backups and recovery

- Docker Compose runs a scheduled backup sidecar that writes PostgreSQL dumps and product-upload archives to `./backups`. Configure `BACKUP_INTERVAL_HOURS` and `BACKUP_RETENTION_DAYS`.\n- Run `bash scripts/backup.sh` for an additional on-demand backup.
- Copy backups to encrypted off-host storage with restricted access and a retention policy.
- Test restores regularly in an isolated environment with `bash scripts/restore.sh <backup-directory>`.
- Do not assume a successful backup command proves recoverability. Verify row counts, uploaded files and application behavior after restore.

## Operational controls still needed for a public SaaS

- Put the services behind a TLS reverse proxy and firewall; do not expose PostgreSQL publicly.
- Configure centralized logs, alerting, uptime monitoring and resource limits.
- Redis-backed distributed rate limiting is enabled for login, registration, password-reset and public storefront routes. Keep Redis private, persistent, and monitored; configure `REDIS_URL` for the API. Add edge-level limits for invitation and webhook routes as defense in depth.
- Define a privacy/data-retention policy and complete Shopify protected-customer-data review where required.
- Complete shipping-label purchase, tax calculation, Shopify-originated refund synchronization and multi-location inventory reconciliation before treating this as a full commerce operations suite.
- Run staging acceptance tests with real provider test credentials before production traffic.

## Added application operations

- Configure the public store at `/store-settings`; the shopper page is `/store/{slug}`. Only published storefronts are publicly visible.
- Use `/operations` to attach tracking and issue Stripe refunds for confirmed paid orders.
- Shopify inventory write-back uses the first active Shopify location and the `write_inventory` scope. Review location and inventory policy before enabling it.
- Shippo tracking refresh updates status and latest event; it does not buy labels or create carrier shipments.
- `/api/v1/operations/metrics` exposes process-local counters to authenticated workspace managers. Request IDs and processing-time headers are added to API responses.
- Sensitive login, registration, password-reset and public storefront routes use Redis-backed shared fixed-window limits in production. If Redis is unavailable or unconfigured, these protected requests fail closed with HTTP 503. Add edge-level limits for invitation and webhook routes as defense in depth.
- Backups are local and unencrypted by default. Copy them to encrypted off-host storage and verify restore procedures before relying on them.
