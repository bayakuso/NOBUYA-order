// ======================================
// アプリの状態管理 (State / デジタルボトル対応版)
// ======================================

// URLパラメータからの情報取得
const urlParams = new URLSearchParams(window.location.search);
const tableId = urlParams.get('table') || 'A';
const isViewer = urlParams.get('view') === 'true';

// 滞在・会計監視フラグ
let lastCheckoutRowIndex = -1;
let isAppDisabled = false;
let initialOrdersChecked = false;

// デジタルボトルのセッション保存キー（卓単位で分離）
const BOTTLE_STORAGE_KEY = `digital_bottle_members_${String(tableId).toUpperCase()}`;

function loadBottleMembersFromStorage() {
  try {
    const raw = sessionStorage.getItem(BOTTLE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveState() {
  try {
    const list = Array.isArray(state.bottleMembers) ? state.bottleMembers : [];
    sessionStorage.setItem(BOTTLE_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn("ボトル状態の保存に失敗しました:", e);
  }
}

function clearBottleMembers() {
  state.bottleMembers = [];
  try {
    sessionStorage.removeItem(BOTTLE_STORAGE_KEY);
  } catch (e) {}
  if (typeof updateBottleHeaderBadge === 'function') {
    updateBottleHeaderBadge();
  }
}

// アプリ内部ステート（メニュー・カテゴリ・カート・デジタルボトル会員情報）
let state = {
  allMenus: [],
  categories: [],
  currentCategory: '',
  cart: [],
  bottleMembers: loadBottleMembersFromStorage()
};

// 操作系ステート
let touchStartX = 0;
let touchStartY = 0;
let touchEndX = 0;
let touchEndY = 0;
let currentModalQty = 1;
