# ShopGenius AI

An AI-powered e-commerce intelligence platform for store owners and shoppers.

## What's working in the current build

- User registration and login with Argon2 password hashing, short-lived JWT access tokens, HttpOnly refresh cookies and single-use refresh-token rotation.
- Account recovery: generic password-reset requests, one-time expiring reset tokens, email verification tokens and session revocation after password changes. SMTP delivery is enabled by environment configuration.
- Automatic owner workspace creation and membership records.
- Tenant-scoped product catalogue and inventory summaries; users cannot read or modify another workspace's products.
- Protected API endpoints with owner/admin write authorization.
- Product catalogue API: create, list, search, retrieve, update and delete products, including workspace-scoped product variants.
- Inventory and sales summary: product count, total units, stock value, low-stock count, order counts and confirmed paid revenue.
- Order management: workspace-scoped manual orders, immutable item/price snapshots, stock reservation, fulfilment and cancellation with stock restoration.
- Stripe Checkout integration: hosted payment-session creation, signed webhook verification, amount/currency validation and payment-state tracking. Live checkout requires merchant credentials.
- Shopify integration: signed OAuth state/HMAC validation, encrypted offline access tokens, catalogue/order sync and signed product, order and inventory-level webhooks.
- Review intelligence: manual and CSV ingestion, duplicate detection, workspace-safe reporting, rating/sentiment summaries, and provider-backed AI review summaries with evidence-grounded fallback.
- Shopping assistant: workspace-scoped product recommendations and comparisons, catalogue-grounded support, published policy retrieval, and persistent public shopper conversations.
- AI Content Studio: configurable OpenAI/Gemini copy generation plus saved content drafts, approval/publishing status and workspace-scoped content history.
- Alembic migration infrastructure, run before API startup in Docker.
- Connected dashboard: live API-backed catalogue, product creation, editing, search, category filters, pagination, image uploads and CSV import/export.
- PostgreSQL persistence through SQLAlchemy.
- Public shopper storefront with product catalogue, persistent cart, stock-aware checkout and optional Stripe Checkout.
- Store policy knowledge base used by the shopper support assistant.
- Shipment tracking records, optional Shippo tracking refresh, Stripe partial/full refunds, and Shopify inventory write-back.
- Advanced order analytics, request IDs, response timing, basic sensitive-route rate limiting and operational counters.
- Docker Compose for web, API, PostgreSQL and scheduled database/upload backups with retention.
- FastAPI interactive API documentation.
- GitHub Actions workflow for backend tests and frontend type/build checks.

## Public storefront

Configure a published storefront from `/store-settings` after signing in. The public URL is `/store/{slug}`. Shoppers can browse available products, create a persistent cart, update quantities and submit checkout. When Stripe is configured, checkout redirects to Stripe; otherwise the order is created for the store team to follow up on. Cart tokens are random, stored hashed server-side, and must be kept private by the shopper browser.

## Product API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/products` | List products; optional `?search=` |
| POST | `/api/v1/products` | Create a product |
| GET | `/api/v1/products/{id}` | Retrieve one product |
| PATCH | `/api/v1/products/{id}` | Update product fields |
| DELETE | `/api/v1/products/{id}` | Delete a product |
| GET | `/api/v1/dashboard/summary` | Inventory metrics |

The API validates input, enforces unique SKUs, returns useful 404/409 errors, and calculates inventory totals from stored product records.

## Architecture

| Layer | Technology |
|---|---|
| Web application | Next.js App Router, React, TypeScript |
| Styling | Tailwind CSS |
| API | Python, FastAPI, Pydantic |
| ORM / database | SQLAlchemy, PostgreSQL |
| Local development | Docker Compose |

## Run locally with Docker

1. Copy `.env.example` to `.env`.
2. Change the local database password in `.env`. The sample enables email verification; without SMTP in development, the dashboard shows a one-time development token so you can complete verification.
3. Start the services:

```bash
docker compose up --build
```

- Web dashboard: http://localhost:3000
- API docs: http://localhost:8000/docs
- Health endpoint: http://localhost:8000/health
- Database readiness: http://localhost:8000/health/ready

Stop services with `docker compose down`. Add `-v` only when you intentionally want to delete the local database volume.

## Run backend tests locally

From `apps/api`:

```bash
pip install -r requirements.txt
pytest -q
```

## Repository layout

- `apps/web` — Next.js dashboard
- `apps/api` — FastAPI service and product domain
- `apps/api/tests` — API tests
- `docs` — architecture and development notes

## Remaining work before production

