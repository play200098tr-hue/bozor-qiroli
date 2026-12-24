import { CONFIG } from '../config.js';
import { avatarSrc } from './avatars.js';
import { charLength } from './dom.js';

const KEY = CONFIG.profile.storageKey;
const SESSION_KEY = CONFIG.profile.sessionKey;
const PRESET_RE = /^preset:(\d+)$/;
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function validAvatarRef(avatar) {
  if (typeof avatar !== 'string') return false;
  const m = avatar.match(PRESET_RE);
  if (m) return Number(m[1]) < CONFIG.profile.presetCount;
  return PHOTO_RE.test(avatar) && avatar.length <= CONFIG.profile.photoMaxDataUrl;
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return null;
    const firstName = String(p.firstName ?? '').trim();
    const lastName = String(p.lastName ?? '').trim();
    if (!firstName || !lastName || !validAvatarRef(p.avatar)) return null;
    return { firstName, lastName, avatar: p.avatar };
  } catch {
    return null;
  }
}

export function saveProfile(profile) {
  const clean = {
    firstName: String(profile.firstName ?? '').trim().replace(/\s+/g, ' '),
    lastName: String(profile.lastName ?? '').trim().replace(/\s+/g, ' '),
    avatar: validAvatarRef(profile.avatar) ? profile.avatar : 'preset:0',
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(clean));
  } catch {
    // Ba’zi brauzerlarda xotira to‘lgan bo‘lishi mumkin — o‘yin davom etadi.
  }
  return clean;
}

export function getSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || typeof s.code !== 'string' || typeof s.token !== 'string') return null;
    if (!/^[A-Z]{4}$/.test(s.code) || !s.token) return null;
    return { code: s.code, token: s.token, playerId: s.playerId || null };
  } catch {
    return null;
  }
}

export function setSession(session) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // e’tiborsiz
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // e’tiborsiz
  }
}

const NAME_RE = /^[\p{L}][\p{L}'’‘ʻʼ -]*$/u;

/** Mijoz tomondagi darhol tekshiruv (yakuniy qaror serverda). */
export function validateProfileFields(firstNameRaw, lastNameRaw) {
  const errors = {};
  const firstName = String(firstNameRaw ?? '').trim().replace(/\s+/g, ' ');
  const lastName = String(lastNameRaw ?? '').trim().replace(/\s+/g, ' ');

  if (charLength(firstName) < CONFIG.profile.firstNameMin) {
    errors.firstName = 'Ism kamida 2 ta harfdan iborat bo‘lishi kerak.';
  } else if (charLength(firstName) > CONFIG.profile.firstNameMax) {
    errors.firstName = `Ism ${CONFIG.profile.firstNameMax} ta belgidan oshmasligi kerak.`;
  } else if (!NAME_RE.test(firstName)) {
    errors.firstName = 'Ismda faqat harflar, bo‘sh joy, apostrof yoki chiziqcha bo‘lsin.';
  }

  if (charLength(lastName) < CONFIG.profile.lastNameMin) {
    errors.lastName = 'Familiya kamida 2 ta harfdan iborat bo‘lishi kerak.';
  } else if (charLength(lastName) > CONFIG.profile.lastNameMax) {
    errors.lastName = `Familiya ${CONFIG.profile.lastNameMax} ta belgidan oshmasligi kerak.`;
  } else if (!NAME_RE.test(lastName)) {
    errors.lastName = 'Familiyada faqat harflar, bo‘sh joy, apostrof yoki chiziqcha bo‘lsin.';
  }

  return { errors, firstName, lastName };
}

function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_DECODE'));
    img.src = url;
  });
}

/**
 * Galereya yoki kameradan olingan rasmni markazdan kvadrat qilib kesib,
 * 128x128 JPEG data-URL ga keltiradi (telefonda bajariladi).
 */
export async function imageFileToAvatar(file) {
  if (!file) throw new Error('Fayl tanlanmadi.');
  if (typeof file.type === 'string' && file.type && !file.type.startsWith('image/')) {
    throw new Error('Faqat rasm faylini tanlang.');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Rasm hajmi juda katta. 25 MB dan kichik rasm tanlang.');
  }

  let source = null;
  let objectUrl = null;
  try {
    if (typeof createImageBitmap === 'function') {
      try {
        source = await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch {
        source = null;
      }
    }
    if (!source) {
      objectUrl = URL.createObjectURL(file);
      source = await loadImageFromUrl(objectUrl);
    }

    const width = source.width || source.naturalWidth;
    const height = source.height || source.naturalHeight;
    if (!width || !height) throw new Error('IMAGE_EMPTY');

    const side = Math.min(width, height);
    const sx = (width - side) / 2;
    const sy = (height - side) / 2;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_UNSUPPORTED');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff6e5';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    if (dataUrl.length > CONFIG.profile.photoMaxDataUrl) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    }
    if (dataUrl.length > CONFIG.profile.photoMaxDataUrl) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.55);
    }
    if (dataUrl.length > CONFIG.profile.photoMaxDataUrl) {
      throw new Error('IMAGE_TOO_LARGE');
    }
    if (!PHOTO_RE.test(dataUrl)) throw new Error('IMAGE_ENCODE');
    return dataUrl;
  } catch (error) {
    if (
      error &&
      ['IMAGE_DECODE', 'IMAGE_EMPTY', 'CANVAS_UNSUPPORTED', 'IMAGE_TOO_LARGE', 'IMAGE_ENCODE'].includes(
        error.message
      )
    ) {
      throw new Error('Rasmni o‘qib bo‘lmadi. Boshqa rasm tanlab, qayta urinib ko‘ring.');
    }
    throw new Error('Rasmni o‘qib bo‘lmadi. Boshqa rasm tanlab, qayta urinib ko‘ring.');
  } finally {
    if (source && typeof source.close === 'function') {
      try {
        source.close();
      } catch {
        // e’tiborsiz
      }
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

const TOKEN_KEY = CONFIG.account.tokenStorageKey;

/** 6-bosqich: hisob sessiyasi tokeni (faqat shu qurilmada saqlanadi). */
export function loadAccountToken() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    return typeof token === 'string' && token.length >= 20 ? token : '';
  } catch {
    return '';
  }
}

export function saveAccountToken(token) {
  try {
    if (typeof token === 'string' && token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ba’zi brauzerlarda xotira yopiq bo‘lishi mumkin
  }
}

export function clearAccountToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // e’tiborsiz
  }
}

export function profileAvatar(profile) {
  return avatarSrc(profile?.avatar);
}
