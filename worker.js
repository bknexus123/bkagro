// BK Agro Worker
// - Serves the website files
// - POST /api/order: emails every order to BK Agro through Cloudflare Email Routing,
//   and adds it as a row in the BK Agro Orders Google Sheet (SHEET_URL + SHEET_TOKEN secrets),
//   and posts a summary to the BK Agro WhatsApp group (WA_SEND_URL + WA_GROUP_ID secrets, optional)
//   and texts the customer an order confirmation through the Green Heritage IT SMS panel (SMS_API_KEY secret + SMS_MASK, optional)
//   (no outside service, no API key, no activation emails)
// Product names and prices are read live from assets/products.js, so the email
// always matches the website after you change a price.
import { EmailMessage } from "cloudflare:email";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const taka = n => "৳" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
const oneLine = v => String(v ?? "").replace(/[\r\n]+/g, " ").trim();
const WA = "+880 1342-117777";

// Customer SMS (Green Heritage IT panel). Short English product names keep each SMS small; never include prices.
const SMS_NAMES = {
  "layer-eggs": "Layer Eggs", "pakistani-eggs": "Pakistani Eggs", "deshi-eggs": "Deshi Eggs", "duck-eggs": "Duck Eggs",
  "deshi-skin": "Deshi Chicken (with skin)", "deshi-skinless": "Deshi Chicken (without skin)",
  "pakistani-skin": "Pakistani Chicken (with skin)", "pakistani-skinless": "Pakistani Chicken (without skin)",
  "pati-hash": "Pati Duck", "raj-hash": "Raj Hash", "beijing-hash": "Beijing Duck", "china-hash": "China Duck",
  "belgium-hash": "Belgium Duck", "beef": "Beef", "buffalo": "Buffalo Meat",
  "khejur-gur-danadar": "Granulated Date Jaggery", "gawa-ghee": "Gawa Ghee"
};
function smsQty(p, q, byPcs) {
  if (byPcs) return `${q} pc${q > 1 ? "s" : ""}`;
  if (p.unit === "box") return `${q} box${q > 1 ? "es" : ""}`;
  return qtyText(p, q);
}
async function sendSms(env, mobile, message) {
  // Green Heritage IT SMS panel (sms.greenheritageit.com), masking SMS, transactional ("T").
  if (!env.SMS_API_KEY || !env.SMS_MASK || !/^01\d{9}$/.test(mobile)) return false;
  const params = new URLSearchParams({
    apiKey: env.SMS_API_KEY, maskName: env.SMS_MASK, transactionType: "T", campaignId: "",
    mobileNo: "88" + mobile, message
  });
  try {
    const r = await Promise.race([
      fetch("http://sms.greenheritageit.com/smsapi?" + params.toString()),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000))
    ]);
    const body = await r.json().catch(() => ({}));
    if (String(body.status).toLowerCase() === "success") return true;
    console.error("Customer SMS failed:", r.status, body.status || "", body.message || "");
    return false;
  } catch (err) { console.error("Customer SMS failed:", err && err.message); return false; }
}

function b64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/.{1,76}/g, "$&\r\n");
}

async function loadCatalog(request, env) {
  const list = await mergedProducts(request, env);
  return Object.fromEntries(list.map(p => [p.id, p]));
}

