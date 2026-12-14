from fastapi.testclient import TestClient

from app.main import app


def test_product_catalogue_lifecycle():
    with TestClient(app) as client:
        sku = "TEST-SHOPGENIUS-001"
        created = client.post(
            "/api/v1/products",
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
        product = created.json()
        assert product["sku"] == sku
        assert product["stock"] == 12
        product_id = product["id"]

        duplicate = client.post(
            "/api/v1/products",
            json={"name": "Duplicate", "sku": sku, "price": "2.00", "stock": 1},
        )
        assert duplicate.status_code == 409

        listed = client.get("/api/v1/products", params={"search": sku})
        assert listed.status_code == 200
        assert any(item["id"] == product_id for item in listed.json())

        updated = client.patch(f"/api/v1/products/{product_id}", json={"stock": 3})
        assert updated.status_code == 200
        assert updated.json()["stock"] == 3

        summary = client.get("/api/v1/dashboard/summary")
        assert summary.status_code == 200
        assert summary.json()["total_products"] >= 1
        assert summary.json()["low_stock_products"] >= 1

        deleted = client.delete(f"/api/v1/products/{product_id}")
        assert deleted.status_code == 204
        missing = client.get(f"/api/v1/products/{product_id}")
        assert missing.status_code == 404
