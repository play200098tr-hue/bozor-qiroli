import { CONFIG } from '../config.js';

const PRESETS = [
  { bg: '#F6B93B', bg2: '#E39A1F', shirt: '#0E5A53', accent: '#FFF4D6', skin: '#F2C29B', skinDark: '#DBA27A', hair: '#2B2320', style: 'short' },
  { bg: '#2F8F83', bg2: '#1B655D', shirt: '#F6B93B', accent: '#FFF4D6', skin: '#C98C63', skinDark: '#AE724C', hair: '#1C1714', style: 'bun', earring: true },
  { bg: '#E85D3F', bg2: '#C24328', shirt: '#17332F', accent: '#FFE8AD', skin: '#F4CBA7', skinDark: '#D9A67E', hair: '#7A4A2B', style: 'long', glasses: true },
  { bg: '#4F86C6', bg2: '#3568A3', shirt: '#FFF6E5', accent: '#F6B93B', skin: '#B77A52', skinDark: '#9B6340', hair: '#171310', style: 'duppi', moustache: true },
  { bg: '#7B5EA7', bg2: '#5C4485', shirt: '#F6B93B', accent: '#17332F', skin: '#F0BE96', skinDark: '#D49D76', hair: '#33241C', style: 'curly', glasses: true },
  { bg: '#3F9D6B', bg2: '#2A7A50', shirt: '#E85D3F', accent: '#FFF4D6', skin: '#8C5A3C', skinDark: '#73462C', hair: '#151210', style: 'bob', earring: true },
  { bg: '#4FA3C7', bg2: '#3487AB', shirt: '#17332F', accent: '#F6B93B', skin: '#F7D0AE', skinDark: '#DEB08B', hair: '#2A211C', style: 'cap' },
  { bg: '#B85C7A', bg2: '#964562', shirt: '#0E5A53', accent: '#FFE8AD', skin: '#D9A074', skinDark: '#BE845A', hair: '#3B2A20', style: 'beard' },
];

