import './styles.css';
import './theme.css';
import { CONFIG } from '../config.js';
import { STALLS, isInsideFashionHouse, fashionShelfCategoryAt } from '../world.js';
import { COSMETIC_BY_ID, COSMETIC_CATEGORIES, cosmeticsForSlot } from '../cosmetics.js';
import {
  AUCTION_POINT,
  MARKET,
  PRODUCTS,
  PRODUCT_KEYS,
  clampPrice,
  priceBounds,
  productBasePrice,
  stallFrontPoint,
  totalUnits,
} from '../market.js';
import { icon, brandMark } from './icons.js';
import { avatarSrc, PRESET_COUNT } from './avatars.js';
import { $, $$, esc, fullName, formatTime, charLength, trapFocusIn } from './dom.js';
import {
  loadProfile,
  saveProfile,
  getSession,
  setSession,
  clearSession,
  validateProfileFields,
  imageFileToAvatar,
  loadAccountToken,
  saveAccountToken,
  clearAccountToken,
} from './profileStore.js';
import { socket, request } from './socket.js';
import { installTapSounds, playSfx } from './sfx.js';
import { enterGameDisplay, leaveGameDisplay } from './display.js';
import {
  profileScreen,
  roomsScreen,
  roomListHtml,
  lobbyScreen,
  playersGridHtml,
  gameScreen,
  chatMessageHtml,
  brandBlock,
  formatInt,
  profileAccountHtml,
  accountStripHtml,
  leaderboardHtml,
} from './templates.js';

const app = $('#app');
const modalRoot = $('#modal-root');
const toastRoot = $('#toast-root');
const connBanner = $('#conn-banner');
const OFFLINE_MSG = 'Internet aloqasi yo‘q. Ulanishni tekshirib, qayta urinib ko‘ring.';

const state = {
  profile: loadProfile(),
  session: getSession(),
  view: 'boot', // boot | profile | rooms | lobby
  rooms: [],
  room: null,
  playerId: null,
  profileMode: 'create',
  profileDraft: null,
  pendingInvite: readInviteCode(),
  inviteProcessing: false,
  rejoining: false,
  rejoinQueued: false,
  everConnected: false,
  connectFailed: false,
  connected: socket.connected,
  readyPending: false,
  actionPending: false,
  serverOffset: 0,
  chatAutoScroll: true,
  // 2-bosqich: 3D o‘yin sahnasi
  world: null,
  worldLoading: false,
  worldCode: null,
  worldSession: 0,
  lastGameState: null,
  gameChatOpen: false,
  unreadChat: 0,
  // 3-bosqich: auktsion/rasta paneli, qo‘llanma va yo‘naltirish
  gamePanel: null,
  panelBusy: false,
  nearInteraction: null,
  tutorial: null,
  tutorialStep: -1,
  tutorialSec: -1,
  tutorialShownFor: null,
  resultsShownFor: null,
  gamePanelSig: '',
  gameResultsSig: '',
  // 6-bosqich: hisob, tangalar, reyting va Moda uyi
  accountToken: loadAccountToken(),
  account: null,
  accountChecked: false,
  shopCategory: 'hat',
  shopInHouse: false,
  shopZone: null,
  shopSig: '',
  shopBusy: false,
};

let currentModal = null;

function readInviteCode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('xona') || params.get('room');
    if (!raw) return null;
    const code = raw.trim().toUpperCase();
    return /^[A-Z]{4}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

function consumeInvite() {
  state.pendingInvite = null;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('xona') || url.searchParams.has('room')) {
      url.searchParams.delete('xona');
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // e’tiborsiz
  }
}

function extractError(err, fallback = 'Xatolik yuz berdi. Qayta urinib ko‘ring.') {
  return (err && (err.userMessage || err.message)) || fallback;
}

// ============================================================
// 6-bosqich: HTTP API, hisob, reyting va Moda uyi
// ============================================================

function makeApiError(code, message) {
  const error = new Error(message);
  error.code = code;
  error.userMessage = message;
  return error;
}

async function apiRequest(path, { method = 'GET', body = null, token = state.accountToken } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== null && body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw makeApiError('NETWORK', OFFLINE_MSG);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data || data.ok !== true) {
    const err = data && data.error ? data.error : {};
    throw makeApiError(
      err.code || `HTTP_${res.status}`,
      err.message || 'Server xatoligi. Birozdan so‘ng qayta urinib ko‘ring.'
    );
  }
  return data;
}

function refreshProfileChip() {
  const profile = state.profile;
  if (!profile) return;
  const avatar = $('#profile-chip-avatar');
  const name = $('#profile-chip-name');
  if (avatar) avatar.src = avatarSrc(profile.avatar);
  if (name) name.textContent = fullName(profile);
}

function applyAccount(account, token = null) {
  state.account = account || null;
  if (token) {
    state.accountToken = token;
    saveAccountToken(token);
  }
  if (account && account.profile) {
    state.profile = saveProfile(account.profile);
    refreshProfileChip();
  }
  // Xonadagi mahalliy o‘yinchi nusxasini darhol yangilaymiz (keyin server room:state ham keladi).
  if (account && state.room && Array.isArray(state.room.players)) {
    const self = state.room.players.find((p) => p.id === state.playerId);
    if (self) {
      if (account.profile) {
        self.firstName = account.profile.firstName;
        self.lastName = account.profile.lastName;
        self.avatar = account.profile.avatar;
      }
      self.equipped = { ...account.equipped };
      self.account = true;
      if (state.world) state.world.setPlayers(gameRoster(state.room));
    }
  }
  if (state.world) {
    state.world.setShopInventory?.(account?.owned || [], account?.equipped || null);
  }
  syncAccountUi();
}

function clearAccountLocal() {
  state.account = null;
  state.accountToken = '';
  clearAccountToken();
}

async function refreshAccountFromToken() {
  const token = state.accountToken;
  if (!token) {
    state.accountChecked = true;
    return;
  }
  try {
    const res = await apiRequest('/api/account/me', { token });
    if (state.accountToken === token) applyAccount(res.account, token);
  } catch (err) {
    if (
      state.accountToken === token &&
      ['SESSION_EXPIRED', 'NOT_AUTHENTICATED', 'BAD_CREDENTIALS'].includes(err.code)
    ) {
      clearAccountLocal();
    }
  } finally {
    state.accountChecked = true;
  }
}

function syncAccountUi() {
  const strip = $('#account-strip');
  if (strip) strip.innerHTML = accountStripHtml(state.account);
  const hud = $('#hud-account');
  if (hud) {
    if (state.account) {
      hud.hidden = false;
      const html = `${icon('coins')} <b>${formatInt(state.account.coins)}</b> tanga · ${icon('trophy')} <b>${formatInt(state.account.rating)}</b>`;
      if (hud.dataset.html !== html) {
        hud.innerHTML = html;
        hud.dataset.html = html;
      }
      hud.title = `Hisob tangalari: ${formatInt(state.account.coins)} · Reyting: ${formatInt(state.account.rating)}`;
    } else {
      hud.hidden = true;
    }
  }
  if (state.view === 'profile') {
    const current = $('#profile-account');
    if (current) {
      const temp = document.createElement('div');
      temp.innerHTML = profileAccountHtml(state.account);
      current.replaceWith(temp.firstElementChild);
    }
  }
  if (state.view === 'lobby' && state.lastGameState?.phase === 'finished') {
    state.gameResultsSig = '';
    renderGameResults(state.lastGameState);
  }
  renderShopDock(true);
}

// ============================================================
// 6-bosqich: Moda uyi — pastki inventar peshtaxtasi va animatsiyalar
// ============================================================

let shopLastCategory = null;

function shopCategoryMeta(category) {
  return COSMETIC_CATEGORIES.find((entry) => entry.id === category) || COSMETIC_CATEGORIES[0];
}

function shopItemCardHtml(item, { ownedSet, equipped, account }) {
  const coins = Math.round(Number(account?.coins) || 0);
  const isEquipped = Boolean(equipped && equipped[item.slot] === item.id);
  const owned = ownedSet.has(item.id);
  const meta = shopCategoryMeta(item.slot);
  let cls = '';
  let cta = '';
  let small = '';
  let disabled = false;
  if (!account) {
    cls = ' is-guest';
    cta = `${icon('key')} <span>Kirish</span>`;
    small = item.price > 0 ? `${formatInt(item.price)} tanga` : 'Boshlang‘ich';
  } else if (isEquipped) {
    cls = ' is-equipped';
    cta = `${icon('check')} <span>Kiyilgan</span>`;
    small = 'Hozir sizda';
  } else if (owned) {
    cls = ' is-owned';
    cta = `${icon('shirt')} <span>Kiyish</span>`;
    small = 'Inventarda bor';
  } else if (item.price > coins) {
    cls = ' is-poor';
    cta = `${icon('lock')} <span>${formatInt(item.price)} tanga</span>`;
    small = `Tanga yetmaydi (${formatInt(item.price - coins)} yetishmaydi)`;
    disabled = true;
  } else {
    cta = `${icon('coins')} <span>${formatInt(item.price)} tanga</span>`;
    small = `${meta.short} · sotib olish`;
  }
  return `<button type="button" class="shop-item${cls}" data-shop-item="${esc(item.id)}" data-shop-do="${
    !account ? 'login' : owned ? (isEquipped ? '' : 'equip') : 'buy'
  }" ${disabled || (!account ? false : isEquipped) ? 'disabled' : ''} aria-pressed="${isEquipped}" title="${esc(item.desc)}">
    <span class="shop-item-swatch" style="--sw:${esc(item.swatch)}" aria-hidden="true"><i></i></span>
    <span class="shop-item-text"><b>${esc(item.name)}</b><small>${esc(small)}</small></span>
    <span class="shop-item-cta">${cta}</span>
  </button>`;
}

function renderShopDock(force = false) {
  const dock = $('#shop-dock');
  const screen = $('#lobby-screen');
  if (!dock) return;
  const game = state.lastGameState;
  const self = localPlayerOf(game);
  const playing = Boolean(game && game.phase === 'playing' && self);
  const visible = Boolean(playing && state.shopInHouse && !state.gamePanel);
  if (dock.hidden === visible) dock.hidden = !visible;
  if (screen) screen.classList.toggle('shop-open', visible);
  if (!visible) {
    state.shopSig = '';
    return;
  }
  const category = state.shopZone || null;
  const account = state.account;
  const coins = Math.round(Number(account?.coins) || 0);
  const ownedSet = new Set(Array.isArray(account?.owned) ? account.owned : []);
  const equipped = account?.equipped || null;
  const busy = Boolean(state.shopBusy);
  const sig = JSON.stringify({
    c: category,
    id: account?.id || '',
    coins,
    owned: [...ownedSet].sort(),
    equipped,
    busy,
  });
  if (!force && sig === state.shopSig) return;
  state.shopSig = sig;

  const meta = category ? shopCategoryMeta(category) : null;
  const catEl = $('#shop-dock-cat');
  if (catEl) {
    catEl.innerHTML = meta
      ? `${icon(meta.icon)} <span>${esc(meta.name)} tokchasi</span>`
      : `${icon('store')} <span>Tokchalar orasida</span>`;
  }
  const walletEl = $('#shop-dock-wallet');
  if (walletEl) {
    walletEl.innerHTML = account
      ? `<span class="shop-wallet-chip" title="Hisob tangalari">${icon('coins')} <b>${formatInt(coins)}</b> tanga</span>`
      : `<button type="button" class="shop-wallet-login" data-shop-login>${icon('key')} <span>Tanga uchun kirish</span></button>`;
  }
  const hintEl = $('#shop-dock-hint');
  const track = $('#shop-dock-track');
  if (hintEl) {
    if (!category) {
      hintEl.hidden = false;
      hintEl.innerHTML = `${icon('info')} <span>Tokcha oldiga boring: orqada — bosh kiyimlar, o‘ngda — kiyimlar, chapda — ranglar.</span>`;
    } else {
      hintEl.hidden = true;
      hintEl.textContent = '';
    }
  }
  if (track) {
    if (!category) {
      track.hidden = true;
      track.innerHTML = '';
      track.dataset.category = '';
    } else {
      track.hidden = false;
      track.dataset.category = category;
      track.innerHTML = cosmeticsForSlot(category)
        .map((item) => shopItemCardHtml(item, { ownedSet, equipped, account }))
        .join('');
    }
  }
  if (category && category !== shopLastCategory) playSfx('pop');
  shopLastCategory = category;
}

async function shopRequest(kind, path, itemId) {
  if (state.room?.started && socket.connected) {
    return request(kind, { itemId, accountToken: state.accountToken || undefined });
  }
  return apiRequest(path, { method: 'POST', body: { itemId } });
}

