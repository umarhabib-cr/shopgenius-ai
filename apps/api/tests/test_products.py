import pytest
from decimal import Decimal
import hashlib
import base64
import hmac
import json
import time
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.main as main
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
        test_client.testing_session = TestingSession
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



def test_review_ingestion_sentiment_insights_and_tenant_isolation(client):
    first = register(client, "reviews-owner@example.com", "Reviews Store")
    second = register(client, "reviews-other@example.com", "Other Reviews Store")
    headers = auth(first["access_token"])
    other_headers = auth(second["access_token"])
    product = client.post(
        "/api/v1/products",
        headers=headers,
        json={"name": "Headphones", "sku": "HP-001", "price": "49.99", "stock": 10},
    ).json()

    positive = client.post("/api/v1/reviews", headers=headers, json={
        "product_id": product["id"], "external_id": "rev-001", "reviewer_name": "A",
        "rating": 5, "title": "Excellent quality", "body": "Great sound quality and comfortable fit",
        "source": "store",
    })
    negative = client.post("/api/v1/reviews", headers=headers, json={
        "product_id": product["id"], "external_id": "rev-002", "reviewer_name": "B",
        "rating": 1, "title": "Broken item", "body": "Poor quality, damaged and disappointing",
        "source": "store",
    })
    assert positive.status_code == 201 and positive.json()["sentiment"] == "positive"
    assert negative.status_code == 201 and negative.json()["sentiment"] == "negative"
    assert client.post("/api/v1/reviews", headers=headers, json={
        "product_id": 99999, "rating": 5, "body": "Great product"
    }).status_code == 404
    assert client.post("/api/v1/reviews", headers=headers, json={
        "external_id": "rev-001", "rating": 5, "body": "Duplicate review"
    }).status_code == 409

    insights = client.get("/api/v1/reviews/insights", headers=headers).json()
    assert insights["total_reviews"] == 2
    assert insights["sentiment"] == {"positive": 1, "neutral": 0, "negative": 1}
    assert insights["average_rating"] == 3.0
    assert client.get("/api/v1/reviews", headers=other_headers).json() == []
    assert client.get("/api/v1/reviews/insights", headers=other_headers).json()["total_reviews"] == 0


def test_review_csv_import_validation_and_duplicate_handling(client):
    account = register(client, "reviews-csv@example.com", "Review CSV Store")
    headers = auth(account["access_token"])
    payload = "external_id,reviewer_name,rating,title,body,source\nr-1,Sam,5,Great,Excellent product and fast delivery,shop\nr-1,Sam,5,Duplicate,Excellent again,shop\nr-2,Jo,9,Invalid,Rating is outside range,shop\n,Lee,2,Bad,Very poor and broken,shop"
    imported = client.post(
        "/api/v1/reviews/import.csv",
        headers=headers,
        files={"file": ("reviews.csv", payload, "text/csv")},
    )
    assert imported.status_code == 200
    assert imported.json()["created"] == 2
    assert imported.json()["skipped_duplicates"] == 1
    assert len(imported.json()["errors"]) == 1
    assert client.get("/api/v1/reviews?sentiment=negative", headers=headers).json()[0]["rating"] == 2



