const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];const P=window.PRODUCTS,S=window.SITE;let cart=JSON.parse(localStorage.getItem('bk_cart')||'{}');cart=Object.fromEntries(Object.entries(cart).filter(([id])=>{id=id.split('#')[0];const pc=id.endsWith('@pcs'),b=pc?id.slice(0,-4):id;return P.some(p=>p.id===b&&!p.inquiry&&(!pc||p.pieceGrams))}));try{localStorage.setItem('bk_cart',JSON.stringify(cart))}catch(e){}const save=()=>{localStorage.setItem('bk_cart',JSON.stringify(cart));updateCount()};const count=()=>Object.entries(cart).reduce((t,[id,n])=>{const p=P.find(x=>x.id===id);return t+(p&&p.grams?1:Number(n)||0)},0);function updateCount(){$$('.count').forEach(x=>x.textContent=count())}function toast(t){let el=$('#toast');if(!el)return;el.textContent=t;el.classList.remove('toast-show');void el.offsetWidth;el.classList.add('toast-show');clearTimeout(window.bkToastTimer);window.bkToastTimer=setTimeout(()=>el.classList.remove('toast-show'),1400)}function isInquiry(id){return P.some(p=>p.id===id&&p.inquiry)}function add(id,n=1){if(isInquiry(id)){if(window.openInquiry)openInquiry(id);return}cart[id]=(cart[id]||0)+n;save();let b=typeof event!=="undefined"&&event?event.target:null;if(b&&b.tagName==='BUTTON'){let old=b.textContent;b.textContent='✓ Added to Cart';b.classList.add('added-flash');setTimeout(()=>{b.textContent=old;b.classList.remove('added-flash')},1000)}}function buyNow(id,n=1){if(isInquiry(id)){if(window.openInquiry)openInquiry(id);return}cart[id]=(cart[id]||0)+n;save();location.href='checkout.html'}function change(id,n){cart[id]=(cart[id]||0)+n;if(cart[id]<=0)delete cart[id];save();renderCart();renderSummary()}function unit(p,n){return p.eggs?`${n} box(es) (${n*30} eggs)`:`${n} ${p.unit}`} function bn(n){return String(n)}function renderProducts(filter='all'){let el=$('#productgrid');if(!el)return;let arr=P.filter(p=>filter==='all'||p.category===filter||p.sub===filter);el.innerHTML=arr.map(p=>`<article class="product"><div class="photo"><img loading="lazy" src="images/${p.image}" alt="${p.name}"></div><div class="body"><div class="tag">${p.category}${p.coming?' · Coming Soon':''}</div><h3>${p.name}</h3><p>${p.description}</p>${p.coming?'<div class="message">Coming Soon</div>':`<div class="price">${p.price?`৳${p.price.toLocaleString('en-BD')} / ${p.unit}`:''}${p.eggs?' · 30 eggs per box':''}</div><div class="quantity"><button aria-label="Decrease quantity" onclick="qty('${p.id}',-1)">−</button><span id="q-${p.id}">1</span><button aria-label="Increase quantity" onclick="qty('${p.id}',1)">+</button></div><button class="btn" onclick="add('${p.id}',Number($('#q-${p.id}').dataset.qty||1))">Add to Cart</button>`}</div></article>`).join('')}function qty(id,d){let e=$('#q-'+id);let n=Math.max(1,Number(e.dataset.qty||1)+d);e.dataset.qty=n;e.textContent=bn(n)}function renderCart(){let el=$('#cartlist');if(!el)return;let ids=Object.keys(cart);el.innerHTML=ids.length?ids.map(id=>{let p=P.find(x=>x.id===id);if(!p)return '';return `<div class="cartitem"><div class="cartrow"><img src="images/${p.image}" alt=""><div><b>${p.name}</b><div class="small">${unit(p,cart[id])}</div></div></div><div class="quantity"><button onclick="change('${id}',-1)">−</button><span>${bn(cart[id])}</span><button onclick="change('${id}',1)">+</button></div></div>`}).join(''):'<div class="empty">Your cart is empty.</div>';let btn=$('#goCheckout');if(btn)btn.style.display=ids.length?'inline-flex':'none'}function renderSummary(){let el=$('#summary');if(!el)return;let ids=Object.keys(cart);el.innerHTML=ids.length?ids.map(id=>{let p=P.find(x=>x.id===id);if(!p)return '';return `<p><b>${p.name}</b><br><span class="small">${unit(p,cart[id])}</span></p>`}).join(''):'Your cart is empty';let beef=$('#beefNote');if(beef)beef.style.display=cart.beef?'block':'none'}function layout(){let header=`<div class="delivery-ticker bk-delivery-ticker" role="status" aria-label="ডেলিভারির দিন"><div class="bk-delivery-inner">${Array(6).fill('<span>আমরা প্রতি সপ্তাহের বৃহস্পতি, শুক্র ও শনিবার ডেলিভারি দিয়ে থাকি</span>').join('')}</div></div><header class="header"><div class="wrap nav"><a class="brand" href="index.html"><img src="bk-agro-logo.png" alt="BK Agro"></a><nav class="menu">${S.menu.map(x=>`<a href="${x[0]}">${x[1]}</a>`).join('')}</nav><div class="actions"><a class="iconlink" aria-label="Call" href="tel:${S.phone}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 3.09 5.18 2 2 0 0 1 5.08 3h3a2 2 0 0 1 2 1.72l.55 2.81a2 2 0 0 1-.57 1.85L8.1 11.3a16 16 0 0 0 4.6 4.6l1.92-1.96a2 2 0 0 1 1.85-.57l2.81.55A2 2 0 0 1 22 16.92Z"/></svg></a><a class="cartlink" href="cart.html" aria-label="Cart"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.5 13h12l3-9H6"/></svg> <span class="count">0</span></a><button class="hamb" aria-label="Menu" onclick="$('.mobilemenu').classList.toggle('show')">☰</button></div></div><nav class="mobilemenu wrap">${S.menu.map(x=>`<a href="${x[0]}">${x[1]}</a>`).join('')}</nav></header>`;let footer=`<footer class="footer"><div class="wrap"><div class="footgrid"><div><h3>BK Agro</h3><p class="foot-tagline">Farm &amp; Natural Foods</p><div class="social"><a href="tel:${S.phone}" aria-label="Phone"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 3.09 5.18 2 2 0 0 1 5.08 3h3a2 2 0 0 1 2 1.72l.55 2.81a2 2 0 0 1-.57 1.85L8.1 11.3a16 16 0 0 0 4.6 4.6l1.92-1.96a2 2 0 0 1 1.85-.57l2.81.55A2 2 0 0 1 22 16.92Z"/></svg></a><a href="${S.facebook}" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.1 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.45 2.89h-2.33v6.99A10 10 0 0 0 22 12"/></svg></a><a href="${S.instagram}" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6" r="1" fill="currentColor"/></svg></a></div></div><div><h3>Explore</h3><a href="index.html#shop">All Products</a><br><a href="about.html">Our Farm</a><br><a href="how-to-order.html">How to Order</a><br><a href="contact.html">Contact</a></div><div><h3>Support</h3><a href="terms.html">Terms & Conditions</a><br><a href="return-policy.html">Return & Refund Policy</a><br><a href="privacy-policy.html">Privacy Policy</a><br><a href="mailto:info@bkagrobd.com">info@bkagrobd.com</a><p style="margin-top:12px">+880 1342-117777</p><a href="https://share.google/g9g9R55w9zO2mrFkF" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:5px"><path d="M3 10.5 12 3l9 7.5V21h-7v-7h-4v7H3z"/></svg> Jhaubaria, Meherpur Sadar, Meherpur, Khulna-7100 · Google Maps</a></div></div><div class="bottom">Copyright © 2026 BK Agro. All rights reserved.</div></div></footer><div id="toast" class="toast"></div><a class="bk-wa-float" href="https://wa.me/${S.wa}" target="_blank" rel="noopener noreferrer" aria-label="Chat with BK Agro on WhatsApp" title="Chat on WhatsApp"><svg viewBox="0 0 32 32" aria-hidden="true" width="27" height="27" fill="currentColor"><path d="M16 .8A15.1 15.1 0 0 0 3.1 23.7L1 31l7.5-2a15.2 15.2 0 1 0 7.5-28.2Zm0 27.5c-2.4 0-4.8-.7-6.8-2l-.5-.3-4.4 1.2 1.2-4.3-.3-.5a12.4 12.4 0 1 1 10.8 5.9Zm6.8-9.3c-.4-.2-2.3-1.1-2.7-1.2-.4-.1-.6-.2-.9.2-.3.4-1 1.2-1.2 1.5-.2.2-.4.3-.8.1-.4-.2-1.6-.6-3.1-1.9-1.1-1-1.9-2.2-2.1-2.6-.2-.4 0-.6.2-.8l.6-.7c.2-.2.3-.4.4-.7.1-.3 0-.5-.1-.7-.1-.2-.9-2.2-1.2-3-.3-.7-.6-.6-.9-.6h-.8c-.3 0-.7.1-1 .5-.3.4-1.3 1.3-1.3 3.2s1.4 3.7 1.6 3.9c.2.3 2.7 4.1 6.6 5.7.9.4 1.6.6 2.2.7.9.3 1.7.2 2.3.1.7-.1 2.3-.9 2.6-1.8.3-.9.3-1.7.2-1.8-.1-.2-.3-.3-.7-.5Z"/></svg></a>`;$('#header').innerHTML=header;$('#footer').innerHTML=footer;updateCount();initCookieConsent();}function slides(){let slides=$$('.slide'),dots=$('#dots');if(!slides.length)return;let i=0;dots.innerHTML=slides.map((_,j)=>`<button aria-label="স্লাইড ${j+1}" onclick="setSlide(${j})"></button>`).join('');window.setSlide=j=>{i=j;slides.forEach((s,k)=>s.classList.toggle('active',k===i));$$('button',dots).forEach((s,k)=>s.classList.toggle('active',k===i))};setSlide(0);let timer=setInterval(()=>setSlide((i+1)%slides.length),5000);let h=$('.hero');h.addEventListener('mouseenter',()=>clearInterval(timer));h.addEventListener('mouseleave',()=>timer=setInterval(()=>setSlide((i+1)%slides.length),5000))}const WEIGHT_NOTE="Meat is billed on actual weight, so the final amount may change slightly. We'll confirm the exact total by phone or email.";
function unit(p,n){return p.eggs?`${n} ${n===1?'box':'boxes'} (${n*p.eggs} eggs)`:`${n} kg`}
function money(n){return '৳ ' + Number(n).toLocaleString('en-BD')}
function estimatedTotal(){return Object.entries(cart).reduce((sum,[id,n])=>{let p=P.find(x=>x.id===id);return sum+(p?.price||0)*n},0)}
function priceRows(){return `<div class="estimate"><strong>Estimated total: ${money(estimatedTotal())}</strong><p>${WEIGHT_NOTE}</p></div>`}
function renderProducts(filter='all'){
 const el=$('#productgrid');if(!el)return;
 if(filter==='Groceries'){el.innerHTML='<div class="coming-soon-panel"><span class="cs-badge">GROCERIES</span><h3>Coming Soon</h3><p lang="bn">শীঘ্রই আসছে BK Agro-র গ্রোসারি পণ্য।</p></div>';return}
 const arr=P.filter(p=>filter==='all'||p.category===filter);
 el.innerHTML=arr.map(p=>`<article class="product bk-clean-card" data-id="${p.id}"><a class="photo" href="product.html?id=${encodeURIComponent(p.id)}" aria-label="View ${p.name}"><img loading="lazy" src="images/${p.image}" alt="${p.name}"></a><div class="body"><h3><a href="product.html?id=${encodeURIComponent(p.id)}">${p.name}</a></h3><div class="bn-name" lang="bn">${p.bangla}</div>${p.preorder?'<div class="preorder-badge">🕒 Pre-Order Only</div>':''}<div class="price"><span class="price-amount">${money(p.price)}</span><span class="price-unit"> / ${p.eggs?'12 eggs':(p.grams?weightText(p,1):'kg')}</span></div><a class="details-link" href="product.html?id=${encodeURIComponent(p.id)}">View Details →</a>${p.inquiry?`<div class="inquiry-note" lang="bn">পাওয়া যাবে কিনা জানতে Inquiry পাঠান</div><div class="card-buttons inquiry-buttons"><button class="btn inquiry-btn" type="button" onclick="openInquiry('${p.id}')">Inquiry</button></div>`:`<div class="quantity"><button aria-label="Decrease quantity" onclick="qty('${p.id}',-1)">−</button><span id="q-${p.id}">${p.grams?weightText(p,1):(p.unit==='kg'?'1 kg':1)}</span><button aria-label="Increase quantity" onclick="qty('${p.id}',1)">+</button></div><div class="card-buttons"><button class="btn" onclick="add('${p.id}',Number($('#q-${p.id}').dataset.qty||1))">Add to Cart</button><button class="btn buy-now${p.preorder?' preorder-btn':''}" onclick="buyNow('${p.id}',Number($('#q-${p.id}').dataset.qty||1))">${p.preorder?'Pre-Order':'Buy Now'}</button></div>`}</div></article>`).join('');
}

