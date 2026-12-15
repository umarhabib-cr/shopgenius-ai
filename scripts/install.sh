#!/usr/bin/env bash
set -Eeuo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
if ! command -v docker >/dev/null 2>&1; then echo "Docker is required. Install Docker Desktop (Windows/macOS) or Docker Engine (Linux), then rerun." >&2; exit 1; fi
if ! docker compose version >/dev/null 2>&1; then echo "Docker Compose v2 is required. Update Docker Desktop or install the Compose plugin." >&2; exit 1; fi
if ! docker info >/dev/null 2>&1; then echo "Docker is installed but its engine is not running. Start it and rerun." >&2; exit 1; fi
if ! command -v openssl >/dev/null 2>&1; then echo "OpenSSL is required to generate secure local secrets." >&2; exit 1; fi
if [[ ! -f .env ]]; then cp .env.example .env; echo "Created .env from .env.example"; fi
set_env() {
  local key="$1" value="$2"
  if grep -qE "^$key=" .env; then sed -i.bak "s|^$key=.*|$key=$value|" .env; rm -f .env.bak
  else printf '\n%s=%s\n' "$key" "$value" >> .env; fi
}
if grep -q '^POSTGRES_PASSWORD=change-this-local-password$' .env || ! grep -q '^POSTGRES_PASSWORD=.' .env; then set_env POSTGRES_PASSWORD "$(openssl rand -hex 32)"; fi
if grep -q '^JWT_SECRET_KEY=replace-with-a-long-random-secret$' .env || ! grep -q '^JWT_SECRET_KEY=.' .env; then set_env JWT_SECRET_KEY "$(openssl rand -hex 48)"; fi
set_env APP_ENV development
set_env REQUIRE_EMAIL_VERIFICATION false
set_env FRONTEND_URL http://localhost:3000
set_env FRONTEND_PUBLIC_URL http://localhost:3000
set_env CORS_ORIGINS http://localhost:3000
set_env APP_URL http://localhost:8000
set_env NEXT_PUBLIC_API_URL http://localhost:8000
echo "Building and starting ShopGenius AI. The first build can take several minutes..."
docker compose up -d --build
echo "Waiting for the API and web app..."
api_ready=0; web_ready=0
for attempt in $(seq 1 90); do
  if [[ "$api_ready" != "1" ]] && curl -fsS http://localhost:8000/health/ready >/dev/null 2>&1; then api_ready=1; fi
  if [[ "$web_ready" != "1" ]] && curl -fsS http://localhost:3000/ >/dev/null 2>&1; then web_ready=1; fi
  if [[ "$api_ready" == "1" && "$web_ready" == "1" ]]; then break; fi
  sleep 4
done
if [[ "$api_ready" != "1" || "$web_ready" != "1" ]]; then docker compose ps; echo "Startup timed out. Inspect with: docker compose logs --tail=150"; exit 1; fi
echo
echo "ShopGenius AI is running."
echo "Dashboard: http://localhost:3000"
echo "API docs:  http://localhost:8000/docs"
echo "Health:    http://localhost:8000/health/ready"
echo "Create your first account from the dashboard. Data is stored in Docker volumes."
echo "Stop: docker compose down | Logs: docker compose logs -f"