function animateShopFly(sourceEl, item) {
  const layer = $('#shop-fly-layer');
  const world = state.world;
  if (!layer || !world || typeof world.projectShopShelf !== 'function') return;
  const layerRect = layer.getBoundingClientRect();
  if (!layerRect.width || !layerRect.height) return;
  const target = item.slot === 'color' ? 'color' : item.slot;
  const proj = world.projectShopShelf(target === 'color' ? 'color' : item.slot);
  const sourceRect = sourceEl && sourceEl.isConnected ? sourceEl.getBoundingClientRect() : null;
  const sx = sourceRect
    ? sourceRect.left + sourceRect.width / 2 - layerRect.left
    : layerRect.width / 2;
  const sy = sourceRect
    ? sourceRect.top + sourceRect.height / 2 - layerRect.top
    : layerRect.height - 90;
  let tx = layerRect.width / 2;
  let ty = layerRect.height * 0.4;
  if (proj && Number.isFinite(proj.x) && Number.isFinite(proj.y)) {
    if (proj.visible) {
      tx = proj.x - layerRect.left;
      ty = proj.y - layerRect.top;
    } else {
      return;
    }
  }
  const meta = shopCategoryMeta(item.slot);
  const chip = document.createElement('div');
  chip.className = 'shop-fly-chip';
  chip.style.setProperty('--sw', item.swatch || '#ffc531');
  chip.innerHTML = `${icon(meta.icon)}<b>${esc(item.name)}</b>`;
  layer.appendChild(chip);
  chip.style.transform = `translate(${sx - 36}px, ${sy - 20}px) scale(1)`;
  void chip.offsetWidth;
  chip.style.transform = `translate(${tx - 36}px, ${ty - 20}px) scale(0.32) rotate(16deg)`;
  chip.style.opacity = '0.15';
  const burst = document.createElement('span');
  burst.className = 'shop-fly-burst';
  burst.style.left = `${tx}px`;
  burst.style.top = `${ty}px`;
  layer.appendChild(burst);
  window.setTimeout(() => chip.remove(), 820);
  window.setTimeout(() => burst.remove(), 980);
}

async function shopAction(itemId, action, sourceEl) {
  if (state.shopBusy) return;
  const item = COSMETIC_BY_ID[itemId];
  if (!item) return;
  if (action === 'login' || !state.account) {
    openAccountModal();
    return;
  }
  const zone = state.shopZone;
  if (!zone || zone !== item.slot) {
    toast('Tegishli tokcha oldiga boring.', 'info');
    return;
  }
  if (action !== 'buy' && action !== 'equip') return;
  state.shopBusy = true;
  renderShopDock(true);
  try {
    let account = state.account;
    if (action === 'buy') {
      const res = await shopRequest('shop:purchase', '/api/shop/purchase', item.id);
      account = res.account || account;
      let equippedNow = false;
      try {
        const eq = await shopRequest('shop:equip', '/api/shop/equip', item.id);
        account = eq.account || account;
        equippedNow = true;
      } catch {
        // kiyish keyinroq ham mumkin
      }
      applyAccount(account);
      playSfx('success');
      toast(
        `"${item.name}" sotib olindi${item.price > 0 ? ` — −${formatInt(item.price)} tanga` : ''}${equippedNow ? ' va kiyildi' : ''}!`,
        'success',
        2800
      );
      animateShopFly(sourceEl, item);
      window.setTimeout(() => {
        state.world?.placeShopItem?.(item.slot, item.id);
      }, 420);
    } else {
      const res = await shopRequest('shop:equip', '/api/shop/equip', item.id);
      applyAccount(res.account || account);
      playSfx('pop');
      toast(`"${item.name}" kiyildi!`, 'success', 2000);
      state.world?.placeShopItem?.(item.slot, item.id);
    }
  } catch (err) {
    playSfx('error');
    if (err.code === 'SESSION_EXPIRED' || err.code === 'NOT_AUTHENTICATED') {
      clearAccountLocal();
      syncAccountUi();
      openAccountModal();
    } else if (err.code === 'ALREADY_OWNED') {
      // Egalik eskirgan bo‘lsa hisobni yangilaymiz
      refreshAccountFromToken();
    }
    toast(extractError(err), 'error');
  } finally {
    state.shopBusy = false;
    renderShopDock(true);
  }
}

function profileFromDraftForAccount() {
  const draft = state.profileDraft || state.profile;
  if (!draft) return null;
  const { errors, firstName, lastName } = validateProfileFields(draft.firstName, draft.lastName);
  setProfileFieldError('firstName', errors.firstName || '');
  setProfileFieldError('lastName', errors.lastName || '');
  if (errors.firstName || errors.lastName || !draft.avatar) return null;
  return { firstName, lastName, avatar: draft.avatar };
}

async function handleAccountAction(action, container, btn) {
  if (action === 'leaderboard') {
    openLeaderboardModal();
    return;
  }
  if (action === 'open-account') {
    openAccountModal();
    return;
  }
  if (action === 'logout') {
    const token = state.accountToken;
    clearAccountLocal();
    syncAccountUi();
    playSfx('tap');
    toast('Hisobdan chiqdingiz. Mehmon sifatida davom etishingiz mumkin.', 'info');
    if (state.room && socket.connected) {
      try {
        await request('account:unlink', {});
      } catch {
        // xona holati baribir keyingi yangilanishda keladi
      }
    }
    if (token) {
      try {
        await apiRequest('/api/account/logout', { method: 'POST', token });
      } catch {
        // token baribir mahalliy tozalandi
      }
    }
    return;
  }
  if (action !== 'login' && action !== 'register') return;
  const form = container || btn?.closest('form') || btn?.closest('#profile-account');
  if (!form || form.classList.contains('is-busy')) return;
  const usernameEl = form.querySelector('input[name="username"]');
  const passwordEl = form.querySelector('input[name="password"]');
  const errEl = form.querySelector('.form-error');
  const username = usernameEl ? usernameEl.value.trim().toLowerCase() : '';
  const password = passwordEl ? passwordEl.value : '';
  if (errEl) errEl.textContent = '';
  if (!username) {
    if (errEl) errEl.textContent = 'Foydalanuvchi nomini kiriting.';
    usernameEl?.focus();
    return;
  }
  if (!password) {
    if (errEl) errEl.textContent = 'Parolni kiriting.';
    passwordEl?.focus();
    return;
  }
  let profile = null;
  if (action === 'register') {
    if (form.id === 'profile-account-form') {
      profile = profileFromDraftForAccount();
      if (!profile) {
        if (errEl) errEl.textContent = 'Ro‘yxatdan o‘tishdan oldin ism, familiya va rasmni to‘ldiring.';
        toast('Ism, familiya va rasmni to‘ldiring.', 'error');
        return;
      }
    } else {
      profile = state.profile;
      if (!profile) {
        if (errEl) errEl.textContent = 'Avval profilingizni saqlang.';
        return;
      }
    }
  }
  const buttons = $$('button[data-account-action]', form);
  buttons.forEach((b) => {
    b.disabled = true;
  });
  form.classList.add('is-busy');
  try {
    const path = action === 'register' ? '/api/account/register' : '/api/account/login';
    const body =
      action === 'register' ? { username, password, profile } : { username, password };
    const res = await apiRequest(path, { method: 'POST', body, token: '' });
    applyAccount(res.account, res.token);
    // Agar foydalanuvchi xona ichida bo‘lsa, mehmon o‘rnini darhol hisobga bog‘laymiz.
    if (state.room && socket.connected && state.view === 'lobby') {
      try {
        await request('account:link', { accountToken: state.accountToken });
      } catch {
        // o‘yin davom etaveradi
      }
    }
    if (form.closest('#modal-root')) closeModal({ silent: true });
    playSfx('success');
    const name = res.account.username;
    if (state.view === 'profile') {
      state.profileMode = 'create';
      showRooms();
    } else {
      syncAccountUi();
      renderShopDock(true);
    }
    toast(
      action === 'register'
        ? `Hisob yaratildi: @${name}. Endi tanga va reyting saqlanadi!`
        : `Xush kelibsiz, @${name}!`,
      'success'
    );
    return true;
  } catch (err) {
    playSfx('error');
    if (errEl) errEl.textContent = extractError(err);
    else toast(extractError(err), 'error');
    return false;
  } finally {
    buttons.forEach((b) => {
      b.disabled = false;
    });
    form.classList.remove('is-busy');
  }
}

function openAccountModal({ onDone = null } = {}) {
  openModal(`<div class="modal-backdrop">
    <div class="modal-card account-modal" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
      <div class="modal-head">
        <div>
          <span class="step-chip">${icon('user')} Hisob</span>
          <h2 id="account-modal-title">Hisobingizga kiring</h2>
        </div>
        <button type="button" class="icon-btn" data-close-modal aria-label="Yopish">${icon('x')}</button>
      </div>
      <p class="muted">Hisob bilan tangalar, reyting, top-50 jadvali va Moda uyidagi xaridlar saqlanadi. Mehmon sifatida ham o‘ynash mumkin.</p>
      <form id="account-modal-form" class="account-form" novalidate autocomplete="on">
        <label class="field" for="modal-account-username">
          <span>Foydalanuvchi nomi</span>
          <input id="modal-account-username" name="username" type="text" maxlength="${CONFIG.account.usernameMax}" placeholder="masalan: aziz_savdogar" autocomplete="username" autocapitalize="none" spellcheck="false" data-autofocus>
        </label>
        <label class="field" for="modal-account-password">
          <span>Parol</span>
          <input id="modal-account-password" name="password" type="password" maxlength="${CONFIG.account.passwordMax}" placeholder="Kamida ${CONFIG.account.passwordMin} belgi" autocomplete="current-password">
        </label>
        <p class="form-error" role="alert"></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Bekor qilish</button>
          <button type="button" class="btn btn-ghost" data-account-action="register">${icon('plus')} Ro‘yxatdan o‘tish</button>
          <button type="submit" class="btn btn-primary" data-account-action="login">${icon('key')} Kirish</button>
        </div>
        <p class="account-note">${icon('info')} <span>Ro‘yxatdan o‘tishda joriy profilingiz (ism, familiya, rasm) hisobingizga saqlanadi.</span></p>
      </form>
    </div>
  </div>`);
  if (typeof onDone === 'function') {
    const prev = currentModal?.onClose;
    if (currentModal) {
      currentModal.onClose = () => {
        try {
          prev?.();
        } catch {
          // e’tiborsiz
        }
        onDone();
      };
    }
  }
}

async function loadLeaderboardInto(selector) {
  const target = $(selector);
  if (!target) return;
  target.innerHTML = `<div class="lb-loading"><span class="spinner dark" aria-hidden="true"></span><span>Reyting yuklanmoqda…</span></div>`;
  try {
    const res = await apiRequest('/api/leaderboard', { token: state.accountToken || '' });
    const still = $(selector);
    if (still) still.innerHTML = leaderboardHtml(res, state.account?.id || null);
  } catch (err) {
    const still = $(selector);
    if (!still) return;
    still.innerHTML = `<div class="lb-error">${icon('info')}<strong>${esc(extractError(err))}</strong><button type="button" class="btn btn-primary btn-sm" id="lb-retry-btn">${icon('refresh')} Qayta urinish</button></div>`;
    const retry = $('#lb-retry-btn');
    if (retry) retry.addEventListener('click', () => loadLeaderboardInto(selector));
  }
}

async function openLeaderboardModal() {
  openModal(`<div class="modal-backdrop">
    <div class="modal-card leaderboard-modal" role="dialog" aria-modal="true" aria-labelledby="lb-title">
      <div class="modal-head">
        <div>
          <span class="step-chip">${icon('trophy')} Top-50</span>
          <h2 id="lb-title">Bozor Qirollari reytingi</h2>
        </div>
        <button type="button" class="icon-btn" data-close-modal aria-label="Yopish">${icon('x')}</button>
      </div>
      <div class="lb-body" id="leaderboard-body"></div>
    </div>
  </div>`);
  playSfx('pop');
  await loadLeaderboardInto('#leaderboard-body');
}

// Hisob amallari (kirish, ro‘yxatdan o‘tish, chiqish, reyting) — barcha ekranlar uchun bitta delegatsiya.
document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const actionEl = target.closest('[data-account-action]');
  if (!actionEl || actionEl.disabled) return;
  const form = actionEl.closest('form.account-form');
  if (form) event.preventDefault();
  handleAccountAction(actionEl.dataset.accountAction, form, actionEl);
});

document.addEventListener('submit', (event) => {
  const form = event.target instanceof Element ? event.target.closest('form.account-form') : null;
  if (!form) return;
  event.preventDefault();
  const submitter = event.submitter instanceof Element ? event.submitter : null;
  const action = submitter?.dataset?.accountAction || 'login';
  if (action !== 'login' && action !== 'register') return;
  handleAccountAction(action, form, submitter);
});

// ============================================================
// Toast / modal / clipboard
// ============================================================

function toast(message, type = 'info', duration) {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const iconName = type === 'error' ? 'info' : type === 'success' ? 'checkCircle' : 'info';
  el.innerHTML = `${icon(iconName)}<span>${esc(message)}</span>`;
  toastRoot.appendChild(el);
  while (toastRoot.children.length > 3) toastRoot.firstElementChild.remove();
  requestAnimationFrame(() => el.classList.add('show'));
  playSfx(type === 'error' ? 'error' : type === 'success' ? 'success' : 'pop');
  const ms = duration ?? (type === 'error' ? 4200 : 3000);
  window.setTimeout(() => {
    el.classList.remove('show');
    window.setTimeout(() => el.remove(), 240);
  }, ms);
}

function openModal(html, { onClose = null, closeOnBackdrop = true } = {}) {
  const previousFocus = document.activeElement;
  modalRoot.innerHTML = html;
  const backdrop = modalRoot.firstElementChild;
  const card = backdrop ? backdrop.querySelector('.modal-card') : null;
  currentModal = {
    el: backdrop,
    card,
    onClose,
    cleanup: card ? trapFocusIn(card) : null,
    busy: false,
    closeOnBackdrop,
    previousFocus,
  };
  document.body.classList.add('modal-open');

  const focusTarget = card && card.querySelector('[data-autofocus]');
  if (focusTarget) {
    window.setTimeout(() => {
      if (currentModal && currentModal.card === card) focusTarget.focus();
    }, 30);
  }
}

function closeModal({ silent = false } = {}) {
  if (!currentModal) return;
  const modal = currentModal;
  currentModal = null;
  try {
    modal.cleanup?.();
  } catch {
    // e’tiborsiz
  }
  modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
  if (!silent && typeof modal.onClose === 'function') modal.onClose();
  const prev = modal.previousFocus;
  if (prev && prev.isConnected && typeof prev.focus === 'function') {
    try {
      prev.focus({ preventScroll: true });
    } catch {
      // e’tiborsiz
    }
  }
}