function renderCart(){
 let el=$('#cartlist');if(!el)return;
 let ids=Object.keys(cart).filter(id=>P.some(p=>p.id===id));
 el.innerHTML=ids.length?ids.map(id=>{let p=P.find(x=>x.id===id),n=cart[id];return `<div class="cartitem"><div class="cartrow"><img src="images/${p.image}" alt=""><div><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<div class="small">${unit(p,n)}</div><div class="line-price">${money(p.price)} / ${p.unit} · ${money(p.price*n)}</div></div></div><div class="quantity"><button onclick="change('${id}',-1)">−</button><span>${p.grams?weightText(p,n):(p.unit==='kg'?n+' kg':n)}</span><button onclick="change('${id}',1)">+</button></div></div>`}).join('')+priceRows():'<div class="empty">Your cart is empty.</div>';
 let btn=$('#goCheckout');if(btn)btn.style.display=ids.length?'inline-flex':'none';
}
function renderSummary(){
 let el=$('#summary');if(!el)return;
 let ids=Object.keys(cart).filter(id=>P.some(p=>p.id===id));
 el.innerHTML=ids.length?ids.map(id=>{let p=P.find(x=>x.id===id),n=cart[id];return `<p><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<br><span class="small">${unit(p,n)} · ${money(p.price)} / ${p.unit} · ${money(p.price*n)}</span></p>`}).join('')+priceRows():'Your cart is empty';
 let beef=$('#beefNote');if(beef)beef.style.display=cart.beef?'block':'none';
}
function checkout(){
 const form=$('#checkoutForm');if(!form)return;
 let stored={};try{stored=JSON.parse(localStorage.getItem('bk_customer')||'{}')}catch(e){}
 Object.keys(stored).forEach(k=>{if(form.elements[k]&&k!=='agree')form.elements[k].value=stored[k]});
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!Object.keys(cart).length){toast('Please add products to your cart');return}
  if(!form.reportValidity())return;
  const d=Object.fromEntries(new FormData(form).entries());
  if(!/^01\d{9}$/.test(d.mobile)){alert('Enter a valid 11-digit mobile number');return}
  const items=Object.entries(cart).filter(([k])=>keyInfo(k).p).map(([k,quantity])=>{const i=keyInfo(k);return i.pcs?{id:i.id,quantity,unit:'pcs'}:(i.cut?{id:i.id,quantity,cut:i.cut}:{id:i.id,quantity})});
  const total=money(grandTotal());const pre=hasPreorderInCart();
  const status=$('#emailStatus'),submit=form.querySelector('button[type="submit"]');
  status.hidden=false;status.textContent='Sending your order securely…';submit.disabled=true;
  try{
   const response=await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customer:d,items}),cache:'no-store'});
   const data=await response.json().catch(()=>({}));
   if(!response.ok||data.success!==true||!data.orderId)throw new Error(data.error||'Email delivery unavailable');
   status.textContent='Order submitted successfully. Reference: '+data.orderId+'. Estimated total: '+total+(deliveryFee(itemsSubtotal())?' (including ৳80 delivery charge)':' (free delivery)')+(hasPcsInCart()?' + Raj Hash price':'')+'. BK Agro has been notified by email. We will contact you using your phone number to confirm.'+(hasPcsInCart()?' রাজহাঁসের দাম নির্ধারিত হবে প্রসেসের পর প্রকৃত ওজন অনুযায়ী; অর্ডার ডেলিভারির পূর্বে BK Agro থেকে আপনাকে জানিয়ে দেওয়া হবে।':'')+'\n\nআপনার অর্ডারটি আমরা প্রি-অর্ডার হিসেবে গ্রহণ করেছি। পণ্য পাওয়া গেলেই আমরা আপনার সঙ্গে যোগাযোগ করব এবং ডেলিভারির ব্যবস্থা করব।';
   status.classList.add('email-success');
   const saved={...d};delete saved.agree;localStorage.setItem('bk_customer',JSON.stringify(saved));
   localStorage.setItem('bk_last_order',JSON.stringify({orderId:data.orderId,items,total}));
   cart={};save();renderSummary();
   form.reset();
  }catch(err){
   status.textContent=(location.protocol==='file:'?'This is an offline preview. Submit orders on the deployed Cloudflare Pages website. ':'Your order was not submitted. ')+(err.message||'Please contact info@bkagrobd.com.')+' Your cart has been kept. Please try again.';
   status.classList.remove('email-success');console.error('BK Agro order delivery:',err);
  }finally{submit.disabled=false}
 });
}

