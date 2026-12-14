# Architecture (initial)
## Boundaries
- Next.js owns presentation and browser-facing interactions.
- FastAPI owns business rules and API contracts.
- PostgreSQL is the system of record. Tenant ownership will be enforced in API queries, not trusted from client-supplied identifiers.
- AI providers sit behind a server-side adapter. Provider secrets never reach browser code.
## Planned domain modules
1. Identity and tenant workspaces
2. Catalogue and inventory
3. Reviews and insight extraction
4. AI content generation
5. Conversational product discovery
6. Customer support and handoff
7. Integrations (Shopify, payments and webhooks)
## Engineering principles
Validate input at the API boundary, authorize every tenant-scoped operation, keep secrets server-side, record integration failures safely, and test domain logic independently of external providers.