function tryCloseModal() {
  if (!currentModal || currentModal.busy) return;
  closeModal();
}

modalRoot.addEventListener('click', (event) => {
  if (!currentModal) return;
  if (!currentModal.closeOnBackdrop) return;
  if (event.target === currentModal.el) {
    tryCloseModal();
    return;
  }
  const closer = event.target.closest('[data-close-modal]');
  if (closer) tryCloseModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && currentModal) {
    event.preventDefault();
    tryCloseModal();
  }
});

function modalBusy(flag) {
  if (currentModal) currentModal.busy = Boolean(flag);
}

function setFormBusy(form, busy) {
  modalBusy(busy);
  $$('button[type="submit"], button[data-close-modal]', form).forEach((btn) => {
    btn.disabled = Boolean(busy);
  });
  const submit = form.querySelector('button[type="submit"]');
  if (submit) {
    if (busy) {
      submit.dataset.idleHtml = submit.dataset.idleHtml || submit.innerHTML;
      submit.innerHTML = '<span class="spinner sm" aria-hidden="true"></span> Kutilmoqda…';
    } else if (submit.dataset.idleHtml) {
      submit.innerHTML = submit.dataset.idleHtml;
    }
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallbackga o‘tamiz
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function openCopyFallbackModal({ title, text, hint }) {
  openModal(`<div class="modal-backdrop">
    <div class="modal-card copy-modal" role="dialog" aria-modal="true" aria-labelledby="copy-title">
      <div class="modal-head">
        <div><span class="step-chip">Nusxalash</span><h2 id="copy-title">${esc(title)}</h2></div>
        <button type="button" class="icon-btn" data-close-modal aria-label="Yopish">${icon('x')}</button>
      </div>
      <p class="muted">${esc(hint || 'Havolani qo‘lda nusxalab oling.')}</p>
      <input class="copy-field" id="copy-fallback-field" type="text" readonly value="${esc(text)}" aria-label="Havola">
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-close-modal>Yopish</button>
        <button type="button" class="btn btn-primary" id="copy-fallback-retry">${icon('copy')} Nusxalash</button>
      </div>
    </div>
  </div>`);
  const field = $('#copy-fallback-field');
  if (field) {
    field.focus();
    field.select();
    field.addEventListener('focus', () => field.select());
  }
  const retry = $('#copy-fallback-retry');
  if (retry) {
    retry.addEventListener('click', async () => {
      const ok = await copyText(text);
      if (ok) {
        closeModal({ silent: true });
        toast('Nusxalandi!', 'success');
      } else {
        field.focus();
        field.select();
        toast('Nusxalab bo‘lmadi. Matnni qo‘lda belgilab, nusxalab oling.', 'error');
      }
    });
  }
}

// ============================================================
// Connection UI
// ============================================================

function updateConnectionUi() {
  state.connected = socket.connected;
  const pill = $('#conn-pill');
  if (pill) {
    pill.classList.toggle('off', !socket.connected);
    const label = pill.querySelector('span');
    if (label) label.textContent = socket.connected ? 'Jonli' : 'Oflayn';
  }
  const showBanner = !socket.connected && (state.everConnected || state.connectFailed);
  connBanner.hidden = !showBanner;
  if (state.view === 'lobby' && state.room) updateGameOfflineWarn(state.room);
}

// ============================================================
// Profile view
// ============================================================

function showProfile(mode = 'create') {
  state.view = 'profile';
  state.profileMode = mode;
  if (mode === 'edit' && state.profile) {
    state.profileDraft = { ...state.profile };
  } else {
    state.profileDraft = {
      firstName: '',
      lastName: '',
      avatar: `preset:${Math.floor(Math.random() * PRESET_COUNT)}`,
    };
  }
  app.innerHTML = profileScreen({ mode, draft: state.profileDraft, account: state.account });
  bindProfileView();
}

function refreshAvatarPreview() {
  const img = $('#avatar-preview');
  if (img) img.src = avatarSrc(state.profileDraft.avatar);
  $$('.preset-btn').forEach((btn) => {
    const ref = `preset:${btn.dataset.preset}`;
    const active = state.profileDraft.avatar === ref;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function setProfileFieldError(field, message) {
  const input = field === 'firstName' ? $('#first-name') : $('#last-name');
  const errEl = field === 'firstName' ? $('#err-firstName') : $('#err-lastName');
  if (errEl) errEl.textContent = message || '';
  if (input) input.classList.toggle('is-invalid', Boolean(message));
}

function bindProfileView() {
  const form = $('#profile-form');
  if (!form) return;
  const firstInput = $('#first-name');
  const lastInput = $('#last-name');

  firstInput.addEventListener('input', () => {
    state.profileDraft.firstName = firstInput.value;
    setProfileFieldError('firstName', '');
  });
  lastInput.addEventListener('input', () => {
    state.profileDraft.lastName = lastInput.value;
    setProfileFieldError('lastName', '');
  });

  $$('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.profileDraft.avatar = `preset:${btn.dataset.preset}`;
      refreshAvatarPreview();
    });
  });

  const photoInputs = [$('#photo-camera'), $('#photo-gallery')];
  photoInputs.forEach((input) => {
    if (!input) return;
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      const preview = $('#avatar-preview');
      if (preview) preview.classList.add('is-loading');
      try {
        const dataUrl = await imageFileToAvatar(file);
        state.profileDraft.avatar = dataUrl;
        refreshAvatarPreview();
        toast('Rasm tayyor — 128×128 qilib moslandi.', 'success', 2200);
      } catch (err) {
        toast(extractError(err), 'error');
      } finally {
        if (preview) preview.classList.remove('is-loading');
      }
    });
  });

  const cancelBtn = $('#profile-cancel-btn');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      state.profileMode = 'create';
      showRooms();
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { errors, firstName, lastName } = validateProfileFields(firstInput.value, lastInput.value);
    setProfileFieldError('firstName', errors.firstName || '');
    setProfileFieldError('lastName', errors.lastName || '');
    if (errors.firstName || errors.lastName) {
      (errors.firstName ? firstInput : lastInput).focus();
      return;
    }
    const avatar = state.profileDraft.avatar;
    if (!avatar) {
      toast('Profil rasmini tanlang.', 'error');
      return;
    }
    const wasEdit = state.profileMode === 'edit';
    const savedProfile = saveProfile({ firstName, lastName, avatar });
    state.profile = savedProfile;
    if (state.account) {
      try {
        const res = await apiRequest('/api/account/profile', {
          method: 'PUT',
          body: { profile: savedProfile },
        });
        if (res.account) state.account = res.account;
      } catch (err) {
        toast(extractError(err), 'error');
      }
    }
    state.profileMode = 'create';
    showRooms();
    if (wasEdit) {
      toast('Profil yangilandi!', 'success');
      return;
    }
    if (state.pendingInvite && socket.connected) {
      await processPendingInvite();
    }
  });
}

// ============================================================
// Rooms view
// ============================================================

function showRooms() {
  closeModal({ silent: true });
  leaveGameDisplay();
  teardownWorld();
  state.view = 'rooms';
  state.room = null;
  state.playerId = null;
  state.readyPending = false;
  state.actionPending = false;
  state.chatAutoScroll = true;
  state.lastGameState = null;
  app.innerHTML = roomsScreen(socket.connected, state.account);
  refreshProfileChip();
  syncAccountUi();
  updateConnectionUi();
  updateRoomsList();
  bindRoomsView();
}

function updateRoomsList() {
  const list = $('#rooms-list');
  const count = $('#rooms-count');
  if (!list) return;
  list.innerHTML = roomListHtml(state.rooms);
  if (count) count.textContent = `${state.rooms.length} ta xona`;
}

function bindRoomsView() {
  const editBtn = $('#edit-profile-btn');
  if (editBtn) editBtn.addEventListener('click', () => showProfile('edit'));

  const createBtn = $('#open-create-btn');
  if (createBtn) createBtn.addEventListener('click', openCreateModal);

  const joinInput = $('#join-code-input');
  const joinForm = $('#join-code-form');
  if (joinInput) {
    joinInput.addEventListener('input', () => {
      joinInput.value = joinInput.value
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, CONFIG.room.codeLength);
      const errEl = $('#join-code-error');
      if (errEl) errEl.textContent = '';
    });
  }
  if (joinForm) {
    joinForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = $('#join-code-input');
      const errEl = $('#join-code-error');
      if (!input || !errEl) return;
      errEl.textContent = '';
      const code = input.value.trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) {
        errEl.textContent = 'Xona kodi 4 ta harfdan iborat bo‘lishi kerak.';
        input.focus();
        return;
      }
      const btn = joinForm.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const res = await request('room:join', { code, profile: state.profile, accountToken: state.accountToken || undefined });
        consumeInvite();
        enterLobby(res.room, res.playerId, { token: res.token });
      } catch (err) {
        if (err.code === 'PASSWORD_REQUIRED') {
          input.value = '';
          openPasswordModal({ code, roomName: findRoomName(code) });
        } else {
          errEl.textContent = extractError(err);
          input.focus();
        }
      } finally {
        if (btn && btn.isConnected) btn.disabled = false;
      }
    });
  }

  const list = $('#rooms-list');
  if (list) {
    list.addEventListener('click', (event) => {
      const openBtn = event.target.closest('[data-action="open-create"]');
      if (openBtn) {
        openCreateModal();
        return;
      }
      const card = event.target.closest('.room-card');
      if (!card || card.disabled) return;
      handleRoomCardClick(card.dataset.code);
    });
  }
}

function findRoomName(code) {
  const r = state.rooms.find((room) => room.code === code);
  return r ? r.name : '';
}

async function handleRoomCardClick(code) {
  const room = state.rooms.find((r) => r.code === code);
  if (!room) return;
  if (room.hasPassword) {
    openPasswordModal({ code, roomName: room.name });
    return;
  }
  try {
    const res = await request('room:join', { code, profile: state.profile, accountToken: state.accountToken || undefined });
    consumeInvite();
    enterLobby(res.room, res.playerId, { token: res.token });
  } catch (err) {
    if (err.code === 'PASSWORD_REQUIRED') {
      openPasswordModal({ code, roomName: room.name });
    } else {
      toast(extractError(err), 'error');
    }
  }
}

async function processPendingInvite() {
  const code = state.pendingInvite;
  if (!code || state.inviteProcessing || !socket.connected) return;
  if (!state.profile || state.view !== 'rooms') return;
  state.inviteProcessing = true;
  const roomName = findRoomName(code);
  try {
    const res = await request('room:join', { code, profile: state.profile, accountToken: state.accountToken || undefined });
    consumeInvite();
    enterLobby(res.room, res.playerId, { token: res.token });
  } catch (err) {
    if (err.code === 'PASSWORD_REQUIRED') {
      consumeInvite();
      openPasswordModal({ code, roomName });
    } else if (err.code === 'OFFLINE' || err.code === 'TIMEOUT') {
      // tarmoq uzilgan — qayta ulanishda yana urinamiz
    } else {
      consumeInvite();
      toast(extractError(err), 'error');
    }
  } finally {
    state.inviteProcessing = false;
  }
}

// ============================================================
// Create room & password modals
// ============================================================

function userErrorMessageForField(code, message) {
  return message;
}

function openCreateModal() {
  const counts = CONFIG.room.playerChoices
    .map(
      (n) => `<label class="seg">
        <input type="radio" name="playerCount" value="${n}" ${n === 2 ? 'checked' : ''}>
        <span>${n}</span>
      </label>`
    )
    .join('');

  openModal(`<div class="modal-backdrop">
    <div class="modal-card create-modal" role="dialog" aria-modal="true" aria-labelledby="create-title">
      <div class="modal-head">
        <div>
          <span class="step-chip">Yangi xona</span>
          <h2 id="create-title">Do‘koningizga xona oching</h2>
        </div>
        <button type="button" class="icon-btn" data-close-modal aria-label="Yopish">${icon('x')}</button>
      </div>
      <form id="create-room-form" novalidate autocomplete="off">
        <div class="create-fields">
          <label class="field" for="create-name">
            <span>Xona nomi</span>
            <input id="create-name" name="name" type="text" maxlength="${CONFIG.room.nameMax}" placeholder="Masalan: Chorsu jangi" autocomplete="off" data-autofocus>
          </label>
          <div class="form-row">
            <label class="field" for="create-password">
              <span>Parol <small>(ixtiyoriy)</small></span>
              <input id="create-password" name="password" type="password" maxlength="${CONFIG.room.passwordMax}" placeholder="4–24 belgi" autocomplete="new-password">
            </label>
            <fieldset class="field players-field">
              <legend>O‘yinchi soni</legend>
              <div class="segmented" role="radiogroup" aria-label="O‘yinchi soni">${counts}</div>
            </fieldset>
          </div>
        </div>
        <p class="form-error" id="create-error" role="alert"></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Bekor qilish</button>
          <button type="submit" class="btn btn-primary">${icon('plus')} Xonani ochish</button>
        </div>
      </form>
    </div>
  </div>`);

  const form = $('#create-room-form');
  const errEl = $('#create-error');
  const nameInput = $('#create-name');
  const passInput = $('#create-password');
  if (!form) return;

  [nameInput, passInput].forEach((inp) => {
    if (inp) inp.addEventListener('input', () => (errEl.textContent = ''));
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentModal || currentModal.busy) return;
    errEl.textContent = '';
    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    const password = passInput.value.trim();
    const checked = form.querySelector('input[name="playerCount"]:checked');
    const playerCount = checked ? Number(checked.value) : 2;

    const nameLen = charLength(name);
    if (nameLen === 0) {
      errEl.textContent = 'Xona nomini kiriting.';
      nameInput.focus();
      return;
    }
    if (nameLen < CONFIG.room.nameMin) {
      errEl.textContent = `Xona nomi kamida ${CONFIG.room.nameMin} ta belgidan iborat bo‘lsin.`;
      nameInput.focus();
      return;
    }
    if (nameLen > CONFIG.room.nameMax) {
      errEl.textContent = `Xona nomi ${CONFIG.room.nameMax} ta belgidan oshmasin.`;
      nameInput.focus();
      return;
    }
    if (password && (charLength(password) < CONFIG.room.passwordMin || charLength(password) > CONFIG.room.passwordMax)) {
      errEl.textContent = `Parol ${CONFIG.room.passwordMin}–${CONFIG.room.passwordMax} ta belgidan iborat bo‘lishi kerak.`;
      passInput.focus();
      return;
    }

    setFormBusy(form, true);
    try {
      const res = await request('room:create', {
        name,
        password: password || undefined,
        playerCount,
        profile: state.profile,
        accountToken: state.accountToken || undefined,
      });
      closeModal({ silent: true });
      enterLobby(res.room, res.playerId, { token: res.token });
    } catch (err) {
      if (form.isConnected) {
        setFormBusy(form, false);
        errEl.textContent = extractError(err);
      } else {
        toast(extractError(err), 'error');
      }
    }
  });
}