document.addEventListener('DOMContentLoaded',()=>{layout();renderProducts();slides();renderCart();renderSummary();checkout();$$('[data-filter]').forEach(b=>b.onclick=()=>{$$('[data-filter]').forEach(x=>x.classList.remove('active'));b.classList.add('active');renderProducts(b.dataset.filter)});$$('[data-filter-link]').forEach(a=>a.addEventListener('click',()=>{const b=$(`[data-filter="${a.dataset.filterLink}"]`);if(b)b.click()}))});
function initCookieConsent(){if(localStorage.getItem('bk_cookie_choice'))return;const panel=document.createElement('aside');panel.id='cookieConsent';panel.className='cookie-consent';panel.setAttribute('role','region');panel.setAttribute('aria-label','Cookie preferences');panel.innerHTML=`<p><strong>We use cookies.</strong><span class="cookie-more"> Essential storage keeps your cart and preferences.</span></p><div class="cookie-buttons"><button type="button" class="cookie-secondary" id="cookieEssential">Essential only</button><button type="button" id="cookieAccept">Accept</button></div>`;
document.body.insertBefore(panel,document.body.firstChild);
document.getElementById('cookieEssential').onclick=()=>chooseCookies('essential');document.getElementById('cookieAccept').onclick=()=>chooseCookies('all');function chooseCookies(v){localStorage.setItem('bk_cookie_choice',v);panel.classList.add('cookie-hide');setTimeout(()=>panel.remove(),220)}}

