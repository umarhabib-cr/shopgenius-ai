# Production deployment checklist

## Required production configuration

- Set `APP_ENV=production`, a unique random `JWT_SECRET_KEY` (32+ characters), `REQUIRE_EMAIL_VERIFICATION=true`, exact `CORS_ORIGINS`, public HTTPS `APP_URL`, and correct `FRONTEND_URL` / `FRONTEND_PUBLIC_URL`.
- Use managed PostgreSQL or a persistent private database volume. Never expose PostgreSQL publicly.
- Keep Redis private and persistent. The API uses Redis-backed shared fixed-window limits for login, registration, password reset, and public storefront routes. In production, protected requests fail closed with HTTP 503 if Redis is unavailable or `REDIS_URL` is missing.
- Configure SMTP host, credentials, sender and TLS. Production startup refuses to enforce email verification without SMTP host/from.
- Configure Shopify app OAuth callback and webhook URLs, then supply `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET` and approved scopes including `write_inventory` if stock write-back is needed. Reauthorize the app after adding scopes.
- Configure Stripe secret/webhook keys, currency and success/cancel URLs. Subscribe to `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_failed` and `refund.updated`.
- Configure `SHIPPO_API_TOKEN` if you want automated carrier tracking refresh; shipment records can also be maintained manually.
- Configure `SENTRY_DSN` to enable optional Sentry error/performance monitoring. Set `SENTRY_TRACES_SAMPLE_RATE` conservatively (default 0.05). Sentry sends no default PII.
- Keep all credentials in the deployment secret manager. Never commit credentials or paste them into chat.

## Start and verify

1. Build and start with `docker compose up -d --build`.
2. Confirm `/health` and `/health/ready` return healthy responses.
3. Confirm PostgreSQL, Redis, API, web and backup containers are healthy/running.
4. Confirm the API migration completed in container logs.
5. Register an account, verify email and sign in. Confirm refresh rotation and logout.
6. Connect a Shopify development store, sync catalogue/orders, then test product and inventory webhooks.
7. Use Stripe test mode and verify checkout, signed webhook payment state and failed/expired sessions.
8. Confirm workspace isolation, invitations, CSV import/export, product images, reviews, AI provider fallbacks and order lifecycle.

## Backups and disaster recovery

- The Docker Compose backup sidecar writes PostgreSQL dumps and product-upload archives to `./backups`. Configure `BACKUP_INTERVAL_HOURS` and `BACKUP_RETENTION_DAYS`. These local sidecar backups are not encrypted or off-site.
- Run `bash scripts/backup.sh` for an additional on-demand local backup.
- For encrypted off-site copies, install Docker Compose, `age` and `rclone` on a trusted backup runner. Configure an age public recipient as `AGE_RECIPIENT` and an rclone destination as `BACKUP_REMOTE` (for example `s3:bucket-name/shopgenius`), then run `bash scripts/backup-offsite.sh`. Configure the matching age identity and rclone credentials securely on the restore operator's machine.
- Store age private identities and cloud credentials in a secret manager; never commit them. Restrict remote bucket access and enable provider-side retention/versioning where available.
- Verify remote object presence and checksums. Periodically download, decrypt and restore a copy in an isolated environment. A successful upload is not proof of recoverability.
- Run `bash scripts/restore.sh <backup-directory>` only against a deliberately selected local backup; it overwrites the current database and uploads.

## Operational controls and known product scope

- Put services behind a TLS reverse proxy and firewall; do not expose PostgreSQL or Redis publicly.
- Configure external uptime checks for both `/health` and `/health/ready`, centralized log aggregation, Sentry alerts, and resource/disk monitoring. Sentry is optional and requires a project DSN.
- Rate limiting currently protects login, registration, password-reset and public storefront routes. Add edge-level limits for invitation, webhook, checkout and other expensive endpoints as defense in depth.
- Define privacy/data-retention policies and complete Shopify protected-customer-data review where required.
- Shipping-label purchase, tax calculation, Shopify-originated refund synchronization and multi-location inventory reconciliation are not implemented. Do not market these as supported features.
- Run staging acceptance tests with real provider test credentials before production traffic.

## Application operations

- Configure the public store at `/store-settings`; the shopper page is `/store/{slug}`. Only published storefronts are publicly visible.
- Use `/operations` to attach tracking and issue Stripe refunds for confirmed paid orders.
- Shopify inventory write-back uses the first active Shopify location and the `write_inventory` scope. Review location and inventory policy before enabling it.
- Shippo tracking refresh updates status and latest event; it does not buy labels or create carrier shipments.
- `/api/v1/operations/metrics` exposes process-local request counters to authenticated workspace managers. Request IDs and processing-time headers are added to API responses.
