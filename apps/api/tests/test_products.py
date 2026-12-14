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



def test_product_pagination_and_category_filter(client):
    account = register(client, "pages@example.com", "Paged Store")
    headers = auth(account["access_token"])
    for index in range(3):
        response = client.post(
            "/api/v1/products",
            headers=headers,
            json={"name": f"Paged Item {index}", "sku": f"PAGE-{index}", "category": "Books" if index < 2 else "Games", "price": "4.50", "stock": index},
        )
        assert response.status_code == 201

    first_page = client.get("/api/v1/products?page=1&page_size=2", headers=headers)
    assert first_page.status_code == 200
    assert len(first_page.json()) == 2
    assert first_page.headers["X-Total-Count"] == "3"

    books = client.get("/api/v1/products?category=Books", headers=headers)
    assert books.status_code == 200
    assert len(books.json()) == 2
    assert client.get("/api/v1/products?page=0", headers=headers).status_code == 422


def test_csv_import_export_is_workspace_scoped(client):
    first = register(client, "csv-owner@example.com", "CSV Store")
    second = register(client, "csv-other@example.com", "Other CSV Store")
    headers = auth(first["access_token"])
    imported = client.post(
        "/api/v1/products/import.csv",
        headers=headers,
        files={"file": ("catalog.csv", "name,sku,price,stock,category\nCSV Item,CSV-001,8.99,6,Office\nCSV Item 2,CSV-002,3.50,2,Office\nDuplicate SKU,CSV-001,1.00,1,Office", "text/csv")},
    )
    assert imported.status_code == 200
    assert imported.json()["created"] == 2
    assert imported.json()["skipped_duplicates"] == 1
    exported = client.get("/api/v1/catalogue/export.csv", headers=headers)
    assert exported.status_code == 200
    assert "CSV-001" in exported.text
    other_export = client.get("/api/v1/catalogue/export.csv", headers=auth(second["access_token"]))
    assert other_export.status_code == 200
    assert "CSV-001" not in other_export.text


def test_image_upload_rejects_unsupported_file(client):
    account = register(client, "image-owner@example.com", "Image Store")
    headers = auth(account["access_token"])
    product = client.post(
        "/api/v1/products",
        headers=headers,
        json={"name": "Image Product", "sku": "IMG-001", "price": "2.00", "stock": 1},
    ).json()
    response = client.post(
        f"/api/v1/products/{product['id']}/image",
        headers=headers,
        files={"file": ("bad.txt", b"not an image", "text/plain")},
    )
    assert response.status_code == 415



def test_product_variant_crud_and_workspace_isolation(client):
    owner = register(client, "variants-owner@example.com", "Variant Store")
    other = register(client, "variants-other@example.com", "Other Variant Store")
    headers = auth(owner["access_token"])
    other_headers = auth(other["access_token"])
    product = client.post(
        "/api/v1/products",
        headers=headers,
        json={"name": "T-Shirt", "sku": "TSHIRT-BASE", "price": "20.00", "stock": 5},
    ).json()
    product_id = product["id"]

    created = client.post(
        f"/api/v1/products/{product_id}/variants",
        headers=headers,
        json={"name": "Blue / Medium", "sku": "TSHIRT-BLUE-M", "price": "22.00", "stock": 4, "attributes": {"color": "Blue", "size": "M"}},
    )
    assert created.status_code == 201
    variant_id = created.json()["id"]
    assert created.json()["attributes"]["size"] == "M"

    duplicate = client.post(
        f"/api/v1/products/{product_id}/variants",
        headers=headers,
        json={"name": "Duplicate", "sku": "TSHIRT-BLUE-M", "stock": 0},
    )
    assert duplicate.status_code == 409

    listed = client.get(f"/api/v1/products/{product_id}/variants", headers=headers)
    assert listed.status_code == 200 and len(listed.json()) == 1
    assert client.get(f"/api/v1/products/{product_id}/variants", headers=other_headers).status_code == 404
    assert client.patch(
        f"/api/v1/products/{product_id}/variants/{variant_id}",
        headers=other_headers,
        json={"stock": 99},
    ).status_code == 404

    updated = client.patch(
        f"/api/v1/products/{product_id}/variants/{variant_id}",
        headers=headers,
        json={"stock": 2},
    )
    assert updated.status_code == 200 and updated.json()["stock"] == 2
    assert client.delete(
        f"/api/v1/products/{product_id}/variants/{variant_id}",
        headers=headers,
    ).status_code == 204
