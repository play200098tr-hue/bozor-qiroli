// Bozor Qiroli — barcha sozlanadigan qiymatlar shu bitta faylda.
// Bu fayl ham server (Node), ham mijoz (Vite) tomonidan import qilinadi.

export const CONFIG = {
  profile: {
    firstNameMin: 2,
    firstNameMax: 20,
    lastNameMin: 2,
    lastNameMax: 24,
    // 128x128 JPEG data-URL uchun yetarli chegara (base64 bilan)
    photoMaxDataUrl: 60000,
    presetCount: 8,
    storageKey: 'bozor_qiroli_profil_v1',
    sessionKey: 'bozor_qiroli_xona_sessiyasi_v1',
  },

  room: {
    minPlayers: 2,
    maxPlayers: 4,
    playerChoices: [2, 3, 4],
    nameMin: 3,
    nameMax: 28,
    codeLength: 4,
    // I va O harflari kodda ishlatilmaydi (0/1 bilan adashtirmaslik uchun)
    codeAlphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    passwordMin: 4,
    passwordMax: 24,
    reconnectGraceMs: 60000,
    chatMaxLength: 160,
    chatHistoryLimit: 60,
    chatMinIntervalMs: 350,
    roomsListLimit: 60,
    maxRooms: 150,
    offlineNoticeCooldownMs: 15000,
    botNames: [
      'Aziz Bot',
      'Dilnoza Bot',
      'Jasur Bot',
      'Malika Bot',
      'Botir Bot',
      'Zilola Bot',
      'Otabek Bot',
      'Nodira Bot',
    ],
  },

  network: {
    requestTimeoutMs: 8000,
    reconnectDelayMs: 500,
    reconnectDelayMaxMs: 3000,
  },

  // 2-bosqich: 3D bozor ko‘chasi va birgalikdagi harakat.
  world: {
    // Devorlarning ichki chegaralari (metr). O‘yinchi radiusi hisobga olinadi.
    bounds: { minX: -15.4, maxX: 15.4, minZ: -26.4, maxZ: 26.4 },
    playerRadius: 0.55,
    moveSpeed: 5.6,
    botSpeed: 2.05,
    // Server har necha ms da harakatni hisoblab, holatni tarqatadi
    serverTickMs: 50,
    // Mijoz har necha ms da kirishni yuboradi
    inputSendMs: 66,
    // Kirish kelmay qolsa, server shu ms dan keyin o‘yinchini to‘xtatadi
    inputTimeoutMs: 320,
    // Bir vaqtning o‘zida ruxsat etilgan kirish xabarlari (flood himoyasi)
    maxInputsPerSecond: 45,
    spawnPoints: [
      { x: 0, z: 9.4 },
      { x: -2.3, z: 10.6 },
      { x: 2.3, z: 10.6 },
      { x: 0, z: 12.0 },
    ],
    // Botlar favvora atrofida shu nuqtalar bo‘ylab sayr qiladi
    botWaypoints: [
      { x: 0, z: 5.3 },
      { x: 3.7, z: 3.7 },
      { x: 5.3, z: 0 },
      { x: 3.7, z: -3.7 },
      { x: 0, z: -5.3 },
      { x: -3.7, z: -3.7 },
      { x: -5.3, z: 0 },
      { x: -3.7, z: 3.7 },
    ],
    botArriveRadius: 0.22,
    camera: {
      distance: 14.2,
      minDistance: 9.5,
      maxDistance: 18,
      pitch: 0.6,
      minPitch: 0.36,
      maxPitch: 0.95,
      lookHeight: 1.5,
      lookAhead: 1.9,
      followSharpness: 7.5,
      rotateSpeed: 0.0052,
      zoomSpeed: 0.012,
    },
    labelVisibleDistance: 34,
    // Mijozda harakatni yumshatish (server baribir asosiy hisoblanadi)
    reconcileDeadband: 0.35,
    reconcileSharpness: 4.5,
    reconcileSnapDistance: 1.8,
    remoteLerpSharpness: 11,
  },
};

export default CONFIG;