- Configure real SMTP, Shopify, Stripe and optional Shippo credentials in the deployment secret manager. Shopify inventory write-back requires the `write_inventory` scope and a fresh OAuth approval after adding it.
- Configure public HTTPS URLs, webhook subscriptions, matching payment currencies and email delivery.
- Public storefront/cart, persistent shopper conversations, policy knowledge, saved AI content drafts, AI review summaries, shipment tracking, Shippo tracking refresh, Stripe refunds, Shopify inventory write-back, advanced order metrics and basic operational middleware are implemented.
- Shopify-originated refund sync, shipping-label purchase, tax calculation and carrier fulfilment automation are not implemented.
- The built-in rate limiter is process-local. Configure distributed API-gateway rate limiting, centralized logs, alerting, external uptime monitoring and encrypted off-host backups.
- Complete manual end-to-end staging acceptance with real provider sandbox credentials before production traffic. Automated CI is not a substitute for staging acceptance.


## Catalogue tools

The authenticated product catalogue now supports:
- Server-side pagination (`page`, `page_size`) with total count in the `X-Total-Count` response header.
- Category filtering and workspace-specific category discovery.
- CSV import via `POST /api/v1/products/import.csv` (UTF-8, up to 2 MB). Required columns: `name,sku,price,stock`; optional columns: `description,category,image_url`. Existing SKUs are skipped and row errors are returned.
- CSV export via `GET /api/v1/catalogue/export.csv`.
- Product image upload via `POST /api/v1/products/{id}/image`. JPEG, PNG and WebP are accepted up to 5 MB. Images are stored in the API uploads directory and served under `/uploads`.
- Product variants with their own SKU, price, stock and option attributes. Variant create, list, update and delete endpoints are nested under `/api/v1/products/{id}/variants` and enforce workspace isolation.

Docker Compose persists uploaded product images in the `product_uploads` volume. Back up this volume along with PostgreSQL data.

## Authentication and workspace isolation

The API requires a bearer access token for workspace data:

- `POST /api/v1/auth/register` — create an account and its first workspace.
- `POST /api/v1/auth/login` — authenticate and receive a JWT.
- `GET /api/v1/auth/me` — retrieve the authenticated user and current workspace.
- `GET /api/v1/workspaces` — list workspaces the user belongs to.

To switch the active workspace, send its ID in the `X-Workspace-ID` header on workspace-scoped API requests. The API verifies membership on every request and returns `403` for workspaces the authenticated user does not belong to. The dashboard remembers the selected workspace locally and applies this header to catalogue, review, AI and inventory requests.

Send the token as `Authorization: Bearer <access_token>` for product and dashboard requests. Passwords are hashed with Argon2. New users receive the `owner` role in their newly created workspace. Product records and summary queries are scoped to that workspace.

Before deployment, set `APP_ENV=production`, a long random `JWT_SECRET_KEY` (at least 32 characters), configure `CORS_ORIGINS` to exact trusted frontend origin(s), and serve the app over HTTPS. The API refuses to start in production mode with the development secret or localhost/wildcard CORS configuration. Use `/health/ready` for database-aware readiness checks. Access tokens default to 15 minutes; refresh tokens rotate through Secure HttpOnly cookies. Production email verification is enforced by default and requires working SMTP configuration. Team invitations are implemented with single-use tokens and dashboard controls; SMTP-based invitation delivery is not yet implemented.

**Database upgrade warning:** the initial Alembic baseline creates missing tables from the current ORM metadata but does not transform arbitrary legacy columns or recover incompatible historical data. Back up any existing database before upgrading and review its schema first; a tailored data-preserving migration may be required for older installations.

## Security notes

Never commit real API keys, passwords, tokens, customer data or production exports. Use strong secrets, HTTPS, least-privilege credentials and tenant-scoped authorization before exposing this service publicly. The current build is a development foundation, not a production-hardened multi-tenant SaaS.


## Review intelligence API

- `POST /api/v1/reviews` — add a review, optionally linked to a product in the current workspace.
- `POST /api/v1/reviews/import.csv` — import UTF-8 CSV (up to 2 MB). Required columns: `rating,body`; optional columns: `external_id,reviewer_name,title,source,product_sku`.
- `GET /api/v1/reviews` — list reviews with optional `sentiment`, `rating`, `product_id`, `page` and `page_size` filters. Total results are returned in `X-Total-Count`.
- `GET /api/v1/reviews/insights` — workspace-level review count, average rating, sentiment distribution and frequently mentioned positive/negative terms. Pass `product_id` for a product-specific report.

Sentiment currently uses a transparent, deterministic keyword-and-rating baseline; it is not an LLM classification model. The theme list counts individual terms, not semantic topics. AI-assisted review summaries are available at `POST /api/v1/reviews/ai-summary` when an AI provider is configured. Multilingual semantic sentiment classification remains a future enhancement.


