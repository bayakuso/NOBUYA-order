// ======================================
// メニュー画面の描画・制御 logic (デジタルボトル・bottleprice対応版)
// ======================================// ======================================
// モーダル・ダイアログ管理 logic (2段階選択・ボトル金額のみ表示対応版)
// ======================================

// 仮保持：初回ボトル登録時の入力内容と対象メニュー
var pendingBottleRegistration = null;
var pendingBottleTriggerItem = null;

// モーダルを閉じる汎用関数
function closeModal(id) {
  var el = document.getElementById(id);
  if (el) el.style.display = 'none';
}

// モーダルが開いているかの確認
function isModalActive() {
  return [
    'customer-modal',
    'cart-modal',
    'history-modal',
    'option-modal',
    'bottle-auth-modal',
    'bottle-register-modal',
    'phone-link-modal',
    'wifi-prompt-modal',
    'toast-popup',
    'checkout-lock-overlay'
  ].some(function(id) {
    var el = document.getElementById(id);
    return el && el.style.display === 'flex';
  });
}

// オプションモーダルの数量変更
function changeModalQty(amount) {
  currentModalQty += amount;
  if (currentModalQty < 1) currentModalQty = 1;
  if (currentModalQty > 10) currentModalQty = 10;
  document.getElementById('modal-qty-val').innerText = currentModalQty;
}

// メニューのボトル金額を取得（0より大きければボトル設定あり）
function getBottlePriceFromItem(item) {
  if (!item) return 0;
  var raw = item.bottleprice ?? item.bottlePrice ?? item.bottle_price ?? '';
  var num = parseInt(String(raw).replace(/[^0-9]/g, ''), 10);
  return isNaN(num) ? 0 : num;
}

// ログイン中メンバー一覧を取得
function getLoggedInBottleMembers() {
  if (typeof state !== 'undefined' && Array.isArray(state.bottleMembers)) {
    return state.bottleMembers;
  }
  return [];
}

// 表示名生成（ニックネーム優先 → 未入力は名字 → 名字重複時は名前の1文字追加）
function getBottleMemberDisplayName(member, allMembers) {
  if (!member) return '';
  var nick = String(member.nickname || '').trim();
  if (nick) return nick;

  var last = String(member.lastNameKana || '').trim();
  var first = String(member.firstNameKana || '').trim();
  var list = Array.isArray(allMembers) ? allMembers : getLoggedInBottleMembers();

  var sameLastCount = list.filter(function(m) {
    return !String(m.nickname || '').trim() && String(m.lastNameKana || '').trim() === last;
  }).length;

  if (sameLastCount > 1 && first) {
    return last + first.charAt(0);
  }
  return last || first || member.memberId || '会員';
}

// 期限・残回数チェック
function isBottleMemberUsable(member) {
  if (!member) return false;
  var count = Number(member.remainingCount || 0);
  if (count <= 0) return false;
  var exp = String(member.expiresAt || '').slice(0, 10);
  if (!exp) return false;
  var now = new Date();
  var yyyy = now.getFullYear();
  var mm = ('0' + (now.getMonth() + 1)).slice(-2);
  var dd = ('0' + now.getDate()).slice(-2);
  var todayStr = yyyy + '-' + mm + '-' + dd;
  return exp >= todayStr;
}

// ヘッダーのログインボタンバッジ更新
function updateBottleHeaderBadge() {
  var badge = document.getElementById('bottle-member-badge');
  var members = getLoggedInBottleMembers();
  if (!badge) return;
  if (members.length > 0) {
    badge.style.display = 'inline';
    badge.innerText = members.length + '名';
  } else {
    badge.style.display = 'none';
    badge.innerText = '0名';
  }
}

