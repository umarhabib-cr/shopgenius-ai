# ShopGenius AI

ShopGenius AI is a self-hosted e-commerce intelligence platform. Each customer downloads the source, runs it on their own computer or server, and accesses their private installation in a browser. **You do not need a ShopGenius-hosted plan, our server, or a domain to run it locally.**

## Technology stack

This is a **full-stack application** built with the following languages and technologies:

- **Languages:** Python, TypeScript, JavaScript, SQL, Shell (Bash), PowerShell
- **Frontend:** Next.js, React
- **Backend/API:** Python, FastAPI, Pydantic
- **Database & ORM:** PostgreSQL, SQLAlchemy, Alembic
- **Caching & rate limiting:** Redis
- **Containers & deployment:** Docker, Docker Compose
- **Testing & quality:** pytest, TypeScript type checking, ESLint, frontend production build
- **Integrations:** OpenAI, Gemini, Stripe, Shopify, Shippo (optional; customer credentials required)

GitHub's language indicator automatically highlights the language with the largest detected share of code. It may therefore show **Python** as the primary language even though ShopGenius AI uses several languages across its frontend, backend, infrastructure and scripts.

## Install and run

### Windows

1. Install and start [Docker Desktop](https://www.docker.com/products/docker-desktop/). Make sure the Docker Engine is running.
2. Download or clone this repository.
3. Open PowerShell in the project folder and run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\install.ps1
```

### macOS / Linux

1. Install Docker Engine/Desktop with the Docker Compose v2 plugin.
2. Download or clone this repository.
3. From the project folder run:

```bash
bash scripts/install.sh
```

The installer checks Docker, creates a local `.env`, generates unique database/JWT secrets on first install, builds containers, starts services, and waits for readiness.

Open:
- **Dashboard:** http://localhost:3000
- **API docs:** http://localhost:8000/docs
- **Health/readiness:** http://localhost:8000/health/ready

Create the first account from the dashboard. A local install does not require SMTP, Stripe, Shopify, an AI API key, a public IP, or a domain. Optional integrations remain disabled until configured.

## Manage your installation

Run from the project folder:

| Task | Command |
|---|---|
| Start services | `docker compose up -d` |
| Stop services (keeps data) | `docker compose down` |
| View status | `docker compose ps` |
| Follow logs | `docker compose logs -f` |
| Rebuild after updating code | `docker compose up -d --build` |
| Create a backup (macOS/Linux/Git Bash) | `bash scripts/backup.sh` |

PostgreSQL, uploaded product images and Redis data are stored in named Docker volumes. The scheduled backup service writes local database and upload backups to `backups/` every 24 hours by default. Copy backups to a separate secure location. A backup on the same disk is not disaster recovery.

**Warning:** `docker compose down -v` deletes named data volumes. Do not use it unless you intentionally want to erase the installation and all stored data.

## Included capabilities

- Next.js, React and TypeScript dashboard.
- FastAPI backend, PostgreSQL, SQLAlchemy and Alembic migrations.
- Redis-backed rate limiting for selected sensitive/public endpoints.
- Accounts, workspaces, roles, tenant isolation and session management.
- Product catalogue, variants, inventory, CSV import/export and image uploads.
- Orders, stock reservation, payment state, Stripe integration hooks and refunds.
- Reviews, review insights and optional AI summaries.
- Product recommendations, comparison and catalogue-grounded shopper support.
- AI content generation with optional OpenAI or Gemini providers.
- Shopify integration and optional Shippo tracking refresh.
- Storefront, cart, policies and persistent shopper conversations.
- Health checks, Docker Compose services and scheduled local backups.

Third-party integrations require the customer's own provider accounts and credentials. Core local installation runs without them.

## Configuration

The installer creates `.env` from `.env.example`. Edit it to configure optional integrations:
- `AI_PROVIDER=none` (default), or `openai` / `gemini` with the corresponding API key.
- SMTP settings for email verification and password recovery.
- Stripe keys and webhook secret for payment processing.
- Shopify app credentials for Shopify OAuth and synchronization.
- `SHIPPO_API_TOKEN` for shipment tracking refresh.
- `SENTRY_DSN` for optional monitoring.

Restart after changing environment settings with `docker compose up -d`.

For a private-network or public internet deployment, configure a secure host, firewall, HTTPS reverse proxy, production secrets, SMTP and off-host backups first. See [Self-hosted production deployment](docs/SELF_HOSTED_PRODUCTION.md). A domain is only needed if the operator wants a stable public hostname and managed HTTPS.

## Architecture

| Layer | Technology |
|---|---|
| Web | Next.js App Router, React, TypeScript |
| API | Python, FastAPI, Pydantic |
| Data | PostgreSQL, SQLAlchemy, Alembic |
| Rate limiting | Redis |
| Packaging | Docker Compose |

## Development and tests

Backend:
```bash
cd apps/api
pip install -r requirements.txt
pytest -q
```

Frontend:
```bash
cd apps/web
npm install
npm run typecheck
npm run lint
npm run build
```

CI validates backend tests and migrations, frontend type/build checks, and Docker/Caddy/backup configuration.

## Known scope and limitations

- The installer provides a local, single-operator setup path; it does not provision a cloud server or configure public DNS.
- Email delivery, payment processing, Shopify, AI providers, Shippo and Sentry require customer-supplied credentials.
- Shipping-label purchase, tax calculation, Shopify-originated refund synchronization and multi-location inventory reconciliation are not implemented.
- Review sentiment currently uses a transparent keyword/rating baseline; multilingual semantic classification is not included.
- Local scheduled backups are not encrypted or off-site by default. Configure and test off-site backups for important installations.
- A green CI run does not replace end-to-end tests with real third-party sandbox accounts or a restore rehearsal.

## Security

Never share or commit `.env`, secrets, API keys, customer data or backups. Use HTTPS and a firewall before exposing an installation to the internet. Keep Docker and the host OS updated. Review [deployment guidance](docs/DEPLOYMENT.md) before public production use.