function openPasswordModal({ code, roomName = '' }) {
  const label = roomName ? `«${esc(roomName)}» xonasi` : `${esc(code)} kodli xona`;
  openModal(`<div class="modal-backdrop">
    <div class="modal-card password-modal" role="dialog" aria-modal="true" aria-labelledby="password-title">
      <div class="modal-head">
        <div>
          <span class="step-chip">${icon('lock')} Parolli xona</span>
          <h2 id="password-title">Xona parolini kiriting</h2>
        </div>
        <button type="button" class="icon-btn" data-close-modal aria-label="Yopish">${icon('x')}</button>
      </div>
      <p class="modal-lead">${label} parol bilan qulflangan. Parol serverda tekshiriladi va boshqa o‘yinchilarga ko‘rinmaydi.</p>
      <form id="password-form" novalidate autocomplete="off">
        <label class="field" for="join-password">
          <span>Parol</span>
          <input id="join-password" type="password" maxlength="${CONFIG.room.passwordMax}" placeholder="Parolni kiriting" autocomplete="off" data-autofocus aria-describedby="password-error">
        </label>
        <p class="form-error" id="password-error" role="alert"></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Bekor qilish</button>
          <button type="submit" class="btn btn-primary">${icon('key')} Kirish</button>
        </div>
      </form>
    </div>
  </div>`);

  const form = $('#password-form');
  const input = $('#join-password');
  const errEl = $('#password-error');
  if (!form || !input) return;
  input.addEventListener('input', () => (errEl.textContent = ''));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentModal || currentModal.busy) return;
    errEl.textContent = '';
    const password = input.value.trim();
    if (!password) {
      errEl.textContent = 'Parolni kiriting.';
      input.focus();
      return;
    }
    setFormBusy(form, true);
    try {
      const res = await request('room:join', { code, password, profile: state.profile, accountToken: state.accountToken || undefined });
      closeModal({ silent: true });
      consumeInvite();
      enterLobby(res.room, res.playerId, { token: res.token });
    } catch (err) {
      if (!form.isConnected) {
        toast(extractError(err), 'error');
        return;
      }
      setFormBusy(form, false);
      if (['ROOM_FULL', 'ROOM_STARTED', 'ROOM_NOT_FOUND', 'BAD_ROOM_CODE'].includes(err.code)) {
        closeModal({ silent: true });
        consumeInvite();
        toast(extractError(err), 'error');
      } else {
        errEl.textContent = extractError(err);
        input.focus();
        input.select?.();
      }
    }
  });
}

// ============================================================
// Lobby view
// ============================================================

function enterLobby(room, playerId, { token = null } = {}) {
  const prev = state.session;
  if (token) {
    state.session = { code: room.code, token, playerId };
  } else if (prev && prev.code === room.code) {
    state.session = { ...prev, playerId };
  }
  if (state.session) setSession(state.session);

  const existing = $('#lobby-screen');
  const sameLobby = state.view === 'lobby' && state.room && state.room.code === room.code && existing;
  state.room = room;
  state.playerId = playerId;
  state.view = 'lobby';
  state.readyPending = false;
  state.actionPending = false;
  state.rejoining = false;

  if (!sameLobby) {
    if (room.started) {
      mountGameScreen(room, playerId);
      return;
    }
    teardownWorld();
    app.innerHTML = lobbyScreen(room, playerId);
    bindLobbyView();
    updateLobby();
    syncChatFromRoom({ scroll: true, force: true });
  } else {
    updateLobby();
    syncChatFromRoom({ scroll: true });
  }
}

function lobbyHint(room, playerId) {
  const humans = room.players.filter((p) => !p.isBot);
  if (room.started) return 'O‘yin boshlandi!';
  const offline = humans.filter((p) => !p.connected);
  if (offline.length) {
    const names = offline.map((p) => p.firstName).join(', ');
    return `${names} bilan aloqa uzilgan. Qaytishini kuting yoki xonadan chiqaring.`;
  }
  const self = room.players.find((p) => p.id === playerId);
  if (self && !self.ready) {
    return room.hostId === playerId
      ? 'Boshlash uchun avval “Tayyorman” tugmasini bosing.'
      : 'Tayyor ekaningizni belgilang — xona egasi o‘yinni boshlaydi.';
  }
  const notReady = humans.filter((p) => !p.ready);
  if (notReady.length) {
    const names = notReady.slice(0, 2).map((p) => p.firstName).join(', ');
    return `${names}${notReady.length > 2 ? ' va boshqalar' : ''} tayyor bo‘lishini kuting.`;
  }
  const empty = room.maxPlayers - room.players.length;
  if (empty > 0) {
    return `Hammasi tayyor! Boshlashda ${empty} ta bo‘sh joy bot bilan to‘ldiriladi.`;
  }
  return room.hostId === playerId
    ? 'Hammasi tayyor — o‘yinni boshlang!'
    : 'Hammasi tayyor — xona egasi o‘yinni boshlaydi.';
}

// ============================================================
// 2-bosqich: o‘yin sahnasi (3D ko‘cha)
// ============================================================

let worldModulePromise = null;

function loadWorldModule() {
  if (!worldModulePromise) worldModulePromise = import('./world3d.js');
  return worldModulePromise;
}

function gameRoster(room) {
  return room.players.map((p) => ({
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    avatar: p.avatar,
    isBot: Boolean(p.isBot),
    isHost: p.id === room.hostId,
    connected: p.connected !== false,
    account: Boolean(p.account),
    equipped: p.equipped || null,
  }));
}

function teardownWorld() {
  state.worldSession += 1;
  if (state.world) {
    try {
      state.world.destroy();
    } catch {
      // e’tiborsiz
    }
    state.world = null;
  }
  state.worldLoading = false;
  state.worldCode = null;
  state.gameChatOpen = false;
  state.unreadChat = 0;
  state.gamePanel = null;
  state.panelBusy = false;
  state.nearInteraction = null;
  state.tutorial = null;
  state.tutorialStep = -1;
  state.tutorialSec = -1;
  state.gamePanelSig = '';
  state.gameResultsSig = '';
  document.body.classList.remove('game-finished');
  document.body.classList.remove('shift-lock-on');
  $('#lobby-screen')?.classList.remove('world-failed', 'game-finished', 'panel-open', 'tutorial-open');
}

function showWorldFallback(message) {
  const mount = $('#game-canvas-wrap');
  if (!mount) return;
  const msg =
    message ||
    '3D ko‘chani ochib bo‘lmadi. Brauzeringiz WebGL’ni qo‘llab-quvvatlamayotganga o‘xshaydi. Boshqa brauzer yoki qurilmada urinib ko‘ring.';
  mount.innerHTML = `<div class="game-fallback" role="alert">
    <div class="game-fallback-ico">${icon('store')}</div>
    <strong>3D ko‘cha ochilmadi</strong>
    <p>${esc(msg)}</p>
    <button type="button" class="btn btn-light btn-sm" id="game-retry-btn">${icon('play')} Qayta urinish</button>
  </div>`;
  $('#lobby-screen')?.classList.add('world-failed');
  const btn = $('#game-retry-btn');
  if (btn) {
    btn.addEventListener('click', () => {
      if (state.view === 'lobby' && state.room && state.room.started) initGameWorld(state.room);
    });
  }
}

async function initGameWorld(room) {
  const code = room.code;
  const session = state.worldSession + 1;
  state.worldSession = session;
  if (state.world) {
    try {
      state.world.destroy();
    } catch {
      // e’tiborsiz
    }
    state.world = null;
  }
  state.worldLoading = true;
  $('#lobby-screen')?.classList.remove('world-failed');

  const mount = $('#game-canvas-wrap');
  const labelsRoot = $('#game-labels');
  if (!mount || !labelsRoot) {
    state.worldLoading = false;
    return;
  }
  mount.innerHTML = `<div class="game-loading" id="game-loading"><span class="spinner dark lg" aria-hidden="true"></span><span>Bozor ko‘chasi yuklanmoqda…</span></div>`;

  let mod;
  try {
    mod = await loadWorldModule();
  } catch {
    if (state.worldSession !== session) return;
    state.worldLoading = false;
    showWorldFallback('O‘yin fayllarini yuklab bo‘lmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.');
    return;
  }
  if (state.worldSession !== session) return;
  if (state.view !== 'lobby' || !state.room || state.room.code !== code || !state.room.started) {
    state.worldLoading = false;
    return;
  }

  let world;
  try {
    world = new mod.BazaarWorld({
      mount,
      labelsRoot,
      localPlayerId: state.playerId,
      isOnline: () => socket.connected,
      onInput: (input) => {
        if (!socket.connected) return;
        const current = state.room;
        if (!current || !current.started || current.code !== code) return;
        socket.emit('game:input', input);
      },
      onAction: () => {
        if (state.view !== 'lobby' || !state.room || state.room.code !== code) return;
        triggerGameAction();
      },
    });
  } catch (err) {
    state.worldLoading = false;
    showWorldFallback(err && err.userMessage ? err.userMessage : err && err.message);
    return;
  }

  if (state.worldSession !== session) {
    try {
      world.destroy();
    } catch {
      // e’tiborsiz
    }
    return;
  }

  state.worldLoading = false;
  state.world = world;
  const current = state.room;
  world.setPlayers(gameRoster(current));
  world.setShopInventory?.(state.account?.owned || [], state.account?.equipped || null);
  if (current.game && Array.isArray(current.game.players)) world.applyServerState(current.game);
  if (state.lastGameState && state.lastGameState.code === code) world.applyServerState(state.lastGameState);
  world.start();
  updateStage3Ui(state.lastGameState);
}

function updateGameHud(room) {
  const chip = $('#game-players-chip');
  if (chip) {
    const connected = room.players.filter((p) => p.connected !== false).length;
    const total = room.players.length;
    const html = `${icon('users')} <b>${connected}</b>/${total}`;
    if (chip.dataset.html !== html) {
      chip.innerHTML = html;
      chip.dataset.html = html;
    }
    chip.title = `${connected} ta o‘yinchi onlayn, jami ${total} ta`;
  }
  const exitBtn = $('#leave-room-btn');
  if (exitBtn) {
    const isHost = room.hostId === state.playerId;
    const label = isHost ? 'Xonani yopish' : 'Chiqish';
    const span = exitBtn.querySelector('span');
    if (span && span.textContent !== label) span.textContent = label;
    exitBtn.title = isHost ? 'Xonani yopish' : 'Xonadan chiqish';
    exitBtn.setAttribute('aria-label', isHost ? 'Xonani yopish' : 'Xonadan chiqish');
  }
}

function updateGameOfflineWarn(room) {
  const el = $('#game-offline-warn');
  if (!el) return;
  const current = room || state.room;
  let text = '';
  if (!socket.connected && state.everConnected) {
    text = 'Aloqa uzildi. Qayta ulanmoqda…';
  } else if (current && current.started) {
    const offline = current.players.filter((p) => !p.isBot && p.id !== state.playerId && p.connected === false);
    if (offline.length) {
      const names = offline.map((p) => p.firstName).join(', ');
      const now = Date.now() + state.serverOffset;
      const until = Math.min(...offline.map((p) => Number(p.offlineUntil) || now));
      const left = Math.max(0, Math.ceil((until - now) / 1000));
      text = `${names} bilan aloqa uzildi — ${left}s ichida qaytishi mumkin.`;
    }
  }
  el.textContent = text;
  el.hidden = !text;
}

// ============================================================
// 3-bosqich: auktsion, rasta, qo‘llanma va yo‘naltirish UI
// ============================================================

const TUTORIAL_DURATION_MS = 30000;

function isCoarseUi() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  } catch {
    return false;
  }
}

