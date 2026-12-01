// ======================================
// カート管理 logic (人数確実取得・デジタルボトル対応版)
// ======================================

// 人数を画面要素(DOM)およびstateから確実に取得するヘルパー関数
function getSelectedGuestCount() {
  // 1. 人数選択モーダルのセレクトボックスから取得
  const selectEl = document.getElementById('modal-guest-count');
  if (selectEl && selectEl.value) {
    const val = parseInt(selectEl.value, 10);
    if (!isNaN(val) && val > 0) return val;
  }

  // 2. ヘッダー等の人数表示要素から取得
  const displayEl = document.getElementById('display-guest-count');
  if (displayEl && displayEl.innerText) {
    const val = parseInt(displayEl.innerText.replace(/[^0-9]/g, ''), 10);
    if (!isNaN(val) && val > 0) return val;
  }

  // 3. state オブジェクトからの取得
  if (typeof state !== 'undefined' && state) {
    const val = parseInt(state.guestCount || state.guests || state.people || state.partySize, 10);
    if (!isNaN(val) && val > 0) return val;
  }

  return 1;
}

// カートへの追加処理（簡易呼び出し）
function addToCart(menuId, qtyId) {
  const item = state.allMenus.find(m => m.menu_id == menuId);
  const qtyEl = document.getElementById(qtyId);
  const qty = parseInt(qtyEl ? qtyEl.innerText : "1", 10) || 1;
  
  if (item) {
    executeAddToCart(item, qty, null);
  }
  if (qtyEl) qtyEl.innerText = 1;
}

// カート追加実行処理（デジタルボトル割引・初回登録トリガー対応）
function executeAddToCart(item, qty, optionText) {
  const bottleMemberId = item.bottleMemberId ? String(item.bottleMemberId).trim() : "";
  const bottleLabel = bottleMemberId
    ? ` [ボトル:${item.bottleMemberName || bottleMemberId} -300円]`
    : "";
  const baseWithOption = optionText ? `${item.name} [${optionText}]` : item.name;
  const finalName = `${baseWithOption}${bottleLabel}`;

  const existing = state.cart.find(c =>
    c.name === finalName && String(c.bottleMemberId || "") === bottleMemberId
  );
  
  if (existing) {
    existing.quantity += Number(qty);
  } else {
    state.cart.push({
      menu_id: item.menu_id,
      name: finalName,
      price: Number(item.price),
      quantity: Number(qty),
      bottleMemberId: bottleMemberId || "",
      isBottleTrigger: Boolean(item.isBottleTrigger),
      bottleCount: item.bottleCount ? Number(item.bottleCount) : undefined
    });
  }
  updateCartBadge();
}