// ---------- Editable content (Dec 30, 2026) ----------
// Admin edits live in Workers KV (binding BK_KV): product changes, new products, site texts, uploaded photos.
// Without BK_KV the site simply uses the files in the repo, exactly as before.
const KV_PRODUCTS = "catalog:overrides", KV_CONTENT = "site:content", KV_PAGES = "site:pages";
let memo = { at: 0, products: null, content: null, pages: null };
async function kvJson(env, key, fallback) {
  if (!env.BK_KV) return fallback;
  try { const v = await env.BK_KV.get(key, "json"); return v == null ? fallback : v; } catch (e) { console.error("KV read failed", key, e && e.message); return fallback; }
}
function bustMemo() { memo = { at: 0, products: null, content: null, pages: null }; }
async function baseProducts(request, env) {
  const res = await env.ASSETS.fetch(new Request(new URL("/assets/products.js", request.url)));
  const text = await res.text();
  return JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
}
const EDITABLE = ["name", "bangla", "price", "description", "detailIntro", "image", "badge", "preorder", "coming", "hidden", "note"];
const PHOTO_RX = /^(\.\.\/media\/[a-z0-9-]+\.(webp|jpg|jpeg|png)|[a-z0-9._-]+\.(webp|jpg|jpeg|png))$/;
async function mergedProducts(request, env, { includeHidden = false } = {}) {
  const base = await baseProducts(request, env);
  if (!memo.products || Date.now() - memo.at > 20000) { memo.products = await kvJson(env, KV_PRODUCTS, {}); memo.at = Date.now(); }
  const ov = memo.products || {};
  const list = base.map(p => {
    const o = ov[p.id];
    if (!o) return p;
    const q = { ...p };
    for (const k of EDITABLE) if (o[k] !== undefined) q[k] = o[k];
    if (Array.isArray(o.gallery) && o.gallery.length) { q.gallery = o.gallery.slice(); q.image = o.gallery[0]; }
    else if (o.image && o.image !== p.image) q.gallery = [o.image, ...(p.gallery || []).filter(g => g !== p.image)];
    return q;
  });
  for (const n of ov._new || []) list.push(n);
  return includeHidden ? list : list.filter(p => !p.hidden);
}
async function sitePages(env) {
  if (!memo.pages || Date.now() - memo.at > 20000) memo.pages = await kvJson(env, KV_PAGES, {});
  return memo.pages || {};
}
async function siteContent(env) {
  if (!memo.content || Date.now() - memo.at > 20000) memo.content = await kvJson(env, KV_CONTENT, {});
  return memo.content || {};
}
const jsHeaders = { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" };
async function serveProductsJs(request, env) {
  const list = await mergedProducts(request, env);
  return new Response("window.PRODUCTS=" + JSON.stringify(list) + ";", { headers: jsHeaders });
}
// site.js + admin-edited texts (notice bar, phone/WhatsApp, homepage slides, trust items).
async function serveSiteJs(request, env) {
  const base = await (await env.ASSETS.fetch(new Request(new URL("/assets/site.js", request.url)))).text();
  const c = await siteContent(env), pg = await sitePages(env);
  let out = base;
  if (pg && Object.keys(pg).length) out += "\nwindow.SITE_PAGES=" + JSON.stringify(pg) + ";\n(" + applyPages.toString() + ")();\n";
  if (c && Object.keys(c).length) out += "\nwindow.SITE_CONTENT=" + JSON.stringify(c) + ";\n(" + applyContent.toString() + ")();\n";
  return new Response(out, { headers: jsHeaders });
}
// Runs in the visitor's browser.
function applyContent() {
  var C = window.SITE_CONTENT || {}, S = window.SITE || {};
  if (C.phone) S.phone = C.phone;
  if (C.wa) S.wa = C.wa;
  function txt(el, v) { if (el && typeof v === "string" && v.trim()) el.textContent = v; }
  document.addEventListener("DOMContentLoaded", function () {
    if (C.notice && C.notice.on && C.notice.text) {
      var bar = document.createElement("div");
      bar.className = "bk-notice";
      bar.textContent = C.notice.text;
      bar.style.cssText = "background:" + (C.notice.color || "#e8731c") + ";color:#fff;text-align:center;padding:9px 14px;font-weight:700;font-size:14px;line-height:1.4";
      document.body.insertBefore(bar, document.body.firstChild);
    }
    (C.slides || []).forEach(function (s, i) {
      var el = document.querySelectorAll(".hero .slide")[i];
      if (!el || !s) return;
      txt(el.querySelector("h1,h2"), s.title); txt(el.querySelector(".slidecopy p"), s.text);
      var img = el.querySelector("img"); if (img && s.image) img.src = s.image;
    });
    (C.trust || []).forEach(function (t, i) {
      var el = document.querySelectorAll(".trust-item")[i];
      if (!el || !t) return;
      txt(el.querySelector("strong"), t.title); txt(el.querySelector("small"), t.text);
    });
    if (C.phone || C.wa) {
      document.querySelectorAll('a[href^="https://wa.me/"]').forEach(function (a) { if (C.wa) a.href = a.href.replace(/wa\.me\/\d+/, "wa.me/" + C.wa); });
      document.querySelectorAll('a[href^="tel:"]').forEach(function (a) { if (C.phone && /^tel:(\+?88)?01342117777$/.test(a.getAttribute("href"))) a.href = "tel:" + C.phone; });
    }
  });
}
// Runs in the visitor's browser, as soon as site.js loads (before the other page scripts).
// Page texts and photos changed in the admin "Pages" tab. Elements are found by type and position;
// the admin page counts them the same way (same list, same skipped areas).
function applyPages() {
  var name = location.pathname.replace(/^\//, "").replace(/\/$/, "").replace(/\.html$/, "") || "index";
  var P = (window.SITE_PAGES || {})[name];
  if (!P) return;
  var SKIP = "#header,#footer,.bk-slider,.animal-gallery,script,noscript,template";
  function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function run() {
    var n = {}, els = document.body.querySelectorAll("h1,h2,h3,h4,p,li,img,a");
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest(SKIP)) continue;
      var t = el.tagName.toLowerCase(), k = t + ":" + (n[t] || 0);
      n[t] = (n[t] || 0) + 1;
      if (t === "img") {
        var im = P.imgs && P.imgs[k];
        if (im && im.src) { el.removeAttribute("srcset"); el.src = im.src; if (im.alt) el.alt = im.alt; }
      } else {
        var tx = P.items && P.items[k];
        if (tx && typeof tx.text === "string") el.innerHTML = esc(tx.text).replace(/\n/g, "<br>");
      }
    }
    var G = P.gals || {};
    Object.keys(G).forEach(function (key) {
      var sel = key.split("#")[0], idx = +key.split("#")[1], box = document.querySelectorAll(sel)[idx], list = G[key];
      if (!box || !Array.isArray(list) || !list.length) return;
      box.innerHTML = list.map(function (it) {
        if (sel === ".animal-gallery") return '<figure><img alt="' + esc(it.alt || "") + '" src="' + esc(it.src) + '"/><figcaption><strong>' + esc(it.title || "") + "</strong><span>" + esc(it.text || "") + "</span></figcaption></figure>";
        return '<div class="bk-slide"><img src="' + esc(it.src) + '" alt="' + esc(it.alt || "") + '" loading="lazy"></div>';
      }).join("");
    });
  }
  if (document.body) run(); else document.addEventListener("DOMContentLoaded", run);
}
// Photos uploaded in the admin panel, served from KV at /media/<name>.
async function serveMedia(path, env) {
  if (!env.BK_KV) return new Response("Not found", { status: 404 });
  const name = path.slice("/media/".length);
  if (!/^[a-z0-9-]+\.(webp|jpg|jpeg|png)$/.test(name)) return new Response("Not found", { status: 404 });
  const { value, metadata } = await env.BK_KV.getWithMetadata("media:" + name, "arrayBuffer");
  if (!value) return new Response("Not found", { status: 404 });
  return new Response(value, { headers: { "Content-Type": (metadata && metadata.type) || "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
}

// Quantity text: boxes for eggs, weight for items sold in 500 g steps, otherwise "q unit".
function qtyText(p, q) {
  if (p.unit === "box") return `${q} box${q > 1 ? "es" : ""}${p.eggs ? ` (${p.eggs * q} eggs)` : ""}`;
  if (p.grams) { const g = p.grams * q; return g >= 1000 ? `${+(g / 1000).toFixed(2)} kg` : `${g} g`; }
  return `${q} ${p.unit || ""}`.trim();
}

async function handleOrder(request, env, admin = null) {
  if (request.method !== "POST") return json({ success: false, error: "Please use the checkout form." }, 405);
  if (!env.ORDER_EMAIL || !env.ORDER_TO) return json({ success: false, error: `Online ordering is not ready yet. Please order on WhatsApp: ${WA}.` }, 503);

  let data;
  try { data = await request.json(); } catch { return json({ success: false, error: "Invalid order form." }, 400); }
  const c = data?.customer || {}, items = data?.items;
  if (c.areaCustom && (!c.area || /^Other/.test(c.area))) c.area = c.areaCustom;
  for (const k of ["area", "city", "division", "postcode", "landmark", "deliveryDate", "email", "special"]) if (typeof c[k] !== "string") c[k] = "";

  for (const k of ["name", "mobile", "address"]) {
    if (typeof c[k] !== "string" || !c[k].trim() || c[k].length > 400) return json({ success: false, error: "Please fill in all required fields." }, 400);
  }
  if (!/^01\d{9}$/.test(c.mobile)) return json({ success: false, error: "Please enter a valid 11-digit mobile number." }, 400);
  if (!Array.isArray(items) || !items.length || items.length > 40) return json({ success: false, error: "Your cart is empty." }, 400);

  let catalog;
  try { catalog = await loadCatalog(request, env); }
  catch (e) { console.error("Catalog load failed", e && e.message); return json({ success: false, error: `We could not read the product list. Please order on WhatsApp: ${WA}.` }, 500); }

  let total = 0, rows = "";
  const itemLines = [], smsItems = [];
  let hasPreorder = false, hasPcs = false;
  const cutNotes = [];
  for (const it of items) {
    const p = catalog[it.id];
    if (admin) {   // Phone order typed by an admin: free weight (e.g. 7.2 kg), optional own rate
      const r = adminLine(p, it);
      if (!r) return json({ success: false, error: `Check the item "${p ? p.name : it.id}": quantity or rate is not valid.` }, 400);
      total += r.line;
      if (r.mode === "pcs") hasPcs = hasPcs || !!p.pieceGrams;
      smsItems.push(`${SMS_NAMES[p.id] || p.name} ${r.smsQty}`);
      itemLines.push(`${p.name} — ${r.qty}${r.line ? " — " + taka(r.line) : ""}`);
      rows += `<tr><td style="padding:8px;border-bottom:1px solid #eee">${esc(p.name)}${p.bangla ? `<br><span style="color:#666">${esc(p.bangla)}</span>` : ""}${p.sku ? `<br><span style="color:#888;font-size:12px">SKU: ${esc(p.sku)}</span>` : ""}</td>` +
        `<td style="padding:8px;border-bottom:1px solid #eee">${esc(r.qty)}</td>` +
        `<td style="padding:8px;border-bottom:1px solid #eee">${r.rate ? taka(r.rate) + " / " + esc(r.rateUnit) : "—"}${r.custom ? `<br><span style="color:#8a6d1f;font-size:12px">rate set by admin</span>` : ""}</td>` +
        `<td style="padding:8px;border-bottom:1px solid #eee">${r.line ? taka(r.line) : "—"}</td></tr>`;
      continue;
    }
    const q = Number(it.quantity), byPcs = it.unit === "pcs";
    const CUT_NAMES = { curry: "Curry Piece (কারি পিস)", mix: "Mix Piece (মিক্স পিস)" };
    const cut = it.cut && p && Array.isArray(p.cuts) && p.cuts.includes(it.cut) ? CUT_NAMES[it.cut] : "";
    if (!p || p.coming || p.inquiry || !Number.isFinite(q) || q <= 0 || q > 200 || (byPcs && (!Number.isInteger(q) || !(Number(p.pieceGrams) > 0)))) return json({ success: false, error: "An item in your cart is no longer available. Please refresh the page and try again." }, 400);
    const price = Number(p.price) || 0;
    const pieceKg = byPcs ? Number(p.pieceGrams) / 1000 : 0;   // Raj Hash: each piece counted as 3 kg
    const line = byPcs ? Math.round(price * pieceKg * q) : price * q;
    total += line;
    if (byPcs) hasPcs = true;
    const qty = byPcs ? `${q} pcs (≈ ${+(pieceKg * q).toFixed(2)} kg)` : qtyText(p, q);
    if (cut) cutNotes.push(`${p.name}: ${q} kg ${cut}`);
    if (p.preorder) hasPreorder = true;
    smsItems.push(`${SMS_NAMES[p.id] || p.name} ${smsQty(p, q, byPcs)}`);
    itemLines.push(`${p.preorder ? "[PRE-ORDER] " : ""}${p.name} — ${qty}${price ? " — " + taka(line) : ""}${cut ? " — " + cut : ""}`);
    rows += `<tr><td style="padding:8px;border-bottom:1px solid #eee">${p.preorder ? `<b style="color:#8a6d1f">[PRE-ORDER]</b> ` : ""}${esc(p.name)}${p.bangla ? `<br><span style="color:#666">${esc(p.bangla)}</span>` : ""}${p.sku ? `<br><span style="color:#888;font-size:12px">SKU: ${esc(p.sku)}</span>` : ""}</td>` +
      `<td style="padding:8px;border-bottom:1px solid #eee">${esc(qty)}${cut ? `<br><b>${esc(cut)}</b>` : ""}</td>` +
      `<td style="padding:8px;border-bottom:1px solid #eee">${price ? taka(price) + " / " + esc(p.unit) : "—"}</td>` +
      `<td style="padding:8px;border-bottom:1px solid #eee">${price ? taka(line) : "—"}${byPcs ? `<br><span style="color:#888;font-size:12px">${pieceKg} kg per piece</span>` : ""}</td></tr>`;
  }
  // Delivery: ৳80 below ৳5,000, free from ৳5,000.
  const subtotal = total;
  const adminFee = admin && data.delivery !== "" && data.delivery != null ? Number(data.delivery) : NaN;
  const delivery = Number.isFinite(adminFee) && adminFee >= 0 && adminFee <= 5000 ? Math.round(adminFee) : (subtotal > 0 && subtotal < 5000 ? 80 : 0);
  if (admin) c.special = [`Phone order (Admin: ${admin.label})`, c.special].filter(Boolean).join(" · ");
  total = subtotal + delivery;
  itemLines.push(delivery ? `Delivery charge — ${taka(delivery)}` : "Delivery charge — Free");

  const now = new Date();
  const stamp = new Date(now.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
  const orderId = "BKA-" + stamp.slice(0, 10).replaceAll("-", "") + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
  const spam = c.website ? "Hidden anti-spam field was filled (can be browser autofill). Please check before processing." : "";
  const cell = (k, v) => `<tr><th style="text-align:left;padding:8px;background:#f5f7f1;width:34%">${esc(k)}</th><td style="padding:8px">${esc(v || "—")}</td></tr>`;

  const html = `<div style="font-family:Arial,sans-serif;max-width:700px;margin:auto;color:#173e2b">
<h2 style="background:#173e2b;color:#fff;padding:18px;margin:0">BK Agro · New Order</h2>
<p><b>Order:</b> ${orderId}<br><b>Received:</b> ${stamp} (Dhaka time)</p>
${hasPreorder ? `<p style="background:#fbf6e7;border:1px solid #efe2b8;padding:10px 12px;color:#6b5a1e"><b>PRE-ORDER:</b> This order includes pre-order eggs. Confirm availability with the customer and agree a delivery date and time.</p>` : ""}
<h3>Customer</h3><table style="border-collapse:collapse;width:100%">
${cell("Name", c.name)}${cell("Mobile", c.mobile)}${cell("Email", c.email)}</table>
<h3>Delivery</h3><table style="border-collapse:collapse;width:100%">
${cell("House / Flat / Road", c.address)}${cell("Area / Upazila", c.area)}${cell("District", c.city)}${cell("Division", c.division)}${cell("Post Code", c.postcode)}${cell("Landmark", c.landmark)}${cell("Preferred delivery day", c.deliveryDate)}${cell("Meat cut", cutNotes.join(" · "))}${cell("Order notes", c.special)}${spam ? cell("Note", spam) : ""}</table>
<h3>Items</h3><table style="border-collapse:collapse;width:100%"><tr style="background:#f5f7f1"><th align="left" style="padding:8px">Product</th><th align="left" style="padding:8px">Quantity</th><th align="left" style="padding:8px">Price</th><th align="left" style="padding:8px">Amount</th></tr>${rows}</table>
<p style="margin:14px 0 4px">Subtotal: ${taka(subtotal)}<br>Delivery charge: ${delivery ? taka(delivery) : "Free (order ৳5,000 or more)"}</p>
<h3 style="margin-top:4px">Estimated total: ${taka(total)}</h3>
${hasPcs ? `<p style="background:#fbf6e7;border:1px solid #efe2b8;padding:10px 12px;color:#6b5a1e"><b>RAJ HASH BY PIECES:</b> each goose is counted as 3 kg in the total above. Weigh the processed geese and tell the customer if the final price changes.</p>` : ""}
<p style="color:#666">Meat is billed on actual weight, so the final amount may change slightly.</p>
<p><a href="tel:${esc(c.mobile)}">📞 Call customer</a> &nbsp;·&nbsp; <a href="https://wa.me/88${esc(c.mobile)}">💬 WhatsApp customer</a></p></div>`;

  const from = env.ORDER_FROM || "orders@bkagrobd.com", to = env.ORDER_TO;
  const subject = `${admin ? "PHONE ORDER · " : ""}${hasPreorder ? "PRE-ORDER · " : ""}New Order ${orderId} — ${oneLine(c.name)} — ${taka(total)}`;
  const replyTo = c.email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email) ? `Reply-To: <${oneLine(c.email)}>` : null;
  const raw = [
    `From: BK Agro Orders <${from}>`, `To: <${to}>`, replyTo,
    `Subject: =?UTF-8?B?${b64(subject).replace(/\r\n/g, "")}?=`,
    `Date: ${now.toUTCString()}`, `Message-ID: <${crypto.randomUUID()}@bkagrobd.com>`,
    "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(html)
  ].filter(l => l !== null).join("\r\n");

  // 1) Email to BK Agro   2) Row in the Google Sheet. The order counts as received if either works.
  const emailJob = env.ORDER_EMAIL.send(new EmailMessage(from, to, raw))
    .then(() => true, err => { console.error("Order email failed:", err && err.message); return false; });

  // 2b) Order confirmation SMS to the customer (no amounts: final price depends on actual weight).
  const smsText = [
    `Dear ${oneLine(c.name).slice(0, 30)},`,
    `Order ${orderId.replace(/^BKA-\d{8}-/, "BKA-")} confirmed.`,   // short form without the date, e.g. BKA-2A2E64
    `Items: ${smsItems.join(", ")}.`,
    "M: 01342-117777",
    "W: bkagrobd.com"
  ].join("\n");
  // The panel takes at most 3 SMS parts (459 GSM characters) per message: shorten the item list if needed.
  const smsShort = smsText.length <= 450 ? smsText : smsText.replace(/Items: .*/, `Items: ${smsItems.length} items (details by phone).`);
  const smsJob = admin && data.sendSms === false ? Promise.resolve(false) : sendSms(env, c.mobile, smsShort);

  const sheetJob = (env.SHEET_URL && env.SHEET_TOKEN)
    ? smsJob.then(smsOk => fetch(env.SHEET_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "follow",
        body: JSON.stringify({
          token: env.SHEET_TOKEN, orderId,
          name: c.name, mobile: c.mobile, email: c.email || "",
          address: c.address, area: c.area || "", district: c.city || "", division: c.division || "",
          postcode: c.postcode || "", landmark: c.landmark || "", deliveryDay: c.deliveryDate || "",
          items: itemLines.join("\n"), total,
          notes: [cutNotes.join("\n"), c.special, spam].filter(Boolean).join("\n"),
          smsLog: smsOk ? `Confirmation SMS sent ${stamp}` : ""
        })
      })).then(async r => {
        const body = await r.json().catch(() => ({}));
        if (!body.ok) console.error("Order sheet failed:", r.status, body.error || "");
        return !!body.ok;
      }, err => { console.error("Order sheet failed:", err && err.message); return false; })
    : Promise.resolve(false);

  // 3) Message to the BK Agro WhatsApp group. Optional: it never blocks or fails the order.
  const waText = [
    `🛒 *BK Agro · New Order*${admin ? " (Phone order · " + admin.label + ")" : ""}${hasPreorder ? " (Pre-Order)" : ""}`,
    `*${orderId}*  ·  ${stamp}`,
    "",
    `👤 ${oneLine(c.name)}`,
    `📞 ${oneLine(c.mobile)}`,
    `📍 ${[c.address, c.area, c.city, c.landmark ? "Near " + c.landmark : "", c.postcode].map(oneLine).filter(Boolean).join(", ")}`,
    c.deliveryDate ? `🚚 Delivery: ${oneLine(c.deliveryDate)}` : "",
    "",
    ...itemLines.map(l => "• " + l.replace(/^\[PRE-ORDER\] /, "")),
    "",
    `💰 *Total: ${taka(total)}*`,
    [cutNotes.join(" · "), c.special].filter(Boolean).length ? `📝 ${[cutNotes.join(" · "), oneLine(c.special)].filter(Boolean).join(" · ")}` : ""
  ].filter((l, i, a) => l !== "" || (a[i - 1] !== "" && i > 0)).join("\n").trim();
  const waJob = (env.WA_SEND_URL && env.WA_GROUP_ID)
    ? Promise.race([
        fetch(env.WA_SEND_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatId: env.WA_GROUP_ID, message: waText })
        }).then(r => { if (!r.ok) console.error("WhatsApp group message failed:", r.status); return r.ok; },
                err => { console.error("WhatsApp group message failed:", err && err.message); return false; }),
        new Promise(res => setTimeout(() => res(false), 8000))
      ])
    : Promise.resolve(false);

  const [emailOk, sheetOk] = await Promise.all([emailJob, sheetJob, waJob]);
  if (!emailOk && !sheetOk) {
    return json({ success: false, error: `We could not send your order right now. Please order on WhatsApp: ${WA}.` }, 502);
  }
  return json({ success: true, orderId });
}