/* Round 4: 500 g steps for birds, pre-order eggs (these declarations override the older ones above) */
const PREORDER_TEXT='এই পণ্যের বিপুল চাহিদার কারণে আমাদের সরবরাহ করতে বেশ হিমশিম খেতে হচ্ছে। তাই বর্তমানে পণ্যটি শুধুমাত্র প্রি-অর্ডারের মাধ্যমে সরবরাহ করা হচ্ছে। আপনার অর্ডার নিশ্চিত হলে আমাদের প্রতিনিধি আপনার সঙ্গে যোগাযোগ করে ডেলিভারির তারিখ ও সময় নির্ধারণ করবেন।';
function weightText(p,n){const g=(p.grams||0)*n;return g>=1000?(+(g/1000).toFixed(2))+' kg':g+' g'}
function unit(p,n){let t=p.eggs?`${n} ${n===1?'box':'boxes'} (${n*p.eggs} eggs)`:(p.grams?weightText(p,n):`${n} ${p.unit||'kg'}`);return p.preorder?t+' · Pre-Order':t}
function qty(id,d){const e=$('#q-'+id);if(!e)return;const p=P.find(x=>x.id===id)||{};const n=Math.max(1,Math.min(100,Number(e.dataset.qty||1)+d));e.dataset.qty=n;e.textContent=p.grams?weightText(p,n):(p.unit==='kg'?n+' kg':String(n));
 const card=e.closest('.product');if(card&&p.price){const a=card.querySelector('.price-amount'),u=card.querySelector('.price-unit');if(a)a.textContent=money(p.price*n);if(u)u.textContent=' / '+(p.eggs?`${n*p.eggs} eggs`:(p.grams?weightText(p,n):`${n} kg`))}}
function hasPreorderInCart(){return Object.keys(cart).some(id=>P.some(p=>p.id===id&&p.preorder))}
function preorderBanner(){const box=document.getElementById('preorderNotice');if(!box)return;const on=hasPreorderInCart();box.hidden=!on;if(box.parentNode.classList.contains('preorder-wrap'))box.parentNode.hidden=!on}
document.addEventListener('DOMContentLoaded',()=>{
 const form=document.getElementById('checkoutForm');
 if(form&&!document.getElementById('preorderNotice')){const n=document.createElement('div');n.id='preorderNotice';n.className='preorder-notice';n.setAttribute('role','note');n.innerHTML='<strong>🕒 Pre-Order</strong><p lang="bn">'+PREORDER_TEXT+'</p>';const grid=form.closest('.checkoutlayout')||form;const w=document.createElement('div');w.className='wrap preorder-wrap';w.appendChild(n);grid.parentNode.insertBefore(w,grid);}
 preorderBanner();
});