## Shopping assistant (catalogue retrieval baseline)

- `POST /api/v1/assistant/recommendations` — deterministic authenticated, tenant-scoped recommendations.
- `POST /api/v1/assistant/ai-recommendations` — optional provider-backed reranking restricted to the current workspace's matching catalogue candidates, with deterministic fallback.
- `POST /api/v1/assistant/compare` — compare two to four products from the active workspace; duplicate IDs and cross-workspace IDs are rejected.
- Request fields: `query` (required), optional `category`, optional `max_price`, and `limit` (1–20).
- Results include the matching product, a transparent keyword relevance score, and reasons such as search-term matches, budget fit and stock status.

Product discovery first retrieves matching products inside the active workspace, then optionally uses the configured AI provider to rerank only those candidates. Without an AI provider, it uses deterministic keyword ranking. The public storefront support assistant stores conversation messages in PostgreSQL and can use published store policies and catalogue facts as grounding. LLM ranking remains a future enhancement.


## AI provider configuration

AI features are optional. The catalogue, reviews and deterministic product recommendations work with `AI_PROVIDER=none`. To enable generation and LLM-backed support, set one provider in `.env`:

```dotenv
AI_PROVIDER=openai
OPENAI_API_KEY=your-key
OPENAI_MODEL=gpt-4o-mini
```

Or use Gemini:

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-2.0-flash
```

Never commit real keys. The content generator only uses stored catalogue facts and explicitly avoids inventing missing specifications. Review generated text before publishing. The support assistant is grounded in catalogue facts and can look up an order after matching its order number and customer email in the active workspace. Public shopper support can retrieve published store policies and persists its conversations. Shipment tracking and Stripe refund operations are available through the operations module.

## Database migrations

The API container runs `alembic upgrade head` before starting FastAPI. For local manual runs from `apps/api`:

```bash
alembic upgrade head
```

The initial baseline creates missing tables from the current ORM metadata. It does not transform arbitrary legacy columns or repair data from incompatible historical schemas. Back up an existing database before upgrading; older installations with schema drift need a reviewed, data-preserving migration before production use.

## Current scope and production readiness

The core self-hostable application now includes a public storefront and cart, persistent shopper support conversations, a store-policy knowledge base, saved AI content drafts, provider-backed review summaries, shipment records and tracking refresh, Stripe partial/full refunds, Shopify inventory write-back, advanced order metrics, scheduled local backups and basic request instrumentation. Real provider functionality remains inactive until credentials and public webhook URLs are configured. The in-process rate limiter is not distributed, backups are local and unencrypted by default, and carrier label purchasing, tax calculation, Shopify refund sync, LLM-ranked recommendations, centralized monitoring and staging acceptance remain outstanding. This is not yet a fully production-hardened SaaS.


## Workspace team invitations

Workspace owners and admins can manage invitations:
- `POST /api/v1/workspaces/invitations` with `email` and `role` (`member` or `admin`) creates a seven-day, single-use invitation.
- `GET /api/v1/workspaces/invitations` lists pending invitations for the selected workspace.
- `POST /api/v1/workspaces/invitations/accept` accepts a token for the authenticated account only when its email matches the invitation.
- `DELETE /api/v1/workspaces/invitations/{id}` revokes an invitation.

The create endpoint returns the raw invitation token once for secure manual sharing. Tokens are stored as SHA-256 hashes. The dashboard includes create, copy, list, accept and revoke controls. SMTP invitation delivery is not configured; do not send invitation tokens through public channels.


## Manual order management

- `POST /api/v1/orders` creates a workspace-scoped order from product IDs and quantities. Owners/admins only.
- `GET /api/v1/orders` lists orders, with optional `status=pending|fulfilled|cancelled`, pagination and `X-Total-Count`.
- `PATCH /api/v1/orders/{id}/status` moves a pending order to `fulfilled` or `cancelled`.
- Creating an order validates available stock and reserves it in the same database transaction. Cancelling a pending order restores stock once. Fulfilled orders cannot be cancelled through this endpoint.
- Order items preserve product name, SKU and unit-price snapshots if the catalogue changes later.
- Dashboard summary includes total, pending and cancelled orders plus confirmed paid revenue and fulfilled paid revenue.

Orders can be entered manually or imported from Shopify. Shopify imports do not double-reserve inventory. Manual orders can use the Stripe Checkout session flow when configured. The system supports manual shipment records, optional Shippo tracking refresh and Stripe refunds. It does not purchase shipping labels or calculate tax/shipping.


## Order-aware support lookup

The authenticated workspace support endpoint `POST /api/v1/support/ask` can answer catalogue questions and retrieve an order only when both the order number and the customer's email match a record in the selected workspace. The response is limited to the order status, saved line items and recorded subtotal. It does not reveal orders across workspaces and does not claim payment, fulfilment-carrier or shipping events that are not integrated. This endpoint is intended for an authenticated store dashboard/support operator, not as a public unauthenticated customer API.


## Account security and email delivery

- Access tokens default to 15 minutes. Refresh sessions are random, SHA-256 hashed, stored server-side, rotated on refresh and revoked on logout or password reset. The refresh token is issued only as an HttpOnly cookie (`shopgenius_refresh`) scoped to `/api/v1/auth`; JavaScript cannot read it.
- `POST /api/v1/auth/refresh` rotates the refresh cookie and returns a new access token. Replaying a rotated token is rejected.
- `POST /api/v1/auth/logout` revokes the current refresh session and clears the cookie.
- `POST /api/v1/auth/password-reset/request` always returns a generic response to avoid account enumeration. Reset links expire after 45 minutes and are single-use. Password reset revokes all active refresh sessions.
- `POST /api/v1/auth/email-verification/request` and `POST /api/v1/auth/email-verification/confirm` issue and consume 24-hour single-use verification tokens. Set `REQUIRE_EMAIL_VERIFICATION=true` to require verified email addresses at login. Production defaults this to true and startup refuses to run without SMTP host/from configuration when enforcement is enabled.
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_TLS` and `FRONTEND_URL` to send real email. Without SMTP, development mode exposes one-time tokens for local integration testing; production never returns raw tokens in API responses.
- Production cookies are Secure. Keep frontend and API on the same site (for example, app.example.com and api.example.com) when using the default SameSite=Lax policy. CORS must list the exact frontend origin.


