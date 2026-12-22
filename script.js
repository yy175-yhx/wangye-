/* =========================================================
   SOOTHE. — 交互逻辑
   分类筛选 / 规格切换 / 购物袋 / 组套折扣 / 搜索 / 到货提醒
   ========================================================= */

(() => {
  'use strict';

  const STORAGE_KEY = 'soothe_bag_v1';
  const FREE_SHIPPING = 299;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    bag: loadBag(),
    filter: 'all',
    notifyProduct: ''
  };

  const els = {
    bagCount: $('#bagCount'),
    bagQty: $('#bagQty'),
    bagOverlay: $('#bagOverlay'),
    bagItems: $('#bagItems'),
    bagSubtotal: $('#bagSubtotal'),
    bagDiscountRow: $('#bagDiscountRow'),
    bagDiscount: $('#bagDiscount'),
    bagTotal: $('#bagTotal'),
    bagFoot: $('#bagFoot'),
    shippingText: $('#shippingText'),
    shippingFill: $('#shippingFill'),
    searchOverlay: $('#searchOverlay'),
    searchInput: $('#searchInput'),
    searchResults: $('#searchResults'),
    notifyOverlay: $('#notifyOverlay'),
    notifyProduct: $('#notifyProduct'),
    notifyEmail: $('#notifyEmail'),
    mobileMenu: $('#mobileMenu'),
    menuToggle: $('#menuToggle'),
    bundleMeter: $('#bundleMeter'),
    bundleMeterText: $('#bundleMeterText'),
    bundleBarFill: $('#bundleBarFill'),
    toast: $('#toast')
  };

  function loadBag() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveBag() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.bag)); } catch (_) {}
  }

  let toastTimer;
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('is-show'), 2600);
  }

  const validEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  /* ---------- 滚动显现 ---------- */
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

    $$('.reveal').forEach((el) => revealObserver.observe(el));
  } else {
    $$('.reveal').forEach((el) => el.classList.add('is-visible'));
  }
  // 兜底：确保任何情况下内容都不会停留在隐藏状态
  setTimeout(() => $$('.reveal').forEach((el) => el.classList.add('is-visible')), 6000);

  /* ---------- 分类筛选 ---------- */
  function applyFilter(category) {
    state.filter = category;
    $$('.filter').forEach((btn) => {
      const active = btn.dataset.filter === category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    let shown = 0;
    $$('.product-card').forEach((card) => {
      const match = category === 'all' || card.dataset.category === category;
      card.classList.toggle('is-hidden', !match);
      if (match) {
        shown++;
        card.classList.add('is-visible');
      }
    });
    $('#shopEmpty').hidden = shown > 0;
  }

  $$('.filter').forEach((btn) => btn.addEventListener('click', () => applyFilter(btn.dataset.filter)));
  $$('[data-filter-link]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      applyFilter(link.dataset.filterLink);
      $('#shop').scrollIntoView({ behavior: 'smooth' });
      closeMenu();
    });
  });
  $('#resetFilter').addEventListener('click', (e) => {
    e.preventDefault();
    applyFilter('all');
    $('#shop').scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- 规格与价格 ---------- */
  $$('.product-card').forEach((card) => {
    const priceEl = $('.price b', card);
    $$('.size-btn', card).forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.size-btn', card).forEach((b) => b.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        priceEl.textContent = btn.dataset.price;
        card.dataset.price = btn.dataset.price;
      });
    });
  });

  /* ---------- 购物袋 ---------- */
  function addToBag(card, qty = 1) {
    const sizeBtn = $('.size-btn.is-selected', card);
    const variant = sizeBtn ? sizeBtn.textContent.trim() : '标准装';
    const price = Number(card.dataset.price);
    const swatch = getComputedStyle($('.product-visual', card)).getPropertyValue('--art-bg').trim() || '#D9E5D8';
    const key = `${card.dataset.id}__${variant}`;
    const existing = state.bag.find((item) => item.key === key);
    if (existing) {
      existing.qty += qty;
    } else {
      state.bag.push({
        key,
        id: card.dataset.id,
        name: card.dataset.name,
        variant,
        price,
        qty,
        swatch
      });
    }
    saveBag();
    renderBag();
    toast(`已加入购物袋 · ${card.dataset.name}`);
  }

  $$('.add-btn').forEach((btn) => {
    btn.addEventListener('click', () => addToBag(btn.closest('.product-card')));
  });

  $('#spotlightAdd').addEventListener('click', () => {
    const card = $('[data-id="eye-masks"]');
    if (card) addToBag(card);
  });

  function getTotals() {
    const qty = state.bag.reduce((sum, item) => sum + item.qty, 0);
    const subtotal = state.bag.reduce((sum, item) => sum + item.price * item.qty, 0);
    const rate = qty >= 4 ? 0.2 : qty >= 3 ? 0.15 : 0;
    const discount = Math.round(subtotal * rate);
    const freeShipping = qty >= 3 || subtotal >= FREE_SHIPPING;
    return { qty, subtotal, rate, discount, total: subtotal - discount, freeShipping };
  }

  function renderBag() {
    const { qty, subtotal, rate, discount, total, freeShipping } = getTotals();
    els.bagCount.textContent = qty;
    els.bagQty.textContent = `(${qty})`;

    // 组套进度条
    const nextTier = qty < 3 ? 3 : qty < 4 ? 4 : 4;
    els.bundleMeter.hidden = false;
    els.bundleMeterText.textContent = qty >= 4
      ? `已解锁 8 折 · 组套免运费 ✳`
      : `已选 ${qty} 件 · 再选 ${nextTier - qty} 件解锁 ${qty < 3 ? '85 折' : '8 折'}`;
    els.bundleBarFill.style.width = `${Math.min(qty / 4, 1) * 100}%`;

    // 免运费进度
    els.shippingText.textContent = freeShipping
      ? '已享免运费 ✳'
      : `再选 ¥${FREE_SHIPPING - subtotal} 即可免运费`;
    els.shippingFill.style.width = `${Math.min(subtotal / FREE_SHIPPING, 1) * 100}%`;

    if (!state.bag.length) {
      els.bagItems.innerHTML = '<div class="bag-empty"><strong>袋子里还空空的</strong>挑几件喜欢的，凑 3 件就打 85 折。</div>';
      els.bagFoot.hidden = true;
      return;
    }
    els.bagFoot.hidden = false;

    els.bagItems.innerHTML = state.bag.map((item) => `
      <div class="bag-item" data-key="${escapeAttr(item.key)}">
        <div class="bag-item__swatch" style="background:${escapeAttr(item.swatch)}">SOOTHE.</div>
        <div class="bag-item__info">
          <strong>${escapeHtml(item.name)}</strong>
          <small>${escapeHtml(item.variant)} · ¥${item.price}</small>
          <div class="bag-item__price">¥${item.price * item.qty}</div>
          <div class="qty">
            <button type="button" data-act="dec" aria-label="减少数量">−</button>
            <span>${item.qty}</span>
            <button type="button" data-act="inc" aria-label="增加数量">+</button>
            <button type="button" class="bag-remove" data-act="remove">移除</button>
          </div>
        </div>
      </div>
    `).join('');

    els.bagSubtotal.textContent = `¥${subtotal}`;
    els.bagDiscountRow.hidden = discount === 0;
    els.bagDiscount.textContent = `-¥${discount}（${Math.round(rate * 100)}% OFF）`;
    els.bagTotal.textContent = `¥${total}`;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function escapeAttr(str) { return escapeHtml(str); }

  els.bagItems.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const key = btn.closest('.bag-item').dataset.key;
    const item = state.bag.find((i) => i.key === key);
    if (!item) return;
    const act = btn.dataset.act;
    if (act === 'inc') item.qty++;
    if (act === 'dec') item.qty--;
    if (act === 'remove') item.qty = 0;
    state.bag = state.bag.filter((i) => i.qty > 0);
    saveBag();
    renderBag();
  });

  $('#checkoutBtn').addEventListener('click', () => {
    toast('这是演示页面，结算功能暂未接入支付');
  });

  $('#startBundleBtn').addEventListener('click', () => {
    applyFilter('all');
    els.bundleMeter.hidden = false;
    $('#shop').scrollIntoView({ behavior: 'smooth' });
    toast('挑满 3 件 85 折，4 件 8 折，自动生效');
  });

  /* ---------- 抽屉 / 弹窗控制 ---------- */
  function openOverlay(el) {
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
  }
  function closeOverlay(el) {
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
    if (!$$('.overlay.is-open').length) document.body.classList.remove('is-locked');
  }
  function closeAllOverlays() { $$('.overlay').forEach(closeOverlay); }

  $('#bagToggle').addEventListener('click', () => openOverlay(els.bagOverlay));
  $('#bagClose').addEventListener('click', () => closeOverlay(els.bagOverlay));

  $('#searchToggle').addEventListener('click', () => {
    openOverlay(els.searchOverlay);
    renderSearch('');
    setTimeout(() => els.searchInput.focus(), 80);
  });
  $('#searchClose').addEventListener('click', () => closeOverlay(els.searchOverlay));
  els.searchInput.addEventListener('input', (e) => renderSearch(e.target.value));

  $$('.overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeOverlay(overlay);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllOverlays();
      closeMenu();
    }
  });

  /* ---------- 搜索 ---------- */
  function renderSearch(query) {
    const q = query.trim().toLowerCase();
    const cards = $$('.product-card').filter((card) => {
      if (!q) return true;
      const hay = `${card.dataset.name} ${$('.product-body > p', card).textContent} ${card.dataset.category}`.toLowerCase();
      return hay.includes(q);
    });
    if (!cards.length) {
      els.searchResults.innerHTML = '<div class="search-empty">没有找到相关产品，换个关键词试试？</div>';
      return;
    }
    els.searchResults.innerHTML = cards.slice(0, 6).map((card) => `
      <button class="search-item" type="button" data-id="${card.dataset.id}">
        <span><strong>${escapeHtml(card.dataset.name)}</strong><small>${escapeHtml($('.product-body > p', card).textContent)}</small></span>
        <span>¥${card.dataset.price}</span>
      </button>
    `).join('');
  }

  els.searchResults.addEventListener('click', (e) => {
    const item = e.target.closest('.search-item');
    if (!item) return;
    closeOverlay(els.searchOverlay);
    applyFilter('all');
    const card = $(`.product-card[data-id="${item.dataset.id}"]`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.style.boxShadow = '0 0 0 3px var(--orange)';
      setTimeout(() => { card.style.boxShadow = ''; }, 1800);
    }
  });

  /* ---------- 到货提醒 ---------- */
  $$('.notify-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.notifyProduct = btn.dataset.product;
      els.notifyProduct.textContent = `「${state.notifyProduct}」补货后，我们会第一时间发邮件通知你。`;
      openOverlay(els.notifyOverlay);
      setTimeout(() => els.notifyEmail.focus(), 80);
    });
  });
  $('#notifyClose').addEventListener('click', () => closeOverlay(els.notifyOverlay));
  $('#notifyForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validEmail(els.notifyEmail.value)) {
      toast('请输入有效的邮箱地址');
      return;
    }
    closeOverlay(els.notifyOverlay);
    els.notifyEmail.value = '';
    toast(`已登记提醒 · ${state.notifyProduct}`);
  });

  /* ---------- 邮件订阅 ---------- */
  $('#subscribeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#subscribeEmail');
    const msg = $('#subscribeMsg');
    if (!validEmail(input.value)) {
      msg.textContent = '请填写有效的邮箱地址哦。';
      return;
    }
    msg.textContent = '订阅成功！首单 10% 优惠码已发送至你的邮箱 ✳';
    input.value = '';
  });

  /* ---------- 移动端菜单 ---------- */
  function closeMenu() {
    els.mobileMenu.classList.remove('is-open');
    els.mobileMenu.setAttribute('aria-hidden', 'true');
    els.menuToggle.setAttribute('aria-expanded', 'false');
  }
  els.menuToggle.addEventListener('click', () => {
    const open = els.mobileMenu.classList.toggle('is-open');
    els.mobileMenu.setAttribute('aria-hidden', String(!open));
    els.menuToggle.setAttribute('aria-expanded', String(open));
  });
  $$('#mobileMenu a').forEach((a) => a.addEventListener('click', closeMenu));

  /* ---------- 社区按钮 ---------- */
  $('#communityBtn').addEventListener('click', (e) => {
    e.preventDefault();
    toast('在社交平台带话题 #SOOTHECLUB 分享你的真实皮肤 ✳');
  });

  /* ---------- 初始化 ---------- */
  renderBag();
})();