function presetSvg(c) {
  const hairBack =
    c.style === 'long' || c.style === 'bob'
      ? `<path d="M27 56c0-26 15-41 37-41s37 15 37 41v${c.style === 'long' ? '36c-6 4-11 0-12-7l-2-27H41l-2 27c-1 7-6 11-12 7Z' : '22c-6 2-10-2-11-8l-2-20H43l-2 20c-1 6-5 10-11 8Z'}" fill="${c.hair}"/>`
      : '';

  let hairFront = '';
  if (c.style === 'short' || c.style === 'bun' || c.style === 'beard') {
    const baseHair = `<path d="M36 48c1-13 8-24 20-24h16c12 0 19 11 20 24-5-6-9-8-14-11-9 5-26 5-34 2-3 2-6 5-8 9Z" fill="${c.hair}"/>`;
    hairFront =
      c.style === 'bun'
        ? `<circle cx="64" cy="14" r="10" fill="${c.hair}"/><circle cx="64" cy="14" r="4" fill="${c.accent}" opacity=".8"/>${baseHair}`
        : baseHair;
  } else if (c.style === 'long' || c.style === 'bob') {
    hairFront = `<path d="M36 48c0-16 12-28 28-28s28 12 28 28c-6-8-12-12-19-15-11 7-25 7-37 15Z" fill="${c.hair}"/><path d="M36 48c-1 9 0 15 2 21 2-8 2-13 2-17Z" fill="${c.hair}"/><path d="M92 48c1 9 0 15-2 21-2-8-2-13-2-17Z" fill="${c.hair}"/>`;
  } else if (c.style === 'duppi') {
    hairFront = `<path d="M37 43c1-14 10-25 27-25s26 11 27 25Z" fill="${c.accent}"/><path d="M37 43h54l-2 7H39Z" fill="${c.shirt}" opacity=".9"/><g fill="${c.shirt}" opacity=".75"><rect x="48" y="28" width="4" height="4" transform="rotate(45 50 30)"/><rect x="62" y="24" width="4" height="4" transform="rotate(45 64 26)"/><rect x="76" y="28" width="4" height="4" transform="rotate(45 78 30)"/><rect x="56" y="35" width="3" height="3" transform="rotate(45 57.5 36.5)"/><rect x="69" y="35" width="3" height="3" transform="rotate(45 70.5 36.5)"/></g>`;
  } else if (c.style === 'curly') {
    hairFront = `<g fill="${c.hair}"><circle cx="46" cy="34" r="12"/><circle cx="62" cy="26" r="13"/><circle cx="80" cy="32" r="12"/><circle cx="90" cy="45" r="8"/><circle cx="38" cy="46" r="8"/></g>`;
  } else if (c.style === 'cap') {
    hairFront = `<path d="M36 44c1-15 10-26 28-26s27 11 28 26Z" fill="${c.accent}"/><path d="M35 43h58v6H35Z" fill="${c.shirt}"/><path d="M70 48h31c2 0 3 2 2 4-3 5-12 6-20 5-6-1-10-4-13-9Z" fill="${c.shirt}"/><circle cx="64" cy="20" r="3" fill="${c.shirt}"/>`;
  }

  const glasses = c.glasses
    ? `<g fill="none" stroke="#1A1512" stroke-width="2.6"><rect x="43" y="51" width="19" height="14" rx="5" fill="rgba(255,255,255,.18)"/><rect x="67" y="51" width="19" height="14" rx="5" fill="rgba(255,255,255,.18)"/><path d="M62 57h5M81 56l6-2M43 56l-6-2"/></g>`
    : '';
  const moustache = c.moustache
    ? `<path d="M51 71c4-4 9-3 13 1 4-4 9-5 13-1-4 4-9 4-13 2-4 2-9 2-13-2Z" fill="${c.hair}"/>`
    : '';
  const beard = c.style === 'beard'
    ? `<path d="M41 66c1 15 8 29 23 35 15-6 22-20 23-35-4 11-11 17-23 17s-19-6-23-17Z" fill="${c.hair}"/>`
    : '';
  const earring = c.earring
    ? `<circle cx="92" cy="68" r="3.4" fill="${c.accent}" stroke="#5A3A00" stroke-width="1.2"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <rect width="128" height="128" fill="${c.bg}"/>
    <path d="M0 0h64L32 32 0 24Z" fill="${c.bg2}" opacity=".55"/>
    <path d="M128 128H64l32-32 32 8Z" fill="${c.bg2}" opacity=".6"/>
    <path d="M108 6l18 18-18 18-18-18Z" fill="#fff" opacity=".12"/>
    <path d="M14 94l14 14-14 14-14-14Z" fill="#fff" opacity=".1"/>
    ${hairBack}
    <path d="M16 128c3-20 17-33 36-38l12 15 12-15c19 5 33 18 36 38Z" fill="${c.shirt}"/>
    <path d="M52 91 64 108 76 91l-6-4H58Z" fill="${c.accent}" opacity=".9"/>
    <rect x="54" y="75" width="20" height="21" rx="6" fill="${c.skinDark}"/>
    <circle cx="37" cy="60" r="7" fill="${c.skinDark}"/>
    <circle cx="91" cy="60" r="7" fill="${c.skinDark}"/>
    <path d="M40 45 50 28h28l10 17v19l-10 17-14 9-14-9-10-17Z" fill="${c.skin}"/>
    <path d="M78 28h0l10 17v19l-10 17-14 9V28Z" fill="${c.skinDark}" opacity=".14"/>
    ${hairFront}
    <path d="M47 50c4-2 8-2 12 0M69 50c4-2 8-2 12 0" stroke="${c.hair}" stroke-width="2.6" stroke-linecap="round" fill="none"/>
    <ellipse cx="53" cy="59" rx="3.2" ry="3.9" fill="#1F1A17"/>
    <ellipse cx="75" cy="59" rx="3.2" ry="3.9" fill="#1F1A17"/>
    <circle cx="54" cy="58" r="1" fill="#fff"/><circle cx="76" cy="58" r="1" fill="#fff"/>
    <path d="m64 59-3 10 4 1 2-1Z" fill="${c.skinDark}"/>
    ${beard}
    ${moustache}
    <path d="M56 76q8 6 16 0" stroke="#7E3528" stroke-width="2.6" stroke-linecap="round" fill="none"/>
    ${glasses}
    ${earring}
  </svg>`;
}

export const PRESET_COUNT = Math.min(CONFIG.profile.presetCount, PRESETS.length);

const presetUrls = Array.from({ length: PRESET_COUNT }, (_, i) => {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(presetSvg(PRESETS[i]))}`;
});

export function presetAvatarUrl(index) {
  const i = ((Number(index) || 0) % PRESET_COUNT + PRESET_COUNT) % PRESET_COUNT;
  return presetUrls[i];
}

/** Profil rasmi havolasini (preset:N yoki data:image/...) xavfsiz rasm URLiga aylantiradi. */
export function avatarSrc(ref) {
  if (typeof ref === 'string') {
    const match = ref.match(/^preset:(\d+)$/);
    if (match) return presetAvatarUrl(Number(match[1]));
    if (ref.startsWith('data:image/')) return ref;
  }
  return presetUrls[0];
}
