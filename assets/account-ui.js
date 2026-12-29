/* Customer account link in the header + checkout prefill (Dec 30, 2026).
   Only calls the server for visitors who have signed in before (flag in localStorage). */
(function () {
  var signed = false, name = '';
  try { signed = localStorage.getItem('bk_signed') === '1'; name = localStorage.getItem('bk_user_name') || ''; } catch (e) {}
  var icon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
  function paint() {
    var link = document.querySelector('.bk-acct');
    if (!link) {
      var cart = document.querySelector('.header .cartlink');
      if (!cart) return;
      link = document.createElement('a');
      link.className = 'iconlink bk-acct';
      link.href = 'account.html';
      cart.parentNode.insertBefore(link, cart);
      var mm = document.querySelector('.mobilemenu');
      if (mm) { var a = document.createElement('a'); a.href = 'account.html'; a.className = 'bk-acct-m'; mm.appendChild(a); }
    }
    link.setAttribute('aria-label', signed ? 'My account' : 'Sign in');
    link.title = signed ? (name || 'My account') : 'Sign in / Sign up';
    link.innerHTML = icon + (signed && name ? '<span class="bk-acct-name">' + name.split(' ')[0].slice(0, 12).replace(/[<>&]/g, '') + '</span>' : '');
    var m = document.querySelector('.bk-acct-m'); if (m) m.textContent = signed ? 'My Account' : 'Sign in / Sign up';
  }
  document.addEventListener('DOMContentLoaded', function () {
    paint();
    if (!signed) return;
    fetch('/api/account/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.ok) { signed = false; try { localStorage.removeItem('bk_signed'); localStorage.removeItem('bk_user_name'); } catch (e) {} paint(); return; }
      name = d.user.name || ''; try { localStorage.setItem('bk_user_name', name); } catch (e) {}
      paint();
      // Checkout: fill empty fields from the account.
      var f = document.getElementById('checkoutForm');
      if (f) {
        var u = d.user, set = function (id, v) { var el = document.getElementById(id); if (el && !el.value && v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
        set('name', u.name); set('mobile', u.mobile); set('email', u.email); set('address', u.address); set('landmark', u.landmark);
      }
    }).catch(function () {});
  });
})();
