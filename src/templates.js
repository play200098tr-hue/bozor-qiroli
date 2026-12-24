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

export function bazaarArt() {
  return `<svg class="bazaar-art" viewBox="0 0 420 180" role="img" aria-label="Quyoshli bozorda uchta do‘kon">
    <circle cx="330" cy="44" r="34" fill="#f6b93b" opacity=".95"/>
    <circle cx="330" cy="44" r="46" fill="#f6b93b" opacity=".16"/>
    <path d="M0 162 52 116l50 26 58-46 58 42 56-34 62 36 84-52v92H0Z" fill="#0a403b" opacity=".6"/>
    <path d="M0 170 78 136l66 20 76-30 72 32 64-22 64 20v24H0Z" fill="#082f2c" opacity=".9"/>
    <g>
      <rect x="66" y="112" width="74" height="48" rx="2" fill="#fff6e5"/>
      <rect x="96" y="128" width="20" height="32" fill="#0e5a53"/>
      <rect x="72" y="122" width="18" height="12" rx="2" fill="#f6b93b"/>
      <rect x="120" y="122" width="14" height="26" rx="2" fill="#e85d3f" opacity=".8"/>
      <path d="M48 114h110l10-28H38Z" fill="#e85d3f"/>
      <path d="M54 114h15l4-28H43ZM84 114h15l4-28H73ZM114 114h15l4-28H103ZM144 114h14v-28h-4Z" fill="#fff6e5"/>
      <path d="M50 114 62 86h14l-6 28Z" fill="#ffcf70" opacity=".55"/>
    </g>
    <g>
      <path d="M152 160 176 58l32-12 32 12 24 102Z" fill="#f6b93b"/>
      <path d="M176 58 208 70l32-24-32-12Z" fill="#ffd777"/>
      <rect x="190" y="126" width="30" height="34" fill="#0e5a53"/>
      <circle cx="208" cy="96" r="15" fill="#fff6e5"/>
      <path d="M208 86v20M198 96h20" stroke="#e85d3f" stroke-width="4" stroke-linecap="round"/>
      <path d="M176 58 158 72v10l18-12 32 24 32-24 6 12V72l-6-14-32 24Z" fill="#0e5a53"/>
      <path d="M208 46V24" stroke="#fff6e5" stroke-width="3" stroke-linecap="round"/>
      <path d="m208 24 22 7-22 8Z" fill="#e85d3f"/>
    </g>
    <g>
      <rect x="292" y="116" width="70" height="46" rx="2" fill="#fff6e5"/>
      <rect x="318" y="132" width="18" height="30" fill="#0e5a53"/>
      <rect x="336" y="102" width="22" height="10" fill="#f6b93b"/>
      <path d="M304 102h6v10h-6ZM316 102h6v10h-6ZM348 102h6v10h-6ZM360 102h4v10h-4Z" fill="#e85d3f" opacity=".75"/>
      <path d="M276 118h102l12-28H264Z" fill="#0e5a53"/>
      <path d="M282 118h15l5-28h-15ZM312 118h15l5-28h-15ZM342 118h15l5-28h-15ZM372 118h6l5-28h-6Z" fill="#f6b93b"/>
    </g>
    <g fill="#fff6e5" opacity=".7">
      <circle cx="112" cy="72" r="3"/><circle cx="262" cy="46" r="3"/><circle cx="388" cy="88" r="2.5"/><circle cx="34" cy="80" r="2.5"/>
    </g>
  </svg>`;
}

export function profileScreen({ mode, draft }) {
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
      ${brandBlock('lg')}
      <span class="hero-kicker">2–4 o‘yinchi · 7 kun · bitta bozor</span>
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
  </div>`;
}

export function roomsScreen(connected) {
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
      <section class="start-panel" aria-labelledby="start-title">
        <div class="start-copy">
          <span class="ribbon">Bozor darvozasi</span>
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

      <header class="game-top">
        <div class="game-title-chip" title="${esc(room.name)}"><i class="game-dot" aria-hidden="true"></i><b>${esc(room.name)}</b></div>
        <button type="button" class="code-chip game-code" id="copy-code-btn" title="Xona kodini nusxalash" aria-label="Xona kodini nusxalash: ${esc(room.code)}">Kod: <b>${esc(room.code)}</b> ${icon('copy')}</button>
        <span class="game-chip game-players" id="game-players-chip"></span>
        <span class="game-top-spacer"></span>
        <button type="button" class="game-btn" id="game-chat-btn" aria-controls="game-chat-panel" aria-expanded="false" title="Chatni ochish">${icon('chat')} <span>Chat</span><i class="unread-badge" id="game-chat-unread" hidden>0</i></button>
        <button type="button" class="game-btn game-btn-exit" id="leave-room-btn" title="${esc(exitLabel)}" aria-label="${esc(exitLabel)}">${icon('logout')} <span>${esc(exitLabel)}</span></button>
      </header>

      <div class="game-welcome" id="game-welcome" aria-hidden="true">${icon('crown')} <span>Bozor darvozalari ochildi!</span></div>
      <div class="game-offline-warn" id="game-offline-warn" role="status" hidden></div>
      <div class="game-hint" id="game-hint">${icon('info')} <span>Joystick / WASD — yurish · ekranni suring — kamera</span></div>

      <div class="game-joystick" id="game-joystick" aria-label="Harakat joysticki">
        <div class="joystick-ring">
          <i class="joystick-arrow up" aria-hidden="true"></i>
          <i class="joystick-arrow down" aria-hidden="true"></i>
          <i class="joystick-arrow left" aria-hidden="true"></i>
          <i class="joystick-arrow right" aria-hidden="true"></i>
          <div class="joystick-knob" id="joystick-knob"></div>
        </div>
      </div>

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
