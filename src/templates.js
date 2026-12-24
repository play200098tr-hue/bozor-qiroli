import { icon, brandMark } from './icons.js';
import { avatarSrc, PRESET_COUNT } from './avatars.js';
import { esc, fullName, formatTime } from './dom.js';
import { CONFIG } from '../config.js';

export function brandBlock(size = 'md') {
  return `<div class="brand brand-${size}">
    ${brandMark()}
    <div class="brand-text">
      <span class="brand-title">Bozor Qiroli</span>
      ${size === 'lg' ? '<span class="brand-sub">Onlayn savdo jangi</span>' : ''}
    </div>
  </div>`;
}

export function formatInt(value) {
  const n = Math.round(Number(value) || 0);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function accountChipsHtml(account) {
  if (!account) return '';
  const stats = account.stats || {};
  return `<span class="acct-chip acct-coins" title="Tanga balansi">${icon('coins')} <b>${formatInt(account.coins)}</b> tanga</span>
    <span class="acct-chip acct-rating" title="Reyting ballari">${icon('trophy')} <b>${formatInt(account.rating)}</b> reyting</span>
    <span class="acct-chip acct-matches" title="O‘ynalgan o‘yinlar">${icon('medal')} <b>${formatInt(stats.matches || 0)}</b> o‘yin</span>`;
}

export function profileAccountHtml(account) {
  if (account) {
    const stats = account.stats || {};
    return `<section class="account-card is-logged" id="profile-account" aria-labelledby="account-heading">
      <div class="account-card-head">
        <span class="step-chip">${icon('user')} Hisobingiz</span>
        <h2 id="account-heading">@${esc(account.username)}</h2>
        <p class="muted">Tangalar, reyting va Moda uyidagi kiyimlaringiz hisobingizda saqlanadi.</p>
      </div>
      <div class="account-chips">${accountChipsHtml(account)}</div>
      <div class="account-logged-actions">
        <button type="button" class="btn btn-gold btn-sm" data-account-action="leaderboard">${icon('trophy')} Top-50 reyting</button>
        <button type="button" class="btn btn-ghost btn-sm" data-account-action="logout">${icon('logout')} Hisobdan chiqish</button>
      </div>
      <p class="account-note">${icon('info')} <span>O‘yinlarda g‘alaba qozonib tanga va reyting to‘plang, Moda uyida yangi ko‘rinishlar oling.</span></p>
    </section>`;
  }
  return `<section class="account-card" id="profile-account" aria-labelledby="account-heading">
    <div class="account-card-head">
      <span class="step-chip">${icon('key')} Hisob (ixtiyoriy)</span>
      <h2 id="account-heading">Tangalar va reyting uchun hisob oching</h2>
      <p class="muted">Hisob yarating — tangalar, reyting, top-50 jadvali va Moda uyidagi xaridlar qurilmadan qurilmaga saqlanadi. Xohlasangiz, hisobsiz mehmon bo‘lib o‘ynashda davom eting.</p>
    </div>
    <form id="profile-account-form" class="account-form" novalidate autocomplete="on">
      <div class="field-row">
        <label class="field" for="account-username">
          <span>Foydalanuvchi nomi</span>
          <input id="account-username" name="username" type="text" maxlength="${CONFIG.account.usernameMax}" placeholder="masalan: aziz_savdogar" autocomplete="username" autocapitalize="none" spellcheck="false">
        </label>
        <label class="field" for="account-password">
          <span>Parol</span>
          <input id="account-password" name="password" type="password" maxlength="${CONFIG.account.passwordMax}" placeholder="Kamida ${CONFIG.account.passwordMin} belgi" autocomplete="current-password">
        </label>
      </div>
      <p class="form-error" id="profile-account-error" role="alert"></p>
      <div class="account-form-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-account-action="login">${icon('key')} Kirish</button>
        <button type="button" class="btn btn-primary btn-sm" data-account-action="register">${icon('plus')} Ro‘yxatdan o‘tish</button>
      </div>
      <p class="account-note">${icon('info')} <span>Ro‘yxatdan o‘tishda yuqoridagi ism, familiya va rasm hisobingizga saqlanadi. Parol serverda shifrlangan holda saqlanadi.</span></p>
    </form>
  </section>`;
}

export function accountStripHtml(account) {
  if (account) {
    return `<div class="account-strip-inner">
      <span class="account-who">${icon('user')} <b>@${esc(account.username)}</b><small>Hisob faol</small></span>
      <div class="account-chips">${accountChipsHtml(account)}</div>
      <div class="account-strip-actions">
        <button type="button" class="btn btn-gold btn-sm" data-account-action="leaderboard">${icon('trophy')} Reyting</button>
        <button type="button" class="btn btn-ghost btn-sm" data-account-action="logout" title="Hisobdan chiqish">${icon('logout')} <span>Chiqish</span></button>
      </div>
    </div>`;
  }
  return `<div class="account-strip-inner is-guest">
    <span class="account-who">${icon('user')} <b>Mehmon</b><small>Tangalar va reyting saqlanishi uchun hisobga kiring</small></span>
    <div class="account-strip-actions">
      <button type="button" class="btn btn-primary btn-sm" data-account-action="open-account">${icon('key')} Hisobga kirish</button>
      <button type="button" class="btn btn-gold btn-sm" data-account-action="leaderboard">${icon('trophy')} Reyting</button>
    </div>
  </div>`;
}

export function leaderboardHtml(board, accountId) {
  const top = Array.isArray(board?.top) ? board.top : [];
  const me = board?.me || null;
  const rows = top.length
    ? top
        .map((entry) => {
          const rank = Number(entry.rank) || 0;
          const self = accountId && entry.accountId === accountId;
          const place = rank === 1 ? icon('crown') : rank === 2 ? icon('medal') : String(rank);
          return `<li class="lb-row rank-${rank <= 3 ? rank : 'n'}${self ? ' is-self' : ''}">
            <span class="lb-place">${place}</span>
            <img class="lb-avatar" src="${esc(avatarSrc(entry.avatar))}" alt="" draggable="false">
            <span class="lb-who"><b>${esc(`${entry.firstName || ''} ${entry.lastName || ''}`.trim() || entry.username || 'O‘yinchi')}</b><small>@${esc(entry.username || '')}${self ? ' · Siz' : ''}</small></span>
            <span class="lb-stats"><b>${formatInt(entry.rating)}</b><small>reyting</small></span>
            <span class="lb-stats lb-coins"><b>${formatInt(entry.coins)}</b><small>tanga</small></span>
            <span class="lb-wins" title="G‘alabalar">${icon('trophy')} ${formatInt(entry.wins || 0)}</span>
          </li>`;
        })
        .join('')
    : `<li class="lb-empty">${icon('trophy')} <strong>Hozircha reyting bo‘sh</strong><span>Birinchi bo‘lib o‘yin o‘ynab, jadval tepasiga chiqing!</span></li>`;
  const meRow =
    me && !me.inTop
      ? `<div class="lb-me"><span>Sizning o‘rningiz</span><b>#${formatInt(me.rank)}</b><span>${formatInt(me.rating)} reyting</span><span>${formatInt(me.coins)} tanga</span></div>`
      : me
        ? `<div class="lb-me"><span>Siz top-50 ichidasiz</span><b>#${formatInt(me.rank)}</b><span>${formatInt(me.rating)} reyting</span></div>`
        : '';
  return `<div class="lb-summary"><span>${icon('users')} Jami hisoblar: <b>${formatInt(board?.totalPlayers || top.length)}</b></span><span>${icon('trophy')} Top-50 reyting jadvali</span></div>
    <ol class="lb-list" aria-label="Eng kuchli 50 savdogar">${rows}</ol>${meRow}`;
}

export function buntingStrip() {
  return `<svg class="bunting-strip" viewBox="0 0 320 34" aria-hidden="true" preserveAspectRatio="none">
    <path d="M2 5Q160 30 318 5" fill="none" stroke="#33221a" stroke-width="3" stroke-linecap="round"/>
    <g stroke="#33221a" stroke-width="2.4" stroke-linejoin="round">
      <path d="M22 8l17 3-7 18Z" fill="#ff6b3f"/>
      <path d="M58 13l17 2-7 18Z" fill="#ffc531"/>
      <path d="M94 17l17 1-7 18Z" fill="#14a89a"/>
      <path d="M130 19l17 0-7 18Z" fill="#e0487a"/>
      <path d="M166 20l17-1-7 18Z" fill="#ffc531"/>
      <path d="M202 19l17-1-7 18Z" fill="#14a89a"/>
      <path d="M238 17l17-2-7 18Z" fill="#ff6b3f"/>
      <path d="M274 13l17-3-7 18Z" fill="#e0487a"/>
    </g>
  </svg>`;
}

export function bazaarArt() {
  return `<svg class="bazaar-art" viewBox="0 0 440 200" role="img" aria-label="Quyoshli bozorda rangli do‘konlar, daraxtlar va bayroqchalar">
    <defs>
      <linearGradient id="bq-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8fe2f0"/>
        <stop offset=".65" stop-color="#d8f5ef"/>
        <stop offset="1" stop-color="#fff0c8"/>
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="436" height="196" rx="26" fill="url(#bq-sky)"/>
    <g fill="#fffaf0" opacity=".92">
      <ellipse cx="88" cy="40" rx="26" ry="11"/>
      <ellipse cx="112" cy="34" rx="18" ry="10"/>
      <ellipse cx="338" cy="34" rx="24" ry="10"/>
      <ellipse cx="360" cy="40" rx="17" ry="8"/>
    </g>
    <g transform="translate(372 52)">
      <g stroke="#ffc531" stroke-width="6" stroke-linecap="round">
        <path d="M0-42V-32M0 32V42M-42 0h10M32 0h10M-30-30l7 7M23 23l7 7M30-30l-7 7M-23 23l-7 7"/>
      </g>
      <circle r="26" fill="#ffc531" stroke="#33221a" stroke-width="4"/>
      <circle r="18" fill="#ffe27a"/>
    </g>
    <path d="M2 138c44-34 96-32 138-4 46-38 114-38 162 4 44-28 92-26 136 2v58H2Z" fill="#7fd4c6"/>
    <path d="M2 156c58-24 112-22 164 2 52-26 118-26 172 0 36-16 68-16 100-4v44H2Z" fill="#ffe2a8"/>
    <path d="M2 176h436v22H2Z" fill="#f5c982"/>
    <path d="M80 198c28-18 56-24 92-20 44-12 76-4 108 6 44-8 82-2 122 14Z" fill="#fff1d0" opacity=".8"/>

    <!-- Chap do‘kon -->
    <g transform="translate(38 82)">
      <rect x="0" y="54" width="112" height="52" rx="5" fill="#fffaf0" stroke="#33221a" stroke-width="4"/>
      <rect x="42" y="74" width="28" height="32" rx="3" fill="#14a89a" stroke="#33221a" stroke-width="3.4"/>
      <circle cx="64" cy="90" r="2.4" fill="#ffc531"/>
      <rect x="12" y="70" width="20" height="18" rx="3" fill="#ffc531" stroke="#33221a" stroke-width="3"/>
      <rect x="84" y="70" width="18" height="18" rx="3" fill="#ff6b3f" stroke="#33221a" stroke-width="3"/>
      <path d="M-6 58 4 22h104l10 36Z" fill="#ff6b3f" stroke="#33221a" stroke-width="4" stroke-linejoin="round"/>
      <path d="M6 56 14 24h12L20 56ZM34 56 40 24h12l-4 32ZM62 56 66 24h12l-2 32ZM90 56 94 24h10l4 32Z" fill="#fff1d0"/>
      <path d="M-4 58h112l-3 10H-1Z" fill="#ffc531" stroke="#33221a" stroke-width="3.4" stroke-linejoin="round"/>
      <rect x="58" y="12" width="4" height="14" fill="#33221a"/>
      <path d="m62 12 22 6-22 7Z" fill="#ffc531" stroke="#33221a" stroke-width="2.6" stroke-linejoin="round"/>
    </g>

    <!-- Markaziy gumbazli do‘kon -->
    <g transform="translate(160 48)">
      <rect x="0" y="88" width="120" height="68" rx="6" fill="#fffaf0" stroke="#33221a" stroke-width="4"/>
      <path d="M0 88c8-34 27-52 60-52s52 18 60 52Z" fill="#14a89a" stroke="#33221a" stroke-width="4" stroke-linejoin="round"/>
      <path d="M24 70c6-16 18-26 36-26s30 10 36 26Z" fill="#35c0b4" opacity=".8"/>
      <path d="M60 22v14" stroke="#33221a" stroke-width="4" stroke-linecap="round"/>
      <circle cx="60" cy="18" r="7" fill="#ffc531" stroke="#33221a" stroke-width="3.4"/>
      <path d="M0 88h120l-5 12H5Z" fill="#ffc531" stroke="#33221a" stroke-width="3.6" stroke-linejoin="round"/>
      <rect x="44" y="112" width="32" height="44" rx="4" fill="#0b6f68" stroke="#33221a" stroke-width="3.6"/>
      <circle cx="70" cy="134" r="2.6" fill="#ffc531"/>
      <circle cx="60" cy="88" r="13" fill="#fff1d0" stroke="#33221a" stroke-width="3.2"/>
      <path d="m60 79 2.7 5.6 6.2.8-4.5 4.3 1.1 6.1L60 93l-5.5 2.8 1.1-6.1-4.5-4.3 6.2-.8Z" fill="#ff6b3f"/>
      <rect x="12" y="104" width="20" height="18" rx="3" fill="#ffc531" stroke="#33221a" stroke-width="3"/>
      <rect x="88" y="104" width="20" height="18" rx="3" fill="#ff6b3f" stroke="#33221a" stroke-width="3"/>
    </g>

    <!-- O‘ng do‘kon -->
    <g transform="translate(300 90)">
      <rect x="0" y="48" width="106" height="50" rx="5" fill="#fffaf0" stroke="#33221a" stroke-width="4"/>
      <rect x="38" y="68" width="28" height="30" rx="3" fill="#ff6b3f" stroke="#33221a" stroke-width="3.4"/>
      <rect x="12" y="64" width="18" height="16" rx="3" fill="#ffc531" stroke="#33221a" stroke-width="3"/>
      <path d="M-7 52 2 18h102l9 34Z" fill="#14a89a" stroke="#33221a" stroke-width="4" stroke-linejoin="round"/>
      <path d="M8 50 15 20h12L20 50ZM36 50 41 20h12l-3 30ZM64 50 68 20h12l-2 30ZM92 50 95 20h8l5 30Z" fill="#fff1d0"/>
      <path d="M-5 52h107l-3 10H-2Z" fill="#ffc531" stroke="#33221a" stroke-width="3.4" stroke-linejoin="round"/>
    </g>

    <!-- Daraxtlar -->
    <g stroke="#33221a" stroke-width="3.4">
      <rect x="20" y="132" width="9" height="42" rx="4" fill="#a96632"/>
      <circle cx="24" cy="124" r="23" fill="#3cae6e"/>
      <circle cx="10" cy="134" r="15" fill="#54c47f"/>
      <circle cx="37" cy="136" r="14" fill="#2f9860"/>
      <rect x="405" y="138" width="9" height="38" rx="4" fill="#a96632"/>
      <circle cx="409" cy="130" r="21" fill="#3cae6e"/>
      <circle cx="394" cy="140" r="14" fill="#54c47f"/>
      <circle cx="422" cy="142" r="13" fill="#2f9860"/>
    </g>
    <g fill="#ffc531">
      <circle cx="18" cy="114" r="4"/><circle cx="34" cy="124" r="3.6"/><circle cx="400" cy="122" r="4"/><circle cx="419" cy="132" r="3.4"/>
    </g>

    <!-- Bayroqchalar -->
    <path d="M62 70Q220 106 376 74" fill="none" stroke="#33221a" stroke-width="2.8"/>
    <g stroke="#33221a" stroke-width="2.2" stroke-linejoin="round">
      <path d="m82 73 12 2-5 14Z" fill="#ffc531"/>
      <path d="m118 79 12 1-5 14Z" fill="#ff6b3f"/>
      <path d="m154 83 12 1-5 14Z" fill="#e0487a"/>
      <path d="m190 85 12 0-5 14Z" fill="#fffaf0"/>
      <path d="m226 85 12 0-5 14Z" fill="#14a89a"/>
      <path d="m262 83 12-1-5 14Z" fill="#ffc531"/>
      <path d="m298 80 12-1-5 14Z" fill="#ff6b3f"/>
      <path d="m334 76 12-2-5 14Z" fill="#e0487a"/>
    </g>
  </svg>`;
}

export function profileScreen({ mode, draft, account = null }) {
  const isEdit = mode === 'edit';
  const presetButtons = Array.from({ length: PRESET_COUNT }, (_, i) => {
    const ref = `preset:${i}`;
    const active = draft.avatar === ref;
    return `<button type="button" class="preset-btn${active ? ' is-active' : ''}" data-preset="${i}" aria-label="Tayyor rasm ${i + 1}" aria-pressed="${active}" title="Tayyor rasm ${i + 1}">
      <img src="${avatarSrc(ref)}" alt="" draggable="false">
    </button>`;
  }).join('');

  return `<div class="screen profile-screen">
    <section class="profile-hero" aria-label="Bozor Qiroli haqida">
      ${buntingStrip()}
      ${brandBlock('lg')}
      <span class="hero-kicker">${icon('sparkles')} 2–4 o‘yinchi · 7 kun · bitta bozor</span>
      <h1>Do‘kon och,<br><span>bozorni zabt et!</span></h1>
      <p class="hero-text">Do‘stlaring bilan bir bozorda savdo qil: narxni to‘g‘ri qo‘y, mijozni tort va 7 kundan so‘ng qirol bo‘l!</p>
      <div class="hero-art">${bazaarArt()}</div>
      <ul class="hero-badges" aria-label="O‘yin xususiyatlari">
        <li>${icon('users')} 2–4 o‘yinchi</li>
        <li>${icon('store')} Onlayn bozor</li>
        <li>${icon('sparkles')} Ro‘yxatsiz</li>
      </ul>
    </section>

    <section class="profile-card panel" aria-labelledby="profile-heading">
      <div class="profile-card-head">
        <span class="step-chip">${isEdit ? 'Profil sozlamalari' : '1-qadam'}</span>
        <h2 id="profile-heading">${isEdit ? 'Profilni tahrirlash' : 'Ishtirokchi profili'}</h2>
        <p class="muted">Ism, familiya va rasmni tanlang. Ro‘yxatdan o‘tish shart emas — ma’lumotlar shu qurilmada saqlanadi.</p>
      </div>

      <form id="profile-form" novalidate autocomplete="off">
        <div class="profile-body">
          <div class="avatar-block">
            <div class="avatar-frame">
              <img id="avatar-preview" src="${avatarSrc(draft.avatar)}" alt="Profil rasmi" draggable="false">
            </div>
            <div class="photo-actions">
              <label class="btn btn-ghost btn-sm photo-btn" title="Kamera bilan rasmga tushish">
                ${icon('camera')} <span>Kamera</span>
                <input id="photo-camera" type="file" accept="image/*" capture="user" hidden>
              </label>
              <label class="btn btn-ghost btn-sm photo-btn" title="Galereyadan rasm tanlash">
                ${icon('image')} <span>Galereya</span>
                <input id="photo-gallery" type="file" accept="image/*" hidden>
              </label>
            </div>
            <p class="hint">Rasm avtomatik 128×128 qilib moslanadi.</p>
          </div>

          <div class="fields-block">
            <div class="field-row">
              <label class="field" for="first-name">
                <span>Ism</span>
                <input id="first-name" name="firstName" type="text" maxlength="20" placeholder="Masalan: Aziz" value="${esc(draft.firstName)}" autocomplete="given-name" autocapitalize="words" spellcheck="false" aria-describedby="err-firstName">
              </label>
              <p class="field-error" id="err-firstName" role="alert"></p>
            </div>
            <div class="field-row">
              <label class="field" for="last-name">
                <span>Familiya</span>
                <input id="last-name" name="lastName" type="text" maxlength="24" placeholder="Masalan: Karimov" value="${esc(draft.lastName)}" autocomplete="family-name" autocapitalize="words" spellcheck="false" aria-describedby="err-lastName">
              </label>
              <p class="field-error" id="err-lastName" role="alert"></p>
            </div>
            <div class="preset-row">
              <span class="field-label">Yoki tayyor rasmni tanlang</span>
              <div class="preset-list" role="group" aria-label="Tayyor rasmlar">${presetButtons}</div>
            </div>
          </div>
        </div>

        <div class="profile-actions">
          ${isEdit ? `<button type="button" class="btn btn-ghost" id="profile-cancel-btn">${icon('arrowLeft')} Bekor qilish</button>` : ''}
          <button type="submit" class="btn btn-primary btn-lg" id="profile-save-btn">${icon('check')} ${isEdit ? 'O‘zgarishlarni saqlash' : 'Saqlash va boshlash'}</button>
        </div>
      </form>
    </section>
    ${profileAccountHtml(account)}
  </div>`;
}

export function roomsScreen(connected, account = null) {
  return `<div class="screen rooms-screen">
    <header class="topbar">
      ${brandBlock('sm')}
      <div class="topbar-right">
        <span class="conn-pill ${connected ? '' : 'off'}" id="conn-pill"><i></i><span>${connected ? 'Jonli' : 'Oflayn'}</span></span>
        <button type="button" class="profile-chip" id="edit-profile-btn" title="Profilni tahrirlash">
          <img id="profile-chip-avatar" alt="" draggable="false">
          <span class="profile-chip-text"><strong id="profile-chip-name"></strong><small>Profilni tahrirlash</small></span>
          ${icon('edit')}
        </button>
      </div>
    </header>

    <main class="rooms-main">
      <section class="account-strip" id="account-strip" aria-label="Hisob holati">${accountStripHtml(account)}</section>
      <section class="start-panel" aria-labelledby="start-title">
        <div class="start-panel-sun" aria-hidden="true"></div>
        <div class="start-copy">
          <span class="ribbon">${icon('store')} Bozor darvozasi</span>
          <h1 id="start-title">Xona och yoki mavjudiga qo‘shil!</h1>
          <p>Do‘stlaringni taklif qil — 2 dan 4 kishigacha bitta bozorda savdo qilib, qirollik uchun kurashasiz.</p>
        </div>
        <button type="button" class="btn btn-gold btn-xl btn-block" id="open-create-btn">${icon('plus')} Yangi xona ochish</button>
        <form id="join-code-form" class="join-code" novalidate autocomplete="off">
          <label for="join-code-input">Xona kodi bilan kirish</label>
          <div class="join-code-row">
            <input id="join-code-input" type="text" inputmode="text" maxlength="4" placeholder="ABCD" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="4 harfli xona kodi">
            <button type="submit" class="btn btn-light">${icon('arrowRight')} Kirish</button>
          </div>
          <p class="field-error on-dark" id="join-code-error" role="alert"></p>
        </form>
        <p class="start-note">${icon('shield')} <span>Parolli xonalar himoyalangan: parol serverda tekshiriladi va boshqalarga ko‘rinmaydi.</span></p>
      </section>

      <section class="rooms-panel panel" aria-labelledby="rooms-title">
        <div class="rooms-head">
          <div>
            <h2 id="rooms-title">Ochiq xonalar</h2>
            <p>Ro‘yxat jonli yangilanadi — do‘sting xona ochsa, shu yerda darhol ko‘rinadi.</p>
          </div>
          <span class="count-badge" id="rooms-count">0 ta xona</span>
        </div>
        <div class="rooms-list" id="rooms-list"></div>
      </section>
    </main>
  </div>`;
}

export function roomListHtml(rooms) {
  if (!rooms.length) {
    return `<div class="rooms-empty">
      <div class="empty-art">${icon('store')}</div>
      <strong>Hozircha xonalar yo‘q</strong>
      <p>Birinchi bo‘lib o‘z do‘koningizga xona oching — do‘stlaringiz ro‘yxatda darhol ko‘radi.</p>
      <button type="button" class="btn btn-primary btn-sm" data-action="open-create">${icon('plus')} Xona ochish</button>
    </div>`;
  }

  return rooms
    .map((room) => {
      const full = room.playerCount >= room.maxPlayers;
      const joinable = !room.started && !full;
      const status = room.started ? 'Boshlangan' : full ? 'To‘la' : 'Kirish';
      const lockTitle = room.hasPassword ? 'Parol bilan qulflangan' : 'Parolsiz';
      return `<button type="button" class="room-card${room.hasPassword ? ' locked' : ''}${joinable ? '' : ' is-disabled'}" data-code="${esc(room.code)}" ${joinable ? '' : 'disabled'} aria-label="${esc(room.name)} xonasi, ${room.playerCount} / ${room.maxPlayers} o‘yinchi, ${room.hasPassword ? 'parolli' : 'parolsiz'}, ${status}">
        <span class="room-icon">${icon(room.hasPassword ? 'lock' : 'store')}</span>
        <span class="room-main">
          <strong class="room-name">${esc(room.name)}</strong>
          <span class="room-meta">Egasi: ${esc(room.hostName || '—')} · Kod: <b>${esc(room.code)}</b></span>
        </span>
        <span class="room-side">
          <span class="pill players${full ? ' full' : ''}">${icon('users')} ${room.playerCount}/${room.maxPlayers}</span>
          <span class="lock-state${room.hasPassword ? ' locked' : ''}" title="${lockTitle}" aria-label="${lockTitle}">${icon(room.hasPassword ? 'lock' : 'unlock')}</span>
          <span class="join-label${joinable ? '' : ' disabled'}">${status}</span>
        </span>
      </button>`;
    })
    .join('');
}

export function chatMessageHtml(msg, playerId) {
  if (!msg) return '';
  if (msg.type === 'system') {
    return `<div class="chat-msg system" data-msg-id="${esc(msg.id)}"><span>${esc(msg.text)}</span></div>`;
  }
  const own = msg.playerId === playerId;
  const author = `${msg.firstName ?? ''} ${msg.lastName ?? ''}`.trim();
  return `<div class="chat-msg${own ? ' own' : ''}" data-msg-id="${esc(msg.id)}">
    ${own ? '' : `<img class="chat-avatar" src="${avatarSrc(msg.avatar)}" alt="" draggable="false">`}
    <div class="chat-bubble-wrap">
      ${own ? '' : `<span class="chat-author">${esc(author)}</span>`}
      <div class="chat-bubble"><span class="chat-text">${esc(msg.text)}</span><span class="chat-time">${formatTime(msg.at)}</span></div>
    </div>
  </div>`;
}

export function playerCardHtml(player, room, playerId) {
  const self = player.id === playerId;
  const offline = !player.connected;
  const canKick = room.hostId === playerId && !room.started && !self;
  const names = fullName(player);
  const remaining = offline
    ? Math.max(0, Math.ceil(((player.offlineUntil || 0) - (room.serverNow || Date.now())) / 1000))
    : 0;

  let statusHtml;
  if (offline) {
    statusHtml = `<div class="pc-status offline">${icon('wifiOff')} <span>Aloqasiz · <b data-countdown>${remaining}</b>s</span></div>`;
  } else if (player.ready) {
    statusHtml = `<div class="pc-status ready">${icon('check')} <span>Tayyor</span></div>`;
  } else {
    statusHtml = `<div class="pc-status waiting">${icon('clock')} <span>Kutilmoqda</span></div>`;
  }

  return `<article class="player-card${self ? ' self' : ''}${player.isBot ? ' bot' : ''}${offline ? ' offline' : ''}${player.ready ? ' ready' : ''}${canKick ? ' can-kick' : ''}" data-player-id="${esc(player.id)}"${offline ? ` data-offline-until="${Number(player.offlineUntil) || 0}"` : ''}>
    <div class="pc-avatar-wrap">
      <img class="pc-avatar" src="${avatarSrc(player.avatar)}" alt="" draggable="false">
      <i class="pc-dot ${offline ? 'off' : player.ready ? 'ready' : 'wait'}"></i>
    </div>
    <div class="pc-info">
      <div class="pc-name" title="${esc(names)}">${esc(names)}</div>
      <div class="pc-tags">
        ${self ? '<span class="tag tag-you">Siz</span>' : ''}
        ${player.isHost ? `<span class="tag tag-host">${icon('crown')} Egasi</span>` : ''}
        ${player.isBot ? '<span class="tag tag-bot">Bot</span>' : ''}
      </div>
      ${statusHtml}
    </div>
    ${
      canKick
        ? `<button type="button" class="pc-kick" data-action="kick" data-player-id="${esc(player.id)}" title="${esc(names)}ni xonadan chiqarish" aria-label="${esc(names)}ni xonadan chiqarish">${icon('x')}</button>`
        : ''
    }
  </article>`;
}

export function playersGridHtml(room, playerId) {
  const isHost = room.hostId === playerId;
  const cards = [];
  for (let i = 0; i < room.maxPlayers; i += 1) {
    const player = room.players[i];
    if (player) {
      cards.push(playerCardHtml(player, room, playerId));
    } else {
      const action =
        isHost && !room.started
          ? `<button type="button" class="mini-btn" data-action="add-bot">${icon('bot')} Bot qo‘shish</button>`
          : '<span class="empty-sub">Kimdir qo‘shilishi mumkin</span>';
      cards.push(`<article class="player-card empty">
        <div class="empty-badge">${icon('plus')}</div>
        <div class="pc-info">
          <span class="empty-title">Bo‘sh joy</span>
          ${action}
        </div>
      </article>`);
    }
  }
  return cards.join('');
}

export function gameScreen(room, playerId) {
  const isHost = room.hostId === playerId;
  const chat = room.chat.map((m) => chatMessageHtml(m, playerId)).join('');
  const exitLabel = isHost ? 'Xonani yopish' : 'Chiqish';
  return `<div class="screen game-screen" id="lobby-screen" data-code="${esc(room.code)}" data-started="1" data-mode="game">
    <div class="game-stage" id="game-stage">
      <div class="game-canvas-wrap" id="game-canvas-wrap" aria-label="Bozor ko‘chasi. Joystick yoki WASD bilan harakatlanasiz.">
        <div class="game-loading" id="game-loading"><span class="spinner dark lg" aria-hidden="true"></span><span>Bozor ko‘chasi yuklanmoqda…</span></div>
      </div>
      <div class="game-labels" id="game-labels" aria-hidden="true"></div>
      <div class="game-vignette" aria-hidden="true"></div>
      <div class="game-crosshair" id="game-crosshair" hidden aria-hidden="true"></div>

      <header class="game-top">
        <div class="game-title-chip" title="${esc(room.name)}"><i class="game-dot" aria-hidden="true"></i><b>${esc(room.name)}</b></div>
        <button type="button" class="code-chip game-code" id="copy-code-btn" title="Xona kodini nusxalash" aria-label="Xona kodini nusxalash: ${esc(room.code)}">Kod: <b>${esc(room.code)}</b> ${icon('copy')}</button>
        <span class="game-chip game-players" id="game-players-chip"></span>
        <span class="game-top-spacer"></span>
        <button type="button" class="game-btn game-shiftlock" id="game-shiftlock-btn" aria-pressed="false" title="Shift Lock (Shift)">${icon('lock')} <span class="shift-label">Shift Lock</span></button>
        <button type="button" class="game-btn game-btn-chat" id="game-chat-btn" aria-controls="game-chat-panel" aria-expanded="false" title="Chatni ochish">${icon('chat')} <span>Chat</span><i class="unread-badge" id="game-chat-unread" hidden>0</i></button>
        <button type="button" class="game-btn game-btn-exit" id="leave-room-btn" title="${esc(exitLabel)}" aria-label="${esc(exitLabel)}">${icon('logout')} <span>${esc(exitLabel)}</span></button>
      </header>

      <div class="game-status" id="game-status" aria-live="polite">
        <span class="status-chip status-day" title="Musobaqa kuni">${icon('sun')} <b id="hud-day">1/${CONFIG.market.days}-kun</b></span>
        <span class="status-chip status-money" title="Sizning pulingiz">${icon('coins')} <b id="hud-money">${CONFIG.market.startingMoney.toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} so‘m</b></span>
        <span class="status-chip status-account" id="hud-account" title="Hisob tangalari va reytingi" hidden></span>
        <span class="status-chip status-timer" title="Kun tugashiga qolgan vaqt">${icon('clock')} <b id="hud-timer">00:45</b></span>
      </div>

      <section class="game-guide" id="game-guide" aria-label="Hozir nima qilish kerak">
        <div class="guide-text">
          <span class="guide-kicker">${icon('sparkles')} Hozir nima qilish kerak</span>
          <strong class="guide-task" id="guide-task">Auktsionga boring va tovar oling</strong>
        </div>
        <div class="guide-side">
          <span class="guide-timer" id="guide-timer">${icon('clock')} <b>00:45</b></span>
          <button type="button" class="guide-open-btn" id="guide-open-btn" hidden>Ochish</button>
        </div>
      </section>

      <button type="button" class="game-prompt" id="game-prompt" hidden aria-live="polite">
        <span class="prompt-key" id="game-prompt-key">E</span>
        <span class="prompt-text" id="game-prompt-text">ni bosing — Auktsion</span>
      </button>

      <div class="game-welcome" id="game-welcome" aria-hidden="true">${icon('crown')} <span>Bozor darvozalari ochildi!</span></div>
      <div class="game-offline-warn" id="game-offline-warn" role="status" hidden></div>

      <section class="shop-dock" id="shop-dock" hidden aria-label="Moda uyi do‘kon peshtasi">
        <header class="shop-dock-head">
          <span class="shop-dock-brand">${icon('hat')} <b>Moda uyi</b></span>
          <span class="shop-dock-cat" id="shop-dock-cat">Do‘ppilar tokchasi</span>
          <span class="shop-dock-wallet" id="shop-dock-wallet"></span>
        </header>
        <p class="shop-dock-hint" id="shop-dock-hint" hidden></p>
        <div class="shop-dock-track" id="shop-dock-track" aria-label="Moda uyi tokchasidagi buyumlar"></div>
      </section>
      <div class="shop-fly-layer" id="shop-fly-layer" aria-hidden="true"></div>

      <div class="game-hint" id="game-hint">${icon('info')} <span class="hint-touch">Joystik — yurish · ekranni suring — kamera</span><span class="hint-desktop">WASD — yurish · sichqoncha — kamera · Shift — Shift Lock · E — amal</span></div>

      <section class="game-tutorial" id="game-tutorial" role="dialog" aria-modal="false" aria-labelledby="tutorial-title" hidden>
        <div class="tutorial-card">
          <div class="tutorial-top">
            <span class="tutorial-kicker">${icon('sparkles')} 30 soniyalik qo‘llanma</span>
            <span class="tutorial-count" id="tutorial-count">30s</span>
            <button type="button" class="tutorial-skip" id="tutorial-skip">O‘tkazib yuborish</button>
          </div>
          <h2 id="tutorial-title">Bozor Qiroli bo‘lishni o‘rganing!</h2>
          <ol class="tutorial-steps" id="tutorial-steps">
            <li data-tutorial-step class="is-active"><b>1. Auktsiondan tovar oling</b><span>Yorqin o‘q sizni auktsionga olib boradi. Yaqinlashib, E ni bosing (telefonda amal tugmasini) va 5 donalik tovar lotini oling.</span></li>
            <li data-tutorial-step><b>2. Tokchaga joylang</b><span>O‘z rastangizga boring va ombordagi tovarni tokchaga qo‘ying. Tokcha to‘lmasa, xaridorlar sizni topa olmaydi.</span></li>
            <li data-tutorial-step><b>3. Narxni belgilang</b><span>Rastada narxni oshiring yoki tushiring. Arzon narx tez sotiladi, qimmat narx ko‘proq foyda beradi.</span></li>
            <li data-tutorial-step><b>4. 7 kun — eng boy g‘olib</b><span>Har kuni yangi auktsion ochiladi. 7-kun oxirida eng ko‘p pul yig‘gan savdogar Bozor Qiroli bo‘ladi!</span></li>
          </ol>
          <div class="tutorial-bar" aria-hidden="true"><i id="tutorial-progress"></i></div>
          <p class="tutorial-controls"><span class="hint-desktop">WASD yoki strelkalar — yurish · sichqoncha — kamera · Shift — Shift Lock · E — amal · Space — sakrash</span><span class="hint-touch">Joystik — yurish · ekranni suring — kamera · tugma — amal</span></p>
        </div>
      </section>

      <div class="game-keys" aria-hidden="true">
        <span class="keys-cluster">
          <kbd>W</kbd>
          <span><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>
        </span>
        <span class="keys-label">Yurish: WASD<br>Kamera: sichqoncha<br>Amal: E · Shift Lock: Shift</span>
      </div>

      <div class="game-joystick" id="game-joystick" aria-label="Harakat joysticki">
        <div class="joystick-ring">
          <i class="joystick-arrow up" aria-hidden="true"></i>
          <i class="joystick-arrow down" aria-hidden="true"></i>
          <i class="joystick-arrow left" aria-hidden="true"></i>
          <i class="joystick-arrow right" aria-hidden="true"></i>
          <div class="joystick-knob" id="joystick-knob"></div>
        </div>
      </div>

      <button type="button" class="game-action-btn" id="game-action-btn" aria-label="Sakra" title="Sakra">
        <span class="action-shine" aria-hidden="true"></span>
        ${icon('jump')}
        <span class="action-text" id="game-action-text">Sakra</span>
      </button>

      <aside class="game-panel" id="game-panel" hidden aria-label="Bozor amallari paneli">
        <div class="game-panel-head">
          <span class="game-panel-icon" id="game-panel-icon" aria-hidden="true">${icon('coins')}</span>
          <div class="game-panel-titles">
            <span class="game-panel-kicker" id="game-panel-kicker">Bugungi auktsion</span>
            <h2 id="game-panel-title">Auktsion</h2>
          </div>
          <button type="button" class="icon-btn game-panel-close" id="game-panel-close" aria-label="Panelni yopish" title="Yopish">${icon('x')}</button>
        </div>
        <div class="game-panel-body" id="game-panel-body"></div>
      </aside>

      <section class="game-results" id="game-results" role="dialog" aria-modal="true" aria-labelledby="results-title" hidden>
        <div class="results-card" id="results-card"></div>
      </section>

      <aside class="game-chat panel" id="game-chat-panel" hidden aria-label="Xona chati">
        <div class="chat-head game-chat-head">
          ${icon('chat')}
          <h2>Xona chati</h2>
          <button type="button" class="icon-btn game-chat-close" id="game-chat-close" aria-label="Chatni yopish" title="Chatni yopish">${icon('x')}</button>
        </div>
        <div class="chat-messages" id="chat-messages" aria-live="polite" aria-label="Xabar tarixi">${chat}</div>
        <form class="chat-form" id="chat-form" autocomplete="off">
          <input id="chat-input" type="text" maxlength="${CONFIG.room.chatMaxLength}" placeholder="Xabar yozing..." aria-label="Xabar matni" autocomplete="off" enterkeyhint="send">
          <button type="submit" class="send-btn" id="chat-send-btn" aria-label="Xabarni yuborish" title="Yuborish">${icon('send')}</button>
        </form>
      </aside>
    </div>
  </div>`;
}

export function lobbyScreen(room, playerId) {
  const chat = room.chat.map((m) => chatMessageHtml(m, playerId)).join('');
  return `<div class="screen lobby-screen" id="lobby-screen" data-code="${esc(room.code)}">
    <header class="lobby-top">
      <button type="button" class="icon-btn" id="leave-room-btn" title="Xonadan chiqish" aria-label="Xonadan chiqish">${icon('arrowLeft')}</button>
      <div class="lobby-title">
        <h1 title="${esc(room.name)}">${esc(room.name)}</h1>
        <button type="button" class="code-chip" id="copy-code-btn" title="Xona kodini nusxalash" aria-label="Xona kodini nusxalash: ${esc(room.code)}">Kod: <b>${esc(room.code)}</b> ${icon('copy')}</button>
        <span class="lock-pill${room.hasPassword ? ' locked' : ''}" title="${room.hasPassword ? 'Parol bilan qulflangan' : 'Parolsiz xona'}">${icon(room.hasPassword ? 'lock' : 'unlock')} ${room.hasPassword ? 'Parolli' : 'Ochiq'}</span>
      </div>
      <div class="lobby-top-actions">
        <button type="button" class="btn btn-gold btn-sm" id="invite-btn" title="Taklif havolasini nusxalash">${icon('link')} <span>Taklif qilish</span></button>
      </div>
    </header>

    <main class="lobby-main">
      <section class="players-panel panel" aria-labelledby="players-title">
        <div class="players-head">
          <h2 id="players-title">O‘yinchilar</h2>
          <span class="players-summary" id="players-summary"></span>
          <span class="count-badge" id="players-count"></span>
        </div>
        <div class="players-grid" id="players-grid" data-max="${room.maxPlayers}"></div>
      </section>

      <aside class="chat-panel panel" aria-labelledby="chat-title">
        <div class="chat-head">
          ${icon('chat')}
          <h2 id="chat-title">Xona chati</h2>
          <span class="chat-hint">Kelishib oling va jangni boshlang!</span>
        </div>
        <div class="chat-messages" id="chat-messages" aria-live="polite" aria-label="Xabar tarixi">${chat}</div>
        <form class="chat-form" id="chat-form" autocomplete="off">
          <input id="chat-input" type="text" maxlength="160" placeholder="Xabar yozing..." aria-label="Xabar matni" autocomplete="off" enterkeyhint="send">
          <button type="submit" class="send-btn" id="chat-send-btn" aria-label="Xabarni yuborish" title="Yuborish">${icon('send')}</button>
        </form>
      </aside>
    </main>

    <footer class="lobby-bottom">
      <p class="lobby-hint" id="lobby-hint"></p>
      <div class="lobby-actions">
        <button type="button" class="btn btn-ready" id="ready-btn" aria-pressed="false"></button>
        <span id="start-slot"></span>
      </div>
    </footer>
  </div>`;
}