def test_shopping_assistant_recommendations_are_relevant_and_workspace_scoped(client):
    owner = register(client, "assistant-owner@example.com", "Assistant Store")
    other = register(client, "assistant-other@example.com", "Other Assistant Store")
    headers = auth(owner["access_token"])
    other_headers = auth(other["access_token"])
    products = [
        {"name": "Wireless Noise Cancelling Headphones", "sku": "AUDIO-01", "category": "Audio", "price": "89.99", "stock": 8, "description": "Bluetooth headphones with clear sound and long battery life"},
        {"name": "Leather Laptop Backpack", "sku": "BAG-01", "category": "Bags", "price": "59.99", "stock": 3, "description": "Protective travel backpack for laptops"},
        {"name": "Budget Wireless Earbuds", "sku": "AUDIO-02", "category": "Audio", "price": "29.99", "stock": 0, "description": "Compact wireless audio earbuds"},
    ]
    for item in products:
        assert client.post("/api/v1/products", headers=headers, json=item).status_code == 201
    private = client.post("/api/v1/products", headers=other_headers, json={
        "name": "Wireless Headphones", "sku": "PRIVATE-1", "category": "Audio", "price": "10.00", "stock": 10
    })
    assert private.status_code == 201

    response = client.post("/api/v1/assistant/recommendations", headers=headers, json={
        "query": "wireless headphones", "category": "Audio", "max_price": "100.00", "limit": 5
    })
    assert response.status_code == 200
    body = response.json()
    assert body["method"] == "workspace_scoped_keyword_retrieval"
    assert len(body["recommendations"]) == 2
    assert body["recommendations"][0]["product"]["name"] == "Wireless Noise Cancelling Headphones"
    assert all(item["product"]["name"] != "Wireless Headphones" for item in body["recommendations"])
    assert client.post("/api/v1/assistant/recommendations", headers=headers, json={
        "query": "backpack", "max_price": "20.00"
    }).json()["recommendations"] == []



def test_support_assistant_only_uses_current_workspace_catalogue(client):
    owner = register(client, "support-owner@example.com", "Support Store")
    other = register(client, "support-other@example.com", "Other Support Store")
    headers = auth(owner["access_token"])
    other_headers = auth(other["access_token"])
    product = client.post("/api/v1/products", headers=other_headers, json={
        "name": "Private Premium Camera", "sku": "PRIVATE-CAM", "category": "Cameras",
        "description": "A private camera with optical zoom", "price": "900.00", "stock": 4,
    }).json()
    own = client.post("/api/v1/products", headers=headers, json={
        "name": "Compact Travel Camera", "sku": "OWN-CAM", "category": "Cameras",
        "description": "A compact camera for travel", "price": "250.00", "stock": 2,
    }).json()

    answer = client.post("/api/v1/support/ask", headers=headers, json={"question": "camera zoom"})
    assert answer.status_code == 200
    assert "OWN-CAM" in answer.json()["sources"]
    assert "PRIVATE-CAM" not in answer.text

    hidden = client.post("/api/v1/support/ask", headers=headers, json={
        "question": "tell me about this", "product_id": product["id"]
    })
    assert hidden.status_code == 404

    specific = client.post("/api/v1/support/ask", headers=headers, json={
        "question": "tell me about this camera", "product_id": own["id"]
    })
    assert specific.status_code == 200
    assert "OWN-CAM" in specific.json()["sources"]


def test_ai_content_requires_existing_workspace_product_and_configured_provider(client, monkeypatch):
    account = register(client, "content-owner@example.com", "Content Store")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Ceramic Coffee Mug", "sku": "MUG-1", "category": "Kitchen",
        "description": "A ceramic mug", "price": "12.00", "stock": 10,
    }).json()
    monkeypatch.setenv("AI_PROVIDER", "none")
    response = client.post("/api/v1/ai/content", headers=headers, json={"product_id": product["id"]})
    assert response.status_code == 503
    missing = client.post("/api/v1/ai/content", headers=headers, json={"product_id": 99999})
    assert missing.status_code == 404



def test_workspace_header_selects_only_a_membership_the_user_owns(client):
    account = register(client, "workspace-switch@example.com", "Primary Workspace")
    token = account["access_token"]
    db = client.testing_session()
    try:
        second = main.Workspace(name="Second Workspace", slug="second-workspace-test")
        db.add(second)
        db.flush()
        db.add(main.Membership(user_id=account["user"]["id"], workspace_id=second.id, role="admin"))
        db.commit()
        second_id = second.id
    finally:
        db.close()

    primary_product = client.post("/api/v1/products", headers=auth(token), json={
        "name": "Primary Item", "sku": "PRIMARY-1", "price": "10.00", "stock": 1
    })
    second_headers = {**auth(token), "X-Workspace-ID": str(second_id)}
    second_product = client.post("/api/v1/products", headers=second_headers, json={
        "name": "Second Item", "sku": "SECOND-1", "price": "20.00", "stock": 2
    })
    assert primary_product.status_code == 201
    assert second_product.status_code == 201
    assert client.get("/api/v1/products", headers=second_headers).json()[0]["sku"] == "SECOND-1"
    assert client.get("/api/v1/products", headers=auth(token)).json()[0]["sku"] == "PRIMARY-1"

    outsider = register(client, "workspace-outsider@example.com", "Outsider Workspace")
    forbidden = client.get("/api/v1/products", headers={
        **auth(token), "X-Workspace-ID": str(outsider["workspace"]["id"])
    })
    assert forbidden.status_code == 403



