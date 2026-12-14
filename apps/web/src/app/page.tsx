"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
type Summary = { total_products: number; total_units: number; inventory_value: string; low_stock_products: number; total_orders: number; pending_orders: number; cancelled_orders: number; fulfilled_revenue: string; paid_orders: number; paid_revenue: string };
type Review = { id: number; product_id: number | null; reviewer_name: string; rating: number; title: string; body: string; sentiment: "positive" | "neutral" | "negative"; source: string; created_at: string };
type ReviewInsights = { total_reviews: number; average_rating: number; sentiment: { positive: number; neutral: number; negative: number }; top_positive_themes: { term: string; mentions: number }[]; top_negative_themes: { term: string; mentions: number }[]; sentiment_method: string };
type Recommendation = { product: Product; relevance_score: number; reasons: string[] };
type Workspace = { id: number; name: string; slug: string; role: string };
type PendingInvitation = { id: number; invited_email: string; role: string; expires_at: string };
type ShopifyStatus = { connected: boolean; shop_domain: string | null; last_synced_at: string | null; configured: boolean };
type SalesAnalytics = { period_days: number; daily_revenue: { date: string; revenue: string }[]; top_products: { name: string; units_sold: number; revenue: string }[] };
type SupportTurn = { role: "user" | "assistant"; content: string };
type StoreOrder = { id: number; order_number: string; source: string; customer_name: string; customer_email: string | null; status: "pending" | "fulfilled" | "cancelled"; payment_status: "unpaid" | "checkout_pending" | "paid" | "failed"; stripe_checkout_url?: string | null; subtotal: string; created_at: string; items: { id: number; product_name: string; sku: string; quantity: number; unit_price: string; line_total: string }[] };
const modules = [
  { icon: ChartNoAxesCombined, title: "Advanced analytics", description: "Sales, revenue, conversion and customer cohort reporting once order data is connected." },
  { icon: Boxes, title: "Shopify integration", description: "OAuth, catalogue sync, inventory sync and webhook processing." },
  { icon: MessageSquareText, title: "Order-aware support", description: "Connect orders, shipping, refunds and store policy knowledge with verified permissions." },
  { icon: Bot, title: "Team workspaces", description: "Invitations, role management and workspace switching." },
];

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [inviteToken, setInviteToken] = useState("");
  const [acceptToken, setAcceptToken] = useState("");
  const [pendingInvitations, setPendingInvitations] = useState<PendingInvitation[]>([]);
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [authNotice, setAuthNotice] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [authForm, setAuthForm] = useState({ email: "", password: "", full_name: "", workspace_name: "" });
  const [analytics, setAnalytics] = useState<SalesAnalytics>({ period_days: 30, daily_revenue: [], top_products: [] });
  const [summary, setSummary] = useState<Summary>({ total_products: 0, total_units: 0, inventory_value: "0", low_stock_products: 0, total_orders: 0, pending_orders: 0, cancelled_orders: 0, fulfilled_revenue: "0", paid_orders: 0, paid_revenue: "0" });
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
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewInsights, setReviewInsights] = useState<ReviewInsights | null>(null);
  const [reviewCsv, setReviewCsv] = useState<File | null>(null);
  const [reviewForm, setReviewForm] = useState({ product_id: "", reviewer_name: "", rating: "5", title: "", body: "" });
  const [reviewError, setReviewError] = useState("");
  const [reviewAiSummary, setReviewAiSummary] = useState<string>("");
  const [contentSavedMessage, setContentSavedMessage] = useState("");
  const [assistantQuery, setAssistantQuery] = useState("");
  const [assistantCategory, setAssistantCategory] = useState("");
  const [assistantBudget, setAssistantBudget] = useState("");
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<Product[]>([]);
  const [compareError, setCompareError] = useState("");
  const [assistantError, setAssistantError] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [contentProductId, setContentProductId] = useState("");
  const [contentTone, setContentTone] = useState("professional");
  const [contentKeywords, setContentKeywords] = useState("");
  const [generatedContent, setGeneratedContent] = useState<{title:string;short_description:string;long_description:string;seo_title:string;meta_description:string;bullet_points:string[];provider:string} | null>(null);
  const [contentError, setContentError] = useState("");
  const [supportQuestion, setSupportQuestion] = useState("");
  const [supportHistory, setSupportHistory] = useState<SupportTurn[]>([]);
  const [supportOrderNumber, setSupportOrderNumber] = useState("");
  const [supportCustomerEmail, setSupportCustomerEmail] = useState("");
  const [supportAnswer, setSupportAnswer] = useState<{answer:string;sources:string[];provider:string} | null>(null);
  const [supportError, setSupportError] = useState("");
  const [supportLoading, setSupportLoading] = useState(false);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [orderForm, setOrderForm] = useState({ customer_name: "", customer_email: "", product_id: "", quantity: "1" });
  const [orderError, setOrderError] = useState("");
  const [orderSaving, setOrderSaving] = useState(false);
  const refreshPromise = useRef<Promise<string | null> | null>(null);
  const [shopDomain, setShopDomain] = useState("");
  const [shopifyStatus, setShopifyStatus] = useState<ShopifyStatus | null>(null);
  const [shopifyError, setShopifyError] = useState("");
  const [shopifyBusy, setShopifyBusy] = useState(false);

  useEffect(() => { const saved = window.localStorage.getItem("shopgenius_access_token"); const savedWorkspace = window.localStorage.getItem("shopgenius_workspace_id"); const query = new URLSearchParams(window.location.search); const emailToken = query.get("token"); const passwordToken = query.get("reset_token"); if (emailToken) { setVerifyToken(emailToken); setAuthMode("login"); } if (passwordToken) { setResetToken(passwordToken); setAuthMode("login"); } if (query.get("shopify") === "connected") setAuthNotice(query.get("webhooks") === "ok" ? "Shopify connected and webhooks registered. Run product and order sync below." : "Shopify connected, but webhook registration needs review in your Shopify app settings."); if (query.get("payment") === "success") setAuthNotice("Payment submitted. The order will update after Stripe confirms the signed webhook; refresh orders in a moment."); if (query.get("payment") === "cancelled") setAuthNotice("Checkout was cancelled. The order remains pending and can be checked out again."); if (saved) setToken(saved); if (savedWorkspace) setSelectedWorkspaceId(savedWorkspace); if (!saved) { void fetch(`${API_URL}/api/v1/auth/refresh`, { method: "POST", credentials: "include" }).then(async response => { if (response.ok) { const body = await response.json(); window.localStorage.setItem("shopgenius_access_token", body.access_token); setToken(body.access_token); } }).finally(() => setAuthReady(true)); } else setAuthReady(true); }, []);

  const apiFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    const currentToken = token || window.localStorage.getItem("shopgenius_access_token") || "";
    if (currentToken) headers.set("Authorization", `Bearer ${currentToken}`);
    const request = () => fetch(input, { ...init, headers, credentials: "include" });
    const response = await request();
    if (response.status !== 401 || String(input).includes("/api/v1/auth/")) return response;
    if (!refreshPromise.current) {
      refreshPromise.current = fetch(`${API_URL}/api/v1/auth/refresh`, { method: "POST", credentials: "include" })
        .then(async refreshed => refreshed.ok ? (await refreshed.json()).access_token as string : null)
        .catch(() => null)
        .finally(() => { refreshPromise.current = null; });
    }
    const refreshedToken = await refreshPromise.current;
    if (!refreshedToken) return response;
    window.localStorage.setItem("shopgenius_access_token", refreshedToken);
    setToken(refreshedToken);
    headers.set("Authorization", `Bearer ${refreshedToken}`);
    return request();
  };

  useEffect(() => {
    setSupportHistory([]);
    setSupportAnswer(null);
    setComparison([]);
    setCompareIds([]);
  }, [selectedWorkspaceId]);

  const requestHeaders = (extra: Record<string, string> = {}) => ({ ...extra, Authorization: `Bearer ${token}`, ...(selectedWorkspaceId ? { "X-Workspace-ID": selectedWorkspaceId } : {}) });

  useEffect(() => {
    if (!authReady || !token) return;
    void apiFetch(`${API_URL}/api/v1/workspaces`, { headers: requestHeaders(), cache: "no-store" })
      .then(async response => { if (!response.ok) return; const rows: Workspace[] = await response.json(); setWorkspaces(rows); const stored = window.localStorage.getItem("shopgenius_workspace_id"); const valid = rows.some(row => String(row.id) === stored); if (!valid && rows[0]) { setSelectedWorkspaceId(String(rows[0].id)); window.localStorage.setItem("shopgenius_workspace_id", String(rows[0].id)); } })
      .catch(() => setWorkspaces([]));
  }, [authReady, token]);

  const loadData = useCallback(async () => {
    if (!token) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const [productResponse, summaryResponse] = await Promise.all([
        apiFetch(`${API_URL}/api/v1/products?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&page=${page}&page_size=10`, { cache: "no-store", headers: requestHeaders() }),
        apiFetch(`${API_URL}/api/v1/dashboard/summary`, { cache: "no-store", headers: requestHeaders() }),
      ]);
      if (!productResponse.ok || !summaryResponse.ok) throw new Error("Could not load store data. Check that the API is running.");
      setProducts(await productResponse.json());
      setTotalCount(Number(productResponse.headers.get("X-Total-Count") || 0));
      setSummary(await summaryResponse.json());
      const categoryResponse = await apiFetch(`${API_URL}/api/v1/products/categories`, { cache: "no-store", headers: requestHeaders() });
      if (categoryResponse.ok) setCategories(await categoryResponse.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [search, category, page, token, selectedWorkspaceId]);

  useEffect(() => { if (authReady && token) void loadData(); }, [authReady, token, loadData]);

  const loadAnalytics = useCallback(async () => {
    if (!token) return;
    try {
      const response = await apiFetch(`${API_URL}/api/v1/dashboard/analytics`, { headers: requestHeaders(), cache: "no-store" });
      if (response.ok) setAnalytics(await response.json());
    } catch { /* Analytics can be refreshed independently from the catalogue. */ }
  }, [token, selectedWorkspaceId]);

  useEffect(() => { if (authReady && token) void loadAnalytics(); }, [authReady, token, loadAnalytics]);


  const loadReviewData = useCallback(async () => {
    if (!token) return;
    try {
      const headers = requestHeaders();
      const [reviewsResponse, insightsResponse] = await Promise.all([
        apiFetch(`${API_URL}/api/v1/reviews?page=1&page_size=8`, { cache: "no-store", headers }),
        apiFetch(`${API_URL}/api/v1/reviews/insights`, { cache: "no-store", headers }),
      ]);
      if (!reviewsResponse.ok || !insightsResponse.ok) throw new Error("Could not load review insights.");
      setReviews(await reviewsResponse.json());
      setReviewInsights(await insightsResponse.json());
      setReviewError("");
    } catch (err) { setReviewError(err instanceof Error ? err.message : "Could not load review insights."); }
  }, [token, selectedWorkspaceId]);

  useEffect(() => { if (authReady && token) void loadReviewData(); }, [authReady, token, loadReviewData]);

  async function generateReviewSummary() {
    setReviewError(""); setReviewAiSummary("");
    try { const response = await apiFetch(`${API_URL}/api/v1/reviews/ai-summary`, { headers: requestHeaders(), cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Could not summarize reviews."); setReviewAiSummary(typeof body.summary === "string" ? body.summary : JSON.stringify(body.summary, null, 2)); }
    catch (err) { setReviewError(err instanceof Error ? err.message : "Could not summarize reviews."); }
  }
  async function saveGeneratedDraft() {
    if (!generatedContent) return;
    try { const response = await apiFetch(`${API_URL}/api/v1/ai/content/drafts`, { method: "POST", headers: requestHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ product_id: Number(contentProductId), title: generatedContent.title, channel: "product", content: generatedContent }) }); const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Could not save draft."); setContentSavedMessage("Draft saved to your content library."); }
    catch (err) { setContentError(err instanceof Error ? err.message : "Could not save draft."); }
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setReviewError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/reviews`, {
        method: "POST",
        headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ...reviewForm, product_id: reviewForm.product_id ? Number(reviewForm.product_id) : null, rating: Number(reviewForm.rating) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not save review.");
      setReviewForm({ product_id: "", reviewer_name: "", rating: "5", title: "", body: "" });
      await loadReviewData();
    } catch (err) { setReviewError(err instanceof Error ? err.message : "Could not save review."); }
    finally { setSaving(false); }
  }


  async function findRecommendations(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAssistantLoading(true); setAssistantError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/assistant/ai-recommendations`, {
        method: "POST",
        headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ query: assistantQuery, category: assistantCategory || null, max_price: assistantBudget ? Number(assistantBudget) : null, limit: 6 }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Product discovery failed.");
      setRecommendations(body.recommendations || []);
    } catch (err) { setAssistantError(err instanceof Error ? err.message : "Product discovery failed."); }
    finally { setAssistantLoading(false); }
  }


  async function compareProducts() {
    setCompareError(""); setComparison([]);
    try {
      const response = await apiFetch(`${API_URL}/api/v1/assistant/compare`, {
        method: "POST", headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ product_ids: compareIds.map(Number) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Product comparison failed.");
      setComparison(body.products || []);
    } catch (err) { setCompareError(err instanceof Error ? err.message : "Product comparison failed."); }
  }

  async function generateContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setContentError(""); setGeneratedContent(null);
    try {
      const response = await apiFetch(`${API_URL}/api/v1/ai/content`, {
        method: "POST",
        headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ product_id: Number(contentProductId), tone: contentTone, keywords: contentKeywords.split(",").map(value => value.trim()).filter(Boolean) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Content generation failed.");
      setGeneratedContent(body);
    } catch (err) { setContentError(err instanceof Error ? err.message : "Content generation failed."); }
    finally { setSaving(false); }
  }

  async function askSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSupportLoading(true); setSupportError(""); setSupportAnswer(null);
    try {
      const response = await apiFetch(`${API_URL}/api/v1/support/ask`, {
        method: "POST",
        headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ question: supportQuestion, order_number: supportOrderNumber || null, customer_email: supportCustomerEmail || null, history: supportHistory.slice(-10) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Support assistant failed.");
      setSupportHistory(current => [...current, { role: "user" as const, content: supportQuestion }, { role: "assistant" as const, content: body.answer }].slice(-10));
      setSupportAnswer(body);
      setSupportQuestion("");
    } catch (err) { setSupportError(err instanceof Error ? err.message : "Support assistant failed."); }
    finally { setSupportLoading(false); }
  }

  async function importReviewCsv() {
    if (!reviewCsv) return;
    setSaving(true); setReviewError("");
    try {
      const data = new FormData(); data.append("file", reviewCsv);
      const response = await apiFetch(`${API_URL}/api/v1/reviews/import.csv`, { method: "POST", headers: requestHeaders(), body: data });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Review CSV import failed.");
      setReviewError(`Import complete: ${body.created} added, ${body.skipped_duplicates} duplicates skipped, ${body.errors.length} invalid rows.`);
      setReviewCsv(null);
      await loadReviewData();
    } catch (err) { setReviewError(err instanceof Error ? err.message : "Review CSV import failed."); }
    finally { setSaving(false); }
  }



  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setInviteError(""); setInviteMessage(""); setInviteToken("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/workspaces/invitations`, {
        method: "POST", headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not create invitation.");
      setInviteToken(body.invitation_token);
      setInviteMessage(`Invitation created for ${body.invited_email}. Share the token securely; it expires ${new Date(body.expires_at).toLocaleString()}.`);
      setInviteEmail("");
      const list = await apiFetch(`${API_URL}/api/v1/workspaces/invitations`, { headers: requestHeaders(), cache: "no-store" });
      if (list.ok) setPendingInvitations(await list.json());
    } catch (err) { setInviteError(err instanceof Error ? err.message : "Could not create invitation."); }
    finally { setSaving(false); }
  }

  async function acceptInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setInviteError(""); setInviteMessage("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/workspaces/invitations/accept`, {
        method: "POST", headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ token: acceptToken }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not accept invitation.");
      setInviteMessage("Invitation accepted. Switch to the new workspace from the workspace selector.");
      setAcceptToken("");
      const rowsResponse = await apiFetch(`${API_URL}/api/v1/workspaces`, { headers: { Authorization: `Bearer ${token}` } });
      if (rowsResponse.ok) setWorkspaces(await rowsResponse.json());
    } catch (err) { setInviteError(err instanceof Error ? err.message : "Could not accept invitation."); }
    finally { setSaving(false); }
  }

  async function loadInvitations() {
    if (!token || !selectedWorkspaceId) return;
    const response = await apiFetch(`${API_URL}/api/v1/workspaces/invitations`, { headers: requestHeaders(), cache: "no-store" });
    if (response.ok) setPendingInvitations(await response.json());
    else setPendingInvitations([]);
  }



  const loadShopifyStatus = useCallback(async () => {
    if (!token) return;
    try {
      const response = await apiFetch(`${API_URL}/api/v1/integrations/shopify/status`, { headers: requestHeaders(), cache: "no-store" });
      if (response.ok) setShopifyStatus(await response.json());
    } catch { setShopifyError("Could not load Shopify connection status."); }
  }, [token, selectedWorkspaceId]);

  useEffect(() => { if (authReady && token) void loadShopifyStatus(); }, [authReady, token, loadShopifyStatus]);

  async function connectShopify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setShopifyBusy(true); setShopifyError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/integrations/shopify/connect?shop=${encodeURIComponent(shopDomain.trim())}`, { headers: requestHeaders() });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not start Shopify connection.");
      window.location.assign(body.authorization_url);
    } catch (err) { setShopifyError(err instanceof Error ? err.message : "Could not start Shopify connection."); setShopifyBusy(false); }
  }

  async function disconnectShopify() {
    if (!window.confirm("Disconnect this Shopify store? Imported products and orders will remain in this workspace.")) return;
    setShopifyBusy(true); setShopifyError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/integrations/shopify`, { method: "DELETE", headers: requestHeaders() });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not disconnect Shopify.");
      setShopifyStatus(current => current ? { ...current, connected: false, shop_domain: null, last_synced_at: null } : current);
      setShopifyError(body.message);
    } catch (err) { setShopifyError(err instanceof Error ? err.message : "Could not disconnect Shopify."); }
    finally { setShopifyBusy(false); }
  }

  async function syncShopify() {
    setShopifyBusy(true); setShopifyError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/integrations/shopify/sync`, { method: "POST", headers: requestHeaders() });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Shopify product sync failed.");
      const orderResponse = await apiFetch(`${API_URL}/api/v1/integrations/shopify/sync-orders`, { method: "POST", headers: requestHeaders() });
      const orderBody = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(orderBody.detail || "Products synced, but Shopify order sync failed.");
      setShopifyError(`Synced ${body.synced_variants} product variants and ${orderBody.synced_orders} orders from ${body.shop_domain}.`);
      await Promise.all([loadShopifyStatus(), loadData(), loadOrders(), loadAnalytics()]);
    } catch (err) { setShopifyError(err instanceof Error ? err.message : "Shopify sync failed."); }
    finally { setShopifyBusy(false); }
  }

  async function pushShopifyInventory() {
    setShopifyBusy(true); setShopifyError("");
    try { const response = await apiFetch(`${API_URL}/api/v1/integrations/shopify/push-inventory`, { method: "POST", headers: requestHeaders() }); const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Shopify inventory write-back failed."); setShopifyError(`Inventory synced: ${body.updated} updated, ${body.skipped} skipped. Review the Shopify location before using this in production.`); }
    catch (err) { setShopifyError(err instanceof Error ? err.message : "Shopify inventory write-back failed."); }
    finally { setShopifyBusy(false); }
  }

  const loadOrders = useCallback(async () => {
    if (!token) return;
    try {
      const response = await apiFetch(`${API_URL}/api/v1/orders?page=1&page_size=20`, { headers: requestHeaders(), cache: "no-store" });
      if (!response.ok) throw new Error("Could not load orders.");
      setOrders(await response.json()); setOrderError("");
    } catch (err) { setOrderError(err instanceof Error ? err.message : "Could not load orders."); }
  }, [token, selectedWorkspaceId]);

  useEffect(() => { if (authReady && token) void loadOrders(); }, [authReady, token, loadOrders]);

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setOrderSaving(true); setOrderError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/orders`, { method: "POST", headers: requestHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ customer_name: orderForm.customer_name, customer_email: orderForm.customer_email || null, items: [{ product_id: Number(orderForm.product_id), quantity: Number(orderForm.quantity) }] }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Could not create order.");
      setOrderForm({ customer_name: "", customer_email: "", product_id: "", quantity: "1" }); await Promise.all([loadOrders(), loadData()]);
    } catch (err) { setOrderError(err instanceof Error ? err.message : "Could not create order."); }
    finally { setOrderSaving(false); }
  }


  async function createPaymentCheckout(orderId: number) {
    setOrderError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/orders/${orderId}/checkout`, {
        method: "POST", headers: requestHeaders(),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not create checkout session.");
      if (body.checkout_url) window.location.assign(body.checkout_url);
    } catch (err) { setOrderError(err instanceof Error ? err.message : "Could not create checkout session."); }
  }

  async function changeOrderStatus(orderId: number, nextStatus: "fulfilled" | "cancelled") {
    setOrderError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/orders/${orderId}/status`, { method: "PATCH", headers: requestHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ status: nextStatus }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Could not update order.");
      await Promise.all([loadOrders(), loadData()]);
    } catch (err) { setOrderError(err instanceof Error ? err.message : "Could not update order."); }
  }



  async function resendEmailVerification() {
    setError(""); setAuthNotice("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/auth/email-verification/resend`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: authForm.email }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not resend verification email.");
      if (body.development_token) setVerifyToken(body.development_token);
      setAuthNotice(body.development_token ? "Development verification token: " + body.development_token : body.message);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not resend verification email."); }
  }

  async function confirmEmailVerification() {
    setError(""); setAuthNotice("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/auth/email-verification/confirm`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: verifyToken }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not verify email.");
      setAuthNotice(body.message); setVerifyToken("");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not verify email."); }
  }

  async function requestPasswordReset() {
    setError(""); setAuthNotice("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/auth/password-reset/request`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: authForm.email }), credentials: "include",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not request password reset.");
      setAuthNotice(body.development_token ? "Development reset token: " + body.development_token : body.message);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not request password reset."); }
  }

  async function confirmPasswordReset() {
    setError(""); setAuthNotice("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/auth/password-reset/confirm`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, new_password: resetPassword }), credentials: "include",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not reset password.");
      setAuthNotice(body.message); setResetToken(""); setResetPassword(""); setAuthMode("login");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not reset password."); }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/auth/${authMode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(authMode === "register" ? authForm : { email: authForm.email, password: authForm.password }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Authentication failed.");
      if (!body.access_token) {
        if (body.development_verification_token) setVerifyToken(body.development_verification_token);
        setAuthNotice(body.development_verification_token
          ? "Account created. Development email verification token: " + body.development_verification_token
          : "Account created. Verify your email before signing in.");
        setAuthMode("login");
        return;
      }
      if (body.development_verification_token) setAuthNotice("Development email verification token: " + body.development_verification_token);
      window.localStorage.setItem("shopgenius_access_token", body.access_token); setToken(body.access_token); if (body.workspace?.id) { const id = String(body.workspace.id); setSelectedWorkspaceId(id); window.localStorage.setItem("shopgenius_workspace_id", id); }
    } catch (err) { setError(err instanceof Error ? err.message : "Authentication failed."); }
    finally { setSaving(false); }
  }


  async function requestEmailVerification() {
    setError(""); setAuthNotice("");
    try {
      const response = await apiFetch(`${API_URL}/api/v1/auth/email-verification/request`, { method: "POST", headers: requestHeaders() });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Could not send verification email.");
      if (body.development_token) setVerifyToken(body.development_token);
      setAuthNotice(body.development_token ? "Development verification token: " + body.development_token : body.message);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not send verification email."); }
  }

  function signOut() { void apiFetch(`${API_URL}/api/v1/auth/logout`, { method: "POST", credentials: "include" }); window.localStorage.removeItem("shopgenius_access_token"); window.localStorage.removeItem("shopgenius_workspace_id"); setWorkspaces([]); setSelectedWorkspaceId(""); setToken(null); setProducts([]); setSummary({ total_products: 0, total_units: 0, inventory_value: "0", low_stock_products: 0, total_orders: 0, pending_orders: 0, cancelled_orders: 0, fulfilled_revenue: "0", paid_orders: 0, paid_revenue: "0" }); }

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
        headers: requestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ...form, price: Number(form.price), stock: Number(form.stock) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.detail || "Unable to save product.");
      }
      const savedProduct = await response.json();
      if (selectedImage) {
        const imageData = new FormData(); imageData.append("file", selectedImage);
        const imageResponse = await apiFetch(`${API_URL}/api/v1/products/${savedProduct.id}/image`, { method: "POST", headers: requestHeaders(), body: imageData });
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

  async function importCsv() {
    if (!csvFile) return;
    setSaving(true); setError("");
    try { const data = new FormData(); data.append("file", csvFile); const response = await apiFetch(`${API_URL}/api/v1/products/import.csv`, { method: "POST", headers: requestHeaders(), body: data }); const body = await response.json(); if (!response.ok) throw new Error(body.detail || "CSV import failed."); setError(`Import complete: ${body.created} created, ${body.skipped_duplicates} duplicate SKUs skipped, ${body.errors.length} invalid rows.`); setCsvFile(null); setPage(1); await loadData(); } catch (err) { setError(err instanceof Error ? err.message : "CSV import failed."); } finally { setSaving(false); }
  }

  async function exportCsv() {
    try { const response = await apiFetch(`${API_URL}/api/v1/catalogue/export.csv`, { headers: requestHeaders() }); if (!response.ok) throw new Error("CSV export failed."); const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "shopgenius-products.csv"; link.click(); URL.revokeObjectURL(url); } catch (err) { setError(err instanceof Error ? err.message : "CSV export failed."); }
  }

  async function removeProduct(id: number) {
    if (!window.confirm("Delete this product from your catalogue?")) return;
    try {
      const response = await apiFetch(`${API_URL}/api/v1/products/${id}`, { method: "DELETE", headers: requestHeaders() });
      if (!response.ok) throw new Error("Unable to delete product.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete product.");
    }
  }

  const currency = useMemo(() => new Intl.NumberFormat("en-US", { style: "currency", currency: (process.env.NEXT_PUBLIC_STORE_CURRENCY || "USD").toUpperCase() }), []);
  if (!authReady) return <main className="grid min-h-screen place-items-center text-sm text-[var(--muted)]">Loading ShopGenius AI...</main>;
  if (!token) return <main className="grid min-h-screen place-items-center px-5 py-12"><section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7"><div className="mb-8 flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"><Sparkles size={19} /></div><div><p className="font-semibold tracking-wide">SHOPGENIUS <span className="text-[var(--muted)]">AI</span></p><p className="text-xs text-[var(--muted)]">COMMERCE INTELLIGENCE</p></div></div><p className="text-xs tracking-[.2em] text-[var(--muted)]">YOUR STORE WORKSPACE</p><h1 className="mt-3 text-3xl font-semibold">{authMode === "register" ? "Create your account." : "Welcome back."}</h1><p className="mt-2 text-sm text-[var(--muted)]">{authMode === "register" ? "Start managing your store with ShopGenius AI." : "Sign in to continue to your workspace."}</p><form onSubmit={submitAuth} className="mt-7 grid gap-3">{authMode === "register" && <><input required minLength={2} placeholder="Full name" value={authForm.full_name} onChange={e => setAuthForm({ ...authForm, full_name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" /><input required minLength={2} placeholder="Store / workspace name" value={authForm.workspace_name} onChange={e => setAuthForm({ ...authForm, workspace_name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" /></>}<input required type="email" placeholder="Email address" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" /><input required minLength={authMode === "register" ? 10 : 1} type="password" placeholder={authMode === "register" ? "Password (at least 10 characters)" : "Password"} value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm" />{error && <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}<button disabled={saving} className="mt-2 rounded-lg bg-[var(--foreground)] px-4 py-3 text-sm font-semibold text-black disabled:opacity-60">{saving ? "Please wait..." : authMode === "register" ? "Create account" : "Sign in"}</button></form>{authNotice && <p role="status" className="mt-3 break-all rounded-lg border border-[var(--border)] p-3 text-xs text-[var(--muted)]">{authNotice}</p>}{authMode === "login" && <div className="mt-5 grid gap-2 border-t border-[var(--border)] pt-4"><button type="button" onClick={() => void resendEmailVerification()} className="text-left text-sm underline underline-offset-4">Resend verification email</button><p className="text-xs text-[var(--muted)]">Have an email verification token? Enter it below.</p><input value={verifyToken} onChange={e => setVerifyToken(e.target.value)} placeholder="Email verification token" className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><button type="button" disabled={!verifyToken} onClick={() => void confirmEmailVerification()} className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm disabled:opacity-40">Verify email address</button><p className="text-xs text-[var(--muted)]">Forgot your password? Enter your email above, then request a reset link.</p><button type="button" onClick={() => void requestPasswordReset()} className="text-left text-sm underline underline-offset-4">Send password reset instructions</button><input value={resetToken} onChange={e => setResetToken(e.target.value)} placeholder="Reset token" className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><input type="password" minLength={10} value={resetPassword} onChange={e => setResetPassword(e.target.value)} placeholder="New password (10+ characters)" className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><button type="button" disabled={!resetToken || resetPassword.length < 10} onClick={() => void confirmPasswordReset()} className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm disabled:opacity-40">Set new password</button></div>}<p className="mt-6 text-center text-sm text-[var(--muted)]">{authMode === "register" ? "Already have an account?" : "New to ShopGenius AI?"} <button onClick={() => { setError(""); setAuthMode(authMode === "register" ? "login" : "register"); }} className="font-medium text-[var(--foreground)] underline underline-offset-4">{authMode === "register" ? "Sign in" : "Create an account"}</button></p></section></main>;
  return <main className="min-h-screen px-5 py-7 md:px-10">
    <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-[var(--border)] pb-5">
      <a href="#" className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"><Sparkles size={19} /></div><div><p className="font-semibold tracking-wide">SHOPGENIUS <span className="text-[var(--muted)]">AI</span></p><p className="text-xs text-[var(--muted)]">COMMERCE INTELLIGENCE</p></div></a>
      <div className="flex items-center gap-2"><Link href="/store-settings" className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">Store settings</Link><Link href="/operations" className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">Order operations</Link><span className="hidden text-xs text-[var(--muted)] sm:inline">STORE WORKSPACE</span><button onClick={() => void requestEmailVerification()} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">Verify email</button><span className="size-2 rounded-full bg-emerald-400" /><button onClick={signOut} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">Sign out</button></div>
    </header>
    {authNotice && <p role="status" className="mx-auto mt-4 max-w-7xl break-all rounded-lg border border-[var(--border)] p-3 text-xs text-[var(--muted)]">{authNotice}</p>}

    <section className="mx-auto max-w-7xl py-10">
      <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-xs font-semibold tracking-[.22em] text-[var(--muted)]">OVERVIEW</p><h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">Your store, at a glance.</h1><p className="mt-2 text-sm text-[var(--muted)]">Manage your catalogue and keep an eye on inventory.</p></div><a href="http://localhost:8000/docs" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--accent)]">API docs <ArrowUpRight size={15} /></a></div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[["PRODUCTS", summary.total_products.toLocaleString()], ["UNITS IN STOCK", summary.total_units.toLocaleString()], ["INVENTORY VALUE", currency.format(Number(summary.inventory_value))], ["LOW STOCK ITEMS", summary.low_stock_products.toLocaleString()], ["TOTAL ORDERS", summary.total_orders.toLocaleString()], ["PENDING ORDERS", summary.pending_orders.toLocaleString()], ["CANCELLED ORDERS", summary.cancelled_orders.toLocaleString()], ["PAID ORDERS", summary.paid_orders.toLocaleString()], ["PAID REVENUE", currency.format(Number(summary.paid_revenue))]].map(([label, value]) => <div key={label} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-[10px] tracking-[.18em] text-[var(--muted)]">{label}</p><p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p></div>)}
      </div>


      <section className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4"><h2 className="font-semibold">Paid revenue trend</h2><p className="mt-1 text-xs text-[var(--muted)]">Daily confirmed payments · last 30 days</p></div>
          {analytics.daily_revenue.length === 0 ? <p className="py-8 text-center text-sm text-[var(--muted)]">No confirmed payments in this period yet.</p> : <div className="space-y-3">{analytics.daily_revenue.map(day => { const max = Math.max(...analytics.daily_revenue.map(item => Number(item.revenue)), 1); return <div key={day.date} className="grid grid-cols-[82px_1fr_auto] items-center gap-3 text-xs"><span className="text-[var(--muted)]">{day.date.slice(5)}</span><div className="h-2 overflow-hidden rounded-full bg-[var(--background)]"><div className="h-full rounded-full bg-[var(--foreground)]" style={{ width: `${Math.max(2, Number(day.revenue) / max * 100)}%` }} /></div><span className="tabular-nums">{currency.format(Number(day.revenue))}</span></div>; })}</div>}
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4"><h2 className="font-semibold">Top-selling products</h2><p className="mt-1 text-xs text-[var(--muted)]">Ranked by confirmed paid revenue</p></div>
          {analytics.top_products.length === 0 ? <p className="py-8 text-center text-sm text-[var(--muted)]">No paid product sales yet.</p> : <div className="space-y-4">{analytics.top_products.map((product, index) => <div key={product.name} className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm"><span className="mr-2 text-xs text-[var(--muted)]">{index + 1}.</span>{product.name}</p><p className="mt-1 text-xs text-[var(--muted)]">{product.units_sold} units sold</p></div><p className="shrink-0 text-sm font-semibold tabular-nums">{currency.format(Number(product.revenue))}</p></div>)}</div>}
        </div>
      </section>

      <div className="mt-10 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] p-5"><div><h2 className="font-semibold">Product catalogue</h2><p className="mt-1 text-xs text-[var(--muted)]">Create and manage your store products.</p></div><button onClick={() => { setEditingId(null); setForm({ name: "", sku: "", category: "General", price: "", stock: "0", description: "" }); setShowForm(!showForm); }} className="inline-flex items-center gap-2 rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black"><PackagePlus size={16} /> Add product</button></div>

        {showForm && <form onSubmit={createProduct} className="grid gap-3 border-b border-[var(--border)] p-5 sm:grid-cols-2 lg:grid-cols-3">
          <input required minLength={2} maxLength={160} placeholder="Product name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required minLength={2} maxLength={80} placeholder="SKU (unique)" value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required placeholder="Category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required type="number" min="0.01" step="0.01" placeholder="Price (USD)" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input required type="number" min="0" step="1" placeholder="Stock quantity" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setSelectedImage(e.target.files?.[0] || null)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" />
          <input placeholder="Short description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm outline-none focus:border-zinc-500" />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><button disabled={saving} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-60">{saving ? "Saving..." : editingId ? "Update product" : "Save product"}</button><button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm">Cancel</button></div>
        </form>}

        <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-4"><Search size={16} className="text-[var(--muted)]" /><input aria-label="Search products" placeholder="Search by product, SKU or category..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--muted)]" /><select aria-label="Filter by category" value={category} onChange={e => { setCategory(e.target.value); setPage(1); }} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"><option value="">All categories</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select><button onClick={exportCsv} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Export CSV</button><label className="cursor-pointer rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Choose CSV<input type="file" accept=".csv,text/csv" className="hidden" onChange={e => setCsvFile(e.target.files?.[0] || null)} /></label><button onClick={() => void importCsv()} disabled={!csvFile || saving} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs disabled:opacity-40">Import CSV</button></div>
        {error && <p role="alert" className="m-5 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}
        {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[var(--muted)]"><LoaderCircle className="animate-spin" size={17} /> Loading catalogue...</div> : products.length === 0 ? <div className="p-12 text-center"><Boxes className="mx-auto text-[var(--muted)]" size={25} /><p className="mt-3 text-sm font-medium">No products found</p><p className="mt-1 text-xs text-[var(--muted)]">Add your first product to populate the catalogue.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-[10px] tracking-[.15em] text-[var(--muted)]"><tr><th className="px-5 py-3 font-medium">PRODUCT</th><th className="px-5 py-3 font-medium">SKU</th><th className="px-5 py-3 font-medium">CATEGORY</th><th className="px-5 py-3 font-medium">PRICE</th><th className="px-5 py-3 font-medium">STOCK</th><th className="px-5 py-3 text-right font-medium">ACTION</th></tr></thead><tbody>{products.map(product => <tr key={product.id} className="border-t border-[var(--border)]"><td className="px-5 py-4"><div className="flex items-center gap-3">{product.image_url ? <div className="size-10 shrink-0 rounded-lg border border-[var(--border)] bg-cover bg-center" style={{ backgroundImage: `url(${API_URL}${product.image_url})` }} /> : <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)]"><Boxes size={15} className="text-[var(--muted)]" /></div>}<div><p className="font-medium">{product.name}</p><p className="mt-1 max-w-xs truncate text-xs text-[var(--muted)]">{product.description || "No description"}</p></div></div></td><td className="px-5 py-4 font-mono text-xs text-[var(--muted)]">{product.sku}</td><td className="px-5 py-4 text-[var(--muted)]">{product.category}</td><td className="px-5 py-4 tabular-nums">{currency.format(Number(product.price))}</td><td className="px-5 py-4"><span className={product.stock < 5 ? "text-amber-300" : "text-[var(--accent)]"}>{product.stock}</span></td><td className="px-5 py-4 text-right"><div className="flex justify-end gap-1"><button aria-label={`Edit ${product.name}`} onClick={() => beginEdit(product)} className="rounded-md p-2 text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-white"><Pencil size={15} /></button><button aria-label={`Delete ${product.name}`} onClick={() => void removeProduct(product.id)} className="rounded-md p-2 text-[var(--muted)] hover:bg-red-950/40 hover:text-red-300"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div>}
        {!loading && totalCount > 0 && <div className="flex items-center justify-between border-t border-[var(--border)] px-5 py-4 text-xs text-[var(--muted)]"><span>{Math.min((page - 1) * 10 + 1, totalCount)}–{Math.min(page * 10, totalCount)} of {totalCount} products</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(value => value - 1)} className="rounded-md border border-[var(--border)] px-3 py-2 disabled:opacity-30">Previous</button><button disabled={page * 10 >= totalCount} onClick={() => setPage(value => value + 1)} className="rounded-md border border-[var(--border)] px-3 py-2 disabled:opacity-30">Next</button></div></div>}
      </div>
    </section>


    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs tracking-[.2em] text-[var(--muted)]">CUSTOMER FEEDBACK</p><h2 className="mt-2 text-2xl font-semibold">Review intelligence</h2><p className="mt-2 text-sm text-[var(--muted)]">Track sentiment, ratings and recurring customer feedback.</p></div><label className="cursor-pointer rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Choose review CSV<input type="file" accept=".csv,text/csv" className="hidden" onChange={e => setReviewCsv(e.target.files?.[0] || null)} /></label><button onClick={() => void importReviewCsv()} disabled={!reviewCsv || saving} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs disabled:opacity-40">Import reviews</button></div>
      {reviewError && <p role="alert" className="mb-4 rounded-lg border border-amber-900/50 bg-amber-950/20 p-3 text-xs text-amber-200">{reviewError}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">TOTAL REVIEWS</p><p className="mt-2 text-2xl font-semibold tabular-nums">{reviewInsights?.total_reviews ?? "—"}</p></article>
        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">AVERAGE RATING</p><p className="mt-2 text-2xl font-semibold tabular-nums">{reviewInsights ? reviewInsights.average_rating.toFixed(2) : "—"} <span className="text-sm text-[var(--muted)]">/ 5</span></p></article>
        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">POSITIVE</p><p className="mt-2 text-2xl font-semibold text-emerald-300 tabular-nums">{reviewInsights?.sentiment.positive ?? "—"}</p></article>
        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">NEGATIVE</p><p className="mt-2 text-2xl font-semibold text-rose-300 tabular-nums">{reviewInsights?.sentiment.negative ?? "—"}</p></article>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <form onSubmit={submitReview} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><h3 className="text-sm font-semibold">Add customer review</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input placeholder="Reviewer name" value={reviewForm.reviewer_name} onChange={e => setReviewForm({ ...reviewForm, reviewer_name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" />
          <select aria-label="Rating" value={reviewForm.rating} onChange={e => setReviewForm({ ...reviewForm, rating: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm">{[5,4,3,2,1].map(value => <option key={value} value={value}>{value} / 5 stars</option>)}</select>
          <select aria-label="Related product" value={reviewForm.product_id} onChange={e => setReviewForm({ ...reviewForm, product_id: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm sm:col-span-2"><option value="">General store review</option>{products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select>
          <input placeholder="Review title" value={reviewForm.title} onChange={e => setReviewForm({ ...reviewForm, title: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm sm:col-span-2" />
          <textarea required minLength={3} maxLength={10000} placeholder="What did the customer say?" value={reviewForm.body} onChange={e => setReviewForm({ ...reviewForm, body: e.target.value })} className="min-h-24 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm sm:col-span-2" />
          <button disabled={saving} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50 sm:col-span-2">{saving ? "Saving..." : "Add review"}</button>
        </div></form>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><h3 className="text-sm font-semibold">Recent reviews</h3>{reviews.length === 0 ? <p className="py-10 text-center text-sm text-[var(--muted)]">No reviews yet. Add one or import a CSV.</p> : <div className="mt-3 divide-y divide-[var(--border)]">{reviews.map(review => <article key={review.id} className="py-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{review.title || "Customer review"} <span className="ml-1 text-xs text-[var(--muted)]">· {review.rating}/5</span></p><span className={`rounded-full px-2 py-1 text-[10px] uppercase tracking-wider ${review.sentiment === "positive" ? "bg-emerald-950/60 text-emerald-300" : review.sentiment === "negative" ? "bg-rose-950/60 text-rose-300" : "bg-zinc-800 text-zinc-300"}`}>{review.sentiment}</span></div><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{review.body}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{review.reviewer_name} · {review.source}</p></article>)}</div>}</div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2"><article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><h3 className="text-sm font-semibold">Positive mentions</h3><div className="mt-3 flex flex-wrap gap-2">{reviewInsights?.top_positive_themes.map(item => <span key={item.term} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs">{item.term} <span className="text-[var(--muted)]">×{item.mentions}</span></span>) || <p className="text-xs text-[var(--muted)]">No positive themes yet.</p>}</div></article><article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><h3 className="text-sm font-semibold">Issues mentioned</h3><div className="mt-3 flex flex-wrap gap-2">{reviewInsights?.top_negative_themes.map(item => <span key={item.term} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs">{item.term} <span className="text-[var(--muted)]">×{item.mentions}</span></span>) || <p className="text-xs text-[var(--muted)]">No negative themes yet.</p>}</div></article></div>
      <p className="mt-3 text-[10px] text-[var(--muted)]">Sentiment uses a transparent baseline; AI review summaries are generated separately from review evidence.</p><button type="button" onClick={() => void generateReviewSummary()} className="mt-3 rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Generate AI review summary</button>{reviewAiSummary && <pre className="mt-4 whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-6 text-[var(--muted)]">{reviewAiSummary}</pre>}
    </section>


    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12">
      <div className="mb-6"><p className="text-xs tracking-[.2em] text-[var(--muted)]">SHOPPING EXPERIENCE</p><h2 className="mt-2 text-2xl font-semibold">Product discovery assistant</h2><p className="mt-2 text-sm text-[var(--muted)]">Find relevant products from your own store catalogue using search intent, category and budget.</p></div>
      <form onSubmit={findRecommendations} className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-[1fr_180px_150px_auto]">
        <input required minLength={2} maxLength={300} placeholder="What are you looking for? e.g. wireless headphones" value={assistantQuery} onChange={e => setAssistantQuery(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" />
        <select aria-label="Assistant category" value={assistantCategory} onChange={e => setAssistantCategory(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"><option value="">Any category</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select>
        <input type="number" min="0.01" step="0.01" placeholder="Max budget" value={assistantBudget} onChange={e => setAssistantBudget(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" />
        <button disabled={assistantLoading} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">{assistantLoading ? "Searching..." : "Find products"}</button>
      </form>
      {assistantError && <p role="alert" className="mt-3 text-xs text-rose-300">{assistantError}</p>}
      {recommendations.length > 0 ? <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">{recommendations.map(item => <article key={item.product.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold">{item.product.name}</h3><p className="mt-1 text-xs text-[var(--muted)]">{item.product.category} · {item.product.sku}</p></div><span className="rounded-md border border-[var(--border)] px-2 py-1 text-[10px] text-[var(--muted)]">Match {item.relevance_score}</span></div><p className="mt-3 text-lg font-semibold tabular-nums">{currency.format(Number(item.product.price))}</p><ul className="mt-2 space-y-1">{item.reasons.map(reason => <li key={reason} className="text-xs leading-5 text-[var(--muted)]">• {reason}</li>)}</ul></article>)}</div> : assistantQuery && !assistantLoading && <p className="mt-4 text-sm text-[var(--muted)]">No recommendations yet. Submit a search to discover matching catalogue items.</p>}

      <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mb-3"><h3 className="text-sm font-semibold">Compare products</h3><p className="mt-1 text-xs text-[var(--muted)]">Choose two to four catalogue products to compare price, stock and product details.</p></div>
        <div className="flex flex-wrap gap-3"><select multiple value={compareIds} onChange={e => setCompareIds(Array.from(e.target.selectedOptions, option => option.value).slice(0, 4))} className="min-h-24 min-w-64 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm">{products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select><button type="button" disabled={compareIds.length < 2 || compareIds.length > 4} onClick={() => void compareProducts()} className="self-end rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm disabled:opacity-40">Compare selected</button></div>
        {compareError && <p role="alert" className="mt-3 text-xs text-rose-300">{compareError}</p>}
        {comparison.length > 0 && <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">{comparison.map(product => <article key={product.id} className="rounded-lg border border-[var(--border)] p-3"><p className="text-sm font-semibold">{product.name}</p><p className="mt-1 text-xs text-[var(--muted)]">{product.category} · {product.sku}</p><p className="mt-3 text-lg font-semibold">{currency.format(Number(product.price))}</p><p className="mt-1 text-xs text-[var(--muted)]">{product.stock} in stock</p><p className="mt-2 text-xs leading-5 text-[var(--muted)]">{product.description || "No description provided."}</p></article>)}</div>}
      </div>
      <p className="mt-3 text-[10px] text-[var(--muted)]">Product discovery uses transparent keyword-based retrieval; comparisons are based on saved catalogue attributes.</p>
    </section>


    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12">
      <div className="mb-6"><p className="text-xs tracking-[.2em] text-[var(--muted)]">AI CONTENT STUDIO</p><h2 className="mt-2 text-2xl font-semibold">Create product-ready copy</h2><p className="mt-2 text-sm text-[var(--muted)]">Generate descriptions and SEO fields from saved catalogue facts. Configure an AI provider in your environment first.</p></div>
      <form onSubmit={generateContent} className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-[1fr_180px_1fr_auto]">
        <select required aria-label="Product for content" value={contentProductId} onChange={e => setContentProductId(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"><option value="">Choose a product</option>{products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select>
        <select aria-label="Writing tone" value={contentTone} onChange={e => setContentTone(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"><option>professional</option><option>friendly</option><option>premium</option><option>minimal</option></select>
        <input placeholder="SEO keywords, comma separated" value={contentKeywords} onChange={e => setContentKeywords(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" />
        <button disabled={saving || !contentProductId} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">{saving ? "Generating..." : "Generate copy"}</button>
      </form>
      {contentError && <p role="alert" className="mt-3 text-xs text-rose-300">{contentError}</p>}
      {generatedContent && <article className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Generated with {generatedContent.provider}</p><h3 className="mt-2 text-lg font-semibold">{generatedContent.title}</h3><p className="mt-2 text-sm">{generatedContent.short_description}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{generatedContent.long_description}</p><div className="mt-4 grid gap-3 md:grid-cols-2"><div><p className="text-xs font-semibold">SEO title</p><p className="mt-1 text-sm text-[var(--muted)]">{generatedContent.seo_title}</p></div><div><p className="text-xs font-semibold">Meta description</p><p className="mt-1 text-sm text-[var(--muted)]">{generatedContent.meta_description}</p></div></div><ul className="mt-4 list-disc pl-5 text-sm text-[var(--muted)]">{generatedContent.bullet_points.map((point,i)=><li key={i}>{point}</li>)}</ul><p className="mt-3 text-[10px] text-[var(--muted)]">Review generated copy before publishing. It is not automatically saved to your product.</p><button type="button" onClick={() => void saveGeneratedDraft()} className="mt-4 rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Save to content library</button>{contentSavedMessage && <p className="mt-2 text-xs text-emerald-300">{contentSavedMessage}</p>}</article>}
    </section>

    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12">
      <div className="mb-6"><p className="text-xs tracking-[.2em] text-[var(--muted)]">STORE SUPPORT</p><h2 className="mt-2 text-2xl font-semibold">Catalogue-aware support assistant</h2><p className="mt-2 text-sm text-[var(--muted)]">Ask product questions or verify an order with its number and customer email. The assistant keeps recent conversation context while this dashboard session remains open.</p></div>
      {supportHistory.length > 0 && <div className="mb-4 space-y-2">{supportHistory.map((turn, index) => <div key={index} className={turn.role === "user" ? "ml-8 rounded-lg border border-[var(--border)] p-3 text-sm" : "mr-8 rounded-lg bg-[var(--surface)] p-3 text-sm"}><p className="mb-1 text-[10px] uppercase tracking-wide text-[var(--muted)]">{turn.role}</p><p className="whitespace-pre-wrap leading-6">{turn.content}</p></div>)}<button type="button" onClick={() => { setSupportHistory([]); setSupportAnswer(null); }} className="text-xs text-[var(--muted)] underline">Clear conversation</button></div>}
      <form onSubmit={askSupport} className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-2"><input required minLength={2} maxLength={2000} placeholder="Ask about price, availability or an order..." value={supportQuestion} onChange={e => setSupportQuestion(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm md:col-span-2" /><input placeholder="Order number (optional)" value={supportOrderNumber} onChange={e => setSupportOrderNumber(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><input type="email" placeholder="Customer email (required with order number)" value={supportCustomerEmail} onChange={e => setSupportCustomerEmail(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><button disabled={supportLoading} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50 md:col-span-2">{supportLoading ? "Thinking..." : "Ask assistant"}</button></form>
      {supportError && <p role="alert" className="mt-3 text-xs text-rose-300">{supportError}</p>}
      {supportAnswer && <p className="mt-3 text-[10px] text-[var(--muted)]">Source SKUs: {supportAnswer.sources.join(", ") || "No catalogue match"} · {supportAnswer.provider}</p>}
    </section>



    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs tracking-[.2em] text-[var(--muted)]">ORDER MANAGEMENT</p><h2 className="mt-2 text-2xl font-semibold">Store orders</h2><p className="mt-2 text-sm text-[var(--muted)]">Create manual orders, reserve stock and track fulfilment. Use Order operations for shipment tracking and Stripe refunds.</p></div><button type="button" onClick={() => void loadOrders()} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Refresh orders</button></div>
      {workspaces.find(workspace => String(workspace.id) === selectedWorkspaceId && ["owner","admin"].includes(workspace.role)) && <form onSubmit={createOrder} className="mb-5 grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-2 lg:grid-cols-5"><input required minLength={2} placeholder="Customer name" value={orderForm.customer_name} onChange={e => setOrderForm({ ...orderForm, customer_name: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><input type="email" placeholder="Customer email (optional)" value={orderForm.customer_email} onChange={e => setOrderForm({ ...orderForm, customer_email: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><select required value={orderForm.product_id} onChange={e => setOrderForm({ ...orderForm, product_id: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"><option value="">Choose product</option>{products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku} · {product.stock} in stock</option>)}</select><input required type="number" min="1" step="1" value={orderForm.quantity} onChange={e => setOrderForm({ ...orderForm, quantity: e.target.value })} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><button disabled={orderSaving || products.length === 0} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">{orderSaving ? "Creating..." : "Create order"}</button></form>}
      {orderError && <p role="alert" className="mb-3 text-xs text-rose-300">{orderError}</p>}
      <div className="space-y-3">{orders.length === 0 ? <div className="rounded-xl border border-dashed border-[var(--border)] p-7 text-center text-sm text-[var(--muted)]">No orders yet. Create a manual order to start tracking fulfilment.</div> : orders.map(order => <article key={order.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold">{order.order_number} <span className="ml-2 rounded-full border border-[var(--border)] px-2 py-1 text-[10px] font-normal uppercase tracking-wide">{order.status}</span></p><p className="mt-1 text-xs text-[var(--muted)]">{order.customer_name}{order.customer_email ? ` · ${order.customer_email}` : ""} · {new Date(order.created_at).toLocaleDateString()}</p></div><div className="text-right"><p className="text-sm font-semibold tabular-nums">{currency.format(Number(order.subtotal))}</p><p className="mt-1 text-[10px] uppercase tracking-wide text-[var(--muted)]">Payment: {order.payment_status.replace("_", " ")}</p></div></div><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--muted)]">{order.items.map(item => `${item.product_name} × ${item.quantity}`).join(" · ")}</p>{order.status === "pending" && workspaces.find(workspace => String(workspace.id) === selectedWorkspaceId && ["owner","admin"].includes(workspace.role)) && <div className="flex flex-wrap gap-2">{order.payment_status !== "paid" && <button type="button" onClick={() => void createPaymentCheckout(order.id)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs">Create Stripe checkout</button>}<button type="button" onClick={() => void changeOrderStatus(order.id, "fulfilled")} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs">Mark fulfilled</button><button type="button" onClick={() => { if (window.confirm("Cancel this order and restore its reserved stock?")) void changeOrderStatus(order.id, "cancelled"); }} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-rose-300">Cancel</button></div>}</div></article>)}</div>
    </section>


    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12">
      <div className="mb-5"><p className="text-xs tracking-[.2em] text-[var(--muted)]">STORE INTEGRATION</p><h2 className="mt-2 text-2xl font-semibold">Shopify connection</h2><p className="mt-2 text-sm text-[var(--muted)]">Connect a Shopify store using OAuth, then sync its products and variants into this workspace.</p></div>
      {shopifyStatus?.connected ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><div><p className="text-sm font-semibold">{shopifyStatus.shop_domain}</p><p className="mt-1 text-xs text-[var(--muted)]">Connected · Last sync: {shopifyStatus.last_synced_at ? new Date(shopifyStatus.last_synced_at).toLocaleString() : "Never"}</p></div><div className="flex gap-2"><button type="button" disabled={shopifyBusy} onClick={() => void syncShopify()} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">{shopifyBusy ? "Syncing..." : "Sync products + orders"}</button><button type="button" disabled={shopifyBusy} onClick={() => void pushShopifyInventory()} className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-xs">Push inventory</button><button type="button" disabled={shopifyBusy} onClick={() => void disconnectShopify()} className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-xs">Disconnect</button></div></div> : <form onSubmit={connectShopify} className="flex flex-wrap gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><input required pattern="[A-Za-z0-9][A-Za-z0-9-]*\.myshopify\.com" placeholder="your-store.myshopify.com" value={shopDomain} onChange={e => setShopDomain(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><button disabled={shopifyBusy || !shopifyStatus?.configured} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">{shopifyBusy ? "Connecting..." : "Connect Shopify"}</button></form>}
      {shopifyError && <p role="status" className="mt-3 text-xs text-[var(--muted)]">{shopifyError}</p>}
      {shopifyStatus && !shopifyStatus.configured && <p className="mt-3 text-xs text-[var(--muted)]">Add SHOPIFY_API_KEY, SHOPIFY_API_SECRET and a public HTTPS APP_URL to enable OAuth.</p>}
    </section>

    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-10">
      <div className="mb-5"><p className="text-xs tracking-[.2em] text-[var(--muted)]">TEAM ACCESS</p><h2 className="mt-2 text-xl font-semibold">Invite teammates</h2><p className="mt-2 text-sm text-[var(--muted)]">Owners and admins can issue seven-day, single-use invitation tokens. Email delivery is not configured, so share tokens privately.</p></div>
      {workspaces.find(workspace => String(workspace.id) === selectedWorkspaceId && ["owner","admin"].includes(workspace.role)) && <form onSubmit={createInvitation} className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-[1fr_160px_auto]"><input type="email" required placeholder="Teammate email address" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><select value={inviteRole} onChange={e => setInviteRole(e.target.value as "member" | "admin")} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"><option value="member">Member</option><option value="admin">Admin</option></select><button disabled={saving} className="rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">Create invitation</button></form>}
      {inviteToken && <div className="mt-3 rounded-xl border border-[var(--border)] p-4"><p className="text-xs font-semibold">One-time invitation token</p><code className="mt-2 block break-all text-xs text-[var(--muted)]">{inviteToken}</code><button type="button" onClick={() => void navigator.clipboard.writeText(inviteToken)} className="mt-3 text-xs underline">Copy token</button></div>}
      <form onSubmit={acceptInvitation} className="mt-3 flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row"><input required minLength={20} placeholder="Paste an invitation token to join a workspace" value={acceptToken} onChange={e => setAcceptToken(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm" /><button disabled={saving} className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm">Accept invitation</button></form>
      {inviteMessage && <p className="mt-3 text-xs text-emerald-300">{inviteMessage}</p>}{inviteError && <p role="alert" className="mt-3 text-xs text-rose-300">{inviteError}</p>}
      {workspaces.find(workspace => String(workspace.id) === selectedWorkspaceId && ["owner","admin"].includes(workspace.role)) && <div className="mt-4"><button type="button" onClick={() => void loadInvitations()} className="text-xs underline">Refresh pending invitations</button><ul className="mt-2 space-y-2">{pendingInvitations.map(invitation => <li key={invitation.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs"><span>{invitation.invited_email} · {invitation.role}</span><span className="text-[var(--muted)]">Expires {new Date(invitation.expires_at).toLocaleDateString()}</span></li>)}</ul></div>}
    </section>

    {workspaces.length > 1 && <section className="mx-auto max-w-7xl border-b border-[var(--border)] py-4"><label htmlFor="workspace-switcher" className="mr-3 text-xs text-[var(--muted)]">ACTIVE WORKSPACE</label><select id="workspace-switcher" value={selectedWorkspaceId} onChange={event => { const id = event.target.value; setSelectedWorkspaceId(id); window.localStorage.setItem("shopgenius_workspace_id", id); setPage(1); }} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">{workspaces.map(workspace => <option key={workspace.id} value={workspace.id}>{workspace.name} · {workspace.role}</option>)}</select></section>}
    <section className="mx-auto max-w-7xl border-t border-[var(--border)] py-12"><div className="mb-7"><p className="text-xs tracking-[.2em] text-[var(--muted)]">NEXT EXPANSIONS</p><h2 className="mt-2 text-2xl font-semibold">Integrations and operations.</h2></div><div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{modules.map(({ icon: Icon, title, description }) => <article key={title} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"><Icon size={20} className="text-[var(--accent)]" /><h3 className="mt-4 text-sm font-medium">{title}</h3><p className="mt-2 text-xs leading-6 text-[var(--muted)]">{description}</p></article>)}</div></section>
    <footer className="mx-auto max-w-7xl border-t border-[var(--border)] py-6 text-xs text-[var(--muted)]">SHOPGENIUS AI · DEVELOPMENT BUILD 0.8.0</footer>
  </main>;
}