function formatNumber(value) {
  const n = Math.round(Number(value) || 0);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatSom(value) {
  return `${formatNumber(value)} so‘m`;
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function setTextIfChanged(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

function localPlayerOf(game) {
  if (!game || !Array.isArray(game.players)) return null;
  return game.players.find((p) => p && p.id === state.playerId) || null;
}

function selfStallOf(self) {
  if (!self || !Number.isInteger(self.stallIndex)) return null;
  return STALLS[self.stallIndex] || null;
}

function nearContextOf(game, self) {
  if (!game || game.phase !== 'playing' || !self) {
    return { interaction: null, distAuction: Infinity, distStall: Infinity };
  }
  const px = Number(self.x);
  const pz = Number(self.z);
  if (!Number.isFinite(px) || !Number.isFinite(pz)) {
    return { interaction: null, distAuction: Infinity, distStall: Infinity };
  }
  const distAuction = Math.hypot(px - AUCTION_POINT.x, pz - AUCTION_POINT.z);
  const stall = selfStallOf(self);
  const distStall = stall ? Math.hypot(px - stall.x, pz - stall.z) : Infinity;
  const inAuction = distAuction <= AUCTION_POINT.radius;
  const inStall = distStall <= MARKET.stallInteractRadius;
  let interaction = null;
  if (inAuction && inStall) {
    const aRatio = distAuction / Math.max(0.01, AUCTION_POINT.radius);
    const sRatio = distStall / Math.max(0.01, MARKET.stallInteractRadius);
    interaction = aRatio <= sRatio ? 'auction' : 'stall';
  } else if (inAuction) {
    interaction = 'auction';
  } else if (inStall) {
    interaction = 'stall';
  }
  return { interaction, distAuction, distStall };
}

function guidanceFor(game, self) {
  const stall = selfStallOf(self);
  const stallTarget = stall ? stallFrontPoint(stall) : null;
  const auctionTarget = { x: AUCTION_POINT.x, z: AUCTION_POINT.z + 1.75 };
  const stockTotal = totalUnits(self.stock || {});
  const shelfTotal = totalUnits(self.shelf || {});

  if (shelfTotal <= 0 && stockTotal > 0 && stallTarget) {
    return {
      task: 'O‘z rastangizga boring va tovarni tokchaga qo‘ying',
      target: stallTarget,
    };
  }
  if (shelfTotal <= 0) {
    return {
      task: 'Auktsionga boring va tovar lotini oling',
      target: auctionTarget,
    };
  }
  if (stockTotal > 0 && stallTarget) {
    return {
      task: 'Yana tovarni tokchaga qo‘ying yoki narxni belgilang',
      target: stallTarget,
    };
  }
  return {
    task: 'Xaridorlarni kuting yoki narxni rastangizda tekshiring',
    target: stallTarget || auctionTarget,
  };
}

function startGameTutorial(room) {
  if (!room || state.tutorialShownFor === room.code) return;
  if (room.game && room.game.phase === 'finished') return;
  state.tutorialShownFor = room.code;
  const now = Date.now();
  state.tutorial = { startedAt: now, endsAt: now + TUTORIAL_DURATION_MS, durationMs: TUTORIAL_DURATION_MS };
  state.tutorialStep = -1;
  state.tutorialSec = -1;
  const el = $('#game-tutorial');
  if (el) el.hidden = false;
  $('#lobby-screen')?.classList.add('tutorial-open');
  updateGameTutorial(state.lastGameState);
}

function dismissGameTutorial() {
  if (!state.tutorial) return;
  state.tutorial = null;
  state.tutorialStep = -1;
  state.tutorialSec = -1;
  const el = $('#game-tutorial');
  if (el) el.hidden = true;
  $('#lobby-screen')?.classList.remove('tutorial-open');
}

function updateGameTutorial(game) {
  const el = $('#game-tutorial');
  const screen = $('#lobby-screen');
  if (!state.tutorial) {
    if (el && !el.hidden) el.hidden = true;
    screen?.classList.remove('tutorial-open');
    return;
  }
  const now = Date.now();
  const left = Math.max(0, state.tutorial.endsAt - now);
  if (left <= 0) {
    dismissGameTutorial();
    return;
  }
  if (el) el.hidden = false;
  screen?.classList.add('tutorial-open');

  const elapsed = Math.max(0, now - state.tutorial.startedAt);
  const progress = Math.min(1, elapsed / state.tutorial.durationMs);
  const seconds = Math.ceil(left / 1000);
  if (seconds !== state.tutorialSec) {
    state.tutorialSec = seconds;
    setTextIfChanged($('#tutorial-count'), `${seconds}s`);
  }
  const bar = $('#tutorial-progress');
  if (bar) {
    const width = `${Math.round(progress * 100)}%`;
    if (bar.style.width !== width) bar.style.width = width;
  }

  const self = localPlayerOf(game);
  const shelfTotal = self ? totalUnits(self.shelf || {}) : 0;
  const stockTotal = self ? totalUnits(self.stock || {}) : 0;
  let step = Math.min(3, Math.floor(progress * 4));
  if (shelfTotal > 0) step = Math.max(step, 2);
  else if (stockTotal > 0) step = Math.max(step, 1);
  if (step !== state.tutorialStep) {
    state.tutorialStep = step;
    $$('#tutorial-steps [data-tutorial-step]').forEach((li, index) => {
      li.classList.toggle('is-active', index === step);
      li.classList.toggle('is-done', index < step);
    });
  }
}

function gamePanelSignature(kind, game, self) {
  return JSON.stringify({
    k: kind,
    p: game.phase,
    d: game.day,
    m: Math.round(Number(self.money) || 0),
    st: self.stock,
    sh: self.shelf,
    pr: self.prices,
    a: game.auction?.lots,
    sale: self.sales,
    units: self.unitsSold,
  });
}

function auctionProductRowHtml(key, game, self) {
  const product = PRODUCTS[key] || { name: key, basePrice: productBasePrice(key), color: '#f09a1f' };
  const lot = game.auction?.lots?.[key] || { left: 0, price: productBasePrice(key) };
  const lotSize = MARKET.lotSize;
  const unitPrice = Math.max(0, Number(lot.price) || 0);
  const cost = unitPrice * lotSize;
  const left = Math.max(0, Number(lot.left) || 0);
  const money = Math.round(Number(self.money) || 0);
  const stockHave = Number(self.stock?.[key]) || 0;
  const soldOut = left < lotSize;
  const noMoney = money < cost;
  const noRoom = stockHave + lotSize > MARKET.stockCapacity;
  const playing = game.phase === 'playing';
  const disabled = !playing || soldOut || noMoney || noRoom || state.panelBusy;
  let reason = '';
  if (soldOut) reason = 'Tugadi';
  else if (noMoney) reason = 'Pul yetarli emas';
  else if (noRoom) reason = 'Ombor to‘la';
  const label = soldOut ? 'Tugadi' : `${lotSize} dona olish · ${formatSom(cost)}`;
  return `<article class="product-card${soldOut ? ' is-soldout' : ''}">
    <div class="product-main">
      <span class="product-swatch" style="--prod:${esc(product.color || '#f09a1f')}" aria-hidden="true">${icon('box')}</span>
      <div class="product-info">
        <strong class="product-name">${esc(product.name)}</strong>
        <span class="product-meta"><span>1 dona: <b>${formatSom(unitPrice)}</b></span><span>Auktsionda: <b>${left} dona</b></span><span>Omborda: <b>${stockHave} dona</b></span></span>
      </div>
    </div>
    <button type="button" class="product-btn buy-btn" data-buy-product="${esc(key)}" ${disabled ? 'disabled' : ''} title="${esc(reason || 'Lotni sotib olish')}">
      ${icon('coins')} <span>${esc(label)}</span>
    </button>
    ${reason && !soldOut && !state.panelBusy ? `<span class="product-reason">${esc(reason)}</span>` : ''}
  </article>`;
}

function stallProductRowHtml(key, self) {
  const product = PRODUCTS[key] || { name: key, basePrice: productBasePrice(key), color: '#f09a1f' };
  const basePrice = productBasePrice(key);
  const stock = Number(self.stock?.[key]) || 0;
  const shelf = Number(self.shelf?.[key]) || 0;
  const price = clampPrice(key, self.prices?.[key] ?? basePrice);
  const bounds = priceBounds(key);
  const roomLeft = Math.max(0, MARKET.shelfCapacity - shelf);
  const canMove = Math.min(stock, roomLeft);
  const stockDisabled = state.panelBusy || stock <= 0 || roomLeft <= 0;
  const minusDisabled = state.panelBusy || price <= bounds.min;
  const plusDisabled = state.panelBusy || price >= bounds.max;
  const ratio = price / Math.max(1, basePrice);
  const priceNote = ratio < 0.9 ? 'Arzon — tez sotiladi' : ratio > 1.12 ? 'Qimmat — foyda ko‘p' : 'Bozor narxida';
  let stockLabel = 'Tokchaga qo‘yish';
  if (canMove > 0) stockLabel = `Tokchaga qo‘yish (${canMove} dona)`;
  else if (stock <= 0) stockLabel = 'Omborda yo‘q';
  else if (roomLeft <= 0) stockLabel = 'Tokcha to‘la';
  return `<article class="product-card stall-card">
    <div class="product-main">
      <span class="product-swatch" style="--prod:${esc(product.color || '#f09a1f')}" aria-hidden="true">${icon('box')}</span>
      <div class="product-info">
        <strong class="product-name">${esc(product.name)}</strong>
        <span class="product-meta"><span>Ombor: <b>${stock} dona</b></span><span>Tokcha: <b>${shelf}/${MARKET.shelfCapacity}</b></span><span>Bozor narxi: <b>${formatSom(basePrice)}</b></span></span>
      </div>
    </div>
    <div class="price-row">
      <div class="price-control" role="group" aria-label="${esc(product.name)} narxi">
        <button type="button" class="price-btn" data-price-product="${esc(key)}" data-price-delta="-1" ${minusDisabled ? 'disabled' : ''} aria-label="Narxni pasaytirish">-</button>
        <span class="price-value">${formatSom(price)}</span>
        <button type="button" class="price-btn" data-price-product="${esc(key)}" data-price-delta="1" ${plusDisabled ? 'disabled' : ''} aria-label="Narxni oshirish">+</button>
      </div>
      <span class="price-hint">${esc(priceNote)}</span>
    </div>
    <button type="button" class="product-btn stock-btn" data-stock-product="${esc(key)}" ${stockDisabled ? 'disabled' : ''}>
      ${icon('box')} <span>${esc(stockLabel)}</span>
    </button>
  </article>`;
}

function buildGamePanelBody(kind, game, self) {
  const stockTotal = totalUnits(self.stock || {});
  const shelfTotal = totalUnits(self.shelf || {});
  if (kind === 'auction') {
    return `<p class="panel-note">Har kuni auktsion narxlari yangilanadi. Lotni tanlang — ${MARKET.lotSize} dona tovar omborga tushadi.</p>
      <div class="panel-stats">
        <span class="panel-stat"><span>Pulingiz</span><b>${formatSom(self.money)}</b></span>
        <span class="panel-stat"><span>Ombor</span><b>${stockTotal}/${MARKET.stockCapacity} dona</b></span>
        <span class="panel-stat"><span>Tokcha</span><b>${shelfTotal} dona</b></span>
      </div>
      <div class="product-list">${PRODUCT_KEYS.map((key) => auctionProductRowHtml(key, game, self)).join('')}</div>`;
  }
  return `<p class="panel-note">Tovarni ombordan tokchaga qo‘ying va narxni belgilang. Xaridorlar tokchadagi tovarni tanlab sotib oladi.</p>
    <div class="panel-stats">
      <span class="panel-stat"><span>Pulingiz</span><b>${formatSom(self.money)}</b></span>
      <span class="panel-stat"><span>Savdo tushumi</span><b>${formatSom(self.sales || 0)}</b></span>
      <span class="panel-stat"><span>Sotilgan</span><b>${Math.round(Number(self.unitsSold) || 0)} dona</b></span>
    </div>
    <div class="product-list">${PRODUCT_KEYS.map((key) => stallProductRowHtml(key, self)).join('')}</div>`;
}

function hideGamePanelUi() {
  state.gamePanel = null;
  state.gamePanelSig = '';
  const el = $('#game-panel');
  if (el) {
    el.hidden = true;
    el.classList.remove('is-busy');
  }
  $('#lobby-screen')?.classList.remove('panel-open');
}

function renderGamePanel(force = false) {
  const el = $('#game-panel');
  const screen = $('#lobby-screen');
  if (!el) return;
  const game = state.lastGameState;
  const kind = state.gamePanel;
  if (!kind || !game || game.phase !== 'playing') {
    if (!el.hidden) el.hidden = true;
    screen?.classList.remove('panel-open');
    state.gamePanelSig = '';
    return;
  }
  const self = localPlayerOf(game);
  if (!self) {
    if (!el.hidden) el.hidden = true;
    return;
  }
  const sig = gamePanelSignature(kind, game, self);
  if (!force && !el.hidden && sig === state.gamePanelSig) {
    el.classList.toggle('is-busy', Boolean(state.panelBusy));
    return;
  }
  const body = $('#game-panel-body');
  const prevScroll = body ? body.scrollTop : 0;
  const sameKind = el.dataset.kind === kind;
  setTextIfChanged(
    $('#game-panel-kicker'),
    kind === 'auction' ? `Bugungi auktsion · ${game.day}-kun` : `Sizning rastangiz · ${game.day}-kun`
  );
  setTextIfChanged($('#game-panel-title'), kind === 'auction' ? 'Auktsion' : 'Mening rastam');
  const iconEl = $('#game-panel-icon');
  if (iconEl) {
    const iconName = kind === 'auction' ? 'coins' : 'store';
    if (iconEl.dataset.ico !== iconName) {
      iconEl.innerHTML = icon(iconName);
      iconEl.dataset.ico = iconName;
    }
  }
  if (body) {
    body.innerHTML = buildGamePanelBody(kind, game, self);
    body.scrollTop = sameKind ? prevScroll : 0;
  }
  el.dataset.kind = kind;
  el.classList.toggle('is-busy', Boolean(state.panelBusy));
  el.hidden = false;
  screen?.classList.add('panel-open');
  state.gamePanelSig = sig;
}

function openGamePanel(kind) {
  const game = state.lastGameState;
  if (!kind || !game || game.phase !== 'playing') return;
  if (state.gameChatOpen) closeGameChat();
  // Shift Lock yoqilgan bo‘lsa, panelda sichqoncha bilan ishlash uchun uni o‘chiramiz
  try {
    state.world?.exitShiftLock?.();
  } catch {
    // e’tiborsiz
  }
  state.gamePanel = kind;
  state.gamePanelSig = '';
  renderGamePanel(true);
  updateStage3Ui();
  playSfx('pop');
}

function closeGamePanel() {
  if (!state.gamePanel) return;
  hideGamePanelUi();
  updateStage3Ui();
}

function handleContextAction() {
  const game = state.lastGameState;
  if (!game || game.phase !== 'playing') return false;
  const self = localPlayerOf(game);
  const interaction = nearContextOf(game, self).interaction;
  state.nearInteraction = interaction;
  if (!interaction) return false;
  if (state.gamePanel === interaction) closeGamePanel();
  else openGamePanel(interaction);
  return true;
}

async function buyAuctionProduct(product) {
  if (state.panelBusy || !PRODUCTS[product]) return;
  const game = state.lastGameState;
  if (!game || game.phase !== 'playing') return;
  state.panelBusy = true;
  const panel = $('#game-panel');
  panel?.classList.add('is-busy');
  try {
    const res = await request('game:auction:buy', { product });
    playSfx('success');
    toast(`${PRODUCTS[product].name} — ${MARKET.lotSize} dona olindi (${formatSom(res.cost)})`, 'success', 2000);
  } catch (err) {
    playSfx('error');
    toast(extractError(err), 'error');
  } finally {
    state.panelBusy = false;
    panel?.classList.remove('is-busy');
    renderGamePanel(true);
    updateStage3Ui();
  }
}

async function moveProductToShelf(product) {
  if (state.panelBusy || !PRODUCTS[product]) return;
  const game = state.lastGameState;
  if (!game || game.phase !== 'playing') return;
  state.panelBusy = true;
  const panel = $('#game-panel');
  panel?.classList.add('is-busy');
  try {
    const res = await request('game:stall:stock', { product });
    playSfx('success');
    toast(`${PRODUCTS[product].name}: tokchaga ${res.moved} dona qo‘yildi`, 'success', 1700);
  } catch (err) {
    playSfx('error');
    toast(extractError(err), 'error');
  } finally {
    state.panelBusy = false;
    panel?.classList.remove('is-busy');
    renderGamePanel(true);
    updateStage3Ui();
  }
}

async function changeProductPrice(product, delta) {
  if (state.panelBusy || !PRODUCTS[product]) return;
  const step = Number(delta);
  if (!Number.isFinite(step) || step === 0) return;
  const game = state.lastGameState;
  if (!game || game.phase !== 'playing') return;
  state.panelBusy = true;
  const panel = $('#game-panel');
  panel?.classList.add('is-busy');
  try {
    await request('game:stall:price', { product, delta: step });
    playSfx('tap');
  } catch (err) {
    playSfx('error');
    toast(extractError(err), 'error');
  } finally {
    state.panelBusy = false;
    panel?.classList.remove('is-busy');
    renderGamePanel(true);
    updateStage3Ui();
  }
}

function renderGameResults(game) {
  const el = $('#game-results');
  const card = $('#results-card');
  if (!el || !card) return;
  const rankings = Array.isArray(game.rankings) ? game.rankings : [];
  const winner = game.winner || rankings[0] || null;
  const host = state.room?.hostId === state.playerId;
  const sig = JSON.stringify({ r: rankings, w: winner, host, acct: Boolean(state.account) });
  if (sig !== state.gameResultsSig) {
    state.gameResultsSig = sig;
    const winnerName = winner ? `${winner.firstName || ''} ${winner.lastName || ''}`.trim() || 'G‘olib' : 'G‘olib';
    const selfWon = Boolean(winner && winner.playerId === state.playerId);
    const rows = rankings
      .map((r, index) => {
        const rank = Number(r.rank) || index + 1;
        const isWinner = rank === 1;
        const isSelf = r.playerId === state.playerId;
        const name = `${r.firstName || ''} ${r.lastName || ''}`.trim() || 'O‘yinchi';
        const place = isWinner ? icon('crown') : String(rank);
        const tags = `${isSelf ? '<span class="results-tag tag-you">Siz</span>' : ''}${
          r.isBot ? '<span class="results-tag tag-bot">Bot</span>' : ''
        }`;
        const reward = r.reward && typeof r.reward === 'object' ? r.reward : null;
        let rewardHtml = '';
        if (reward && (Number(reward.coins) > 0 || Number(reward.rating) > 0)) {
          rewardHtml = `<span class="results-reward">${icon('coins')} +${formatInt(reward.coins || 0)} tanga · ${icon(
            'trophy'
          )} +${formatInt(reward.rating || 0)} reyting${reward.low ? ' · botlarga qarshi' : ''}</span>`;
        } else if (isSelf && !r.isBot && !state.account) {
          rewardHtml = `<span class="results-reward is-guest">${icon('key')} Tanga va reyting olish uchun hisobga kiring</span>`;
        }
        return `<li class="results-row${isWinner ? ' is-winner' : ''}${isSelf ? ' is-self' : ''}">
          <span class="results-place" aria-label="${rank}-o‘rin">${place}</span>
          <img class="results-avatar" src="${esc(avatarSrc(r.avatar))}" alt="" draggable="false">
          <div class="results-who">
            <span class="results-name">${esc(name)} ${tags}</span>
            <span class="results-detail">Savdo: ${formatSom(r.sales || 0)} · Sotilgan: ${Math.round(Number(r.units) || 0)} dona</span>
            ${rewardHtml}
          </div>
          <strong class="results-money">${formatSom(r.money || 0)}<small>${Math.round(Number(r.stockUnits) || 0)} dona zaxira</small></strong>
        </li>`;
      })
      .join('');
    card.innerHTML = `<div class="results-crown" aria-hidden="true">${icon('crown')}</div>
      <span class="results-kicker">${CONFIG.market.days} kunlik musobaqa yakunlandi</span>
      <h2 class="results-title" id="results-title">${selfWon ? 'Siz — Bozor Qirolisiz!' : `${esc(winnerName)} — Bozor Qiroli!`}</h2>
      <p class="results-sub">${
        selfWon
          ? 'Eng ko‘p pul yig‘ib, butun bozorni egalladingiz. Tabriklaymiz!'
          : `${esc(winnerName)} eng ko‘p pul yig‘di. Keyingi safar siz ham chempion bo‘ling!`
      }</p>
      <ol class="results-list" aria-label="Yakuniy reyting">${
        rows || '<li class="results-row"><div class="results-who"><span class="results-name">Natijalar yo‘q</span></div></li>'
      }</ol>
      <div class="results-actions">
        <button type="button" class="btn btn-primary btn-lg" id="results-exit-btn">${icon('logout')} ${
          host ? 'Xonani yopish' : 'Xonadan chiqish'
        }</button>
      </div>`;
  }
  el.hidden = false;
}

function updateStage3Ui(gameArg) {
  const screen = $('#lobby-screen');
  if (!screen || screen.dataset.mode !== 'game' || state.view !== 'lobby' || !state.room) return;
  const game = gameArg || state.lastGameState;
  if (!game) return;
  if (game.serverNow) state.serverOffset = game.serverNow - Date.now();
  const now = Date.now() + state.serverOffset;
  const self = localPlayerOf(game);
  const finished = game.phase === 'finished';
  const playing = game.phase === 'playing';
  const daysTotal = game.daysTotal || CONFIG.market.days;
  const timerText = finished ? '00:00' : formatCountdown((Number(game.dayEndsAt) || now) - now);

  setTextIfChanged($('#hud-day'), `${Math.max(1, Math.round(Number(game.day) || 1))}/${daysTotal}-kun`);
  setTextIfChanged($('#hud-money'), formatSom(self ? self.money : 0));
  setTextIfChanged($('#hud-timer'), timerText);
  setTextIfChanged($('#guide-timer b'), timerText);

  const guideEl = $('#game-guide');
  const promptEl = $('#game-prompt');
  const actionBtn = $('#game-action-btn');
  const actionText = $('#game-action-text');
  const guideOpenBtn = $('#guide-open-btn');

  if (finished) {
    document.body.classList.add('game-finished');
    screen.classList.add('game-finished');
    hideGamePanelUi();
    dismissGameTutorial();
    if (guideEl) guideEl.hidden = true;
    if (promptEl) promptEl.hidden = true;
    if (state.world && typeof state.world.setGuidance === 'function') state.world.setGuidance(null);
    try {
      state.world?.exitShiftLock?.();
    } catch {
      // e’tiborsiz
    }
    state.nearInteraction = null;
    state.shopInHouse = false;
    state.shopZone = null;
    renderShopDock(true);
    renderGameResults(game);
    if (state.resultsShownFor !== state.room.code) {
      state.resultsShownFor = state.room.code;
      playSfx('success');
    }
    return;
  }

  document.body.classList.remove('game-finished');
  screen.classList.remove('game-finished');
  const resultsEl = $('#game-results');
  if (resultsEl && !resultsEl.hidden) resultsEl.hidden = true;
  if (!self) return;

  // 6-bosqich: Moda uyi ichida va tokcha zonasi oldida ekanini aniqlaymiz.
  const selfX = Number(self.x);
  const selfZ = Number(self.z);
  const inHouse = Boolean(playing && isInsideFashionHouse(selfX, selfZ));
  const zone = inHouse ? fashionShelfCategoryAt(selfX, selfZ) : null;
  if (inHouse && !state.shopInHouse && !state.shopTutorialShown) {
    state.shopTutorialShown = true;
    toast('Moda uyiga xush kelibsiz! Tokcha oldiga borib, buyumni tanlang.', 'info', 3000);
  }
  state.shopInHouse = inHouse;
  state.shopZone = zone;
  if (inHouse && zone) state.shopCategory = zone;

  const interaction = nearContextOf(game, self).interaction;
  state.nearInteraction = interaction;
  if (state.gamePanel === 'auction' && interaction !== 'auction') hideGamePanelUi();
  if (state.gamePanel === 'stall' && interaction !== 'stall') hideGamePanelUi();

  const guidance = guidanceFor(game, self);
  if (guideEl) {
    guideEl.hidden = !playing;
    setTextIfChanged($('#guide-task'), guidance.task);
    if (guideOpenBtn) {
      const showOpen = Boolean(playing && interaction && !state.gamePanel);
      guideOpenBtn.hidden = !showOpen;
      if (showOpen) {
        setTextIfChanged(guideOpenBtn, 'Ochish');
        guideOpenBtn.setAttribute(
          'aria-label',
          interaction === 'auction' ? 'Auktsionni ochish' : 'Rastani ochish'
        );
      }
    }
  }
  if (state.world && typeof state.world.setGuidance === 'function') state.world.setGuidance(guidance.target);

  updateGameTutorial(game);

  if (promptEl) {
    const showPrompt = Boolean(playing && interaction && !state.gamePanel);
    promptEl.hidden = !showPrompt;
    if (showPrompt) {
      const touch = isCoarseUi();
      const keyEl = $('#game-prompt-key');
      if (keyEl) keyEl.hidden = touch;
      const targetName = interaction === 'auction' ? 'Auktsion' : 'O‘z rastangiz';
      setTextIfChanged(
        $('#game-prompt-text'),
        touch ? `Amal tugmasini bosing — ${targetName}` : `ni bosing — ${targetName}`
      );
      promptEl.dataset.kind = interaction;
    }
  }

  if (actionBtn) {
    const contextActive = Boolean(playing && interaction);
    actionBtn.classList.toggle('is-context', contextActive);
    if (contextActive) {
      const open = state.gamePanel === interaction;
      const label = open ? 'Yopish' : interaction === 'auction' ? 'Auktsion' : 'Rasta';
      setTextIfChanged(actionText, label);
      actionBtn.setAttribute(
        'aria-label',
        open ? 'Panelni yopish' : interaction === 'auction' ? 'Auktsionni ochish' : 'Rastani ochish'
      );
      actionBtn.title = open ? 'Panelni yopish' : interaction === 'auction' ? 'Auktsion (E)' : 'Rastangiz (E)';
    } else {
      setTextIfChanged(actionText, 'Sakra');
      actionBtn.setAttribute('aria-label', 'Sakra');
      actionBtn.title = 'Sakra (Space)';
    }
  }

  renderGamePanel(false);
  renderShopDock(false);
}

function playGameWelcome() {
  const el = $('#game-welcome');
  if (!el) return;
  el.classList.remove('play');
  void el.offsetWidth;
  el.classList.add('play');
  window.setTimeout(() => {
    if (el.isConnected) el.classList.remove('play');
  }, 4200);
}

function updateChatUi() {
  const screen = $('#lobby-screen');
  const isGame = Boolean(screen && screen.dataset.mode === 'game');
  const panel = $('#game-chat-panel');
  if (panel) panel.hidden = !state.gameChatOpen;
  if (screen) screen.classList.toggle('chat-open', Boolean(isGame && state.gameChatOpen));
  if (!isGame) return;
  const badge = $('#game-chat-unread');
  if (badge) {
    badge.hidden = state.unreadChat <= 0;
    badge.textContent = state.unreadChat > 99 ? '99+' : String(state.unreadChat);
  }
  const btn = $('#game-chat-btn');
  if (btn) {
    btn.classList.toggle('has-unread', state.unreadChat > 0);
    btn.setAttribute('aria-expanded', String(Boolean(state.gameChatOpen)));
  }
}

function openGameChat() {
  if (!state.room || !state.room.started) return;
  state.gameChatOpen = true;
  state.unreadChat = 0;
  state.chatAutoScroll = true;
  updateChatUi();
  scrollChatToBottom(true);
  const input = $('#chat-input');
  if (input) input.focus();
}

function closeGameChat() {
  if (!state.gameChatOpen) return;
  state.gameChatOpen = false;
  updateChatUi();
  const input = $('#chat-input');
  if (input) input.blur();
}

function mountGameScreen(room, playerId) {
  teardownWorld();
  state.gameChatOpen = false;
  state.unreadChat = 0;
  state.lastGameState = room.game
    ? { ...room.game, code: room.code, serverNow: room.serverNow || Date.now() }
    : null;
  state.shopInHouse = false;
  state.shopZone = null;
  state.shopSig = '';
  state.shopBusy = false;
  state.shopTutorialShown = false;
  state.gameResultsSig = '';
  shopLastCategory = null;
  state.worldCode = room.code;
  state.chatAutoScroll = true;
  state.serverOffset = (room.serverNow || Date.now()) - Date.now();
  app.innerHTML = gameScreen(room, playerId);
  bindLobbyView();
  enterGameDisplay();
  updateGameHud(room);
  updateChatUi();
  updateGameOfflineWarn(room);
  playGameWelcome();
  syncChatFromRoom({ scroll: true, force: true });
  startGameTutorial(room);
  updateStage3Ui(state.lastGameState);
  initGameWorld(room);
}

function triggerGameAction() {
  if (state.lastGameState && state.lastGameState.phase === 'finished') return;
  const game = state.lastGameState;
  if (game && game.phase === 'playing' && handleContextAction()) return;
  const btn = $('#game-action-btn');
  if (btn) {
    btn.classList.remove('is-bumped');
    void btn.offsetWidth;
    btn.classList.add('is-bumped');
    window.setTimeout(() => {
      if (btn.isConnected) btn.classList.remove('is-bumped');
    }, 520);
  }
  if (state.world && typeof state.world.triggerAction === 'function') {
    try {
      state.world.triggerAction();
    } catch {
      // e’tiborsiz
    }
  }
  playSfx('action');
}

function applyGameView(room) {
  const screen = $('#lobby-screen');
  if (!screen) return;
  if (screen.dataset.mode !== 'game') {
    mountGameScreen(room, state.playerId);
    return;
  }
  state.serverOffset = (room.serverNow || Date.now()) - Date.now();
  if (room.game) {
    state.lastGameState = { ...room.game, code: room.code, serverNow: room.serverNow || Date.now() };
  }
  updateGameHud(room);
  updateGameOfflineWarn(room);
  if (state.world) {
    state.world.setPlayers(gameRoster(room));
    if (room.game && Array.isArray(room.game.players)) state.world.applyServerState(room.game);
    if (state.lastGameState && state.lastGameState.code === room.code) {
      state.world.applyServerState(state.lastGameState);
    }
  }
  updateStage3Ui(state.lastGameState);
}

function confirmLeaveGame() {
  const room = state.room;
  if (!room) return;
  const isHost = room.hostId === state.playerId;
  if (isHost) {
    openConfirm({
      title: 'Xonani yopmoqchimisiz?',
      text: 'O‘yin tugaydi va barcha o‘yinchilar xonalar ro‘yxatiga qaytadi.',
      confirmLabel: 'Xonani yopish',
      cancelLabel: 'Qolish',
      danger: true,
      iconName: 'logout',
      busyLabel: 'Yopilmoqda…',
      onConfirm: async () => {
        try {
          await request('room:close');
        } catch {
          // aloqa uzilgan bo‘lsa ham mahalliy chiqamiz
        }
        exitLobbyLocally();
        return true;
      },
    });
    return;
  }
  openConfirm({
    title: 'O‘yindan chiqmoqchimisiz?',
    text: 'O‘yindan chiqasiz va xonalar ro‘yxatiga qaytasiz. Qayta qo‘shilish uchun keyin yangi xona ochishingiz kerak bo‘ladi.',
    confirmLabel: 'Chiqish',
    cancelLabel: 'Qolish',
    danger: true,
    iconName: 'logout',
    busyLabel: 'Chiqilmoqda…',
    onConfirm: async () => {
      try {
        await request('room:leave');
      } catch {
        // aloqa uzilgan bo‘lsa ham mahalliy chiqamiz
      }
      exitLobbyLocally();
      return true;
    },
  });
}

function updateLobby() {
  const room = state.room;
  if (state.view !== 'lobby' || !room) return;
  if (room.started) {
    applyGameView(room);
    return;
  }
  const grid = $('#players-grid');
  if (!grid) {
    // Ekranda o‘yin ko‘rinishi qolgan bo‘lsa (masalan, xona qaytadan ochilgan bo‘lsa), lobbini qayta chizamiz.
    teardownWorld();
    app.innerHTML = lobbyScreen(room, state.playerId);
    bindLobbyView();
    syncChatFromRoom({ scroll: true, force: true });
    updateLobby();
    return;
  }

  state.serverOffset = (room.serverNow || Date.now()) - Date.now();
  const isHost = room.hostId === state.playerId;
  const self = room.players.find((p) => p.id === state.playerId);
  const host = room.players.find((p) => p.id === room.hostId);
  const humans = room.players.filter((p) => !p.isBot);
  const empty = room.maxPlayers - room.players.length;

  grid.dataset.max = String(room.maxPlayers);
  grid.innerHTML = playersGridHtml(room, state.playerId);

  const playersCount = $('#players-count');
  if (playersCount) playersCount.textContent = `${room.players.length}/${room.maxPlayers}`;
  const summary = $('#players-summary');
  if (summary) summary.innerHTML = `Egasi: <b>${esc(host ? fullName(host) : '—')}</b>`;

  const hint = $('#lobby-hint');
  if (hint) hint.textContent = lobbyHint(room, state.playerId);

  const readyBtn = $('#ready-btn');
  if (readyBtn) {
    const isReady = Boolean(self && self.ready);
    readyBtn.classList.toggle('is-ready', isReady);
    readyBtn.setAttribute('aria-pressed', String(isReady));
    readyBtn.disabled = Boolean(room.started || state.readyPending);
    readyBtn.innerHTML = isReady
      ? `${icon('check')} Tayyorsiz`
      : `${icon('user')} Tayyorman`;
    readyBtn.title = isReady ? 'Tayyorlikni bekor qilish' : 'Tayyor ekaningizni belgilash';
  }

  const startSlot = $('#start-slot');
  if (startSlot) {
    if (!isHost) {
      startSlot.innerHTML = `<span class="waiting-host">${icon('clock')} <span>Egasi boshlashini kuting</span></span>`;
    } else {
      const allReady =
        humans.length > 0 &&
        humans.every((p) => p.connected && p.ready) &&
        Boolean(self && self.ready);
      const canStart = !room.started && !state.actionPending && allReady;
      startSlot.innerHTML = `<button type="button" class="btn btn-primary" id="start-btn" ${canStart ? '' : 'disabled'} title="${esc(
        canStart ? 'O‘yinni boshlash' : 'Avval barcha o‘yinchilar tayyor bo‘lishi kerak'
      )}">${icon('play')} ${empty > 0 ? 'Botlar bilan boshlash' : 'O‘yinni boshlash'}</button>`;
    }
  }
}

function scrollChatToBottom(force = false) {
  const box = $('#chat-messages');
  if (!box) return;
  if (force || state.chatAutoScroll) box.scrollTop = box.scrollHeight;
}

function appendChatMessage(message, own) {
  const box = $('#chat-messages');
  if (!box || !message) return false;
  const exists = [...box.children].some((child) => child.dataset.msgId === String(message.id));
  if (exists) return false;
  box.insertAdjacentHTML('beforeend', chatMessageHtml(message, state.playerId));
  while (box.children.length > CONFIG.room.chatHistoryLimit) box.firstElementChild.remove();
  if (state.room) {
    const already = state.room.chat.some((m) => m.id === message.id);
    if (!already) {
      state.room.chat.push(message);
      while (state.room.chat.length > CONFIG.room.chatHistoryLimit) state.room.chat.shift();
    }
  }
  if (own || state.chatAutoScroll) scrollChatToBottom(true);
  return true;
}

function syncChatFromRoom({ scroll = true, force = false } = {}) {
  const room = state.room;
  if (!room) return;
  for (const message of room.chat) {
    appendChatMessage(message, message.playerId === state.playerId);
  }
  if (scroll) scrollChatToBottom(force);
}

function bindLobbyView() {
  const root = $('#lobby-screen');
  if (!root) return;

  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    if (target.closest('#leave-room-btn')) {
      if (root.dataset.mode === 'game' || state.room?.started) confirmLeaveGame();
      else confirmLeaveRoom();
      return;
    }
    if (target.closest('#copy-code-btn')) {
      const code = state.room?.code;
      if (code) copyWithToast(code, 'Xona kodi nusxalandi!');
      return;
    }
    if (target.closest('#game-chat-btn')) {
      if (state.gameChatOpen) closeGameChat();
      else {
        if (state.gamePanel) closeGamePanel();
        openGameChat();
      }
      return;
    }
    if (target.closest('#game-action-btn')) {
      triggerGameAction();
      return;
    }
    if (target.closest('#game-panel-close')) {
      closeGamePanel();
      return;
    }
    if (target.closest('#guide-open-btn') || target.closest('#game-prompt')) {
      handleContextAction();
      return;
    }
    if (target.closest('#tutorial-skip')) {
      dismissGameTutorial();
      return;
    }
    if (target.closest('#results-exit-btn')) {
      confirmLeaveGame();
      return;
    }
    if (target.closest('[data-shop-login]')) {
      openAccountModal();
      return;
    }
    const shopItem = target.closest('[data-shop-item]');
    if (shopItem) {
      if (shopItem.disabled || shopItem.classList.contains('is-equipped')) return;
      shopAction(shopItem.dataset.shopItem, shopItem.dataset.shopDo || '', shopItem);
      return;
    }
    const buyBtn = target.closest('[data-buy-product]');
    if (buyBtn) {
      buyAuctionProduct(buyBtn.dataset.buyProduct);
      return;
    }
    const stockBtn = target.closest('[data-stock-product]');
    if (stockBtn) {
      moveProductToShelf(stockBtn.dataset.stockProduct);
      return;
    }
    const priceBtn = target.closest('[data-price-product]');
    if (priceBtn) {
      changeProductPrice(priceBtn.dataset.priceProduct, Number(priceBtn.dataset.priceDelta));
      return;
    }
    if (target.closest('#game-chat-close')) {
      closeGameChat();
      return;
    }
    if (target.closest('#invite-btn')) {
      copyInviteLink();
      return;
    }
    const kickBtn = target.closest('[data-action="kick"]');
    if (kickBtn) {
      confirmKick(kickBtn.dataset.playerId);
      return;
    }
    if (target.closest('[data-action="add-bot"]')) {
      addBot();
      return;
    }
    if (target.closest('#ready-btn')) {
      toggleReady();
      return;
    }
    if (target.closest('#start-btn')) {
      startGame();
    }
  });

  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.gameChatOpen && !currentModal) {
      event.preventDefault();
      closeGameChat();
    }
  });

  const chatBox = $('#chat-messages');
  if (chatBox) {
    chatBox.addEventListener('scroll', () => {
      const distance = chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight;
      state.chatAutoScroll = distance < 48;
    });
  }

  const chatForm = $('#chat-form');
  const chatInput = $('#chat-input');
  if (chatForm && chatInput) {
    chatInput.addEventListener('input', () => {
      state.chatAutoScroll = true;
    });
    chatForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      await sendChatMessage();
    });
  }
}