// ---------- Admin (Dec 30, 2026) ----------
// Two admin logins. Passwords live only in Cloudflare secrets ADMIN_PASS_ISTIAK and ADMIN_PASS_MASHIAD.
// A login gives a signed cookie for 12 hours; changing a password signs that admin out everywhere.
const ADMINS = { istiak: { label: "Istiak", secret: "ADMIN_PASS_ISTIAK" }, mashiad: { label: "Mashiad", secret: "ADMIN_PASS_MASHIAD" } };
const ADMIN_COOKIE = "bk_admin", ADMIN_HOURS = 12;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function hmac(keyText, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(keyText), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
function sameText(a, b) {   // compare without leaking where they differ
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const adminKey = (env, user) => `bk-admin|${user}|${env[ADMINS[user].secret]}|${env.SHEET_TOKEN || ""}`;
async function adminFromRequest(request, env) {
  const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)bk_admin=([a-z]+)\.(\d+)\.([0-9a-f]{64})/);
  if (!m || !ADMINS[m[1]] || !env[ADMINS[m[1]].secret]) return null;
  if (Number(m[2]) < Date.now()) return null;
  const want = await hmac(adminKey(env, m[1]), `${m[1]}.${m[2]}`);
  return sameText(want, m[3]) ? { user: m[1], label: ADMINS[m[1]].label } : null;
}
const cookie = (value, maxAge) => `${ADMIN_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

async function handleAdmin(request, env, path) {
  if (path === "/api/admin/login") {
    if (request.method !== "POST") return json({ ok: false, error: "Use POST." }, 405);
    let d = {}; try { d = await request.json(); } catch {}
    const user = String(d.user || "").toLowerCase(), pass = String(d.password || "");
    const a = ADMINS[user];
    const real = a && env[a.secret];
    const good = !!real && sameText(await hmac("cmp", pass), await hmac("cmp", real));
    if (!good) { await new Promise(r => setTimeout(r, 800)); return json({ ok: false, error: real || !a ? "Wrong user or password." : "This admin login is not set up yet." }, 401); }
    const exp = Date.now() + ADMIN_HOURS * 3600 * 1000;
    const sig = await hmac(adminKey(env, user), `${user}.${exp}`);
    return new Response(JSON.stringify({ ok: true, user, label: a.label }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": cookie(`${user}.${exp}.${sig}`, ADMIN_HOURS * 3600) } });
  }
  if (path === "/api/admin/logout") {
    return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": cookie("", 0) } });
  }
  const admin = await adminFromRequest(request, env);
  if (!admin) return json({ ok: false, success: false, error: "Please sign in again." }, 401);
  if (path === "/api/admin/me") return json({ ok: true, user: admin.user, label: admin.label });
  if (path === "/api/admin/order") return handleOrder(request, env, admin);
  if (path === "/api/admin/catalog") return adminCatalog(request, env);
  if (path === "/api/admin/product") return adminSaveProduct(request, env, admin);
  if (path === "/api/admin/upload") return adminUpload(request, env);
  if (path === "/api/admin/content") return adminContent(request, env, admin);
  if (path === "/api/admin/pages") return adminPages(request, env, admin);
  return json({ ok: false, error: "Not found." }, 404);
}

const needKV = env => env.BK_KV ? null : json({ ok: false, error: "Editing is not switched on yet (BK_KV storage is missing)." }, 503);
async function readBody(request) { try { return await request.json(); } catch { return {}; } }
const clip = (v, n) => String(v ?? "").trim().slice(0, n);

// Products as they are on the site now, plus each one's original values, for the admin list.
async function adminCatalog(request, env) {
  const base = await baseProducts(request, env);
  const ov = await kvJson(env, KV_PRODUCTS, {});
  const merged = await (bustMemo(), mergedProducts(request, env, { includeHidden: true }));
  const baseById = Object.fromEntries(base.map(p => [p.id, p]));
  return json({ ok: true, editing: !!env.BK_KV, products: merged.map(p => ({ ...p, _original: baseById[p.id] || null, _changed: !!ov[p.id], _new: !baseById[p.id] })) });
}

// Save changes to one product, reset it, add a new product, or delete a product the admin added.
async function adminSaveProduct(request, env, admin) {
  const stop = needKV(env); if (stop) return stop;
  const d = await readBody(request);
  const base = await baseProducts(request, env);
  const ov = await kvJson(env, KV_PRODUCTS, {});
  ov._new = Array.isArray(ov._new) ? ov._new : [];
  const isBase = base.some(p => p.id === d.id);
  const f = d.fields || {};
  const clean = {};
  if (f.name !== undefined) clean.name = clip(f.name, 120);
  if (f.bangla !== undefined) clean.bangla = clip(f.bangla, 120);
  if (f.description !== undefined) clean.description = clip(f.description, 3000);
  if (f.detailIntro !== undefined) clean.detailIntro = clip(f.detailIntro, 600);
  if (f.badge !== undefined) clean.badge = clip(f.badge, 80);
  if (f.note !== undefined) clean.note = clip(f.note, 300);
  if (f.image !== undefined) { const im = clip(f.image, 200); if (im && !PHOTO_RX.test(im)) return json({ ok: false, error: "Invalid photo." }, 400); if (im) clean.image = im; }
  if (f.gallery !== undefined) {   // several photos: the first one is the main photo
    const g = (Array.isArray(f.gallery) ? f.gallery : []).map(x => clip(x, 200)).filter(Boolean).slice(0, 12);
    if (!g.length || g.some(x => !PHOTO_RX.test(x))) return json({ ok: false, error: "Invalid photo list." }, 400);
    clean.gallery = g; clean.image = g[0];
  }
  if (f.price !== undefined) { const pr = Number(f.price); if (!Number.isFinite(pr) || pr < 0 || pr > 1000000) return json({ ok: false, error: "Enter a valid price." }, 400); clean.price = Math.round(pr * 100) / 100; }
  for (const k of ["preorder", "coming", "hidden"]) if (f[k] !== undefined) clean[k] = !!f[k];
  if (clean.name === "") return json({ ok: false, error: "Name cannot be empty." }, 400);

  if (d.action === "reset" && isBase) delete ov[d.id];
  else if (d.action === "delete") ov._new = ov._new.filter(p => p.id !== d.id);
  else if (d.action === "create") {
    if (!clean.name || clean.price === undefined) return json({ ok: false, error: "Name and price are required." }, 400);
    const cats = ["Eggs", "Birds", "Red Meat", "Groceries"];
    const category = cats.includes(d.category) ? d.category : "Groceries";
    const unit = d.unit === "box" ? "box" : d.unit === "500g" ? "500 g" : "kg";
    let id = clean.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "item";
    while (base.some(p => p.id === id) || ov._new.some(p => p.id === id)) id += "-2";
    const all = [...base, ...ov._new];
    const sku = "BKAGRO-" + String(Math.max(0, ...all.map(p => Number(String(p.sku || "").replace(/\D/g, "")) || 0)) + 1).padStart(4, "0");
    const p = { id, name: clean.name, bangla: clean.bangla || "", category, sub: category, image: clean.image || "bk-agro-favicon-512.png", description: clean.description || "", unit, eggs: unit === "box" ? 12 : 0, coming: !!clean.coming, price: clean.price, note: "", badge: clean.badge || "", gallery: clean.gallery || [clean.image || "bk-agro-favicon-512.png"], detailIntro: clean.detailIntro || "", sku, preorder: !!clean.preorder, hidden: !!clean.hidden, addedBy: admin.label };
    if (unit === "500 g") p.grams = 500;
    ov._new.push(p);
    d.id = id;
  } else if (ov._new.some(p => p.id === d.id)) {
    ov._new = ov._new.map(p => p.id === d.id ? { ...p, ...clean, gallery: clean.gallery || (clean.image ? [clean.image] : p.gallery) } : p);
  } else if (isBase) {
    ov[d.id] = { ...(ov[d.id] || {}), ...clean, _by: admin.label, _at: new Date().toISOString() };
  } else return json({ ok: false, error: "Product not found." }, 404);

  await env.BK_KV.put(KV_PRODUCTS, JSON.stringify(ov));
  bustMemo();
  return json({ ok: true, id: d.id });
}

// Photo upload: the admin page shrinks the photo first; stored in KV and served at /media/<name>.
async function adminUpload(request, env) {
  const stop = needKV(env); if (stop) return stop;
  const type = (request.headers.get("Content-Type") || "").split(";")[0];
  const ext = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" }[type];
  if (!ext) return json({ ok: false, error: "Use a JPG, PNG or WebP photo." }, 400);
  const buf = await request.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 3 * 1024 * 1024) return json({ ok: false, error: "The photo is too large (max 3 MB)." }, 400);
  const name = crypto.randomUUID().replace(/-/g, "").slice(0, 16) + "." + ext;
  await env.BK_KV.put("media:" + name, buf, { metadata: { type } });
  return json({ ok: true, path: "../media/" + name, url: "/media/" + name });
}

// Site texts: notice bar, phone and WhatsApp, the 4 homepage slides, the 4 trust items.
async function adminContent(request, env, admin) {
  const d = request.method === "POST" ? await readBody(request) : {};
  if (!d.content || typeof d.content !== "object") return json({ ok: true, editing: !!env.BK_KV, content: await kvJson(env, KV_CONTENT, {}) });
  const stop = needKV(env); if (stop) return stop;
  const c = d.content;
  const media = v => { const s = clip(v, 200); return /^\/media\/[a-z0-9]+\.(webp|jpg|png)$|^images\/[a-z0-9._-]+$/.test(s) ? s : ""; };
  const out = {
    notice: { on: !!(c.notice && c.notice.on), text: clip(c.notice && c.notice.text, 200), color: /^#[0-9a-f]{6}$/i.test(c.notice && c.notice.color || "") ? c.notice.color : "#e8731c" },
    phone: /^\+?[0-9]{11,13}$/.test(clip(c.phone, 20)) ? clip(c.phone, 20) : "",
    wa: /^[0-9]{11,13}$/.test(clip(c.wa, 20)) ? clip(c.wa, 20) : "",
    slides: (Array.isArray(c.slides) ? c.slides : []).slice(0, 6).map(s => ({ title: clip(s && s.title, 80), text: clip(s && s.text, 300), image: media(s && s.image) })),
    trust: (Array.isArray(c.trust) ? c.trust : []).slice(0, 4).map(t => ({ title: clip(t && t.title, 60), text: clip(t && t.text, 120) })),
    _by: admin.label, _at: new Date().toISOString()
  };
  await env.BK_KV.put(KV_CONTENT, JSON.stringify(out));
  bustMemo();
  return json({ ok: true });
}

// Page texts & photos (admin "Pages" tab). GET: all saved page edits. POST {name, data} saves one page; data null = undo all.
const EDIT_PAGES = ["index", "about", "how-to-order", "contact", "quality", "live-cattle", "groceries", "products", "terms", "privacy-policy", "return-policy", "cookie-policy", "legal-notice"];
async function adminPages(request, env, admin) {
  if (request.method !== "POST") return json({ ok: true, editing: !!env.BK_KV, pages: await kvJson(env, KV_PAGES, {}) });
  const stop = needKV(env); if (stop) return stop;
  const d = await readBody(request);
  if (!EDIT_PAGES.includes(d.name)) return json({ ok: false, error: "Unknown page." }, 400);
  const all = await kvJson(env, KV_PAGES, {});
  const media = v => { const s = clip(v, 200); return /^\/media\/[a-z0-9]+\.(webp|jpg|jpeg|png)$|^images\/[a-z0-9._-]+\.(webp|jpg|jpeg|png)$/.test(s) ? s : ""; };
  const src = d.data || {}, out = { items: {}, imgs: {}, gals: {} };
  for (const [k, v] of Object.entries(src.items || {}).slice(0, 400)) if (/^(h1|h2|h3|h4|p|li|a):\d{1,4}$/.test(k) && v && typeof v.text === "string") out.items[k] = { text: clip(v.text, 4000) };
  for (const [k, v] of Object.entries(src.imgs || {}).slice(0, 200)) { const s = media(v && v.src); if (/^img:\d{1,4}$/.test(k) && s) out.imgs[k] = { src: s, alt: clip(v.alt, 200) }; }
  for (const [k, v] of Object.entries(src.gals || {}).slice(0, 20)) {
    if (!/^(\.bk-slides|\.animal-gallery)#\d{1,2}$/.test(k) || !Array.isArray(v)) continue;
    const list = v.slice(0, 60).map(it => ({ src: media(it && it.src), alt: clip(it && it.alt, 200), title: clip(it && it.title, 120), text: clip(it && it.text, 300) })).filter(it => it.src);
    if (list.length) out.gals[k] = list;
  }
  const empty = !Object.keys(out.items).length && !Object.keys(out.imgs).length && !Object.keys(out.gals).length;
  if (d.data === null || empty) delete all[d.name];
  else all[d.name] = { ...out, _by: admin.label, _at: new Date().toISOString() };
  await env.BK_KV.put(KV_PAGES, JSON.stringify(all));
  bustMemo();
  return json({ ok: true });
}

// One item of an admin phone order. mode: "kg" (any weight, e.g. 7.2), "pcs" (birds), "box" (eggs).
// rate (optional) replaces the website price: per kg, per piece or per box.
function adminLine(p, it) {
  if (!p || p.inquiry && !(Number(it.rate) > 0)) return null;
  const mode = p.unit === "box" ? "box" : (it.mode === "pcs" ? "pcs" : "kg");
  const q = Math.round(Number(it.qty) * 1000) / 1000;
  if (!Number.isFinite(q) || q <= 0 || q > 1000) return null;
  if (mode !== "kg" && !Number.isInteger(q)) return null;
  const custom = it.rate !== "" && it.rate != null && Number(it.rate) >= 0;
  if (custom && (!Number.isFinite(Number(it.rate)) || Number(it.rate) > 1000000)) return null;
  let rate, rateUnit, line;
  if (mode === "box") { rate = custom ? Number(it.rate) : Number(p.price) || 0; rateUnit = "box"; line = rate * q; }
  else if (mode === "pcs") {
    const pieceKg = Number(p.pieceGrams) > 0 ? Number(p.pieceGrams) / 1000 : 0;
    rate = custom ? Number(it.rate) : (pieceKg ? (Number(p.price) || 0) * pieceKg : 0); rateUnit = "pc"; line = rate * q;
  } else {
    const perKg = p.grams ? (Number(p.price) || 0) * 1000 / Number(p.grams) : Number(p.price) || 0;
    rate = custom ? Number(it.rate) : perKg; rateUnit = "kg"; line = rate * q;
  }
  line = Math.round(line);
  const qty = mode === "box" ? `${q} box${q > 1 ? "es" : ""}${p.eggs ? ` (${p.eggs * q} eggs)` : ""}` : mode === "pcs" ? `${q} pcs` : `${+q.toFixed(3)} kg`;
  const sms = mode === "box" ? `${q} box${q > 1 ? "es" : ""}` : mode === "pcs" ? `${q} pc${q > 1 ? "s" : ""}` : `${+q.toFixed(3)} kg`;
  return { mode, qty, smsQty: sms, rate: Math.round(rate * 100) / 100, rateUnit, line, custom };
}


// ---------- Customer accounts (Dec 30, 2026) ----------
// Sign in with mobile + SMS code, email + password, or email + code (needs RESEND_API_KEY).
// Accounts live in BK_KV. Order history is matched by the account's VERIFIED mobile number only.
const USER_COOKIE = "bk_user", USER_DAYS = 60;
const OTP_TTL = 300, OTP_MAX_TRIES = 5, OTP_PER_DAY = 5;
const normEmail = e => String(e || "").trim().toLowerCase();
const okEmail = e => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(e) && e.length <= 120;
const okMobile = m => /^01[3-9]\d{8}$/.test(m);
const userKey = env => `bk-user|${env.SHEET_TOKEN || ""}|${env.SMS_API_KEY || ""}`;
async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256));
}
const randHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
async function userFromRequest(request, env) {
  if (!env.BK_KV) return null;
  const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)bk_user=([a-f0-9]{16})\.(\d+)\.([0-9a-f]{64})/);
  if (!m || Number(m[2]) < Date.now()) return null;
  if (!sameText(await hmac(userKey(env), `${m[1]}.${m[2]}`), m[3])) return null;
  const u = await env.BK_KV.get("user:" + m[1], "json");
  return u && !u.disabled ? u : null;
}
async function userCookie(env, id) {
  const exp = Date.now() + USER_DAYS * 86400000;
  return `${USER_COOKIE}=${id}.${exp}.${await hmac(userKey(env), `${id}.${exp}`)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${USER_DAYS * 86400}`;
}
const publicUser = u => ({ id: u.id, name: u.name || "", mobile: u.mobile || "", email: u.email || "", address: u.address || "", area: u.area || "", landmark: u.landmark || "", hasPassword: !!u.passHash });
async function saveUser(env, u) { u.updatedAt = new Date().toISOString(); await env.BK_KV.put("user:" + u.id, JSON.stringify(u)); }
async function findUser(env, kind, value) { const id = await env.BK_KV.get(`idx:${kind}:${value}`); return id ? await env.BK_KV.get("user:" + id, "json") : null; }
async function newUser(env, fields) {
  const u = { id: randHex(8), name: "", mobile: "", email: "", createdAt: new Date().toISOString(), ...fields };
  await saveUser(env, u);
  if (u.mobile) await env.BK_KV.put("idx:mobile:" + u.mobile, u.id);
  if (u.email) await env.BK_KV.put("idx:email:" + u.email, u.id);
  return u;
}
async function sendEmailCode(env, to, code) {
  // Without Resend, the code is emailed from the BK Agro Gmail through the order Apps Script.
  if (!env.RESEND_API_KEY) {
    if (!env.SHEET_URL || !env.SHEET_TOKEN) return false;
    try {
      const r = await fetch(env.SHEET_URL, { method: "POST", redirect: "follow", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: env.SHEET_TOKEN, action: "otpmail", to, code }) });
      const b = await r.json().catch(() => ({}));
      if (!b.ok) console.error("Email code (Apps Script) failed:", b.error || r.status);
      return !!b.ok;
    } catch (e) { console.error("Email code (Apps Script) failed:", e && e.message); return false; }
  }
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM || "BK Agro <no-reply@bkagrobd.com>", to: [to], subject: `BK Agro code: ${code}`,
        html: `<div style="font-family:Arial,sans-serif;color:#173e2b"><h2>BK Agro</h2><p>Your sign-in code:</p><p style="font-size:30px;font-weight:bold;letter-spacing:6px">${code}</p><p>It is valid for 5 minutes. Do not share it with anyone.</p></div>`,
        text: `BK Agro code: ${code}. Valid for 5 minutes. Do not share it with anyone.` }) });
    if (!r.ok) console.error("Email code failed:", r.status, await r.text().catch(() => ""));
    return r.ok;
  } catch (e) { console.error("Email code failed:", e && e.message); return false; }
}
// Email codes: on with Resend, or through the Apps Script Gmail once KV key "cfg:emailcode" is "on"
// (set after the owner allows the script to send email).
async function emailCodeOn(env) {
  if (env.RESEND_API_KEY) return true;
  if (!env.SHEET_URL || !env.SHEET_TOKEN || !env.BK_KV) return false;
  try { return (await env.BK_KV.get("cfg:emailcode")) === "on"; } catch { return false; }
}
const resp = (data, status = 200, cookie = null) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...(cookie ? { "Set-Cookie": cookie } : {}) } });

async function handleAccount(request, env, path) {
  if (path === "/api/account/config") return resp({ ok: true, enabled: !!env.BK_KV, emailCode: await emailCodeOn(env), smsCode: !!(env.SMS_API_KEY && env.SMS_MASK) });
  if (!env.BK_KV) return resp({ ok: false, error: "Accounts are not switched on yet." }, 503);
  if (path === "/api/account/logout") return resp({ ok: true }, 200, `${USER_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
  if (request.method !== "POST" && path !== "/api/account/me" && path !== "/api/account/orders") return resp({ ok: false, error: "Use POST." }, 405);
  const d = request.method === "POST" ? await readBody(request) : {};

  // 1) Send a 6-digit code by SMS or email. Max 1 per minute and 5 per day for each number/email.
  if (path === "/api/account/code") {
    const channel = d.channel === "email" ? "email" : "sms";
    const to = channel === "email" ? normEmail(d.to) : String(d.to || "").replace(/\D/g, "").replace(/^88/, "");
    if (channel === "email" ? !okEmail(to) : !okMobile(to)) return resp({ ok: false, error: channel === "email" ? "Please enter a valid email." : "Please enter a valid 11-digit mobile number." }, 400);
    if (channel === "email" && !(await emailCodeOn(env))) return resp({ ok: false, error: "Email codes are not available yet. Please sign in with your mobile or password." }, 503);
    const day = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
    if (await env.BK_KV.get(`rl1:${channel}:${to}`)) return resp({ ok: false, error: "Please wait 1 minute and try again.", wait: 60 }, 429);
    const sent = Number(await env.BK_KV.get(`rld:${channel}:${to}:${day}`)) || 0;
    if (sent >= OTP_PER_DAY) return resp({ ok: false, error: "Too many codes today. Please try again tomorrow or contact us on WhatsApp." }, 429);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const salt = randHex(8);
    await env.BK_KV.put(`otp:${channel}:${to}`, JSON.stringify({ h: await hmac(userKey(env) + salt, code), salt, tries: 0, exp: Date.now() + OTP_TTL * 1000 }), { expirationTtl: OTP_TTL });
    await env.BK_KV.put(`rl1:${channel}:${to}`, "1", { expirationTtl: 60 });
    await env.BK_KV.put(`rld:${channel}:${to}:${day}`, String(sent + 1), { expirationTtl: 86400 });
    const ok = channel === "email" ? await sendEmailCode(env, to, code) : await sendSms(env, to, `BK Agro code: ${code}. Valid for 5 minutes. Do not share it with anyone.`);
    if (!ok) return resp({ ok: false, error: "We could not send the code. Please try again in a moment." }, 502);
    return resp({ ok: true, wait: 60 });
  }

  // 2) Check the code. Mobile: signs in, or opens a new account. Email: signs in to the account with that email,
  //    or (when signed in) adds the email to the account.
  if (path === "/api/account/verify") {
    const channel = d.channel === "email" ? "email" : "sms";
    const to = channel === "email" ? normEmail(d.to) : String(d.to || "").replace(/\D/g, "").replace(/^88/, "");
    const key = `otp:${channel}:${to}`;
    const rec = await env.BK_KV.get(key, "json");
    if (!rec || rec.exp < Date.now()) return resp({ ok: false, error: "This code has expired. Please request a new one." }, 400);
    if (rec.tries >= OTP_MAX_TRIES) return resp({ ok: false, error: "Too many wrong tries. Please request a new code." }, 429);
    const good = sameText(await hmac(userKey(env) + rec.salt, String(d.code || "").trim()), rec.h);
    if (!good) { rec.tries++; await env.BK_KV.put(key, JSON.stringify(rec), { expirationTtl: Math.max(60, Math.ceil((rec.exp - Date.now()) / 1000)) }); return resp({ ok: false, error: `Wrong code. ${OTP_MAX_TRIES - rec.tries} tries left.` }, 400); }
    await env.BK_KV.delete(key);
    const me = await userFromRequest(request, env);
    let u, created = false;
    if (channel === "sms") {
      u = await findUser(env, "mobile", to);
      if (!u && me) { u = me; u.mobile = to; u.mobileVerified = true; await saveUser(env, u); await env.BK_KV.put("idx:mobile:" + to, u.id); }
      if (!u) { u = await newUser(env, { mobile: to, mobileVerified: true, name: clip(d.name, 80), email: okEmail(normEmail(d.email)) && !(await findUser(env, "email", normEmail(d.email))) ? normEmail(d.email) : "" }); created = true;
        if (d.password && String(d.password).length >= 6) { u.salt = randHex(16); u.passHash = await pbkdf2(String(d.password), u.salt); await saveUser(env, u); } }
      else if (!u.mobileVerified) { u.mobileVerified = true; await saveUser(env, u); }
    } else {
      u = await findUser(env, "email", to);
      if (!u && me) { u = me; u.email = to; u.emailVerified = true; await saveUser(env, u); await env.BK_KV.put("idx:email:" + to, u.id); }
      if (!u) { u = await newUser(env, { email: to, emailVerified: true, name: clip(d.name, 80) }); created = true;
        if (d.password && String(d.password).length >= 6) { u.salt = randHex(16); u.passHash = await pbkdf2(String(d.password), u.salt); await saveUser(env, u); } }
      else if (!u.emailVerified) { u.emailVerified = true; await saveUser(env, u); }
    }
    return resp({ ok: true, created, user: publicUser(u) }, 200, await userCookie(env, u.id));
  }

  // 3) Password sign-in with email OR mobile number.
  if (path === "/api/account/login") {
    const raw = String(d.id || d.email || "").trim();
    const mob = raw.replace(/[\s-]/g, "").replace(/^\+?88/, "");
    const email = normEmail(raw);
    const u = okMobile(mob) ? await findUser(env, "mobile", mob) : okEmail(email) ? await findUser(env, "email", email) : null;
    const good = u && u.passHash && sameText(await pbkdf2(String(d.password || ""), u.salt), u.passHash);
    if (!good) { await new Promise(r => setTimeout(r, 700)); return resp({ ok: false, error: "Wrong mobile/email or password. Forgot it? Sign in with a code and set a new password." }, 401); }
    return resp({ ok: true, user: publicUser(u) }, 200, await userCookie(env, u.id));
  }

  const u = await userFromRequest(request, env);
  if (!u) return resp({ ok: false, signedIn: false }, 401);
  if (path === "/api/account/me") return resp({ ok: true, user: publicUser(u) });

  if (path === "/api/account/profile") {
    if (d.name !== undefined) u.name = clip(d.name, 80);
    for (const k of ["address", "area", "landmark"]) if (d[k] !== undefined) u[k] = clip(d[k], k === "address" ? 300 : 120);
    if (d.email !== undefined && normEmail(d.email) !== u.email) {
      const e = normEmail(d.email);
      if (e && !okEmail(e)) return resp({ ok: false, error: "Please enter a valid email." }, 400);
      if (e && (await findUser(env, "email", e))) return resp({ ok: false, error: "This email is already used by another account." }, 409);
      if (u.email) await env.BK_KV.delete("idx:email:" + u.email);
      u.email = e; u.emailVerified = false;
      if (e) await env.BK_KV.put("idx:email:" + e, u.id);
    }
    if (d.password !== undefined && d.password !== "") {
      if (String(d.password).length < 6) return resp({ ok: false, error: "Password must be at least 6 characters." }, 400);
      u.salt = randHex(16); u.passHash = await pbkdf2(String(d.password), u.salt);
    }
    await saveUser(env, u);
    return resp({ ok: true, user: publicUser(u) });
  }

  if (path === "/api/account/orders") {
    const mobile = u.mobile && u.mobileVerified ? u.mobile : "", email = u.email && u.emailVerified ? u.email : "";
    if (!mobile && !email) return resp({ ok: true, orders: [], needMobile: true });
    if (!env.SHEET_URL || !env.SHEET_TOKEN) return resp({ ok: true, orders: [] });
    try {
      const r = await fetch(env.SHEET_URL, { method: "POST", redirect: "follow", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: env.SHEET_TOKEN, action: "orders", mobile, email }) });
      const body = await r.json().catch(() => ({}));
      return resp({ ok: true, orders: Array.isArray(body.orders) ? body.orders : [], sheetOk: !!body.ok });
    } catch (e) { console.error("Order history failed:", e && e.message); return resp({ ok: true, orders: [], sheetOk: false }); }
  }
  return resp({ ok: false, error: "Not found." }, 404);
}