def test_readiness_endpoint_checks_database_connection(client):
    response = client.get("/health/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ready", "database": "connected"}



def test_workspace_invitation_requires_matching_email_and_is_one_time(client):
    owner = register(client, "invite-owner@example.com", "Invite Workspace")
    invitee = register(client, "invitee@example.com", "Invitee Personal")
    wrong_user = register(client, "wrong-invitee@example.com", "Wrong Personal")
    owner_headers = auth(owner["access_token"])
    created = client.post("/api/v1/workspaces/invitations", headers=owner_headers, json={
        "email": "invitee@example.com", "role": "member"
    })
    assert created.status_code == 201
    token = created.json()["invitation_token"]
    assert len(token) > 20

    wrong_accept = client.post("/api/v1/workspaces/invitations/accept",
        headers=auth(wrong_user["access_token"]), json={"token": token})
    assert wrong_accept.status_code == 403

    accepted = client.post("/api/v1/workspaces/invitations/accept",
        headers=auth(invitee["access_token"]), json={"token": token})
    assert accepted.status_code == 201
    assert accepted.json()["workspace_id"] == owner["workspace"]["id"]
    assert accepted.json()["role"] == "member"

    repeated = client.post("/api/v1/workspaces/invitations/accept",
        headers=auth(invitee["access_token"]), json={"token": token})
    assert repeated.status_code == 404
    memberships = client.get("/api/v1/workspaces", headers=auth(invitee["access_token"]))
    assert any(row["id"] == owner["workspace"]["id"] for row in memberships.json())


def test_workspace_invitation_permissions_and_duplicate_pending_invites(client):
    owner = register(client, "invite-admin@example.com", "Invite Admin Workspace")
    member = register(client, "invite-member@example.com", "Invite Member Workspace")
    db = client.testing_session()
    try:
        db.add(main.Membership(user_id=member["user"]["id"], workspace_id=owner["workspace"]["id"], role="member"))
        db.commit()
    finally:
        db.close()

    member_headers = {**auth(member["access_token"]), "X-Workspace-ID": str(owner["workspace"]["id"])}
    forbidden = client.post("/api/v1/workspaces/invitations", headers=member_headers, json={
        "email": "newperson@example.com", "role": "member"
    })
    assert forbidden.status_code == 403

    owner_headers = auth(owner["access_token"])
    payload = {"email": "newperson@example.com", "role": "admin"}
    assert client.post("/api/v1/workspaces/invitations", headers=owner_headers, json=payload).status_code == 201
    duplicate = client.post("/api/v1/workspaces/invitations", headers=owner_headers, json=payload)
    assert duplicate.status_code == 409
    listed = client.get("/api/v1/workspaces/invitations", headers=owner_headers)
    assert listed.status_code == 200 and len(listed.json()) == 1
    assert client.delete(f"/api/v1/workspaces/invitations/{listed.json()[0]['id']}",
        headers=owner_headers).status_code == 204
    assert client.get("/api/v1/workspaces/invitations", headers=owner_headers).json() == []