async function sendChatMessage() {
  const input = $('#chat-input');
  if (!input) return;
  const text = input.value.replace(/\s+/g, ' ').trim();
  if (!text) {
    input.focus();
    return;
  }
  const room = state.room;
  if (!room) return;
  input.disabled = true;
  try {
    const res = await request('room:chat', { text });
    input.value = '';
    if (res.message) appendChatMessage(res.message, true);
  } catch (err) {
    toast(extractError(err), 'error');
  } finally {
    if (input.isConnected) {
      input.disabled = false;
      const inGame = $('#lobby-screen')?.dataset.mode === 'game';
      const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      if (inGame && coarse) input.blur();
      else input.focus();
    }
  }
}

async function toggleReady() {
  const room = state.room;
  if (!room || room.started || state.readyPending) return;
  const self = room.players.find((p) => p.id === state.playerId);
  if (!self) return;
  state.readyPending = true;
  const btn = $('#ready-btn');
  if (btn) btn.disabled = true;
  try {
    await request('room:ready', { ready: !self.ready });
  } catch (err) {
    toast(extractError(err), 'error');
  } finally {
    state.readyPending = false;
    const currentBtn = $('#ready-btn');
    if (currentBtn) currentBtn.disabled = Boolean(state.room && state.room.started);
  }
}