/* Round 5: poultry by kg or by pieces, ৳80 delivery charge under ৳5,000 */
const PCS_NOTE='পিস হিসেবে দেখানো দামটি আনুমানিক, একদম সঠিক দাম নয়। মুরগি বা হাঁসের প্রকৃত ওজনের উপর চূড়ান্ত দাম নির্ধারণ করা হবে। ডেলিভারির কিছুদিন আগে আমাদের প্রতিনিধি ফোনে আপনাকে সঠিক দাম জানিয়ে দেবেন।';
window.PCS_NOTE_TEXT=PCS_NOTE;const DELIVERY_FEE=80,FREE_DELIVERY_MIN=5000;
function keyInfo(k){const pcs=String(k).endsWith('@pcs'),id=pcs?k.slice(0,-4):k;return{id,pcs,p:P.find(x=>x.id===id&&(!pcs||x.pieceGrams))}}
function pieceKg(p,n=1){return +((p.pieceGrams||0)*n/1000).toFixed(2)}
function piecePrice(p,n=1){return Math.round(p.price*(p.pieceGrams||0)*n/1000)}
function lineTotal(k,n){const i=keyInfo(k);if(!i.p)return 0;return i.pcs?piecePrice(i.p,n):i.p.price*n}
function pcsText(n){return n+' pcs'}
function lineQty(k,n){const i=keyInfo(k);return i.pcs?`${pcsText(n)} (≈ ${pieceKg(i.p,n)} kg)`:unit(i.p,n)}
function itemsSubtotal(){return Object.entries(cart).reduce((s,[k,n])=>s+lineTotal(k,n),0)}
function deliveryFee(sub){return sub>0&&sub<FREE_DELIVERY_MIN?DELIVERY_FEE:0}
function grandTotal(){const s=itemsSubtotal();return s+deliveryFee(s)}
function estimatedTotal(){return grandTotal()}
function hasPcsInCart(){return Object.keys(cart).some(k=>keyInfo(k).pcs)}
function hasPreorderInCart(){return Object.keys(cart).some(k=>{const i=keyInfo(k);return i.p&&i.p.preorder})}
function priceRows(){const s=itemsSubtotal(),f=deliveryFee(s);return `<div class="estimate"><div class="est-row"><span>Subtotal</span><span>${money(s)}</span></div><div class="est-row"><span>Delivery charge</span><span>${f?money(f):'Free'}</span></div>${f?`<p class="free-hint" lang="bn">আর ${money(FREE_DELIVERY_MIN-s)} -এর পণ্য যোগ করলে ডেলিভারি ফ্রি।</p>`:''}<strong>Estimated total: ${money(s+f)}</strong><p>${WEIGHT_NOTE}</p>${hasPcsInCart()?`<p class="pcs-note" lang="bn">${PCS_NOTE}</p>`:''}<p class="small" lang="bn">৳৫,০০০-এর নিচে অর্ডারে ৳৮০ ডেলিভারি চার্জ; ৳৫,০০০ বা তার বেশি হলে ডেলিভারি ফ্রি।</p></div>`}
function cartKeys(){return Object.keys(cart).filter(k=>keyInfo(k).p)}
function renderCart(){
 let el=$('#cartlist');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p,pcs}=keyInfo(k),n=cart[k];return `<div class="cartitem"><div class="cartrow"><img src="images/${p.image}" alt=""><div><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}${pcs?' <span class="pcs-tag">পিস</span>':''}<div class="small">${lineQty(k,n)}</div><div class="line-price">${pcs?`≈ ${money(piecePrice(p))} / pc · ≈ ${money(lineTotal(k,n))}`:`${money(p.price)} / ${p.unit} · ${money(lineTotal(k,n))}`}</div></div></div><div class="quantity"><button onclick="change('${k}',-1)">−</button><span>${pcs?pcsText(n):(p.unit==='kg'?n+' kg':n)}</span><button onclick="change('${k}',1)">+</button></div></div>`}).join('')+priceRows():'<div class="empty">Your cart is empty.</div>';
 let btn=$('#goCheckout');if(btn)btn.style.display=ks.length?'inline-flex':'none';
}
function renderSummary(){
 let el=$('#summary');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p,pcs}=keyInfo(k),n=cart[k];return `<p><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}${pcs?' <span class="pcs-tag">পিস</span>':''}<br><span class="small">${lineQty(k,n)} · ${pcs?'≈ '+money(lineTotal(k,n)):money(p.price)+' / '+p.unit+' · '+money(lineTotal(k,n))}</span></p>`}).join('')+priceRows():'Your cart is empty';
 let beef=$('#beefNote');if(beef)beef.style.display=cart.beef?'block':'none';
 if(typeof preorderBanner==='function')preorderBanner();
}
function qtyPcs(id,d){const e=$('#qp-'+id);if(!e)return;const p=P.find(x=>x.id===id);const n=Math.max(1,Math.min(200,Number(e.dataset.qty||1)+d));e.dataset.qty=n;e.textContent=pcsText(n);const t=$('#qpt-'+id);if(t)t.textContent='≈ '+money(piecePrice(p,n))+' (≈ '+pieceKg(p,n)+' kg)'}
function pcsBlock(p){if(!p.pieceGrams)return '';return `<div class="pcs-block"><div class="pcs-head" lang="bn">পিস হিসেবে নিন <small>(প্রতি পিস আনুমানিক ${p.pieceGrams>=1000?(p.pieceGrams/1000)+' কেজি':p.pieceGrams+' গ্রাম'})</small></div><div class="pcs-line"><div class="quantity"><button aria-label="Decrease pieces" onclick="qtyPcs('${p.id}',-1)">−</button><span id="qp-${p.id}" data-qty="1">1 pcs</span><button aria-label="Increase pieces" onclick="qtyPcs('${p.id}',1)">+</button></div><span class="pcs-total" id="qpt-${p.id}">≈ ${money(piecePrice(p))} (≈ ${pieceKg(p)} kg)</span></div><button class="btn btn-pcs" onclick="add('${p.id}@pcs',Number($('#qp-${p.id}').dataset.qty||1))">Add pcs to Cart</button><p class="pcs-note" lang="bn">আনুমানিক দাম। চূড়ান্ত দাম ওজন অনুযায়ী; ডেলিভারির আগে ফোনে জানানো হবে।</p></div>`}
function renderProducts(filter='all'){
 const el=$('#productgrid');if(!el)return;
 if(filter==='Groceries'){el.innerHTML='<div class="coming-soon-panel"><span class="cs-badge">GROCERIES</span><h3>Coming Soon</h3><p lang="bn">শীঘ্রই আসছে BK Agro-র গ্রোসারি পণ্য।</p></div>';return}
 const arr=P.filter(p=>filter==='all'||p.category===filter);
 el.innerHTML=arr.map(p=>`<article class="product bk-clean-card" data-id="${p.id}"><a class="photo" href="product.html?id=${encodeURIComponent(p.id)}" aria-label="View ${p.name}"><img loading="lazy" src="images/${p.image}" alt="${p.name}"></a><div class="body"><h3><a href="product.html?id=${encodeURIComponent(p.id)}">${p.name}</a></h3><div class="bn-name" lang="bn">${p.bangla}</div>${p.preorder?'<div class="preorder-badge">🕒 Pre-Order Only</div>':''}<div class="price"><span class="price-amount">${money(p.price)}</span><span class="price-unit"> / ${p.eggs?'12 eggs':'kg'}</span></div><a class="details-link" href="product.html?id=${encodeURIComponent(p.id)}">View Details →</a>${p.inquiry?`<div class="inquiry-note" lang="bn">পাওয়া যাবে কিনা জানতে Inquiry পাঠান</div><div class="card-buttons inquiry-buttons"><button class="btn inquiry-btn" type="button" onclick="openInquiry('${p.id}')">Inquiry</button></div>`:`${p.pieceGrams?'<div class="kg-head" lang="bn">কেজি হিসেবে নিন</div>':''}<div class="quantity"><button aria-label="Decrease quantity" onclick="qty('${p.id}',-1)">−</button><span id="q-${p.id}">${p.unit==='kg'?'1 kg':1}</span><button aria-label="Increase quantity" onclick="qty('${p.id}',1)">+</button></div><div class="card-buttons"><button class="btn" onclick="add('${p.id}',Number($('#q-${p.id}').dataset.qty||1))">Add to Cart</button><button class="btn buy-now${p.preorder?' preorder-btn':''}" onclick="buyNow('${p.id}',Number($('#q-${p.id}').dataset.qty||1))">${p.preorder?'Pre-Order':'Buy Now'}</button></div>${pcsBlock(p)}`}</div></article>`).join('');
}