// 下部カートバッジの表示更新
function updateCartBadge() {
  const totalQty = state.cart.reduce((sum, c) => sum + c.quantity, 0);
  const badge = document.getElementById('cart-badge-count');
  if (badge) {
    if (totalQty > 0) {
      badge.innerText = totalQty;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  }
}

// カートモーダルの表示更新
function openCartModal() {
  const container = document.getElementById('cart-list-items');
  const btn = document.getElementById('send-order-btn');
  
  if (container) container.innerHTML = '';
  
  if (btn) {
    btn.innerText = "注文を確定する";
  }

  if (state.cart.length === 0) {
    if (container) {
      container.innerHTML = '<p style="text-align:center;color:#999;padding:20px 0;">カートは空です。</p>';
    }
    if (btn) btn.disabled = true;
  } else {
    if (btn) btn.disabled = false;
    if (container) {
      state.cart.forEach((item, idx) => {
        const row = document.createElement('div');
        row.className = 'cart-item-row';
        row.innerHTML = `
          <div class="cart-item-info">
            <div class="cart-item-name">${item.name}</div>
            <div class="cart-item-price-label">${Number(item.price).toLocaleString()}円 × ${item.quantity}</div>
          </div>
          <button onclick="removeFromCart(${idx})" style="color:#d32f2f; background:none; border:none; font-weight:bold; cursor:pointer;">取消</button>
        `;
        container.appendChild(row);
      });
    }
  }
  
  const cartModal = document.getElementById('cart-modal');
  if (cartModal) cartModal.style.display = 'flex';
}

// カートから商品を削除
function removeFromCart(idx) {
  const removed = state.cart[idx];
  if (removed && removed.isBottleTrigger && typeof pendingBottleRegistration !== 'undefined') {
    pendingBottleRegistration = null;
  }
  state.cart.splice(idx, 1);
  updateCartBadge();
  openCartModal();
}

// ログイン中メンバーの残回数・期限を最新化するヘルパー
function syncBottleMembersAfterOrder(result) {
  if (typeof state === 'undefined') return;
  if (!Array.isArray(state.bottleMembers)) state.bottleMembers = [];

  const updatedList = [];
  if (result.registeredMember && result.registeredMember.memberId) {
    updatedList.push(result.registeredMember);
  }
  if (Array.isArray(result.updatedMembers)) {
    result.updatedMembers.forEach(m => {
      if (m && m.memberId) updatedList.push(m);
    });
  }

  updatedList.forEach(upd => {
    const idx = state.bottleMembers.findIndex(m => String(m.memberId) === String(upd.memberId));
    if (idx >= 0) {
      state.bottleMembers[idx] = Object.assign({}, state.bottleMembers[idx], upd);
    } else if (result.registeredMember && String(result.registeredMember.memberId) === String(upd.memberId)) {
      state.bottleMembers.push(upd);
    }
  });

  if (typeof saveState === 'function') {
    saveState();
  }
  if (typeof updateBottleHeaderBadge === 'function') {
    updateBottleHeaderBadge();
  }
}

// 一括注文送信処理
async function sendBulkOrder() {
  const btn = document.getElementById('send-order-btn');
  
  if (!state.cart || state.cart.length === 0) {
    if (typeof showCustomToast === 'function') {
      showCustomToast(false, 'カートエラー', 'カートの中に商品がありません。');
    }
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerText = "送信中...";
  }

  try {
    const currentTableId = (typeof state !== 'undefined' && state.tableId) 
      ? state.tableId 
      : (typeof tableId !== 'undefined' ? tableId : "A");

    // ★ 画面で選択された人数を確実に取得
    const peopleCount = getSelectedGuestCount();

    // ★ 初回ボトル注文時の登録情報があれば取得
    const regData = (typeof pendingBottleRegistration !== 'undefined' && pendingBottleRegistration)
      ? pendingBottleRegistration
      : null;

    const result = await apiSendBulkOrder(currentTableId, state.cart, peopleCount, regData);
    
    if (result && result.status === 'success') {
      syncBottleMembersAfterOrder(result);

      if (typeof pendingBottleRegistration !== 'undefined') {
        pendingBottleRegistration = null;
      }
      if (typeof pendingBottleTriggerItem !== 'undefined') {
        pendingBottleTriggerItem = null;
      }

      if (typeof showCustomToast === 'function') {
        const msg = result.registeredMember
          ? 'ご注文を承り、デジタルボトル登録が完了しました。'
          : '厨房へ伝票を送信しました。';
        showCustomToast(true, 'ご注文を承りました', msg);
      }
      state.cart = [];
      updateCartBadge();
      
      if (typeof closeModal === 'function') {
        closeModal('cart-modal');
      }
    } else {
      const errorMsg = (result && result.message) ? result.message : '注文の処理に失敗しました。';
      if (typeof showCustomToast === 'function') {
        showCustomToast(false, '注文エラー', errorMsg);
      }
    }
  } catch (err) {
    console.error("注文送信エラー詳細:", err);
    if (typeof showCustomToast === 'function') {
      showCustomToast(false, '通信失敗', 'エラー詳細: ' + err.message);
    }
  } finally {
    if (btn) {
      btn.innerText = "注文を確定する";
      btn.disabled = (state.cart.length === 0);
    }
  }
}
