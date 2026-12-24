const PATHS = {
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  arrowRight: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="m21 15-5-5L5 21"/>',
  check: '<path d="m20 6-11 11-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  play: '<path d="M7 4.5 19 12 7 19.5Z" fill="currentColor" stroke="none"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  send: '<path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  crown: '<path d="m2.5 8 4.5 4L12 4l5 8 4.5-4-2 11h-15Z" fill="currentColor" stroke="none"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3.5"/><path d="M12 8V4M9 2h6"/><circle cx="9" cy="14" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="14" r="1.3" fill="currentColor" stroke="none"/><path d="M9 17.5h6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
  wifiOff: '<path d="M2 2l20 20"/><path d="M8.5 8.5a11 11 0 0 1 11.9 1.6"/><path d="M5 12.55a11 11 0 0 1 5-2.4"/><path d="M10.7 16.6a5 5 0 0 1 5.6-.5"/><circle cx="12" cy="20" r="1" fill="currentColor" stroke="none"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  store: '<path d="M3 9.5 4.5 4h15L21 9.5"/><path d="M4 9.5V20h16V9.5"/><path d="M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9 20v-5h6v5"/>',
  sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.2"/>',
  jump: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/><path d="M5 21h14"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.5 4.5l1.6 1.6M17.9 17.9l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.5 19.5l1.6-1.6M17.9 6.1l1.6-1.6"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 6.8a6 6 0 1 1-8.7 8.7"/><path d="M9 6.2v5.6M6.8 8h3.6"/>',
  tag: '<path d="M20.6 13.4 12.4 21.6a2 2 0 0 1-2.8 0L3 15V8a2 2 0 0 1 2-2h7l8.6 8.6a2 2 0 0 1 0 2.8Z"/><circle cx="8" cy="8.6" r="1.4"/>',
  box: '<path d="m3 7.5 9-4.5 9 4.5-9 4.5Z"/><path d="M3 7.5v9L12 21l9-4.5v-9"/><path d="M12 12v9"/>',
  medal: '<circle cx="12" cy="15" r="5"/><path d="m8.5 10.5-2-7h11l-2 7"/><path d="M12 13v4"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2.2-1 2.2-2 0-1.2-1-1.8-1-2.8 0-.8.6-1.4 1.5-1.4H17a4 4 0 0 0 4-4c0-4.4-4-7.8-9-7.8Z"/><circle cx="7.8" cy="10.6" r="1" fill="currentColor" stroke="none"/><circle cx="10.6" cy="7.4" r="1" fill="currentColor" stroke="none"/><circle cx="14.8" cy="7.8" r="1" fill="currentColor" stroke="none"/>',
  shirt: '<path d="M8.5 4 4 6.5 2.5 11 6 12.5V20h12v-7.5l3.5-1.5L20 6.5 15.5 4a3.5 3.5 0 0 1-7 0Z"/>',
  hat: '<path d="M5 15c0-5 2.8-9 7-9s7 4 7 9"/><path d="M2.5 15.5c2 2.2 5.2 3.2 9.5 3.2s7.5-1 9.5-3.2"/><path d="M9.5 15.8c.8-1.2 1.6-1.8 2.5-1.8s1.7.6 2.5 1.8"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 14v4M8.5 21h7M10 18h4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
};

export function icon(name, className = '') {
  const body = PATHS[name] || PATHS.info;
  return `<svg class="ico ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/** Bozor Qiroli logotipi — toj kiygan do‘kon. Tashqi rasmlarsiz, inline SVG. */
export function brandMark() {
  return `<svg class="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
    <rect x="3" y="3" width="58" height="58" rx="19" fill="#ffc531" stroke="#33221a" stroke-width="3.4"/>
    <path d="M8 46c10-4 16 5 26 1s14-5 22-1" fill="none" stroke="#ff6b3f" stroke-width="4" stroke-linecap="round" opacity=".55"/>
    <path d="M32 9.5 36.5 18l9.7 1.3-7.1 6.7 1.8 9.7L32 31.2 23.1 35.7l1.8-9.7-7.1-6.7L27.5 18Z" fill="#fff1d0" stroke="#33221a" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M14 36.5h36l3.2 7.2H10.8Z" fill="#14a89a" stroke="#33221a" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M21 36.5v7.2M32 36.5v7.2M43 36.5v7.2" stroke="#fff1d0" stroke-width="4"/>
    <rect x="16" y="43.5" width="32" height="13" rx="2.5" fill="#fffaf0" stroke="#33221a" stroke-width="2.6"/>
    <rect x="27.5" y="47" width="9" height="9.5" rx="2" fill="#ff6b3f" stroke="#33221a" stroke-width="2"/>
    <circle cx="15.5" cy="35.5" r="2.5" fill="#ff6b3f" stroke="#33221a" stroke-width="1.6"/>
    <circle cx="48.5" cy="35.5" r="2.5" fill="#14a89a" stroke="#33221a" stroke-width="1.6"/>
  </svg>`;
}