def test_order_creation_reserves_stock_and_cancellation_restores_it(client):
    account = register(client, "orders@example.com", "Orders Workspace")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Order Product", "sku": "ORDER-001", "price": "12.50", "stock": 10
    }).json()

    created = client.post("/api/v1/orders", headers=headers, json={
        "customer_name": "Example Customer",
        "customer_email": "customer@example.com",
        "items": [
            {"product_id": product["id"], "quantity": 2},
            {"product_id": product["id"], "quantity": 1},
        ],
    })
    assert created.status_code == 201
    order = created.json()
    assert order["status"] == "pending"
    assert order["subtotal"] == "37.50"
    assert len(order["items"]) == 1
    assert order["items"][0]["quantity"] == 3

    updated_product = client.get(f"/api/v1/products/{product['id']}", headers=headers).json()
    assert updated_product["stock"] == 7
    assert client.get("/api/v1/orders", headers=headers).headers["X-Total-Count"] == "1"

    cancelled = client.patch(f"/api/v1/orders/{order['id']}/status",
        headers=headers, json={"status": "cancelled"})
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    restored = client.get(f"/api/v1/products/{product['id']}", headers=headers).json()
    assert restored["stock"] == 10

    repeated = client.patch(f"/api/v1/orders/{order['id']}/status",
        headers=headers, json={"status": "cancelled"})
    assert repeated.status_code == 200
    assert client.get(f"/api/v1/products/{product['id']}", headers=headers).json()["stock"] == 10
    summary = client.get("/api/v1/dashboard/summary", headers=headers).json()
    assert summary["total_orders"] == 1
    assert summary["pending_orders"] == 0
    assert summary["cancelled_orders"] == 1
    assert summary["fulfilled_revenue"] == "0.00"


def test_order_stock_validation_and_workspace_isolation(client):
    owner = register(client, "order-owner@example.com", "Order Owner Workspace")
    other = register(client, "order-other@example.com", "Order Other Workspace")
    owner_headers = auth(owner["access_token"])
    other_headers = auth(other["access_token"])
    product = client.post("/api/v1/products", headers=owner_headers, json={
        "name": "Limited Item", "sku": "LIMITED-ORDER", "price": "9.00", "stock": 2
    }).json()

    insufficient = client.post("/api/v1/orders", headers=owner_headers, json={
        "customer_name": "Customer", "items": [{"product_id": product["id"], "quantity": 3}]
    })
    assert insufficient.status_code == 409
    assert client.get(f"/api/v1/products/{product['id']}", headers=owner_headers).json()["stock"] == 2

    foreign = client.post("/api/v1/orders", headers=other_headers, json={
        "customer_name": "Customer", "items": [{"product_id": product["id"], "quantity": 1}]
    })
    assert foreign.status_code == 404
    assert client.get("/api/v1/orders", headers=other_headers).json() == []
    assert client.post("/api/v1/orders", json={
        "customer_name": "Unauthenticated", "items": [{"product_id": product["id"], "quantity": 1}]
    }).status_code == 401


def test_fulfilled_order_cannot_be_cancelled_or_restore_stock_twice(client):
    account = register(client, "fulfilled@example.com", "Fulfilled Workspace")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Fulfil Product", "sku": "FULFIL-001", "price": "5.00", "stock": 5
    }).json()
    order = client.post("/api/v1/orders", headers=headers, json={
        "customer_name": "Customer", "items": [{"product_id": product["id"], "quantity": 2}]
    }).json()
    fulfilled = client.patch(f"/api/v1/orders/{order['id']}/status",
        headers=headers, json={"status": "fulfilled"})
    assert fulfilled.status_code == 200
    blocked = client.patch(f"/api/v1/orders/{order['id']}/status",
        headers=headers, json={"status": "cancelled"})
    assert blocked.status_code == 409
    assert client.get(f"/api/v1/products/{product['id']}", headers=headers).json()["stock"] == 3



