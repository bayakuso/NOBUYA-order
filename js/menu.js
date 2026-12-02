// ======================================
// メニュー画面の描画・制御 logic (デジタルボトル・bottleprice対応版)
// ======================================

// カテゴリタブの構築
function buildCategoryBar() {
  const bar = document.getElementById('category-bar');
  if (!bar) return;
  bar.innerHTML = '';
  
  if (!state.categories || state.categories.length === 0) return;

  state.categories.forEach(cat => {
    const tab = document.createElement('div');
    tab.className = `category-tab ${state.currentCategory === cat ? 'active' : ''}`;
    tab.innerText = cat;
    tab.onclick = () => switchCategory(cat);
    bar.appendChild(tab);
  });
  scrollToActiveTab();
}

// カテゴリ切り替え
function switchCategory(cat) {
  state.currentCategory = cat;
  document.querySelectorAll('.category-tab').forEach(t => {
    if (t.innerText === cat) t.classList.add('active');
    else t.classList.remove('active');
  });
  scrollToActiveTab();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderMenuList();
}

// アクティブタブの位置までスクロール
function scrollToActiveTab() {
  const activeTab = document.querySelector('.category-tab.active');
  if (activeTab) activeTab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
}

// 真偽値フラグの正規化
function isFlagEnabled(val) {
  return (
    val === true ||
    val === 1 ||
    String(val).toLowerCase() === 'true' ||
    String(val) === '1' ||
    String(val).toLowerCase() === 'yes'
  );
}

// ボトル金額の取得（0より大きければボトル設定あり）
function getMenuBottlePrice(item) {
  if (!item) return 0;
  const raw = item.bottleprice ?? item.bottlePrice ?? item.bottle_price ?? '';
  const num = parseInt(String(raw).replace(/[^0-9]/g, ''), 10);
  return isNaN(num) ? 0 : num;
}

// 利用可能なログイン中メンバーがいるか判定
function hasUsableBottleMember() {
  if (typeof state === 'undefined' || !Array.isArray(state.bottleMembers) || state.bottleMembers.length === 0) {
    return false;
  }
  if (typeof isBottleMemberUsable === 'function') {
    return state.bottleMembers.some(isBottleMemberUsable);
  }
  return state.bottleMembers.length > 0;
}

// メニュー一覧の描画
function renderMenuList() {
  const listContainer = document.getElementById('menu-list');
  if (!listContainer) return;
  listContainer.innerHTML = '';

  const allMenus = state.allMenus || [];

  if (!state.currentCategory && allMenus.length > 0) {
    state.currentCategory = allMenus[0].category || 'その他';
  }

  const filtered = allMenus.filter(m => m.category === state.currentCategory);

  const loader = document.getElementById('loading') || document.getElementById('loading-screen') || document.getElementById('loader');
  if (loader) {
    loader.style.display = 'none';
  }

  if (filtered.length === 0) {
    listContainer.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">メニューがありません。</p>';
    listContainer.style.opacity = 1;
    return;
  }
  
  listContainer.style.opacity = 0;
  
  filtered.forEach(item => {
    const rawSold = item.is_sold_out ?? item.is_out_of_stock ?? item.isSoldOut ?? item.outOfStock ?? item.sold_out ?? item.is_soldout;
    const isSoldOut = Boolean(
      rawSold === true ||
      rawSold === 1 ||
      String(rawSold).toLowerCase() === 'true' ||
      String(rawSold) === '1' ||
      String(rawSold) === '品切れ'
    );

    const card = document.createElement('div');
    card.className = `menu-card ${isSoldOut ? 'sold-out' : ''}`;

    let imgSrc = (item.image_base64 && item.image_base64.trim() !== "" && item.image_base64 !== "undefined") ? item.image_base64 : 
                 (item.image && item.image.trim() !== "" && item.image !== "undefined") ? item.image : "";
    if (!imgSrc) imgSrc = CONFIG.NO_IMAGE_SVG;

    const qtyId = `qty-${item.menu_id}`;
    const rawOptionValue = item.options || item.option || '';
    const hasOptions = Boolean(rawOptionValue && String(rawOptionValue).trim() !== '');
    const bottlePrice = getMenuBottlePrice(item);
    const hasBottleOption = bottlePrice > 0;
    const isBottleTrigger = isFlagEnabled(item.isBottleTrigger) || hasBottleOption;
    const isBottleDiscount = isFlagEnabled(item.isBottleDiscount);
    const canUseBottleDiscount = isBottleDiscount && hasUsableBottleMember();

    let buttonAreaHtml = '';

    if (isSoldOut) {
      buttonAreaHtml = `<button class="add-cart-btn" disabled style="visibility:hidden;">品切れ</button>`;
    } else if (hasBottleOption || hasOptions || canUseBottleDiscount) {
      item.options = hasOptions ? String(rawOptionValue).trim() : '';
      const btnLabel = hasBottleOption && !hasOptions && !canUseBottleDiscount ? 'ボトル選択' : '選択';
      buttonAreaHtml = `<button class="add-cart-btn has-option" onclick="openOptionModal('${item.menu_id}')">${btnLabel}</button>`;
    } else if (isBottleTrigger) {
      buttonAreaHtml = `<button class="add-cart-btn has-option" onclick="openOptionModal('${item.menu_id}')">登録・追加</button>`;
    } else {
      buttonAreaHtml = `
        <div class="controls-row">
          <button class="qty-btn" onclick="inlineChangeQty('${qtyId}', -1)">−</button>
          <span class="qty-display" id="${qtyId}">1</span>
          <button class="qty-btn" onclick="inlineChangeQty('${qtyId}', 1)">+</button>
          <button class="add-cart-btn" onclick="addToCart('${item.menu_id}', '${qtyId}')" style="margin-left:4px;">追加</button>
        </div>
      `;
    }

    card.innerHTML = `
      <div class="menu-name">${item.name}</div>
      <div class="menu-body">
        <img src="${imgSrc}" class="menu-img" alt="${item.name}" onerror="this.onerror=null; this.src=CONFIG.NO_IMAGE_SVG;">
        <div class="menu-details">
          <div class="price-block">
            <div class="menu-price">${Number(item.price || 0).toLocaleString()}</div>
          </div>
          <div class="action-block">
            ${buttonAreaHtml}
          </div>
        </div>
      </div>
    `;
    listContainer.appendChild(card);
  });
  
  setTimeout(() => { listContainer.style.opacity = 1; }, 50);
}

// 数量調整（インライン）
function inlineChangeQty(qtyId, amount) {
  const el = document.getElementById(qtyId);
  if (!el) return;
  let current = parseInt(el.innerText, 10) || 1;
  current += amount;
  if (current < 1) current = 1;
  if (current > 10) current = 10;
  el.innerText = current;
}
