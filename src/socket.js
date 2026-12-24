import { io } from 'socket.io-client';
import { CONFIG } from '../config.js';

export const socket = io({
  autoConnect: true,
  reconnection: true,
  reconnectionDelay: CONFIG.network.reconnectDelayMs,
  reconnectionDelayMax: CONFIG.network.reconnectDelayMaxMs,
  timeout: CONFIG.network.requestTimeoutMs,
});

export function makeError(code, message) {
  const error = new Error(message);
  error.code = code;
  error.userMessage = message;
  return error;
}

/** Serverga so‘rov yuboradi va {ok:true,...} javobini qaytaradi, xatoni rad etadi. */
export function request(event, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!socket.connected) {
      reject(makeError('OFFLINE', 'Internet aloqasi yo‘q. Ulanishni tekshirib, qayta urinib ko‘ring.'));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(makeError('TIMEOUT', 'Server javob bermadi. Qayta urinib ko‘ring.'));
    }, CONFIG.network.requestTimeoutMs);

    socket.emit(event, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (response && response.ok) {
        resolve(response);
      } else {
        const err = response && response.error;
        reject(
          makeError(
            (err && err.code) || 'UNKNOWN',
            (err && err.message) || 'Noma’lum xatolik yuz berdi. Qayta urinib ko‘ring.'
          )
        );
      }
    });
  });
}