def test_support_assistant_verifies_order_by_customer_email_and_workspace(client, monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "none")
    account = register(client, "support-store@example.com", "Support Store")
    other = register(client, "support-other@example.com", "Other Support Store")
    headers = auth(account["access_token"])
    other_headers = auth(other["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Support Item", "sku": "SUPPORT-001", "price": "15.00", "stock": 4
    }).json()
    order = client.post("/api/v1/orders", headers=headers, json={
        "customer_name": "Support Customer",
        "customer_email": "customer-support@example.com",
        "items": [{"product_id": product["id"], "quantity": 1}],
    }).json()

    verified = client.post("/api/v1/support/ask", headers=headers, json={
        "question": "Can you check my order status?",
        "order_number": order["order_number"],
        "customer_email": "customer-support@example.com",
    })
    assert verified.status_code == 200
    assert order["order_number"] in verified.json()["answer"]
    assert "pending" in verified.json()["answer"]
    assert verified.json()["provider"] == "verified_order_lookup"

    wrong_email = client.post("/api/v1/support/ask", headers=headers, json={
        "question": "Check my order", "order_number": order["order_number"],
        "customer_email": "someone-else@example.com",
    })
    assert wrong_email.status_code == 404
    missing_pair = client.post("/api/v1/support/ask", headers=headers, json={
        "question": "Check my order", "order_number": order["order_number"],
    })
    assert missing_pair.status_code == 422
    foreign = client.post("/api/v1/support/ask", headers=other_headers, json={
        "question": "Check my order", "order_number": order["order_number"],
        "customer_email": "customer-support@example.com",
    })
    assert foreign.status_code == 404



def test_refresh_token_rotates_and_replay_is_rejected(client):
    register(client, "rotate@example.com", "Rotation Workspace")
    refresh_cookie = client.cookies.get("shopgenius_refresh")
    assert refresh_cookie
    first = client.post("/api/v1/auth/refresh")
    assert first.status_code == 200
    second_cookie = client.cookies.get("shopgenius_refresh")
    assert second_cookie and second_cookie != refresh_cookie
    client.cookies.set("shopgenius_refresh", refresh_cookie, path="/api/v1/auth")
    replay = client.post("/api/v1/auth/refresh")
    assert replay.status_code == 401
    assert client.get("/api/v1/auth/me", headers=auth(first.json()["access_token"])).status_code == 200

def test_password_reset_is_generic_one_time_and_revokes_sessions(client):
    register(client, "reset@example.com", "Reset Workspace")
    old_refresh_cookie = client.cookies.get("shopgenius_refresh")
    request = client.post("/api/v1/auth/password-reset/request", json={"email": "reset@example.com"})
    assert request.status_code == 200
    token = request.json()["development_token"]
    changed = client.post("/api/v1/auth/password-reset/confirm", json={
        "token": token, "new_password": "a-new-strong-password"
    })
    assert changed.status_code == 200
    assert client.post("/api/v1/auth/password-reset/confirm", json={
        "token": token, "new_password": "another-strong-password"
    }).status_code == 400
    client.cookies.set("shopgenius_refresh", old_refresh_cookie, path="/api/v1/auth")
    assert client.post("/api/v1/auth/refresh").status_code == 401
    assert client.post("/api/v1/auth/login", json={
        "email": "reset@example.com", "password": "correct-horse-battery"
    }).status_code == 401
    login = client.post("/api/v1/auth/login", json={
        "email": "reset@example.com", "password": "a-new-strong-password"
    })
    assert login.status_code == 200

def test_email_verification_token_is_one_time(client):
    registered = register(client, "verify@example.com", "Verify Workspace")
    token = registered["development_verification_token"]
    verified = client.post("/api/v1/auth/email-verification/confirm", json={"token": token})
    assert verified.status_code == 200
    assert client.post("/api/v1/auth/email-verification/confirm", json={"token": token}).status_code == 400


def test_password_reset_unknown_email_does_not_reveal_account(client):
    response = client.post("/api/v1/auth/password-reset/request", json={"email": "missing@example.com"})
    assert response.status_code == 200
    assert "development_token" not in response.json()


def test_stripe_checkout_requires_credentials_and_webhook_rejects_bad_signature(client, monkeypatch):
    account = register(client, "stripe@example.com", "Stripe Workspace")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Checkout Product", "sku": "CHECKOUT-001", "price": "19.99", "stock": 3
    }).json()
    order = client.post("/api/v1/orders", headers=headers, json={
        "customer_name": "Checkout Customer", "customer_email": "checkout@example.com",
        "items": [{"product_id": product["id"], "quantity": 1}],
    }).json()
    monkeypatch.delenv("STRIPE_SECRET_KEY", raising=False)
    checkout = client.post(f"/api/v1/orders/{order['id']}/checkout", headers=headers)
    assert checkout.status_code == 503
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "whsec_test_secret")
    invalid = client.post("/api/v1/payments/stripe/webhook", content=b'{"type":"checkout.session.completed"}',
        headers={"Stripe-Signature": "t=1,v1=invalid"})
    assert invalid.status_code == 400


