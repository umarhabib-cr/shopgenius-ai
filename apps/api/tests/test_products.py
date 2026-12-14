import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app, get_db
from app.models import Base


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def register(client, email, workspace):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Test User",
            "password": "correct-horse-battery",
            "workspace_name": workspace,
        },
    )
    assert response.status_code == 201
    return response.json()


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_register_login_and_workspace_isolation(client):
    first = register(client, "first@example.com", "First Store")
    second = register(client, "second@example.com", "Second Store")
    first_headers = auth(first["access_token"])
    second_headers = auth(second["access_token"])

    created = client.post(
        "/api/v1/products",
        headers=first_headers,
        json={"name": "Private Item", "sku": "SKU-PRIVATE", "price": "12.50", "stock": 8},
    )
    assert created.status_code == 201
    product_id = created.json()["id"]

    assert client.get("/api/v1/products", headers=second_headers).json() == []
    assert client.get(f"/api/v1/products/{product_id}", headers=second_headers).status_code == 404
    assert client.delete(f"/api/v1/products/{product_id}", headers=second_headers).status_code == 404

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "FIRST@example.com", "password": "correct-horse-battery"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["email"] == "first@example.com"
    assert client.get("/api/v1/auth/me", headers=auth(login.json()["access_token"])).status_code == 200


def test_auth_validation_and_protected_routes(client):
    assert client.get("/api/v1/products").status_code == 401
    assert client.post(
        "/api/v1/auth/register",
        json={
            "email": "bad@example.com",
            "full_name": "Bad User",
            "password": "short",
            "workspace_name": "Bad Store",
        },
    ).status_code == 422

    register(client, "owner@example.com", "Owner Store")
    duplicate = client.post(
        "/api/v1/auth/register",
        json={
            "email": "owner@example.com",
            "full_name": "Duplicate User",
            "password": "correct-horse-battery",
            "workspace_name": "Another Store",
        },
    )
    assert duplicate.status_code == 409

    wrong_password = client.post(
        "/api/v1/auth/login",
        json={"email": "owner@example.com", "password": "not-the-password"},
    )
    assert wrong_password.status_code == 401


def test_products_crud_and_workspace_scoped_summary(client):
    account = register(client, "catalog@example.com", "Catalog Store")
    headers = auth(account["access_token"])
    sku = "TEST-CATALOG-001"
    created = client.post(
        "/api/v1/products",
        headers=headers,
        json={
            "name": "Test Product",
            "sku": sku,
            "description": "A product used by the API test suite.",
            "category": "Testing",
            "price": "19.99",
            "stock": 12,
        },
    )
    assert created.status_code == 201
    product_id = created.json()["id"]

    duplicate = client.post(
        "/api/v1/products",
        headers=headers,
        json={"name": "Duplicate", "sku": sku, "price": "2.00", "stock": 1},
    )
    assert duplicate.status_code == 409

    assert client.get("/api/v1/products", headers=headers, params={"search": sku}).status_code == 200
    updated = client.patch(
        f"/api/v1/products/{product_id}",
        headers=headers,
        json={"stock": 3},
    )
    assert updated.status_code == 200
    assert updated.json()["stock"] == 3

    summary = client.get("/api/v1/dashboard/summary", headers=headers)
    assert summary.status_code == 200
    assert summary.json()["total_products"] == 1
    assert summary.json()["low_stock_products"] == 1

    assert client.delete(f"/api/v1/products/{product_id}", headers=headers).status_code == 204
    assert client.get(f"/api/v1/products/{product_id}", headers=headers).status_code == 404