async function startGame() {
  const room = state.room;
  if (!room || room.hostId !== state.playerId || state.actionPending || room.started) return;
  state.actionPending = true;
  const btn = $('#start-btn');
  if (btn) btn.disabled = true;
  try {
    const res = await request('room:start');
    if (res.room && state.room && state.room.code === res.room.code) {
      state.room = res.room;
      state.actionPending = false;
      updateLobby();
    }
  } catch (err) {
    toast(extractError(err), 'error');
  } finally {
    state.actionPending = false;
    if (state.view === 'lobby') updateLobby();
  }
}

async function addBot() {
  const room = state.room;
  if (!room || room.hostId !== state.playerId || room.started || state.actionPending) return;
  state.actionPending = true;
  try {
    await request('room:addBot');
  } catch (err) {
    toast(extractError(err), 'error');
  } finally {
    state.actionPending = false;
    if (state.view === 'lobby') updateLobby();
  }
}

function openConfirm({ title, text = '', confirmLabel = 'Tasdiqlash', cancelLabel = 'Bekor qilish', busyLabel = 'Kutilmoqda…', danger = false, iconName = 'info', onConfirm }) {
  openModal(`<div class="modal-backdrop">
    <div class="modal-card confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text">
      <div class="confirm-icon${danger ? ' danger' : ''}">${icon(iconName)}</div>
      <h2 id="confirm-title">${esc(title)}</h2>
      <p class="confirm-text" id="confirm-text">${esc(text)}</p>
      <form id="confirm-form" novalidate>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal data-autofocus>${esc(cancelLabel)}</button>
          <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-ok-btn">${esc(confirmLabel)}</button>
        </div>
      </form>
    </div>
  </div>`);

  const form = $('#confirm-form');
  const okBtn = $('#confirm-ok-btn');
  const cancelBtn = form?.querySelector('[data-close-modal]');
  if (!form || !okBtn) return;
  const idleHtml = okBtn.innerHTML;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentModal || currentModal.busy) return;
    modalBusy(true);
    okBtn.disabled = true;
    if (cancelBtn) cancelBtn.disabled = true;
    okBtn.innerHTML = `<span class="spinner sm" aria-hidden="true"></span> ${esc(busyLabel)}`;
    try {
      const ok = await onConfirm();
      if (ok === false) {
        if (currentModal) {
          modalBusy(false);
          okBtn.disabled = false;
          if (cancelBtn) cancelBtn.disabled = false;
          okBtn.innerHTML = idleHtml;
        }
      } else {
        closeModal({ silent: true });
      }
    } catch (err) {
      toast(extractError(err), 'error');
      if (currentModal) {
        modalBusy(false);
        okBtn.disabled = false;
        if (cancelBtn) cancelBtn.disabled = false;
        okBtn.innerHTML = idleHtml;
      }
    }
  });
}