// オプション選択モーダルを開く
// ステップ1：飲み方・ボトルキープ選択（ボトルキープのみ金額表示）
// ステップ2：飲み方を選択して「追加」押下後に、通常注文かデジタルボトル利用かを選択（ログイン中かつ対象商品時）
function openOptionModal(menuId) {
  var item = (typeof state !== 'undefined' && Array.isArray(state.allMenus))
    ? state.allMenus.find(function(m) { return String(m.menu_id) === String(menuId) || String(m.id) === String(menuId); })
    : null;
  if (!item) return;

  var bottlePrice = getBottlePriceFromItem(item);
  var rawOpts = String(item.options || '');
  var optList = rawOpts ? rawOpts.split(/[,、\s]+/).filter(function(o) { return o.trim() !== ''; }) : [];

  // bottleprice がなくオプションも空で isBottleTrigger のみの商品は直接登録モーダルへ
  var isTriggerOnly = (item.isBottleTrigger === true || String(item.isBottleTrigger).toUpperCase() === 'TRUE');
  if (bottlePrice <= 0 && optList.length === 0 && isTriggerOnly) {
    openBottleRegisterModal(item);
    return;
  }

  currentModalQty = 1;
  var modal = document.getElementById('option-modal');
  var titleEl = modal.querySelector('.option-title');
  var qtyEl = document.getElementById('modal-qty-val');
  var container = document.getElementById('option-container-list');
  var discountBox = document.getElementById('bottle-discount-select-box');
  var choicesEl = document.getElementById('bottle-discount-choices');
  var submitBtn = document.getElementById('option-confirm-submit-btn');

  var qtyRow = qtyEl ? qtyEl.parentElement : null;
  if (qtyRow) qtyRow.style.display = '';

  titleEl.innerText = item.name + ' の選択';
  qtyEl.innerText = currentModalQty;
  container.style.display = '';
  container.innerHTML = '';

  if (discountBox) discountBox.style.display = 'none';
  if (choicesEl) choicesEl.innerHTML = '';

  var isDiscountTarget = (item.isBottleDiscount === true || String(item.isBottleDiscount).toUpperCase() === 'TRUE');
  var members = getLoggedInBottleMembers();
  var usableMembers = members.filter(isBottleMemberUsable);
  var needsOrderTypeStep = isDiscountTarget && usableMembers.length > 0;

  // オプションがないがボトル割引選択のみ必要な場合は最初からステップ2を表示
  if (optList.length === 0 && bottlePrice <= 0 && needsOrderTypeStep) {
    showOrderTypeSelectionStep(item, '', usableMembers);
    modal.style.display = 'flex';
    return;
  }

  var hasAnyChoice = false;
  optList.forEach(function(opt, idx) {
    var trimmed = opt.trim();
    if (!trimmed) return;
    var lbl = document.createElement('label');
    lbl.className = 'option-label';
    // 通常オプション（ロック・水割り等）には金額を表示しない
    lbl.innerHTML =
      '<input type="radio" name="menu-option-radio" value="' + trimmed + '" data-is-bottle="0" ' +
      (!hasAnyChoice && idx === 0 ? 'checked' : '') + '> ' +
      trimmed;
    container.appendChild(lbl);
    hasAnyChoice = true;
  });

  if (bottlePrice > 0) {
    var bottleLbl = document.createElement('label');
    bottleLbl.className = 'option-label';
    // ボトルキープにのみボトル金額を表示
    bottleLbl.innerHTML =
      '<input type="radio" name="menu-option-radio" value="ボトルキープ" data-is-bottle="1" data-bottle-price="' + bottlePrice + '" ' +
      (!hasAnyChoice ? 'checked' : '') + '> ' +
      '<strong>ボトルキープ（' + bottlePrice.toLocaleString() + '円）</strong>';
    container.appendChild(bottleLbl);
    hasAnyChoice = true;
  }

  submitBtn.innerText = '追加';
  submitBtn.onclick = function() {
    var checkedOpt = document.querySelector('input[name="menu-option-radio"]:checked');
    var selectedOption = checkedOpt ? checkedOpt.value : '';
    var isBottleSelected = checkedOpt && checkedOpt.getAttribute('data-is-bottle') === '1';

    if (isBottleSelected) {
      var bottleItem = Object.assign({}, item, {
        name: item.name + ' [ボトルキープ]',
        price: bottlePrice,
        isBottleTrigger: true
      });
      closeModal('option-modal');
      openBottleRegisterModal(bottleItem);
      return;
    }

    // ロックや水割り等を選択して「追加」を押した後の処理
    if (needsOrderTypeStep) {
      showOrderTypeSelectionStep(item, selectedOption, usableMembers);
      return;
    }

    // 未ログインまたはボトル割引対象外の場合はそのまま通常注文で追加
    executeAddToCart(Object.assign({}, item), currentModalQty, selectedOption);
    closeModal('option-modal');
  };

  modal.style.display = 'flex';
}