/* Round 6: chicken and duck sold by pieces only (+1 pcs per click), SKU on every product */
function birdWord(p){return p.id==='raj-hash'?'রাজহাঁস':(p.sub==='Chicken'?'মুরগি':'হাঁস')}
function birdNote(p){return `${birdWord(p)} প্রসেস করার পর ওজন করা হয়। তাই দাম ঠিক হবে প্রকৃত ওজন অনুযায়ী, অর্ডারের পর BK Agro থেকে জানিয়ে দেওয়া হবে।`}
window.PCS_NOTE_TEXT='মুরগি ও হাঁস প্রসেস করার পর ওজন করা হয়। তাই পিসের দামটি আনুমানিক; প্রকৃত ওজন অনুযায়ী চূড়ান্ত দাম অর্ডারের পর BK Agro থেকে ফোনে জানিয়ে দেওয়া হবে।';
(function(){let ch=false;Object.keys(cart).forEach(k=>{const p=P.find(x=>x.id===k);if(p&&p.pieceGrams){delete cart[k];ch=true}});if(ch)try{localStorage.setItem('bk_cart',JSON.stringify(cart))}catch(e){}})();
function priceRows(){const s=itemsSubtotal(),f=deliveryFee(s);return `<div class="estimate"><div class="est-row"><span>Subtotal</span><span>${hasPcsInCart()?'≈ ':''}${money(s)}</span></div><div class="est-row"><span>Delivery charge</span><span>${f?money(f):'Free'}</span></div>${f?`<p class="free-hint" lang="bn">আর ${money(FREE_DELIVERY_MIN-s)}-এর পণ্য যোগ করলে ডেলিভারি ফ্রি।</p>`:''}<strong>Estimated total: ${hasPcsInCart()?'≈ ':''}${money(s+f)}</strong><p>${WEIGHT_NOTE}</p>${hasPcsInCart()?`<p class="pcs-note" lang="bn">${window.PCS_NOTE_TEXT}</p>`:''}<p class="small" lang="bn">৳৫,০০০-এর নিচে অর্ডারে ৳৮০ ডেলিভারি চার্জ; ৳৫,০০০ বা তার বেশি হলে ডেলিভারি ফ্রি।</p></div>`}
function renderCart(){
 let el=$('#cartlist');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p,pcs}=keyInfo(k),n=cart[k];return `<div class="cartitem"><div class="cartrow"><img src="images/${p.image}" alt=""><div><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<div class="sku">SKU: ${p.sku||''}</div><div class="small">${lineQty(k,n)}</div><div class="line-price">${pcs?`${money(p.price)} / kg · আনুমানিক ${money(lineTotal(k,n))}`:`${money(p.price)} / ${p.unit} · ${money(lineTotal(k,n))}`}</div></div></div><div class="quantity"><button onclick="change('${k}',-1)">−</button><span>${pcs?pcsText(n):(p.unit==='kg'?n+' kg':n)}</span><button onclick="change('${k}',1)">+</button></div></div>`}).join('')+priceRows():'<div class="empty">Your cart is empty.</div>';
 let btn=$('#goCheckout');if(btn)btn.style.display=ks.length?'inline-flex':'none';
}
function renderSummary(){
 let el=$('#summary');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p,pcs}=keyInfo(k),n=cart[k];return `<p><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<br><span class="sku">SKU: ${p.sku||''}</span><br><span class="small">${lineQty(k,n)} · ${pcs?'আনুমানিক '+money(lineTotal(k,n)):money(p.price)+' / '+p.unit+' · '+money(lineTotal(k,n))}</span></p>`}).join('')+priceRows():'Your cart is empty';
 let beef=$('#beefNote');if(beef)beef.style.display=cart.beef?'block':'none';
 if(typeof preorderBanner==='function')preorderBanner();
}
function renderProducts(filter='all'){
 const el=$('#productgrid');if(!el)return;
 if(filter==='Groceries'){el.innerHTML='<div class="coming-soon-panel"><span class="cs-badge">GROCERIES</span><h3>Coming Soon</h3><p lang="bn">শীঘ্রই আসছে BK Agro-র গ্রোসারি পণ্য।</p></div>';return}
 const arr=P.filter(p=>filter==='all'||p.category===filter);
 el.innerHTML=arr.map(p=>{const bird=!!p.pieceGrams,key=bird?p.id+'@pcs':p.id,qsel=bird?`#qp-${p.id}`:`#q-${p.id}`;
  const stepper=bird?`<div class="quantity"><button aria-label="Decrease pieces" onclick="qtyPcs('${p.id}',-1)">−</button><span id="qp-${p.id}" data-qty="1">1 pcs</span><button aria-label="Increase pieces" onclick="qtyPcs('${p.id}',1)">+</button></div>`:`<div class="quantity"><button aria-label="Decrease quantity" onclick="qty('${p.id}',-1)">−</button><span id="q-${p.id}">${p.unit==='kg'?'1 kg':1}</span><button aria-label="Increase quantity" onclick="qty('${p.id}',1)">+</button></div>`;
  return `<article class="product bk-clean-card" data-id="${p.id}"><a class="photo" href="product.html?id=${encodeURIComponent(p.id)}" aria-label="View ${p.name}"><img loading="lazy" src="images/${p.image}" alt="${p.name}"></a><div class="body"><h3><a href="product.html?id=${encodeURIComponent(p.id)}">${p.name}</a></h3><div class="bn-name" lang="bn">${p.bangla}</div><div class="sku">SKU: ${p.sku||''}</div>${p.preorder?'<div class="preorder-badge">🕒 Pre-Order Only</div>':''}<div class="price"><span class="price-amount">${money(p.price)}</span><span class="price-unit"> / ${p.eggs?'12 eggs':'kg'}</span></div><a class="details-link" href="product.html?id=${encodeURIComponent(p.id)}">View Details →</a>${p.inquiry?`<div class="inquiry-note" lang="bn">পাওয়া যাবে কিনা জানতে Inquiry পাঠান</div><div class="card-buttons inquiry-buttons"><button class="btn inquiry-btn" type="button" onclick="openInquiry('${p.id}')">Inquiry</button></div>`:`${stepper}${bird?`<p class="bird-note" lang="bn">${birdNote(p)}</p>`:''}<div class="card-buttons"><button class="btn" onclick="add('${key}',Number($('${qsel}').dataset.qty||1))">Add to Cart</button><button class="btn buy-now${p.preorder?' preorder-btn':''}" onclick="buyNow('${key}',Number($('${qsel}').dataset.qty||1))">${p.preorder?'Pre-Order':'Buy Now'}</button></div>`}</div></article>`}).join('');
}
function qtyPcs(id,d){const e=$('#qp-'+id);if(!e)return;const n=Math.max(1,Math.min(200,Number(e.dataset.qty||1)+d));e.dataset.qty=n;e.textContent=pcsText(n)}

