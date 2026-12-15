# Production deployment (self-hosted)

ShopGenius AI is self-hostable. A domain is optional for a private/IP-based test deployment, but a public production deployment should use a domain so Caddy can automatically provision and renew HTTPS certificates.

## What you need

- A Linux VPS with Docker Engine and the Docker Compose plugin.
- A domain with DNS A records pointing to the VPS public IPv4 address:
  - `DOMAIN` (for example `shop.example.com`)
  - `API_DOMAIN` (for example `api.shop.example.com`)
- Inbound TCP ports 80 and 443 allowed by the VPS firewall/provider.
- A real SMTP account if email verification is enabled (it is required by production startup).
- Provider credentials only for features you intend to enable (Stripe, Shopify, AI, Sentry, off-site backups).

A domain is not needed to build or run the app locally. For public production HTTPS, use a domain. Do not expose PostgreSQL or Redis to the internet.

## Prepare the VPS

1. Install Docker Engine and the Docker Compose plugin on a supported Linux VPS.
2. Clone this repository onto the VPS.
3. Copy `.env.production.example` to `.env`.
4. Set real `DOMAIN`, `API_DOMAIN`, and `ACME_EMAIL`; point both DNS records to the VPS.
5. Replace database and JWT placeholders with unique random secrets. Never commit `.env` or paste secrets into chat.
6. Configure SMTP host, sender and credentials. Production startup intentionally fails if email verification is enabled without SMTP host/from.
7. Configure exact Stripe/Shopify/AI credentials only when you are ready to test those integrations.

## Start

Run from the repository root:

```bash
docker compose -f docker-compose.yml -f docker-compose.production.yml config
docker compose -f docker-compose.yml -f docker-compose.production.yml up -d --build
docker compose -f docker-compose.yml -f docker-compose.production.yml ps
```

Caddy is the only service publishing public ports. It routes `DOMAIN` to the Next.js web app and `API_DOMAIN` to FastAPI, and obtains HTTPS certificates automatically when DNS and ports are correct. API and web container ports are removed from the public host bindings by the production override. PostgreSQL and Redis remain private on the Compose network.

## Verify after deployment

- Visit `https://DOMAIN` and `https://API_DOMAIN/health`.
- Check `https://API_DOMAIN/health/ready`.
- Review `docker compose -f docker-compose.yml -f docker-compose.production.yml logs --tail=200 api web caddy`.
- Confirm SMTP verification and password reset using a real mailbox.
- Test Stripe in test mode and Shopify with a development store before enabling live credentials.
- Perform a backup and restore rehearsal in an isolated environment.

## Important

- Do not use the example domain or placeholder secrets in production.
- Backups in the base Compose file are local only. Configure and test encrypted off-site backups separately.
- Configure Sentry and external uptime/resource monitoring if centralized alerting is required.
- Shipping-label purchase, tax calculation, Shopify-originated refund synchronization and multi-location inventory reconciliation are not implemented; see the operational scope below.
- A green CI run validates automated code checks, not the VPS, DNS, certificates, mail delivery, payment transactions or disaster recovery.