// ステップ2：通常注文かデジタルボトルから注文するかを選択する画面へ切り替え
function showOrderTypeSelectionStep(item, selectedOption, usableMembers) {
  var modal = document.getElementById('option-modal');
  var titleEl = modal.querySelector('.option-title');
  var container = document.getElementById('option-container-list');
  var discountBox = document.getElementById('bottle-discount-select-box');
  var choicesEl = document.getElementById('bottle-discount-choices');
  var submitBtn = document.getElementById('option-confirm-submit-btn');

  var optSuffix = selectedOption ? ' [' + selectedOption + ']' : '';
  titleEl.innerText = item.name + optSuffix + ' の注文方法';

  // ステップ1のオプションリストを隠し、注文方法選択のみ表示
  container.style.display = 'none';

  if (discountBox && choicesEl) {
    choicesEl.innerHTML = '';

    var normalLbl = document.createElement('label');
    normalLbl.className = 'option-label';
    normalLbl.innerHTML =
      '<input type="radio" name="bottle-use-radio" value="" checked> ' +
      '通常注文（' + Number(item.price || 0).toLocaleString() + '円）';
    choicesEl.appendChild(normalLbl);

    usableMembers.forEach(function(m) {
      var dispName = getBottleMemberDisplayName(m, usableMembers);
      var discountedPrice = Math.max(0, Number(item.price || 0) - 300);
      var mLbl = document.createElement('label');
      mLbl.className = 'option-label';
      mLbl.innerHTML =
        '<input type="radio" name="bottle-use-radio" value="' + m.memberId + '"> ' +
        dispName + ' さんのボトルから注文（' + discountedPrice.toLocaleString() + '円／残' + Number(m.remainingCount || 0) + '回・期限' + (m.expiresAt || '-') + '）';
      choicesEl.appendChild(mLbl);
    });

    discountBox.style.display = 'block';
  }

  submitBtn.innerText = 'カートに追加';
  submitBtn.onclick = function() {
    var checkedBottle = document.querySelector('input[name="bottle-use-radio"]:checked');
    var selectedBottleMemberId = checkedBottle ? checkedBottle.value : '';

    var itemToAdd = Object.assign({}, item);
    if (selectedBottleMemberId) {
      var chosen = usableMembers.find(function(m) { return String(m.memberId) === String(selectedBottleMemberId); });
      itemToAdd.bottleMemberId = selectedBottleMemberId;
      itemToAdd.bottleMemberName = chosen ? getBottleMemberDisplayName(chosen, usableMembers) : '';
      itemToAdd.discountAmount = 300;
      itemToAdd.price = Math.max(0, Number(item.price || 0) - 300);
    }

    executeAddToCart(itemToAdd, currentModalQty, selectedOption);
    closeModal('option-modal');
  };
}

// 会員ログイン・メンバー管理モーダルを開く
function openBottleAuthModal() {
  var errEl = document.getElementById('bottle-login-error');
  if (errEl) {
    errEl.style.display = 'none';
    errEl.innerText = '';
  }
  renderLoggedInMembersList();
  document.getElementById('bottle-auth-modal').style.display = 'flex';
}

