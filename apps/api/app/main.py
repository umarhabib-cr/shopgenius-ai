from contextlib import asynccontextmanager
from datetime import datetime
from decimal import Decimal
import os

from fastapi import Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

from .models import Base, Product

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./shopgenius.db",
)
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, pool_pre_ping=True, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="ShopGenius AI API",
    description="API for the ShopGenius AI commerce intelligence platform.",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


class ProductCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    sku: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=4000)
    category: str = Field(default="General", min_length=2, max_length=100)
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    stock: int = Field(default=0, ge=0, le=1_000_000)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    sku: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=4000)
    category: str | None = Field(default=None, min_length=2, max_length=100)
    price: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    stock: int | None = Field(default=None, ge=0, le=1_000_000)


class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sku: str
    description: str
    category: str
    price: Decimal
    stock: int
    created_at: datetime


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.get("/health", tags=["Operations"])
def health() -> dict[str, str]:
    return {"status": "ok", "service": "shopgenius-api", "version": "0.2.0"}


@app.get("/api/v1", tags=["Operations"])
def api_root() -> dict[str, str]:
    return {"message": "ShopGenius AI API", "docs": "/docs"}


@app.get("/api/v1/products", response_model=list[ProductRead], tags=["Products"])
def list_products(
    search: str | None = Query(default=None, max_length=160),
    db: Session = Depends(get_db),
):
    statement = select(Product).order_by(Product.created_at.desc())
    if search:
        term = f"%{search.strip()}%"
        statement = statement.where(
            Product.name.ilike(term) | Product.sku.ilike(term) | Product.category.ilike(term)
        )
    return db.scalars(statement).all()


@app.post(
    "/api/v1/products",
    response_model=ProductRead,
    status_code=status.HTTP_201_CREATED,
    tags=["Products"],
)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    existing = db.scalar(select(Product).where(Product.sku == payload.sku))
    if existing:
        raise HTTPException(status_code=409, detail="A product with this SKU already exists.")
    product = Product(**payload.model_dump())
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


@app.get("/api/v1/products/{product_id}", response_model=ProductRead, tags=["Products"])
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    return product


@app.patch("/api/v1/products/{product_id}", response_model=ProductRead, tags=["Products"])
def update_product(product_id: int, payload: ProductUpdate, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "sku" in changes:
        duplicate = db.scalar(
            select(Product).where(Product.sku == changes["sku"], Product.id != product_id)
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="A product with this SKU already exists.")
    for field, value in changes.items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    return product


@app.delete("/api/v1/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["Products"])
def delete_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    db.delete(product)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/v1/dashboard/summary", tags=["Dashboard"])
def dashboard_summary(db: Session = Depends(get_db)):
    total_products = db.scalar(select(func.count(Product.id))) or 0
    total_units = db.scalar(select(func.coalesce(func.sum(Product.stock), 0))) or 0
    inventory_value = db.scalar(
        select(func.coalesce(func.sum(Product.price * Product.stock), 0))
    ) or 0
    low_stock = db.scalar(select(func.count(Product.id)).where(Product.stock < 5)) or 0
    return {
        "total_products": total_products,
        "total_units": total_units,
        "inventory_value": str(inventory_value),
        "low_stock_products": low_stock,
    }
