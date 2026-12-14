from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="ShopGenius AI API",
    description="API for the ShopGenius AI commerce intelligence platform.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/health", tags=["Operations"])
def health() -> dict[str, str]:
    """Lightweight liveness endpoint for local development and containers."""
    return {"status": "ok", "service": "shopgenius-api", "version": "0.1.0"}


@app.get("/api/v1", tags=["Operations"])
def api_root() -> dict[str, str]:
    return {"message": "ShopGenius AI API", "docs": "/docs"}