/* Round 7: chicken/duck price not added to the cart; told before delivery. ৳80 delivery below ৳5,000. */
const BIRD_PRICE_NOTE='দাম নির্ধারিত হবে প্রসেসের পর প্রকৃত ওজন অনুযায়ী। অর্ডার ডেলিভারির পূর্বে BK Agro থেকে আপনাকে জানিয়ে দেওয়া হবে।';
function birdNote(p){return BIRD_PRICE_NOTE}
window.PCS_NOTE_TEXT='মুরগি ও হাঁসের '+BIRD_PRICE_NOTE;
function lineTotal(k,n){const i=keyInfo(k);if(!i.p||i.pcs)return 0;return i.p.price*n}
function lineQty(k,n){const i=keyInfo(k);return i.pcs?pcsText(n):unit(i.p,n)}
function priceRows(){const s=itemsSubtotal(),f=deliveryFee(s),b=hasPcsInCart();return `<div class="estimate">${b?`<div class="est-row"><span>রাজহাঁস</span><span lang="bn">দাম পরে জানানো হবে</span></div>`:''}<div class="est-row"><span>Subtotal${b?' (অন্যান্য পণ্য)':''}</span><span>${money(s)}</span></div><div class="est-row"><span>Delivery charge</span><span>${f?money(f):'Free'}</span></div>${f&&!b?`<p class="free-hint" lang="bn">আর ${money(FREE_DELIVERY_MIN-s)}-এর পণ্য যোগ করলে ডেলিভারি ফ্রি।</p>`:''}<strong>Estimated total: ${money(s+f)}${b?' <span class="plus-bird" lang="bn">+ রাজহাঁসের দাম</span>':''}</strong>${b?`<p class="pcs-note" lang="bn">${window.PCS_NOTE_TEXT}${f?' রাজহাঁসের দামসহ মোট ৳৫,০০০ বা তার বেশি হলে ডেলিভারি চার্জ লাগবে না।':''}</p>`:''}<p>${WEIGHT_NOTE}</p><p class="small" lang="bn">৳৫,০০০-এর নিচে অর্ডারে ৳৮০ ডেলিভারি চার্জ; ৳৫,০০০ বা তার বেশি হলে ডেলিভারি ফ্রি।</p></div>`}
function renderCart(){
 let el=$('#cartlist');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p,pcs}=keyInfo(k),n=cart[k];return `<div class="cartitem"><div class="cartrow"><img src="images/${p.image}" alt=""><div><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<div class="sku">SKU: ${p.sku||''}</div><div class="small">${lineQty(k,n)}</div><div class="line-price">${pcs?`${money(p.price)} / kg · <span lang="bn">দাম ডেলিভারির পূর্বে জানানো হবে</span>`:`${money(p.price)} / ${p.unit} · ${money(lineTotal(k,n))}`}</div></div></div><div class="quantity"><button onclick="change('${k}',-1)">−</button><span>${pcs?pcsText(n):(p.unit==='kg'?n+' kg':n)}</span><button onclick="change('${k}',1)">+</button></div></div>`}).join('')+priceRows():'<div class="empty">Your cart is empty.</div>';
 let btn=$('#goCheckout');if(btn)btn.style.display=ks.length?'inline-flex':'none';
}
function renderSummary(){
 let el=$('#summary');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p,pcs}=keyInfo(k),n=cart[k];return `<p><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<br><span class="sku">SKU: ${p.sku||''}</span><br><span class="small">${lineQty(k,n)} · ${pcs?'<span lang="bn">দাম ডেলিভারির পূর্বে জানানো হবে</span>':money(p.price)+' / '+p.unit+' · '+money(lineTotal(k,n))}</span></p>`}).join('')+priceRows():'Your cart is empty';
 let beef=$('#beefNote');if(beef)beef.style.display=cart.beef?'block':'none';
 if(typeof preorderBanner==='function')preorderBanner();
}


/* Round 8: beef cut choice (Curry Piece / Mix Piece); no order-notes box at checkout */
const CUTS={curry:{en:'Curry Piece',bn:'কারি পিস'},mix:{en:'Mix Piece',bn:'মিক্স পিস'}};
function keyInfo(k){k=String(k);let cut=null;const h=k.indexOf('#');if(h>-1){cut=k.slice(h+1);k=k.slice(0,h)}const pcs=k.endsWith('@pcs'),id=pcs?k.slice(0,-4):k;const p=P.find(x=>x.id===id&&(!pcs||x.pieceGrams)&&(!cut||(x.cuts&&x.cuts.includes(cut))));return{id,pcs,cut,p}}
function cutLabel(c){return CUTS[c]?CUTS[c].en+' ('+CUTS[c].bn+')':''}
function lineQty(k,n){const i=keyInfo(k);return (i.pcs?pcsText(n):unit(i.p,n))+(i.cut?' · '+cutLabel(i.cut):'')}
(function(){let ch=false;Object.keys(cart).forEach(k=>{const p=P.find(x=>x.id===k);if(p&&p.cuts){const nk=k+'#curry';cart[nk]=(cart[nk]||0)+cart[k];delete cart[k];ch=true}});if(ch)try{localStorage.setItem('bk_cart',JSON.stringify(cart))}catch(e){}})();
function cutPicker(id,scope){return `<div class="cut-pick" data-cutfor="${id}" role="radiogroup" aria-label="Cut"><span class="cut-label" lang="bn">কাট বেছে নিন</span><div class="cut-opts">${Object.keys(CUTS).map((c,i)=>`<button type="button" class="cut-opt${i===0?' on':''}" data-cut="${c}" role="radio" aria-checked="${i===0}" onclick="pickCut(this)">${CUTS[c].en}<small lang="bn">${CUTS[c].bn}</small></button>`).join('')}</div></div>`}
function pickCut(b){const g=b.closest('.cut-pick');g.querySelectorAll('.cut-opt').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b)})}
function cutKey(id){const g=document.querySelector(`.cut-pick[data-cutfor="${id}"]`);const on=g&&g.querySelector('.cut-opt.on');return id+'#'+(on?on.dataset.cut:'curry')}
function cutizeCards(){document.querySelectorAll('#productgrid article.product').forEach(a=>{const p=P.find(x=>x.id===a.dataset.id);if(!p||!p.cuts||p.inquiry||a.querySelector('.cut-pick'))return;const q=a.querySelector('.quantity');if(!q)return;q.insertAdjacentHTML('beforebegin',cutPicker(p.id));a.querySelectorAll('.card-buttons .btn').forEach(btn=>{const oc=btn.getAttribute('onclick')||'';btn.setAttribute('onclick',oc.replace(`add('${p.id}',`,`add(cutKey('${p.id}'),`).replace(`buyNow('${p.id}',`,`buyNow(cutKey('${p.id}'),`))})})}
document.addEventListener('DOMContentLoaded',()=>{const g=document.getElementById('productgrid');if(!g)return;cutizeCards();new MutationObserver(cutizeCards).observe(g,{childList:true})});