// ログイン中メンバー一覧を描画
function renderLoggedInMembersList() {
  var area = document.getElementById('logged-in-members-area');
  if (!area) return;
  var members = getLoggedInBottleMembers();

  if (members.length === 0) {
    area.innerHTML = '<div style="font-size:0.85rem; color:#666; background:#f9f9f9; padding:8px; border-radius:6px;">現在ログイン中の会員はいません。</div>';
    return;
  }

  var html = '<div style="font-weight:bold; font-size:0.9rem; margin-bottom:6px;">ログイン中のメンバー（' + members.length + '名）</div>';
  members.forEach(function(m) {
    var dispName = getBottleMemberDisplayName(m, members);
    var usable = isBottleMemberUsable(m);
    var statusText = usable
      ? ('残' + Number(m.remainingCount || 0) + '回 ／ 期限: ' + (m.expiresAt || '-'))
      : '利用不可（期限切れまたは残回数0）';

    html +=
      '<div style="display:flex; justify-content:space-between; align-items:center; background:#f5f5f5; padding:8px 10px; border-radius:6px; margin-bottom:6px;">' +
        '<div>' +
          '<div style="font-weight:bold; font-size:0.9rem;">' + dispName + ' さん</div>' +
          '<div style="font-size:0.75rem; color:' + (usable ? '#333' : '#d32f2f') + ';">' + statusText + '</div>' +
        '</div>' +
        '<button type="button" onclick="logoutBottleMember(\'' + m.memberId + '\')" style="padding:4px 8px; font-size:0.75rem; border:1px solid #ccc; background:#fff; border-radius:4px; cursor:pointer;">解除</button>' +
      '</div>';
  });
  area.innerHTML = html;
}

// 個別メンバーのログイン解除
function logoutBottleMember(memberId) {
  if (typeof state !== 'undefined' && Array.isArray(state.bottleMembers)) {
    state.bottleMembers = state.bottleMembers.filter(function(m) {
      return String(m.memberId) !== String(memberId);
    });
    if (typeof saveState === 'function') saveState();
  }
  updateBottleHeaderBadge();
  renderLoggedInMembersList();
  if (typeof renderMenuList === 'function') renderMenuList();
}