## Stripe payments

- `POST /api/v1/orders/{order_id}/checkout` creates a hosted Stripe Checkout session for an existing pending order. The order is workspace-scoped and owner/admin protected.
- `POST /api/v1/payments/stripe/webhook` verifies Stripe's timestamped HMAC signature, matches the checkout session and workspace metadata, checks amount and currency, and records paid/expired states. A paid order cannot be cancelled without a verified refund flow.
- Configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STORE_CURRENCY`, `NEXT_PUBLIC_STORE_CURRENCY`, `PAYMENT_SUCCESS_URL` and `PAYMENT_CANCEL_URL`. Keep the backend and frontend currency values identical. Zero- and two-decimal currencies are supported; three-decimal currencies are rejected until the product/order price schema supports three decimal places. Configure the Stripe webhook endpoint to the API URL above and subscribe to `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_failed` and `refund.updated`.
- Stripe keys are never returned to the browser. The frontend redirects to Stripe-hosted checkout. No live transaction can be exercised until valid merchant credentials and webhook configuration are supplied.


## Shopify integration

- `GET /api/v1/integrations/shopify/connect?shop=your-store.myshopify.com` starts the protected OAuth flow for the selected workspace. The callback validates Shopify's HMAC and the one-time 10-minute state before exchanging the authorization code.
- Offline access tokens are encrypted at rest using a Fernet key derived from `JWT_SECRET_KEY`. Changing that secret requires reconnecting the Shopify store.
- `POST /api/v1/integrations/shopify/sync` imports product variants into the workspace catalogue. `POST /api/v1/integrations/shopify/sync-orders` imports existing Shopify orders. `POST /api/v1/integrations/shopify/webhook` verifies Shopify's webhook HMAC and applies product and order lifecycle events plus aggregated available-inventory updates across Shopify locations.
- Configure `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_SCOPES` and a public HTTPS `APP_URL`. In the Shopify app configuration, set the OAuth redirect URL to `{APP_URL}/api/v1/integrations/shopify/callback` and webhook delivery URL to `{APP_URL}/api/v1/integrations/shopify/webhook`. The app needs `read_products`, `read_inventory`, `read_orders`, `write_inventory` and `write_webhooks` scopes. Install/reinstall after changing scopes.
- Product sync maps each Shopify variant to a local catalogue product. Shopify orders are imported with their external IDs, customer/order snapshots, payment state and fulfilment/cancellation state. Shopify order imports do not reserve stock a second time because Shopify owns inventory for those records. Shopify customer accounts and Shopify-originated refunds are not synchronized. Shopify inventory is synchronized inbound from inventory-level webhooks; workspace managers can also push local stock to the first active Shopify location with `POST /api/v1/integrations/shopify/push-inventory`.


## Backups and production operations

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the provider setup and staging checklist. Run `bash scripts/backup.sh` to create a PostgreSQL plus product-upload backup, and `bash scripts/restore.sh <backup-directory>` to restore after checksum verification and explicit confirmation. Store backups encrypted off-host and regularly test restoration in an isolated environment.
