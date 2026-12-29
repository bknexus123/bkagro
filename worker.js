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
  const res = await env.ASSETS.fetch(new Request(new URL("/assets/products.js", request.url)));
  const text = await res.text();
  const start = text.indexOf("["), end = text.lastIndexOf("]");
  const list = JSON.parse(text.slice(start, end + 1));
  return Object.fromEntries(list.map(p => [p.id, p]));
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
// Two admin logins. Passwords live only in Cloudflare secrets ADMIN_PASS_ISTIAK and ADMIN_PASS_MASIAT.
// A login gives a signed cookie for 12 hours; changing a password signs that admin out everywhere.
const ADMINS = { istiak: { label: "Istiak", secret: "ADMIN_PASS_ISTIAK" }, masiat: { label: "Masiat", secret: "ADMIN_PASS_MASIAT" } };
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
  return json({ ok: false, error: "Not found." }, 404);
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
    if (path === "/api/order" || path === "/api/order/") return handleOrder(request, env);
    if (path === "/api/inquiry" || path === "/api/inquiry/") return handleInquiry(request, env);
    if (path.startsWith("/api/admin/")) return handleAdmin(request, env, path.replace(/\/$/, ""));
    return env.ASSETS.fetch(request);
  }
};