def test_shopify_connect_requires_credentials_and_valid_shop_domain(client, monkeypatch):
    account = register(client, "shopify@example.com", "Shopify Workspace")
    headers = auth(account["access_token"])
    monkeypatch.delenv("SHOPIFY_API_KEY", raising=False)
    monkeypatch.delenv("SHOPIFY_API_SECRET", raising=False)
    status_response = client.get("/api/v1/integrations/shopify/status", headers=headers)
    assert status_response.status_code == 200
    assert status_response.json()["connected"] is False
    missing = client.get("/api/v1/integrations/shopify/connect?shop=store.myshopify.com", headers=headers)
    assert missing.status_code == 503
    monkeypatch.setenv("SHOPIFY_API_KEY", "test-key")
    monkeypatch.setenv("SHOPIFY_API_SECRET", "test-secret")
    monkeypatch.setattr(main, "APP_URL", "https://api.example.com")
    invalid = client.get("/api/v1/integrations/shopify/connect?shop=not-a-shop.example", headers=headers)
    assert invalid.status_code == 422
    valid = client.get("/api/v1/integrations/shopify/connect?shop=demo-store.myshopify.com", headers=headers)
    assert valid.status_code == 200
    assert valid.json()["authorization_url"].startswith("https://demo-store.myshopify.com/admin/oauth/authorize")


def test_shopify_webhook_rejects_invalid_hmac(client, monkeypatch):
    monkeypatch.setenv("SHOPIFY_API_SECRET", "test-secret")
    response = client.post("/api/v1/integrations/shopify/webhook", content=b'{"id":123}',
        headers={"X-Shopify-Hmac-Sha256": "invalid", "X-Shopify-Shop-Domain": "demo.myshopify.com",
                 "X-Shopify-Topic": "products/update"})
    assert response.status_code == 401


def test_stripe_paid_webhook_marks_order_paid_and_blocks_unrefunded_cancel(client, monkeypatch):
    account = register(client, "stripe-paid@example.com", "Stripe Paid Workspace")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Paid Product", "sku": "PAID-001", "price": "22.50", "stock": 2
    }).json()
    order = client.post("/api/v1/orders", headers=headers, json={
        "customer_name": "Paid Customer", "customer_email": "paid@example.com",
        "items": [{"product_id": product["id"], "quantity": 1}],
    }).json()
    db = client.testing_session()
    stored = db.get(main.Order, order["id"])
    stored.stripe_session_id = "cs_test_verified"
    db.commit()
    db.close()

    event = {
        "type": "checkout.session.completed",
        "data": {"object": {
            "id": "cs_test_verified", "payment_status": "paid",
            "amount_total": 2250, "currency": "usd",
            "metadata": {"order_id": str(order["id"]), "workspace_id": str(account["workspace"]["id"])},
        }},
    }
    raw = json.dumps(event).encode()
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "whsec_test_secret")
    timestamp = str(int(time.time()))
    digest = hmac.new(b"whsec_test_secret", timestamp.encode() + b"." + raw, hashlib.sha256).hexdigest()
    webhook = client.post("/api/v1/payments/stripe/webhook", content=raw,
        headers={"Stripe-Signature": f"t={timestamp},v1={digest}"})
    assert webhook.status_code == 200
    orders = client.get("/api/v1/orders", headers=headers).json()
    assert orders[0]["payment_status"] == "paid"
    analytics = client.get("/api/v1/dashboard/analytics", headers=headers)
    assert analytics.status_code == 200
    assert analytics.json()["top_products"][0]["name"] == "Paid Product"
    assert analytics.json()["top_products"][0]["units_sold"] == 1
    assert analytics.json()["daily_revenue"]
    blocked = client.patch(f"/api/v1/orders/{order['id']}/status", headers=headers,
        json={"status": "cancelled"})
    assert blocked.status_code == 409


