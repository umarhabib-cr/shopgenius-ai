# Architecture

## Service boundaries
- Next.js owns presentation and browser-facing interactions.
- FastAPI owns business rules, authentication and API contracts.
- PostgreSQL is the system of record.
- AI providers will be accessed only through server-side adapters; provider secrets must never reach browser code.

## Identity and tenant model
- A user authenticates with an email and password.
- Passwords are stored as Argon2 hashes through pwdlib; plaintext passwords are never persisted.
- Login and registration issue signed JWT access tokens. Configure a strong `JWT_SECRET_KEY` before deployment.
- A new account receives an owner membership in its own workspace.
- Workspace membership determines the active workspace context for API requests.
- Product queries and inventory summaries are always filtered by the authenticated workspace ID.
- Product SKUs are unique within a workspace, rather than globally.
- Owner/admin roles can create, update and delete products. Members can read workspace products.

## Current API modules
1. Authentication: registration, login and current-user profile.
2. Workspaces: list the signed-in user's workspaces.
3. Catalogue: create, list, retrieve, update and delete products.
4. Dashboard: workspace-scoped inventory summary.

## Planned domain modules
1. Workspace switching and team invitations
2. Catalogue images and bulk import
3. Reviews and insight extraction
4. AI content generation
5. Conversational product discovery
6. Customer support and human handoff
7. Shopify, payments and webhooks

## Engineering and security principles
Validate input at API boundaries, authorize every tenant-scoped operation, keep secrets server-side, use HTTPS in deployed environments, record integration failures safely, and test domain logic independently of external providers.

## Database note
The current application initializes tables with SQLAlchemy metadata for fresh development databases. A versioned Alembic migration workflow is still required before upgrading an existing deployed database or making schema changes in production. Back up any existing database before changing its schema.
