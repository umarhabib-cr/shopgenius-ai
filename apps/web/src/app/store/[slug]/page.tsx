"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ShoppingBag, MessageCircle, Send, ArrowLeft, Plus, Minus } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
type Product = { id:number; name:string; sku:string; description:string; category:string; price:string; stock:number; image_url:string|null };
type Store = { name:string; tagline:string; description:string; logo_url:string|null; currency:string; slug:string };
type Cart = { items:{product_id:number;name:string;sku:string;image_url:string|null;unit_price:string;quantity:number;stock:number;line_total:string}[]; subtotal:string; currency:string };
type Message = { role:string; content:string };

export default function PublicStorePage() {
  const params = useParams<{slug:string}>();
  const slug = params.slug;
  const [store,setStore] = useState<Store|null>(null);
  const [products,setProducts] = useState<Product[]>([]);
  const [cart,setCart] = useState<Cart>({items:[],subtotal:"0",currency:"USD"});
  const [cartToken,setCartToken] = useState("");
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [customerName,setCustomerName] = useState("");
  const [customerEmail,setCustomerEmail] = useState("");
  const [checkoutBusy,setCheckoutBusy] = useState(false);
  const [orderMessage,setOrderMessage] = useState("");
  const [conversationToken,setConversationToken] = useState("");
  const [question,setQuestion] = useState("");
  const [messages,setMessages] = useState<Message[]>([]);
  const [supportBusy,setSupportBusy] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
      try {
        const response = await fetch(`${API}/api/v1/public/stores/${slug}`);
        const body = await response.json();
        if (!response.ok) throw new Error(body.detail || "This storefront is unavailable.");
        if (!active) return;
        setStore(body.store); setProducts(body.products || []);
        const paymentState = new URLSearchParams(window.location.search).get("payment");
        const returnedOrder = new URLSearchParams(window.location.search).get("order");
        if (paymentState === "success") setOrderMessage("Payment submitted for " + (returnedOrder || "your order") + ". The store is confirming the payment securely.");
        if (paymentState === "cancelled") setOrderMessage("Checkout was cancelled. Your store team can help you complete the order.");
        const key = `shopgenius_cart_${slug}`;
        let token = window.localStorage.getItem(key) || "";
        if (token) {
          const existing = await fetch(`${API}/api/v1/public/stores/${slug}/carts/${token}`);
          if (!existing.ok) token = "";
          else if (active) setCart(await existing.json());
        }
        if (!token) {
          const created = await fetch(`${API}/api/v1/public/stores/${slug}/carts`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({})});
          const result = await created.json();
          if (!created.ok) throw new Error(result.detail || "Could not start your cart.");
          token = result.cart_token; window.localStorage.setItem(key,token);
          if (active) setCart(result.cart);
        }
        if (active) setCartToken(token);
        const savedSupportToken = window.localStorage.getItem("shopgenius_support_" + slug);
        if (savedSupportToken) {
          const supportResponse = await fetch(API + "/api/v1/public/stores/" + slug + "/support/conversations/" + savedSupportToken);
          if (supportResponse.ok) {
            const supportBody = await supportResponse.json();
            if (active) { setConversationToken(savedSupportToken); setMessages(supportBody.messages || []); }
          } else {
            window.localStorage.removeItem("shopgenius_support_" + slug);
          }
        }
      } catch (err) { if (active) setError(err instanceof Error ? err.message : "Could not load store."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  },[slug]);

  async function add(productId:number) {
    if (!cartToken) return;
    setError("");
    const response = await fetch(`${API}/api/v1/public/stores/${slug}/carts/${cartToken}/items`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product_id:productId,quantity:1})});
    const body = await response.json();
    if (!response.ok) { setError(body.detail || "Could not add product."); return; }
    setCart(body);
  }
  async function change(productId:number,quantity:number) {
    if (!cartToken) return;
    const response = quantity < 1
      ? await fetch(`${API}/api/v1/public/stores/${slug}/carts/${cartToken}/items/${productId}`,{method:"DELETE"})
      : await fetch(`${API}/api/v1/public/stores/${slug}/carts/${cartToken}/items/${productId}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({product_id:productId,quantity})});
    const body = await response.json();
    if (!response.ok) { setError(body.detail || "Could not update cart."); return; }
    setCart(body);
  }
  async function checkout(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setCheckoutBusy(true); setError(""); setOrderMessage("");
    try {
      const response = await fetch(`${API}/api/v1/public/stores/${slug}/carts/${cartToken}/checkout`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({customer_name:customerName,customer_email:customerEmail})});
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Checkout failed.");
      if (body.checkout_url) window.location.assign(body.checkout_url);
      else setOrderMessage(`Order ${body.order_number} created. The store will contact you to complete payment.`);
      setCart({items:[],subtotal:"0",currency:store?.currency || "USD"});
    } catch(err) { setError(err instanceof Error ? err.message : "Checkout failed."); }
    finally { setCheckoutBusy(false); }
  }
  async function sendQuestion(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!question.trim()) return; setSupportBusy(true); setError("");
    try {
      let token = conversationToken;
      if (!token) {
        const response = await fetch(`${API}/api/v1/public/stores/${slug}/support/conversations`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,customer_name:customerName || "Shopper",customer_email:customerEmail || null})});
        const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Support request failed.");
        token = body.conversation_token; setConversationToken(token); window.localStorage.setItem("shopgenius_support_" + slug, token); setMessages(body.messages || []);
      } else {
        const response = await fetch(`${API}/api/v1/public/stores/${slug}/support/conversations/${token}/messages`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question})});
        const body = await response.json(); if (!response.ok) throw new Error(body.detail || "Support request failed.");
        setMessages(body.messages || []);
      }
      setQuestion("");
    } catch(err) { setError(err instanceof Error ? err.message : "Support request failed."); }
    finally { setSupportBusy(false); }
  }
  const money = (value:string) => new Intl.NumberFormat(undefined,{style:"currency",currency:store?.currency || "USD"}).format(Number(value));
  const assetUrl = (path:string|null) => path ? (path.startsWith("http") ? path : API + path) : "";

  if (loading) return <main className="min-h-screen bg-[#090a0c] p-10 text-[#d8dadd]">Loading storefront…</main>;
  if (!store) return <main className="min-h-screen bg-[#090a0c] p-10 text-[#d8dadd]"><h1 className="text-2xl">Store unavailable</h1><p className="mt-3 text-sm text-[#92979f]">{error}</p><Link href="/" className="mt-5 inline-block underline">Back to ShopGenius AI</Link></main>;

  return <main className="min-h-screen bg-[#090a0c] text-[#e6e7e9]">
    <header className="border-b border-[#272a30] bg-[#101216]"><div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
      <Link href="/" className="flex items-center gap-2 text-xs text-[#a4a9b1]"><ArrowLeft size={15}/> ShopGenius</Link>
      <div className="flex items-center gap-2 text-sm"><ShoppingBag size={17}/>{cart.items.reduce((sum,item)=>sum+item.quantity,0)} items</div>
    </div></header>
    <section className="mx-auto max-w-7xl px-6 py-14">
      <div className="mb-12 max-w-3xl">{store.logo_url && <img src={assetUrl(store.logo_url)} alt="" className="mb-5 h-14 max-w-48 object-contain"/>}<p className="text-xs tracking-[.24em] text-[#969ca5]">OFFICIAL STORE</p><h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{store.name}</h1>{store.tagline && <p className="mt-3 text-lg text-[#b4b8bf]">{store.tagline}</p>}{store.description && <p className="mt-4 max-w-2xl text-sm leading-7 text-[#92979f]">{store.description}</p>}</div>
      {error && <p role="alert" className="mb-5 rounded-lg border border-rose-900/60 bg-rose-950/20 p-3 text-sm text-rose-200">{error}</p>}
      {orderMessage && <p className="mb-5 rounded-lg border border-emerald-900/60 p-3 text-sm text-emerald-200">{orderMessage}</p>}
      <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
        <section><div className="mb-5 flex items-end justify-between"><div><p className="text-xs tracking-[.2em] text-[#92979f]">THE COLLECTION</p><h2 className="mt-2 text-2xl font-semibold">Shop products</h2></div><span className="text-xs text-[#92979f]">{products.length} available</span></div>
          {products.length===0 ? <p className="rounded-xl border border-dashed border-[#30343b] p-8 text-sm text-[#92979f]">No products are currently available.</p> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{products.map(product=><article key={product.id} className="overflow-hidden rounded-xl border border-[#282c33] bg-[#111419]">
            <div className="aspect-[4/3] bg-[#1a1e24]">{product.image_url ? <img src={assetUrl(product.image_url)} alt={product.name} className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-xs tracking-widest text-[#555c66]">SHOPGENIUS</div>}</div>
            <div className="p-4"><p className="text-[10px] tracking-widest text-[#858c96]">{product.category}</p><h3 className="mt-2 font-medium">{product.name}</h3><p className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-[#969ca5]">{product.description}</p><div className="mt-4 flex items-center justify-between"><span className="font-semibold">{money(product.price)}</span><button onClick={()=>void add(product.id)} className="rounded-lg border border-[#555b65] px-3 py-2 text-xs hover:bg-[#252a31]">Add to cart</button></div><p className="mt-2 text-[10px] text-[#7f8791]">{product.stock} in stock</p></div>
          </article>)}</div>}
        </section>
        <aside className="space-y-5">
          <section className="rounded-xl border border-[#2b2f36] bg-[#111419] p-5"><h2 className="flex items-center gap-2 font-semibold"><ShoppingBag size={17}/> Your cart</h2>
            {cart.items.length===0 ? <p className="py-7 text-sm text-[#92979f]">Your cart is empty.</p> : <div className="mt-4 space-y-4">{cart.items.map(item=><div key={item.product_id} className="flex gap-3 border-b border-[#282c33] pb-3"><div className="min-w-0 flex-1"><p className="text-sm">{item.name}</p><p className="mt-1 text-xs text-[#92979f]">{money(item.unit_price)}</p><div className="mt-2 flex items-center gap-3"><button aria-label="Decrease quantity" onClick={()=>void change(item.product_id,item.quantity-1)}><Minus size={13}/></button><span className="text-xs">{item.quantity}</span><button aria-label="Increase quantity" onClick={()=>void change(item.product_id,item.quantity+1)}><Plus size={13}/></button></div></div><p className="text-sm tabular-nums">{money(item.line_total)}</p></div>)}</div>}
            <div className="mt-4 flex justify-between border-t border-[#282c33] pt-4 text-sm"><span className="text-[#92979f]">Subtotal</span><strong>{money(cart.subtotal)}</strong></div>
            {cart.items.length>0 && <form onSubmit={checkout} className="mt-5 space-y-3"><input required minLength={2} value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder="Your name" className="w-full rounded-lg border border-[#30343b] bg-[#090a0c] px-3 py-2.5 text-sm"/><input required type="email" value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)} placeholder="Email address" className="w-full rounded-lg border border-[#30343b] bg-[#090a0c] px-3 py-2.5 text-sm"/><button disabled={checkoutBusy} className="w-full rounded-lg bg-[#e2e4e7] px-4 py-3 text-sm font-semibold text-[#101216] disabled:opacity-50">{checkoutBusy?"Preparing checkout…":"Continue to checkout"}</button><p className="text-[10px] leading-5 text-[#777f89]">Secure payment is offered when the store has configured its payment provider.</p></form>}
          </section>
          <section className="rounded-xl border border-[#2b2f36] bg-[#111419] p-5"><h2 className="flex items-center gap-2 font-semibold"><MessageCircle size={17}/> Store assistant</h2><p className="mt-2 text-xs leading-5 text-[#92979f]">Ask about products and published store policies.</p><div className="mt-4 max-h-64 space-y-3 overflow-y-auto">{messages.map((message,index)=><div key={index} className={message.role==="user"?"ml-5 rounded-lg bg-[#252a31] p-3 text-xs":"mr-5 rounded-lg bg-[#191e25] p-3 text-xs leading-5 text-[#c1c5cb]"}>{message.content}</div>)}</div><form onSubmit={sendQuestion} className="mt-4 flex gap-2"><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask a question…" className="min-w-0 flex-1 rounded-lg border border-[#30343b] bg-[#090a0c] px-3 py-2 text-xs"/><button disabled={supportBusy || !question.trim()} aria-label="Send message" className="rounded-lg border border-[#555b65] px-3"><Send size={15}/></button></form></section>
        </aside>
      </div>
    </section>
    <footer className="border-t border-[#272a30] py-7 text-center text-[10px] tracking-[.18em] text-[#737b85]">POWERED BY SHOPGENIUS AI</footer>
  </main>;
}
