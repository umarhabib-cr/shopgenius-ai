"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Bot, Boxes, ChartNoAxesCombined, LoaderCircle, MessageSquareText, PackagePlus, Pencil, Search, Sparkles, Trash2 } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Product = {
  id: number;
  name: string;
  sku: string;
  description: string;
  category: string;
  price: string;
  stock: number;
  created_at: string;
  image_url: string | null;
};
type Summary = { total_products: number; total_units: number; inventory_value: string; low_stock_products: number };
const modules = [
  { icon: Boxes, title: "Product intelligence", description: "Manage your catalogue and monitor inventory in one place." },
  { icon: Sparkles, title: "AI content studio", description: "Generate product titles, descriptions and search-friendly copy." },
  { icon: ChartNoAxesCombined, title: "Review insights", description: "Turn customer feedback into useful themes and sentiment signals." },
  { icon: Bot, title: "Shopping assistant", description: "Help shoppers discover products through natural conversation." },
  { icon: MessageSquareText, title: "Customer support", description: "Answer product questions using your store catalogue." },
];

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [authForm, setAuthForm] = useState({ email: "", password: "", full_name: "", workspace_name: "" });
  const [summary, setSummary] = useState<Summary>({ total_products: 0, total_units: 0, inventory_value: "0", low_stock_products: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", sku: "", category: "General", price: "", stock: "0", description: "" });

  useEffect(() => { const saved = window.localStorage.getItem("shopgenius_access_token"); if (saved) setToken(saved); setAuthReady(true); }, []);

  const loadData = useCallback(async () => {
    if (!token) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const [productResponse, summaryResponse] = await Promise.all([
        fetch(`${API_URL}/api/v1/products?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&page=${page}&page_size=10`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/api/v1/dashboard/summary`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (!productResponse.ok || !summaryResponse.ok) throw new Error("Could not load store data. Check that the API is running.");
      setProducts(await productResponse.json());
      setTotalCount(Number(productResponse.headers.get("X-Total-Count") || 0));
      setSummary(await summaryResponse.json());
      const categoryResponse = await fetch(`${API_URL}/api/v1/products/categories`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
      if (categoryResponse.ok) setCategories(await categoryResponse.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [search, category, page, token]);

  useEffect(() => { if (authReady && token) void loadData(); }, [authReady, token, loadData]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const response = await fetch(`${API_URL}/api/v1/auth/${authMode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(authMode === "register" ? authForm : { email: authForm.email, password: authForm.password }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Authentication failed.");
      window.localStorage.setItem("shopgenius_access_token", body.access_token); setToken(body.access_token);
    } catch (err) { setError(err instanceof Error ? err.message : "Authentication failed."); }
    finally { setSaving(false); }
  }

  function signOut() { window.localStorage.removeItem("shopgenius_access_token"); setToken(null); setProducts([]); setSummary({ total_products: 0, total_units: 0, inventory_value: "0", low_stock_products: 0 }); }

  function beginEdit(product: Product) {
    setEditingId(product.id);
    setForm({ name: product.name, sku: product.sku, category: product.category, price: String(product.price), stock: String(product.stock), description: product.description });
    setShowForm(true);
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(editingId ? `${API_URL}/api/v1/products/${editingId}` : `${API_URL}/api/v1/products`, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...form, price: Number(form.price), stock: Number(form.stock) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.detail || "Unable to save product.");
      }
      const savedProduct = await response.json();
      if (selectedImage) {
        const imageData = new FormData(); imageData.append("file", selectedImage);
        const imageResponse = await fetch(`${API_URL}/api/v1/products/${savedProduct.id}/image`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: imageData });
        if (!imageResponse.ok) { const body = await imageResponse.json().catch(() => null); throw new Error(body?.detail || "Product saved, but image upload failed."); }
      }
      setSelectedImage(null);
      setForm({ name: "", sku: "", category: "General", price: "", stock: "0", description: "" });
      setShowForm(false);
      setEditingId(null);
      setPage(1);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create product.");
    } finally {
      setSaving(false);
    }
  }

  async function importCsv() {\n    if (!csvFile) return;\n    setSaving(true); setError("");\n    try { const data = new FormData(); data.append("file", csvFile); const response = await fetch(`${API_URL}/api/v1/products/import.csv`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: data }); const body = await response.json(); if (!response.ok) throw new Error(body.detail || "CSV import failed."); setError(`Import complete: ${body.created} created, ${body.skipped_duplicates} duplicate SKUs skipped, ${body.errors.length} invalid rows.`); setCsvFile(null); setPage(1); await loadData(); } catch (err) { setError(err instanceof Error ? err.message : "CSV import failed."); } finally { setSaving(false); }\n  }\n\n  async function exportCsv() {\n    try { const response = await fetch(`${API_URL}/api/v1/catalogue/export.csv`, { headers: { Authorization: `Bearer ${token}` } }); if (!response.ok) throw new Error("CSV export failed."); const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "shopgenius-products.csv"; link.click(); URL.revokeObjectURL(url); } catch (err) { setError(err instanceof Error ? err.message : "CSV export failed."); }\n  }\n\n  async function removeProduct(id: number) {
    if (!window.confirm("Delete this product from your catalogue?")) return;
    try {
      const response = await fetch(`${API_URL}/api/v1/products/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Unable to delete product.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete product.");
    }
  }

  const currency = useMemo(() => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }), []);
  if (!authReady) return <main className="grid min-h-screen place-items-center text-sm text-[var(--muted)]">Loading ShopGenius AI...</main>;
  if (!token) return <main className="grid min-h-screen place-items-center px-5 py-12"><section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7"><div className="mb-8 flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"><Sparkles size={19} /></div><div><p className="font-semibold tracking-wide">SHOPGENIUS <span className="text-[var(--muted)]">AI</span></p><p className="text-xs text-[var(--muted)]">COMMERCE INTELLIGENCE</p></div></div><p className="text-xs tracking-[.2em] text-[var(--muted)]">YOUR STORE WORKSPACE</p><h1 className="mt-3 text-3xl font-semibold">{authMode === "register" ? "Create your account." : "Welcome back."}</h1><p className="mt-2 text-sm text-[var(--muted)]">{authMode === "register" ? "Start managing your store with ShopGenius AI." : "Sign in to continue to your workspace."}</p><form onSubmit={submitAuth} className="mt-7 grid gap-3">{authMode === "register" && <><input required minLength={2} placeholder="Full name" value={authForm.full_name} onChange={e => setAuthForm({ ...authForm, full_name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" /><input required minLength={2} placeholder="Store / workspace name" value={authForm.workspace_name} onChange={e => setAuthForm({ ...authForm, workspace_name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" /></>}<input required type="email" placeholder="Email address" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" /><input required minLength={authMode === "register" ? 10 : 1} type="password" placeholder={authMode === "register" ? "Password (at least 10 characters)" : "Password"} value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" />{error && <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}<button disabled={saving} className="mt-2 rounded-lg bg-[var(--foreground)] px-4 py-3 text-sm font-semibold text-black disabled:opacity-60">{saving ? "Please wait..." : authMode === "register" ? "Create account" : "Sign in"}</button></form><p className="mt-6 text-center text-sm text-[var(--muted)]">{authMode === "register" ? "Already have an account?" : "New to ShopGenius AI?"} <button onClick={() => { setError(""); setAuthMode(authMode === "register" ? "login" : "register"); }} className="font-medium text-[var(--foreground)] underline underline-offset-4">{authMode === "register" ? "Sign in" : "Create an account"}</button></p></section></main>;
  return <main className="min-h-screen px-5 py-7 md:px-10">
    <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-[var(--border)] pb-5">
      <a href="#" className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"><Sparkles size={19} /></div><div><p className="font-semibold tracking-wide">SHOPGENIUS <span className="text-[var(--muted)]">AI</span></p><p className="text-xs text-[var(--muted)]">COMMERCE INTELLIGENCE</p></div></a>
      <div className="flex items-center gap-3"><span className="hidden text-xs text-[var(--muted)] sm:inline">STORE WORKSPACE</span><span className="size-2 rounded-full bg-emerald-400" /><button onClick={signOut} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">Sign out</button></div>
    </header>

    <section className="mx-auto max-w-7xl py-10">
      <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-xs font-semibold tracking-[.22em] text-[var(--muted)]">OVERVIEW</p><h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">Your store, at a glance.</h1><p className="mt-2 text-sm text-[var(--muted)]">Manage your catalogue and keep an eye on inventory.</p></div><a href="http://localhost:8000/docs" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--accent)]">API docs <ArrowUpRight size={15} /></a></div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[["PRODUCTS", summary.total_products.toLocaleString()], ["UNITS IN STOCK", summary.total_units.toLocaleString()], ["INVENTORY VALUE", currency.format(Number(summary.inventory_value))], ["LOW STOCK ITEMS", summary.low_stock_products.toLocaleString()]].map(([label, value]) => <div key={label} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-[10px] tracking-[.18em] text-[var(--muted)]">{label}</p><p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p></div>)}
      </div>

      <div className="mt-10 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] p-5"><div><h2 className="font-semibold">Product catalogue</h2><p className="mt-1 text-xs text-[var(--muted)]">Create and manage your store products.</p></div><button onClick={() => { setEditingId(null); setForm({ name: "", sku: "", category: "General", price: "", stock: "0", description: "" }); setShowForm(!showForm); }} className="inline-flex items-center gap-2 rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black"><PackagePlus size={16} /> Add product</button></div>

        {showForm && <form onSubmit={createProduct} className="grid gap-3 border-b border-[var(--border)] p-5 sm:grid-cols-2 lg:grid-cols-3">
          <input required minLength={2} maxLength={160} placeholder="Product name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required minLength={2} maxLength={80} placeholder="SKU (unique)" value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required placeholder="Category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required type="number" min="0.01" step="0.01" placeholder="Price (USD)" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required type="number" min="0" step="1" placeholder="Stock quantity" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setSelectedImage(e.target.files?.[0] || null)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" />\n          <input placeholder="Short description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><button disabled={saving} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-60">{saving ? "Saving..." : editingId ? "Update product" : "Save product"}</button><button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm">Cancel</button></div>
        </form>}

        <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-4"><Search size={16} className="text-[var(--muted)]" /><input aria-label="Search products" placeholder="Search by product, SKU or category..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--muted)]" /><select aria-label="Filter by category" value={category} onChange={e => { setCategory(e.target.value); setPage(1); }} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"><option value="">All categories</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select><button onClick={exportCsv} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Export CSV</button><label className="cursor-pointer rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Choose CSV<input type="file" accept=".csv,text/csv" className="hidden" onChange={e => setCsvFile(e.target.files?.[0] || null)} /></label><button onClick={() => void importCsv()} disabled={!csvFile || saving} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs disabled:opacity-40">Import CSV</button></div>
        {error && <p role="alert" className="m-5 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}
        {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[var(--muted)]"><LoaderCircle className="animate-spin" size={17} /> Loading catalogue...</div> : products.length === 0 ? <div className="p-12 text-center"><Boxes className="mx-auto text-[var(--muted)]" size={25} /><p className="mt-3 text-sm font-medium">No products found</p><p className="mt-1 text-xs text-[var(--muted)]">Add your first product to populate the catalogue.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-[10px] tracking-[.15em] text-[var(--muted)]"><tr><th className="px-5 py-3 font-medium">PRODUCT</th><th className="px-5 py-3 font-medium">SKU</th><th className="px-5 py-3 font-medium">CATEGORY</th><th className="px-5 py-3 font-medium">PRICE</th><th className="px-5 py-3 font-medium">STOCK</th><th className="px-5 py-3 text-right font-medium">ACTION</th></tr></thead><tbody>{products.map(product => <tr key={product.id} className="border-t border-[var(--border)]"><td className="px-5 py-4"><div className="flex items-center gap-3">{product.image_url ? <div className="size-10 shrink-0 rounded-lg border border-[var(--border)] bg-cover bg-center" style={{ backgroundImage: `url(${API_URL}${product.image_url})` }} /> : <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)]"><Boxes size={15} className="text-[var(--muted)]" /></div>}<div><p className="font-medium">{product.name}</p><p className="mt-1 max-w-xs truncate text-xs text-[var(--muted)]">{product.description || "No description"}</p></div></div></td><td className="px-5 py-4 font-mono text-xs text-[var(--muted)]">{product.sku}</td><td className="px-5 py-4 text-[var(--muted)]">{product.category}</td><td className="px-5 py-4 tabular-nums">{currency.format(Number(product.price))}</td><td className="px-5 py-4"><span className={product.stock < 5 ? "text-amber-300" : "text-[var(--accent)]"}>{product.stock}</span></td><td className="px-5 py-4 text-right"><div className="flex justify-end gap-1"><button aria-label={`Edit ${product.name}`} onClick={() => beginEdit(product)} className="rounded-md p-2 text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-white"><Pencil size={15} /></button><button aria-label={`Delete ${product.name}`} onClick={() => void removeProduct(product.id)} className="rounded-md p-2 text-[var(--muted)] hover:bg-red-950/40 hover:text-red-300"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div>}\n        {!loading && totalCount > 0 && <div className="flex items-center justify-between border-t border-[var(--border)] px-5 py-4 text-xs text-[var(--muted)]"><span>{Math.min((page - 1) * 10 + 1, totalCount)}–{Math.min(page * 10, totalCount)} of {totalCount} products</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(value => value - 1)} className="rounded-md border border-[var(--border)] px-3 py-2 disabled:opacity-30">Previous</button><button disabled={page * 10 >= totalCount} onClick={() => setPage(value => value + 1)} className="rounded-md border border-[var(--border)] px-3 py-2 disabled:opacity-30">Next</button></div></div>}
      </div>
    </section>

    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12"><div className="mb-7"><p className="text-xs tracking-[.2em] text-[var(--muted)]">COMING MODULES</p><h2 className="mt-2 text-2xl font-semibold">Intelligence beyond inventory.</h2></div><div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{modules.map(({ icon: Icon, title, description }) => <article key={title} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><Icon size={20} className="text-[var(--accent)]" /><h3 className="mt-4 text-sm font-medium">{title}</h3><p className="mt-2 text-xs leading-6 text-[var(--muted)]">{description}</p></article>)}</div></section>
    <footer className="mx-auto max-w-7xl border-t border-[var(--border)] py-6 text-xs text-[var(--muted)]">SHOPGENIUS AI · DEVELOPMENT BUILD 0.4.0</footer>
  </main>;
}