// POST /api/inquiry: availability questions for inquiry-only products (e.g. Buffalo Meat).
// Email only; it does not touch orders or the Google Sheet.
async function handleInquiry(request, env) {
  if (request.method !== "POST") return json({ success: false, error: "Please use the inquiry form." }, 405);
  if (!env.ORDER_EMAIL || !env.ORDER_TO) return json({ success: false, error: `Please message us on WhatsApp: ${WA}.` }, 503);
  let d;
  try { d = await request.json(); } catch { return json({ success: false, error: "Invalid inquiry form." }, 400); }
  for (const k of ["product", "name", "mobile", "quantity", "message", "email", "website"]) if (typeof d?.[k] !== "string") d[k] = "";
  if (!d.name.trim() || d.name.length > 200) return json({ success: false, error: "Please enter your name." }, 400);
  if (!/^01\d{9}$/.test(d.mobile)) return json({ success: false, error: "Please enter a valid 11-digit mobile number." }, 400);
  if (d.quantity.length > 100 || d.message.length > 1500 || d.email.length > 200) return json({ success: false, error: "Your message is too long." }, 400);

  let p = null;
  try { p = (await loadCatalog(request, env))[d.product] || null; } catch (e) { console.error("Catalog load failed", e && e.message); }
  const productName = p ? `${p.name}${p.bangla ? " (" + p.bangla + ")" : ""}` : (d.product || "Product");

  const now = new Date();
  const stamp = new Date(now.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
  const inquiryId = "BKQ-" + stamp.slice(0, 10).replaceAll("-", "") + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
  const cell = (k, v) => `<tr><th style="text-align:left;padding:8px;background:#f5f7f1;width:34%">${esc(k)}</th><td style="padding:8px">${esc(v || "—")}</td></tr>`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:700px;margin:auto;color:#173e2b">
<h2 style="background:#8a6d1f;color:#fff;padding:18px;margin:0">BK Agro · Product Inquiry</h2>
<p><b>Inquiry:</b> ${inquiryId}<br><b>Received:</b> ${stamp} (Dhaka time)</p>
<table style="border-collapse:collapse;width:100%">
${cell("Product", productName)}${p && p.price ? cell("Listed price", taka(p.price) + " / " + (p.unit || "kg")) : ""}${cell("Name", d.name)}${cell("Mobile", d.mobile)}${cell("Email", d.email)}${cell("Quantity wanted", d.quantity)}${cell("Message", d.message)}${d.website ? cell("Note", "Hidden anti-spam field was filled (can be browser autofill).") : ""}</table>
<p>This is an inquiry, not an order. Please reply to confirm availability.</p>
<p><a href="tel:${esc(d.mobile)}">📞 Call customer</a> &nbsp;·&nbsp; <a href="https://wa.me/88${esc(d.mobile)}">💬 WhatsApp customer</a></p></div>`;
  const from = env.ORDER_FROM || "orders@bkagrobd.com", to = env.ORDER_TO;
  const subject = `Inquiry ${inquiryId} — ${oneLine(p ? p.name : d.product)} — ${oneLine(d.name)}`;
  const replyTo = d.email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(d.email) ? `Reply-To: <${oneLine(d.email)}>` : null;
  const raw = [
    `From: BK Agro Orders <${from}>`, `To: <${to}>`, replyTo,
    `Subject: =?UTF-8?B?${b64(subject).replace(/\r\n/g, "")}?=`,
    `Date: ${now.toUTCString()}`, `Message-ID: <${crypto.randomUUID()}@bkagrobd.com>`,
    "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(html)
  ].filter(l => l !== null).join("\r\n");
  try { await env.ORDER_EMAIL.send(new EmailMessage(from, to, raw)); }
  catch (err) { console.error("Inquiry email failed:", err && err.message); return json({ success: false, error: `We could not send your inquiry. Please message us on WhatsApp: ${WA}.` }, 502); }
  return json({ success: true, inquiryId });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/assets/products.js") return serveProductsJs(request, env).catch(e => { console.error("products.js", e && e.message); return env.ASSETS.fetch(request); });
    if (path === "/assets/site.js") return serveSiteJs(request, env).catch(e => { console.error("site.js", e && e.message); return env.ASSETS.fetch(request); });
    if (path.startsWith("/media/")) return serveMedia(path, env);
    if (path === "/api/order" || path === "/api/order/") return handleOrder(request, env);
    if (path === "/api/inquiry" || path === "/api/inquiry/") return handleInquiry(request, env);
    if (path.startsWith("/api/admin/")) return handleAdmin(request, env, path.replace(/\/$/, ""));
    if (path.startsWith("/api/account/")) return handleAccount(request, env, path.replace(/\/$/, ""));
    return env.ASSETS.fetch(request);
  }
};