function confirmKick(targetId) {
  const room = state.room;
  if (!room) return;
  const target = room.players.find((p) => p.id === targetId);
  if (!target) return;
  const name = fullName(target);
  openConfirm({
    title: `${name}ni xonadan chiqarasizmi?`,
    text: target.isBot
      ? 'Bot darhol xonadan chiqariladi va uning joyi bo‘sh qoladi.'
      : 'U xonadan chiqariladi. Agar xonada bo‘sh joy bo‘lsa, keyinroq kod orqali qayta kirishi mumkin.',
    confirmLabel: 'Chiqarish',
    danger: true,
    iconName: 'logout',
    busyLabel: 'Chiqarilmoqda…',
    onConfirm: async () => {
      try {
        await request('room:kick', { playerId: targetId });
        return true;
      } catch (err) {
        toast(extractError(err), 'error');
        return false;
      }
    },
  });
}

function confirmLeaveRoom() {
  const room = state.room;
  if (!room) return;
  const humans = room.players.filter((p) => !p.isBot);
  const isHost = room.hostId === state.playerId;
  let text = 'Xonadan chiqib, xonalar ro‘yxatiga qaytasiz.';
  if (isHost && humans.length > 1) {
    text = 'Siz xona egasisiz. Chiqsangiz, xona boshqaruvi boshqa o‘yinchiga o‘tadi.';
  } else if (humans.length <= 1) {
    text = 'Xonada boshqa odam yo‘q. Chiqsangiz, xona yopiladi va botlar ham chiqariladi.';
  }
  openConfirm({
    title: 'Xonadan chiqmoqchimisiz?',
    text,
    confirmLabel: 'Chiqish',
    cancelLabel: 'Qolish',
    danger: true,
    iconName: 'logout',
    busyLabel: 'Chiqilmoqda…',
    onConfirm: async () => {
      try {
        await request('room:leave');
      } catch {
        // aloqa uzilgan bo‘lsa ham mahalliy chiqamiz
      }
      exitLobbyLocally();
      return true;
    },
  });
}

function exitLobbyLocally() {
  teardownWorld();
  clearSession();
  state.session = null;
  state.room = null;
  state.playerId = null;
  state.readyPending = false;
  state.actionPending = false;
  state.rejoining = false;
  state.rejoinQueued = false;
  state.chatAutoScroll = true;
  state.gameChatOpen = false;
  state.unreadChat = 0;
  state.lastGameState = null;
  state.gamePanel = null;
  state.panelBusy = false;
  state.nearInteraction = null;
  state.tutorial = null;
  state.tutorialShownFor = null;
  state.resultsShownFor = null;
  state.gamePanelSig = '';
  state.gameResultsSig = '';
  closeModal({ silent: true });
  showRooms();
}

function buildInviteLink() {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  if (state.room) url.searchParams.set('xona', state.room.code);
  return url.toString();
}

async function copyWithToast(text, successMessage) {
  const ok = await copyText(text);
  if (ok) {
    toast(successMessage, 'success');
  } else {
    openCopyFallbackModal({
      title: 'Nusxalab bo‘lmadi',
      text,
      hint: 'Brauzer nusxalashga ruxsat bermadi. Matnni qo‘lda belgilab, nusxalab oling.',
    });
  }
  return ok;
}

async function copyInviteLink() {
  if (!state.room) return;
  const link = buildInviteLink();
  const ok = await copyText(link);
  if (ok) {
    toast('Taklif havolasi nusxalandi! Do‘stlaringga yuboring.', 'success');
  } else {
    openCopyFallbackModal({
      title: 'Taklif havolasi',
      text: link,
      hint: 'Havolani qo‘lda nusxalab, do‘stlaringga yuboring.',
    });
  }
}

// ============================================================
// Boot / rejoin splash
// ============================================================

function renderBootView() {
  state.view = 'boot';
  app.innerHTML = `<div class="screen boot-screen">
    ${brandBlock('lg')}
    <div class="boot-card panel">
      <span class="spinner dark lg" aria-hidden="true"></span>
      <h2>Xonaga qaytilmoqda…</h2>
      <p>Yarim qolgan o‘yin topildi. Sizni xonaga qaytaramiz.</p>
      <button type="button" class="btn btn-ghost btn-sm" id="boot-skip-btn">Xonalar ro‘yxatiga o‘tish</button>
    </div>
  </div>`;
  const skip = $('#boot-skip-btn');
  if (skip) {
    skip.addEventListener('click', () => {
      clearSession();
      state.session = null;
      showRooms();
      if (state.pendingInvite) processPendingInvite();
    });
  }
}

async function tryRejoin() {
  const session = state.session;
  if (!state.profile || !session || !socket.connected) return;
  if (state.rejoining) {
    state.rejoinQueued = true;
    return;
  }
  state.rejoining = true;
  state.rejoinQueued = false;
  try {
    const res = await request('room:rejoin', { code: session.code, token: session.token });
    enterLobby(res.room, res.playerId);
  } catch (err) {
    if (state.rejoinQueued) return;
    clearSession();
    state.session = null;
    if (state.view === 'lobby') {
      exitLobbyLocally();
    } else {
      showRooms();
    }
    toast(extractError(err), 'error');
  } finally {
    state.rejoining = false;
    if (state.rejoinQueued) {
      state.rejoinQueued = false;
      if (state.session && socket.connected) {
        window.setTimeout(() => {
          if (state.view === 'boot' || state.view === 'lobby') tryRejoin();
        }, 600);
      }
    }
  }
}

// Escape: ochiq panel / qo‘llanma / chatni yopadi (Shift Lockni boshqaruv moduli yopadi)
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || currentModal) return;
  if (state.view !== 'lobby' || !state.room || !state.room.started) return;
  if (document.body.classList.contains('modal-open')) return;
  if (state.world && state.world.shiftLock) return;
  if (state.gamePanel) {
    event.preventDefault();
    closeGamePanel();
    return;
  }
  if (state.tutorial) {
    event.preventDefault();
    dismissGameTutorial();
    return;
  }
  if (state.gameChatOpen) {
    event.preventDefault();
    closeGameChat();
  }
});

// ============================================================
// Socket events
// ============================================================

socket.on('connect', () => {
  state.everConnected = true;
  state.connectFailed = false;
  updateConnectionUi();

  if (!state.profile) return;
  if (state.session) {
    if (state.view === 'boot' || state.view === 'lobby') tryRejoin();
    return;
  }
  if (state.view === 'rooms' && state.pendingInvite) processPendingInvite();
});

socket.on('disconnect', () => {
  updateConnectionUi();
});

// 6-bosqich: server hisobga mukofot qo‘shganda (o‘yin yakunida) darhol yangilanadi.
socket.on('account:update', (payload) => {
  const account = payload && payload.account;
  if (!account || typeof account.id !== 'string') return;
  const prev = state.account;
  const sameAccount = prev && prev.id === account.id;
  applyAccount(account);
  if (!sameAccount) return;
  const coinsDelta = Math.max(0, Math.round(Number(account.coins) || 0) - Math.round(Number(prev.coins) || 0));
  const ratingDelta = Math.max(0, Math.round(Number(account.rating) || 0) - Math.round(Number(prev.rating) || 0));
  if (coinsDelta > 0 || ratingDelta > 0) {
    toast(`Mukofot: +${formatInt(coinsDelta)} tanga, +${formatInt(ratingDelta)} reyting`, 'success', 3400);
    playSfx('success');
  }
});

socket.on('connect_error', () => {
  state.connectFailed = true;
  updateConnectionUi();
});

socket.on('rooms:list', (list) => {
  state.rooms = Array.isArray(list) ? list.filter((r) => r && typeof r.code === 'string') : [];
  if (state.view === 'rooms') updateRoomsList();
});

socket.on('room:state', (room) => {
  if (!room || !state.room || room.code !== state.room.code) return;
  if (state.view !== 'lobby') return;
  state.room = room;
  updateLobby();
});

socket.on('game:state', (payload) => {
  if (!payload || !state.room || payload.code !== state.room.code) return;
  if (state.view !== 'lobby' || !state.room.started) return;
  state.lastGameState = payload;
  if (state.world) state.world.applyServerState(payload);
  updateStage3Ui(payload);
});

socket.on('game:sale', (payload) => {
  if (!payload || !state.room || payload.code !== state.room.code) return;
  if (state.view !== 'lobby' || payload.playerId !== state.playerId) return;
  const name = payload.productName || PRODUCTS[payload.product]?.name || 'Tovar';
  const qty = Math.max(0, Math.round(Number(payload.qty) || 0));
  const total = Math.max(0, Math.round(Number(payload.total) || 0));
  if (qty > 0) {
    toast(`${name}: ${qty} dona sotildi — +${formatSom(total)}`, 'success', 2200);
    playSfx('success');
  }
});

socket.on('room:chat:message', (payload) => {
  if (!payload || !payload.message || !state.room) return;
  if (payload.code !== state.room.code || state.view !== 'lobby') return;
  const own = payload.message.playerId === state.playerId;
  const appended = appendChatMessage(payload.message, own);
  const inGame = $('#lobby-screen')?.dataset.mode === 'game';
  // O‘qilmagan belgi faqat odamlarning chat xabarlari uchun oshadi (tizim xabarlari emas).
  if (appended && inGame && payload.message.type === 'chat' && !own && !state.gameChatOpen) {
    state.unreadChat += 1;
    updateChatUi();
  }
});

socket.on('room:kicked', (payload) => {
  if (!payload || !state.room || payload.code !== state.room.code) return;
  if (state.view !== 'lobby') return;
  toast(payload.message || 'Xona egasi sizni xonadan chiqardi.', 'error');
  exitLobbyLocally();
});

socket.on('room:closed', (payload) => {
  if (!payload || !state.room || payload.code !== state.room.code) return;
  if (state.view !== 'lobby') return;
  toast(payload.reason || 'Xona yopildi.', 'info');
  exitLobbyLocally();
});

socket.on('session:replaced', (payload) => {
  if (!payload || !state.room || payload.code !== state.room.code) return;
  if (state.view !== 'lobby') return;
  toast(payload.message || 'Xonaga boshqa oynadan kirdingiz.', 'info');
  exitLobbyLocally();
});

// ============================================================
// Periodic UI tick
// ============================================================

window.setInterval(() => {
  if (state.view !== 'lobby' || !state.room) return;
  if (state.room.started) {
    updateGameOfflineWarn(state.room);
    updateStage3Ui(state.lastGameState);
    return;
  }
  const serverNow = Date.now() + state.serverOffset;
  $$('.player-card[data-offline-until]').forEach((card) => {
    const until = Number(card.dataset.offlineUntil) || 0;
    const left = Math.max(0, Math.ceil((until - serverNow) / 1000));
    const counter = card.querySelector('[data-countdown]');
    if (counter) counter.textContent = String(left);
  });
}, 500);

// ============================================================
// Init
// ============================================================

function init() {
  installTapSounds();
  // Hisob tokeni bo‘lsa, avval uni tekshirib hisobni yuklaymiz (mehmon bo‘lsa ham o‘yin davom etadi).
  refreshAccountFromToken();
  if (!state.profile) {
    clearSession();
    state.session = null;
    showProfile('create');
    return;
  }
  if (state.session) {
    // Taklif havolasi ochilgan bo‘lsa ham, avval yarim qolgan xonaga qaytamiz.
    consumeInvite();
    renderBootView();
    if (socket.connected) tryRejoin();
    return;
  }
  showRooms();
  if (socket.connected && state.pendingInvite) processPendingInvite();
}

init();

// Test/debug uchun foydali global (maxfiy ma’lumot saqlamaydi).
window.__bozor = { state, icon, brandMark, formatTime };
