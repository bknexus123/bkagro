/* Cart feedback (Dec 30, 2026): a floating cart button that is always visible,
   and a small "added to cart" message every time something is added.
   Loaded after app.js; it only listens to cart changes and never changes the cart itself. */
(function () {
  if (typeof updateCount !== 'function' || typeof cart === 'undefined') return;
  var page = location.pathname.split('/').pop() || 'index.html';
  var hideFloat = /^(cart|checkout)(\.html)?$/.test(page);

  function nameOf(key) {
    var id = String(key).split('#')[0].replace(/@pcs$/, '');
    var p = (window.PRODUCTS || []).find(function (x) { return x.id === id; });
    return p ? (p.name || p.bangla) : 'Item';
  }
  function snapshot() { return JSON.parse(JSON.stringify(cart)); }
  function total() { try { return count(); } catch (e) { return 0; } }

  var fab = null, badge = null;
  if (!hideFloat) {
    fab = document.createElement('a');
    fab.href = 'cart.html';
    fab.className = 'bk-cart-fab';
    fab.setAttribute('aria-label', 'Open cart');
    fab.innerHTML =
      '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.6l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.3a1.6 1.6 0 0 0 1.6-1.2L21 7H6"/></svg>' +
      '<span class="bk-cart-fab-badge">0</span><span class="bk-cart-fab-done">✓</span>';
    document.body.appendChild(fab);
    badge = fab.querySelector('.bk-cart-fab-badge');
  }

  var note = document.createElement('div');
  note.className = 'bk-added';
  note.setAttribute('role', 'status');
  note.setAttribute('aria-live', 'polite');
  document.body.appendChild(note);
  var noteTimer = null;

  function showAdded(key) {
    note.innerHTML = '<span class="bk-added-tick">✓</span><span class="bk-added-text"><b></b> added to cart</span>' +
      '<a class="bk-added-btn" href="cart.html">View Cart</a>';
    note.querySelector('b').textContent = nameOf(key);
    note.classList.remove('show'); void note.offsetWidth; note.classList.add('show');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { note.classList.remove('show'); }, 3000);
    if (fab) {
      fab.classList.remove('bump', 'done'); void fab.offsetWidth; fab.classList.add('bump', 'done');
      setTimeout(function () { fab.classList.remove('done'); }, 1600);
    }
  }

  function paint() {
    if (!badge) return;
    var n = total();
    badge.textContent = n > 99 ? '99+' : String(n);
    fab.classList.toggle('bk-cart-empty', n === 0);
  }

  var before = snapshot(), prevTotal = total();
  var original = updateCount;
  window.updateCount = function () {
    original.apply(this, arguments);
    var now = snapshot(), n = total(), grew = null;
    Object.keys(now).forEach(function (k) { if ((Number(now[k]) || 0) > (Number(before[k]) || 0)) grew = k; });
    if (grew && n >= prevTotal) showAdded(grew);
    before = now; prevTotal = n;
    paint();
  };
  paint();
})();

/* Add to Cart buttons stay orange ("✓ Added to Cart") while that item is in the cart.
   They turn back to normal when the item is set to 0 or the order is placed (cart emptied). */
(function () {
  function baseKey(k) { return String(k).split('#')[0]; }
  function inCart() {
    var c = {};
    try { c = (typeof cart !== 'undefined' && cart) || JSON.parse(localStorage.getItem('bk_cart') || '{}'); } catch (e) {}
    var set = {};
    Object.keys(c).forEach(function (k) { if ((Number(c[k]) || 0) > 0) set[baseKey(k)] = true; });
    return set;
  }
  function keyOf(btn) {
    if (btn.id === 'detailAdd') {
      try { return new URLSearchParams(location.search).get('id') || ''; } catch (e) { return ''; }
    }
    var m = /add\('([^']+)'/.exec(btn.getAttribute('onclick') || '');
    return m ? m[1] : '';
  }
  function setState(btn, on) {
    if (btn.dataset.bkOrig === undefined) btn.dataset.bkOrig = btn.textContent;
    var want = on ? '✓ Added to Cart' : btn.dataset.bkOrig;
    if (btn.textContent !== want) btn.textContent = want;
    if (btn.classList.contains('added-flash') !== on) btn.classList.toggle('added-flash', on);
  }
  function sync() {
    var set = inCart();
    var btns = document.querySelectorAll('button[onclick^="add("], #detailAdd');
    for (var i = 0; i < btns.length; i++) {
      var k = keyOf(btns[i]);
      if (!k) continue;
      var on = btns[i].id === 'detailAdd'
        ? Object.keys(set).some(function (x) { return x === k || x === k + '@pcs'; })
        : !!set[baseKey(k)];
      setState(btns[i], on);
    }
  }
  window.bkSyncAdded = sync;
  if (typeof updateCount === 'function') {
    var prev = window.updateCount;
    window.updateCount = function () { prev.apply(this, arguments); sync(); };
  }
  var t = null;
  new MutationObserver(function () { clearTimeout(t); t = setTimeout(sync, 60); })
    .observe(document.body, { childList: true, subtree: true });
  window.addEventListener('storage', function (e) { if (e.key === 'bk_cart') sync(); });
  window.addEventListener('pageshow', sync);
  sync();
})();