def test_shopify_order_import_is_idempotent_and_does_not_double_reserve_stock(client):
    account = register(client, "shopify-orders@example.com", "Shopify Orders Workspace")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Imported Product", "sku": "SHOP-IMPORTED-1", "price": "12.00", "stock": 7
    }).json()
    db = client.testing_session()
    local_product = db.get(main.Product, product["id"])
    local_product.shopify_variant_id = "9001"
    local_product.shopify_product_id = "product-900"
    db.commit()
    payload = {
        "id": 90001, "name": "#1001", "email": "buyer@example.com",
        "financial_status": "paid", "fulfillment_status": None,
        "subtotal_price": "24.00", "total_price": "26.00",
        "customer": {"first_name": "Store", "last_name": "Buyer"},
        "line_items": [{"variant_id": 9001, "title": "Imported Product", "sku": "SHOP-IMPORTED-1",
                        "quantity": 2, "price": "12.00"}],
    }
    imported = main.upsert_shopify_order(db, account["workspace"]["id"], payload)
    db.commit()
    order_id = imported.id
    assert imported.source == "shopify"
    assert imported.payment_status == "paid"
    assert imported.items[0].product_id == product["id"]
    assert imported.subtotal == 24
    updated_payload = {**payload, "cancelled_at": "2026-12-15T00:00:00Z", "financial_status": "refunded"}
    updated = main.upsert_shopify_order(db, account["workspace"]["id"], updated_payload)
    db.commit()
    assert updated.id == order_id
    assert updated.status == "cancelled"
    assert updated.payment_status == "refunded"
    assert db.get(main.Product, product["id"]).stock == 7
    db.close()
    listed = client.get("/api/v1/orders", headers=headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["source"] == "shopify"


def test_email_verification_gate_can_be_enforced_for_login(client, monkeypatch):
    registered = register(client, "verified-gate@example.com", "Verified Gate Workspace")
    monkeypatch.setenv("REQUIRE_EMAIL_VERIFICATION", "true")
    blocked = client.post("/api/v1/auth/login", json={
        "email": "verified-gate@example.com", "password": "correct-horse-battery"
    })
    assert blocked.status_code == 403
    token = registered["development_verification_token"]
    confirmed = client.post("/api/v1/auth/email-verification/confirm", json={"token": token})
    assert confirmed.status_code == 200
    allowed = client.post("/api/v1/auth/login", json={
        "email": "verified-gate@example.com", "password": "correct-horse-battery"
    })
    assert allowed.status_code == 200


def test_shopify_inventory_webhook_updates_available_stock_across_locations(client, monkeypatch):
    account = register(client, "shopify-stock@example.com", "Shopify Stock Workspace")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Shopify Stock Item", "sku": "SHOP-STOCK-1", "price": "8.00", "stock": 1
    }).json()
    db = client.testing_session()
    connection = main.ShopifyConnection(
        workspace_id=account["workspace"]["id"], shop_domain="stock-store.myshopify.com",
        access_token_encrypted=main.shopify_cipher().encrypt(b"shop-token").decode(),
        scopes="read_inventory",
    )
    db.add(connection)
    db.get(main.Product, product["id"]).shopify_inventory_item_id = "123"
    db.commit()
    db.close()

    class FakeResponse:
        def raise_for_status(self): pass
        def json(self): return {"inventory_levels": [{"available": 5}, {"available": 3}]}

    monkeypatch.setattr(main.httpx, "get", lambda *args, **kwargs: FakeResponse())
    raw = json.dumps({"inventory_item_id": 123}).encode()
    signature = base64.b64encode(hmac.new(b"test-secret", raw, hashlib.sha256).digest()).decode()
    monkeypatch.setenv("SHOPIFY_API_SECRET", "test-secret")
    response = client.post("/api/v1/integrations/shopify/webhook", content=raw,
        headers={"X-Shopify-Hmac-Sha256": signature, "X-Shopify-Shop-Domain": "stock-store.myshopify.com",
                 "X-Shopify-Topic": "inventory_levels/update"})
    assert response.status_code == 200
    refreshed = client.get(f"/api/v1/products/{product['id']}", headers=headers)
    assert refreshed.json()["stock"] == 8


