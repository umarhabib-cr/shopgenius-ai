# ShopGenius AI

An AI-powered e-commerce intelligence platform for store owners and shoppers.

## What's working in the current build

- User registration and login with Argon2 password hashing and signed JWT access tokens.
- Automatic owner workspace creation and membership records.
- Tenant-scoped product catalogue and inventory summaries; users cannot read or modify another workspace's products.
- Protected API endpoints with owner/admin write authorization.
- Product catalogue API: create, list, search, retrieve, update and delete products, including workspace-scoped product variants.
- Inventory summary: product count, total units, stock value and low-stock count.
- Review intelligence API: manual review ingestion, CSV import with row validation and duplicate detection, workspace-safe review filtering, rating and sentiment summaries, and recurring positive/negative terms.
- Shopping assistant recommendation endpoint: workspace-scoped product discovery ranked by query relevance, optional category and budget constraints, stock-aware explanations, and bounded result counts.
- Connected dashboard: live API-backed catalogue, product creation, editing, search, category filters, pagination, image uploads and CSV import/export.
- PostgreSQL persistence through SQLAlchemy.
- Docker Compose foundation for the web app, API and database.
- FastAPI interactive API documentation.
- GitHub Actions workflow for backend tests and frontend type/build checks.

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
2. Change the local database password in `.env`.
3. Start the services:

```bash
docker compose up --build
```

- Web dashboard: http://localhost:3000
- API docs: http://localhost:8000/docs
- Health endpoint: http://localhost:8000/health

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

## Roadmap

1. Database migrations, refresh-token rotation, password recovery and email verification.
2. Review ingestion, sentiment analysis and summaries.
3. AI product content generation.
4. Conversational product discovery and comparison.
5. Store support assistant and Shopify integration.
6. Team invitations and workspace switching.
7. Analytics, integration hardening and production deployment.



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

Send the token as `Authorization: Bearer <access_token>` for product and dashboard requests. Passwords are hashed with Argon2. New users receive the `owner` role in their newly created workspace. Product records and summary queries are scoped to that workspace.

Before deployment, set a long, random `JWT_SECRET_KEY`, configure `CORS_ORIGINS` to your actual frontend origin(s), and serve the app over HTTPS. Access tokens currently expire after the configured `ACCESS_TOKEN_MINUTES`; refresh-token rotation, password reset, email verification, team invitations and workspace switching are not implemented yet.

**Database upgrade warning:** this release changes the product schema to require `workspace_id`. The current startup table creation is intended for a fresh development database and is not a schema migration system. Do not point this version at an existing database containing earlier product rows without first backing it up and preparing a migration. Alembic migrations are a required follow-up before production upgrades.

## Security notes

Never commit real API keys, passwords, tokens, customer data or production exports. Use strong secrets, HTTPS, least-privilege credentials and tenant-scoped authorization before exposing this service publicly. The current build is a development foundation, not a production-hardened multi-tenant SaaS.


## Review intelligence API

- `POST /api/v1/reviews` — add a review, optionally linked to a product in the current workspace.
- `POST /api/v1/reviews/import.csv` — import UTF-8 CSV (up to 2 MB). Required columns: `rating,body`; optional columns: `external_id,reviewer_name,title,source,product_sku`.
- `GET /api/v1/reviews` — list reviews with optional `sentiment`, `rating`, `product_id`, `page` and `page_size` filters. Total results are returned in `X-Total-Count`.
- `GET /api/v1/reviews/insights` — workspace-level review count, average rating, sentiment distribution and frequently mentioned positive/negative terms. Pass `product_id` for a product-specific report.

Sentiment currently uses a transparent, deterministic keyword-and-rating baseline; it is not an LLM classification model. The theme list counts individual terms, not semantic topics. AI-assisted summaries and stronger multilingual sentiment analysis are planned as a later layer.


## Shopping assistant (catalogue retrieval baseline)

- `POST /api/v1/assistant/recommendations` — authenticated, tenant-scoped recommendations.
- Request fields: `query` (required), optional `category`, optional `max_price`, and `limit` (1–20).
- Results include the matching product, a transparent keyword relevance score, and reasons such as search-term matches, budget fit and stock status.

This first iteration is deterministic catalogue retrieval, not an LLM conversation engine. It never searches or recommends products belonging to another workspace. Natural-language dialogue, conversation history and LLM-based ranking are planned separately.
