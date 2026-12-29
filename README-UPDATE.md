BK AGRO — December product release

- Product details: product.html?id=PRODUCT_ID; multiple photos, Bengali descriptions.
- Beef: Tk 860/kg; beef head: Tk 600/kg (temporary beef image until head photo supplied); liver: Tk 750/kg.
- All eggs: 12 per box; Layer Tk 180, Pakistani Tk 200, Deshi Tk 250, Duck Tk 250.
- Categories: Eggs, Birds, Red Meat.
- Checkout: Division, District (64), area/upazila (curated areas; Other manual entry), 4-digit postcode, preferred delivery day (Thursday, Friday or Saturday). Not all upazilas are preloaded; customers may type missing area.
- Free delivery above Tk 5,000 is advertised; shipping fee calculation is not automated.
- The claim organic has NOT been added: organic certification is not established.
- Email API: Cloudflare Pages Functions at /api/order. Set RESEND_API_KEY and verified ORDER_FROM_EMAIL; test on deployed Cloudflare Pages. ZIP alone cannot send live email.
- The site is a static preview; form submission requires live deployment.

UPDATE — 13 Dec 2026
- Raj Hash (by pieces) is now priced at 3 kg per piece and added to the cart, checkout, email and Google Sheet total.
- Every website order can also be posted to the BK Agro WhatsApp group. This needs two Cloudflare secrets on the "bkagro" Worker
  (Settings → Variables and Secrets → Add, type "Secret"):
    WA_SEND_URL  = the send-message address from your WhatsApp sending service (for example Green API "sendMessage" URL, which includes its token)
    WA_GROUP_ID  = the group's ID from that service (looks like 1203630xxxxxxxx@g.us)
  Until both are set, nothing is sent to WhatsApp and orders work exactly as before (email + Google Sheet).
  A WhatsApp failure never stops an order.

UPDATE — 23 Dec 2026: customer SMS (Green Heritage IT panel)
- After every website order the customer gets an order-confirmation SMS (English, no amounts: order number + items only).
- Needs two settings on the "bkagro" Worker (Cloudflare → Workers & Pages → bkagro → Settings → Variables and Secrets):
    SMS_API_KEY = the API key from sms.greenheritageit.com → Config → Create API (type: Secret)
    SMS_MASK    = the approved masking name exactly as the panel shows it, e.g. BK Agro (type: Secret or Text)
  Until both are set, no SMS is sent and orders work exactly as before. An SMS failure never stops an order.
- Each order uses about 2 SMS (more if the order has many items). Keep the panel's Masking balance topped up.

## Dec 27, 2026 — Groceries: Khejur Gur & Gawa Ghee
- Groceries section is live (no more "Coming Soon"): Granulated Date Palm Jaggery (দানাদার খেজুরের গুড়) ৳730/kg (BKAGRO-0016), Gawa Ghee ৳1,000 per 500 g (BKAGRO-0017).
- Photos: images/khejur-gur.webp and images/gawa-ghee.webp (temporary; replace with real product photos later, same file names).
- groceries.html now lists the grocery products. SMS short names added in worker.js.
- Delivery days removed: no more "Thursday, Friday & Saturday" anywhere (top ticker, home, How to Order, Terms). Checkout no longer asks for a delivery day; BK Agro calls the customer to fix the delivery day and time.

## Dec 30, 2026 — Prices, cart feedback, admin phone orders
- Prices: Pakistani chicken with skin ৳870, without skin ৳900; granulated gur ৳700.
- Cart: floating cart button with count (assets/cart-ux.js), orange "Added to Cart" for 3 s, 3-second "added" message.
- Admin: bkagrobd.com/admin.html — two logins (Istiak, Masiat). Add two Cloudflare secrets on the bkagro Worker:
  ADMIN_PASS_ISTIAK and ADMIN_PASS_MASIAT (choose the passwords yourself; never share them in chat).
  Phone orders accept any weight (e.g. 7.2 kg), optional own rate, optional delivery charge, SMS on/off,
  and go to the order sheet, email and WhatsApp group exactly like website orders.
- Admin editing (Dec 30): Products & prices tab and Site text & photos tab in admin.html. Changes are stored in
  Workers KV namespace "bkagro-content" (binding BK_KV in wrangler.jsonc) and photos are served at /media/...
  The Worker now serves /assets/products.js and /assets/site.js with these changes merged in.