/* Round 9: everything pre-order; chicken and duck by kg (price added); Raj Hash only by pieces */
const RAJ_NOTE='রাজহাঁস সাধারণত এক পিস ২.৫ থেকে ৩ কেজির মতো হয়ে থাকে। ';
function birdNote(p){return (p&&p.id==='raj-hash'?RAJ_NOTE:'')+BIRD_PRICE_NOTE}
window.PCS_NOTE_TEXT='রাজহাঁসের '+BIRD_PRICE_NOTE;


/* Round 10: beef offers Curry Piece only (cut list comes from each product's "cuts") */
function cutPicker(id){const p=P.find(x=>x.id===id),cs=(p&&p.cuts)||Object.keys(CUTS);return `<div class="cut-pick${cs.length===1?' single':''}" data-cutfor="${id}" role="radiogroup" aria-label="Cut"><span class="cut-label" lang="bn">কাট</span><div class="cut-opts">${cs.map((c,i)=>`<button type="button" class="cut-opt${i===0?' on':''}" data-cut="${c}" role="radio" aria-checked="${i===0}" onclick="pickCut(this)">${CUTS[c].en}<small lang="bn">${CUTS[c].bn}</small></button>`).join('')}</div></div>`}
(function(){let ch=false;Object.keys(cart).forEach(k=>{const h=k.indexOf('#');if(h<0)return;const id=k.slice(0,h),c=k.slice(h+1),p=P.find(x=>x.id===id);if(p&&p.cuts&&!p.cuts.includes(c)){const nk=id+'#'+p.cuts[0];cart[nk]=(cart[nk]||0)+cart[k];delete cart[k];ch=true}});if(ch)try{localStorage.setItem('bk_cart',JSON.stringify(cart))}catch(e){}})();


/* Round 11: Raj Hash by pieces is priced at 3 kg per piece and added to the total like everything else */
const RAJ_NOTE2='রাজহাঁস সাধারণত এক পিস ২.৫ থেকে ৩ কেজির মতো হয়ে থাকে। দাম দেখানো হয়েছে প্রতি পিস ৩ কেজি ধরে; প্রসেসের পর প্রকৃত ওজন অনুযায়ী চূড়ান্ত দাম সামান্য কম-বেশি হতে পারে।';
function birdNote(p){return p&&p.id==='raj-hash'?RAJ_NOTE2:BIRD_PRICE_NOTE}
window.PCS_NOTE_TEXT=RAJ_NOTE2;
function lineTotal(k,n){const i=keyInfo(k);if(!i.p)return 0;return i.pcs?piecePrice(i.p,n):i.p.price*n}
function lineQty(k,n){const i=keyInfo(k);return (i.pcs?pcsText(n)+' (≈ '+pieceKg(i.p,n)+' kg)':unit(i.p,n))+(i.cut?' · '+cutLabel(i.cut):'')}
function linePrice(k,n){const i=keyInfo(k);return i.pcs?`${money(i.p.price)} / kg × ${pieceKg(i.p,1)} kg প্রতি পিস · ${money(lineTotal(k,n))}`:`${money(i.p.price)} / ${i.p.unit} · ${money(lineTotal(k,n))}`}
function priceRows(){const s=itemsSubtotal(),f=deliveryFee(s),b=hasPcsInCart();return `<div class="estimate"><div class="est-row"><span>Subtotal</span><span>${money(s)}</span></div><div class="est-row"><span>Delivery charge</span><span>${f?money(f):'Free'}</span></div>${f?`<p class="free-hint" lang="bn">আর ${money(FREE_DELIVERY_MIN-s)}-এর পণ্য যোগ করলে ডেলিভারি ফ্রি।</p>`:''}<strong>Estimated total: ${money(s+f)}</strong>${b?`<p class="pcs-note" lang="bn">${RAJ_NOTE2}</p>`:''}<p>${WEIGHT_NOTE}</p><p class="small" lang="bn">৳৫,০০০-এর নিচে অর্ডারে ৳৮০ ডেলিভারি চার্জ; ৳৫,০০০ বা তার বেশি হলে ডেলিভারি ফ্রি।</p></div>`}
function renderCart(){
 let el=$('#cartlist');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p,pcs}=keyInfo(k),n=cart[k];return `<div class="cartitem"><div class="cartrow"><img src="images/${p.image}" alt=""><div><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<div class="sku">SKU: ${p.sku||''}</div><div class="small">${lineQty(k,n)}</div><div class="line-price">${linePrice(k,n)}</div></div></div><div class="quantity"><button onclick="change('${k}',-1)">−</button><span>${pcs?pcsText(n):(p.unit==='kg'?n+' kg':n)}</span><button onclick="change('${k}',1)">+</button></div></div>`}).join('')+priceRows():'<div class="empty">Your cart is empty.</div>';
 let btn=$('#goCheckout');if(btn)btn.style.display=ks.length?'inline-flex':'none';
}
function renderSummary(){
 let el=$('#summary');if(!el)return;const ks=cartKeys();
 el.innerHTML=ks.length?ks.map(k=>{const {p}=keyInfo(k),n=cart[k];return `<p><b>${p.name}</b>${p.preorder?' <span class="preorder-tag">Pre-Order</span>':''}<br><span class="sku">SKU: ${p.sku||''}</span><br><span class="small">${lineQty(k,n)} · ${linePrice(k,n)}</span></p>`}).join('')+priceRows():'Your cart is empty';
 let beef=$('#beefNote');if(beef)beef.style.display=cart.beef?'block':'none';
 if(typeof preorderBanner==='function')preorderBanner();
}
