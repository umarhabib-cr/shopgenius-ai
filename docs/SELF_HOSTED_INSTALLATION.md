# Self-hosted installation guide

ShopGenius AI is software the customer runs on infrastructure they control. The standard installation is local/private and does not require a hosted subscription, VPS purchase, public IP address or domain.

## Requirements

- Windows 10/11: Docker Desktop with the Linux container engine and PowerShell.
- macOS: Docker Desktop.
- Linux: Docker Engine and the Docker Compose v2 plugin.
- Recommended: 8 GB RAM available to Docker and at least 10 GB free disk space.

Docker is the runtime dependency; Python and Node.js do not need to be installed on the host.

## Windows

1. Install Docker Desktop and wait until its engine is running.
2. Download the repository ZIP from GitHub or clone it with Git.
3. Open PowerShell in the project root and run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\install.ps1
```

4. Wait for both health checks, then open http://localhost:3000.
5. Register the first owner account in the app.

## macOS / Linux

1. Install Docker Engine/Desktop and the Compose v2 plugin.
2. Open a terminal in the project root.
3. Run `bash scripts/install.sh`.
4. Open http://localhost:3000 and register the first owner account.

## Data and daily operations

- PostgreSQL: Docker volume `postgres_data`.
- Uploaded product images: Docker volume `product_uploads`.
- Redis persistence: Docker volume `redis_data`.
- Scheduled local backups: `./backups`, controlled by `BACKUP_INTERVAL_HOURS` and `BACKUP_RETENTION_DAYS`.

```bash
docker compose ps
docker compose logs -f
docker compose down
docker compose up -d
docker compose up -d --build
bash scripts/backup.sh
```

`docker compose down` preserves data. **Do not run `docker compose down -v` unless you intend to permanently delete the database and uploaded files.**

Before updating, create and verify a backup. Pull the new source version, then run `docker compose up -d --build`. Review release notes for configuration or migration changes.

## Optional integrations

The local installation runs with AI disabled and without external provider credentials. Edit `.env` to configure your own OpenAI/Gemini, SMTP, Stripe, Shopify, Shippo or Sentry credentials. Never send credentials to the project maintainer or commit them.

## Access beyond localhost

The default setup is intended for the same computer. Private-network or internet access requires deliberate firewall and network configuration. For internet-facing production, configure a domain or suitable TLS endpoint, HTTPS reverse proxy, strong secrets, SMTP, firewall, off-host encrypted backups and monitoring. See [SELF_HOSTED_PRODUCTION.md](SELF_HOSTED_PRODUCTION.md).

## Troubleshooting

- Docker command not found: install Docker Desktop / Engine and reopen the terminal.
- Docker engine unavailable: start Docker Desktop or the Linux Docker service.
- Port 3000 or 8000 already in use: stop the conflicting service or change host port mappings in `docker-compose.yml`.
- API not ready: inspect `docker compose logs --tail=150 api db redis`; migrations run before API startup.
- Frontend API/network errors: verify `NEXT_PUBLIC_API_URL=http://localhost:8000` in `.env`, then rebuild with `docker compose up -d --build web`.
- Keep backups away from the same disk as the installation. Local scheduled backups alone do not protect against disk loss.
