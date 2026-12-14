# ShopGenius AI

An AI-powered e-commerce intelligence platform for store owners and shoppers.

## Product modules

- **Store workspace:** product catalogue, inventory, review intelligence and store analytics.
- **AI Content Studio:** generate and refine product titles, descriptions and SEO copy.
- **Shopping assistant:** natural-language product discovery, comparisons and product Q&A.
- **Support assistant:** grounded answers from the store catalogue with conversation context.

## Architecture

| Layer | Technology |
|---|---|
| Web application | Next.js App Router, React, TypeScript |
| API | Python, FastAPI, Pydantic |
| Database | PostgreSQL |
| AI | Provider adapter for OpenAI / Gemini |
| Local development | Docker Compose |

The first milestone establishes a clean, self-hostable foundation. External AI, Shopify and payment integrations will be enabled through explicit environment configuration; no credentials are committed.

## Repository layout

- `apps/web` — Next.js application
- `apps/api` — FastAPI service
- `infra` — local infrastructure
- `docs` — architecture and development notes

## Local development

Copy `.env.example` to `.env`, then run:

```bash
docker compose up --build
```

Web: http://localhost:3000  
API docs: http://localhost:8000/docs  
Health: http://localhost:8000/health

## Current milestone

Foundation scaffold: app shells, API health endpoint, PostgreSQL service, Docker Compose and configuration examples. Feature work and automated tests follow in subsequent milestones.

## Security

Never commit real API keys, passwords, tokens, customer data or production exports. Use least-privilege credentials and HTTPS in deployed environments.