// 会員ログイン送信
async function submitBottleLogin() {
  var lastEl = document.getElementById('login-last-name');
  var firstEl = document.getElementById('login-first-name');
  var bdayEl = document.getElementById('login-birthday');
  var errEl = document.getElementById('bottle-login-error');
  var btn = document.getElementById('bottle-login-submit-btn');

  var lastNameKana = lastEl ? lastEl.value.trim() : '';
  var firstNameKana = firstEl ? firstEl.value.trim() : '';
  var birthday = bdayEl ? bdayEl.value.replace(/[^\d]/g, '').trim() : '';

  if (!lastNameKana || !firstNameKana || !/^\d{8}$/.test(birthday)) {
    if (errEl) {
      errEl.innerText = '名字（ひらがな）・名前（ひらがな）・生年月日（半角数字8桁）を正しく入力してください。';
      errEl.style.display = 'block';
    }
    return;
  }

  try {
    if (btn) btn.disabled = true;
    if (errEl) errEl.style.display = 'none';

    var res = await apiMemberLogin({
      lastNameKana: lastNameKana,
      firstNameKana: firstNameKana,
      birthday: birthday
    });

    if (!res || res.status !== 'success' || !res.member) {
      if (errEl) {
        errEl.innerText = (res && res.message) ? res.message : 'ログインに失敗しました。';
        errEl.style.display = 'block';
      }
      return;
    }

    if (typeof state !== 'undefined') {
      if (!Array.isArray(state.bottleMembers)) state.bottleMembers = [];
      state.bottleMembers = state.bottleMembers.filter(function(m) {
        return String(m.memberId) !== String(res.member.memberId);
      });
      state.bottleMembers.push(res.member);
      if (typeof saveState === 'function') saveState();
    }

    if (lastEl) lastEl.value = '';
    if (firstEl) firstEl.value = '';
    if (bdayEl) bdayEl.value = '';

    updateBottleHeaderBadge();
    renderLoggedInMembersList();
    if (typeof renderMenuList === 'function') renderMenuList();
    var disp = getBottleMemberDisplayName(res.member, getLoggedInBottleMembers());
    showCustomToast(true, 'ログイン完了', disp + ' さんがログインしました');
  } catch (err) {
    if (errEl) {
      errEl.innerText = '通信エラーが発生しました: ' + err.message;
      errEl.style.display = 'block';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

// 初回ボトル登録モーダルを開く
function openBottleRegisterModal(bottleMenuItem) {
  pendingBottleTriggerItem = bottleMenuItem;
  var infoEl = document.getElementById('bottle-register-target-info');
  var errEl = document.getElementById('bottle-register-error');
  if (infoEl) {
    infoEl.innerText = '対象ボトル：' + bottleMenuItem.name + '（' + Number(bottleMenuItem.price || 0).toLocaleString() + '円）';
  }
  if (errEl) {
    errEl.style.display = 'none';
    errEl.innerText = '';
  }
  document.getElementById('bottle-register-modal').style.display = 'flex';
}

// 初回ボトル登録の入力確定 → カートへ追加
function confirmBottleRegistration() {
  var lastEl = document.getElementById('reg-last-name');
  var firstEl = document.getElementById('reg-first-name');
  var bdayEl = document.getElementById('reg-birthday');
  var nickEl = document.getElementById('reg-nickname');
  var errEl = document.getElementById('bottle-register-error');

  var lastNameKana = lastEl ? lastEl.value.trim() : '';
  var firstNameKana = firstEl ? firstEl.value.trim() : '';
  var birthday = bdayEl ? bdayEl.value.replace(/[^\d]/g, '').trim() : '';
  var nickname = nickEl ? nickEl.value.trim() : '';

  if (!lastNameKana || !firstNameKana || !/^\d{8}$/.test(birthday)) {
    if (errEl) {
      errEl.innerText = '名字（ひらがな）・名前（ひらがな）・生年月日（半角数字8桁）を入力してください。';
      errEl.style.display = 'block';
    }
    return;
  }

  pendingBottleRegistration = {
    lastNameKana: lastNameKana,
    firstNameKana: firstNameKana,
    birthday: birthday,
    nickname: nickname
  };

  if (pendingBottleTriggerItem) {
    var itemToAdd = Object.assign({}, pendingBottleTriggerItem, {
      isBottleTrigger: true
    });
    executeAddToCart(itemToAdd, 1, '');
  }

  closeModal('bottle-register-modal');
  showCustomToast(true, 'カートに追加', '注文確定時に会員登録が完了します');
}

// グローバル スマホ連携QRコード表示
function openGlobalPhoneLinkModal() {
  var modal = document.getElementById('phone-link-modal');
  var canvas = document.getElementById('modal-qr-canvas');
  if (!canvas) return;
  canvas.innerHTML = '';
  var currentUrlParams = new URLSearchParams(window.location.search);
  var targetUrl = window.location.origin + window.location.pathname +
    '?table=' + encodeURIComponent(tableId) +
    '&num=' + encodeURIComponent(currentUrlParams.get('num') || '1') +
    '&time=' + encodeURIComponent(currentUrlParams.get('time') || '');
  try {
    new QRCode(canvas, {
      text: targetUrl,
      width: 200,
      height: 200,
      colorDark: '#000000',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
    var qrImg = canvas.querySelector('img');
    if (qrImg) {
      qrImg.style.margin = '0 auto';
      qrImg.style.display = 'block';
      qrImg.style.width = '100%';
      qrImg.style.height = 'auto';
    }
    modal.style.display = 'flex';
  } catch (e) {
    canvas.innerHTML = '<p style="text-align:center; color:red; padding:10px;">QRコードの生成に失敗しました。</p>';
  }
}

// Wi-Fi案内モーダルへ移行
function closeAndPromptWifi() {
  closeModal('phone-link-modal');
  document.getElementById('wifi-prompt-modal').style.display = 'flex';
}

// トースト通知を表示する
function showCustomToast(isSuccess, title, message) {
  var overlay = document.getElementById('toast-popup');
  var iconArea = document.getElementById('toast-icon-area');
  document.getElementById('toast-title-area').innerText = title;
  document.getElementById('toast-msg-area').innerText = message;
  if (isSuccess) {
    iconArea.innerHTML = '🍵';
    iconArea.style.color = '#4caf50';
  } else {
    iconArea.innerHTML = '⚠️';
    iconArea.style.color = '#d32f2f';
  }
  overlay.style.display = 'flex';
  setTimeout(function() { overlay.style.display = 'none'; }, 2500);
}