def test_logout_revokes_refresh_session_and_clears_cookie(client):
    register(client, "logout@example.com", "Logout Workspace")
    assert client.cookies.get("shopgenius_refresh")
    response = client.post("/api/v1/auth/logout")
    assert response.status_code == 204
    assert client.post("/api/v1/auth/refresh").status_code == 401


def test_stripe_currency_minor_unit_conversion():
    assert main.currency_minor_units(Decimal("1250"), "JPY") == 1250
    assert main.currency_minor_units(Decimal("12.34"), "USD") == 1234
    with pytest.raises(main.HTTPException):
        main.currency_minor_units(Decimal("1.234"), "KWD")


def test_product_comparison_is_workspace_scoped_and_requires_distinct_items(client):
    owner = register(client, "compare-owner@example.com", "Compare Owner Workspace")
    other = register(client, "compare-other@example.com", "Compare Other Workspace")
    headers = auth(owner["access_token"])
    other_headers = auth(other["access_token"])
    first = client.post("/api/v1/products", headers=headers, json={
        "name": "Compare One", "sku": "CMP-001", "price": "10.00", "stock": 3
    }).json()
    second = client.post("/api/v1/products", headers=headers, json={
        "name": "Compare Two", "sku": "CMP-002", "price": "20.00", "stock": 5
    }).json()
    result = client.post("/api/v1/assistant/compare", headers=headers,
        json={"product_ids": [first["id"], second["id"]]})
    assert result.status_code == 200
    assert [item["id"] for item in result.json()["products"]] == [first["id"], second["id"]]
    duplicate = client.post("/api/v1/assistant/compare", headers=headers,
        json={"product_ids": [first["id"], first["id"]]})
    assert duplicate.status_code == 422
    foreign = client.post("/api/v1/assistant/compare", headers=other_headers,
        json={"product_ids": [first["id"], second["id"]]})
    assert foreign.status_code == 404


def test_support_accepts_recent_conversation_context(client, monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "none")
    account = register(client, "support-context@example.com", "Support Context Workspace")
    headers = auth(account["access_token"])
    product = client.post("/api/v1/products", headers=headers, json={
        "name": "Context Headphones", "sku": "CTX-001", "price": "39.00", "stock": 2
    }).json()
    response = client.post("/api/v1/support/ask", headers=headers, json={
        "question": "What is its price?",
        "product_id": product["id"],
        "history": [
            {"role": "user", "content": "Tell me about Context Headphones"},
            {"role": "assistant", "content": "They are available in the store catalogue."},
        ],
    })
    assert response.status_code == 200
    assert response.json()["provider"] == "catalogue_fallback"


def test_email_required_registration_does_not_issue_access_or_refresh_session(client, monkeypatch):
    monkeypatch.setenv("REQUIRE_EMAIL_VERIFICATION", "true")
    response = client.post("/api/v1/auth/register", json={
        "email": "gated-register@example.com", "full_name": "Gated User",
        "password": "correct-horse-battery", "workspace_name": "Gated Workspace",
    })
    assert response.status_code == 201
    body = response.json()
    assert body["access_token"] == ""
    assert body["development_verification_token"]
    assert client.cookies.get("shopgenius_refresh") is None
    assert client.post("/api/v1/auth/login", json={
        "email": "gated-register@example.com", "password": "correct-horse-battery"
    }).status_code == 403
    verified = client.post("/api/v1/auth/email-verification/confirm",
        json={"token": body["development_verification_token"]})
    assert verified.status_code == 200
    assert client.post("/api/v1/auth/login", json={
        "email": "gated-register@example.com", "password": "correct-horse-battery"
    }).status_code == 200
