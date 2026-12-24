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

  // 6-bosqich: doimiy hisoblar, tangalar, reyting va Moda uyi.
  account: {
    usernameMin: 3,
    usernameMax: 20,
    passwordMin: 6,
    passwordMax: 64,
    sessionDays: 30,
    tokenStorageKey: 'bozor_qiroli_hisob_tokeni_v1',
    leaderboardLimit: 50,
    // O'yin oxirida server beradigan tanga va reyting ballari (o'rin bo'yicha).
    // Bir kishi faqat botlarga qarshi o'ynasa, "kam" mukofot beriladi.
    rewards: {
      coins: [50, 30, 18, 10],
      lowCoins: [6, 4, 2, 1],
      rating: [100, 65, 40, 20],
      lowRating: [6, 4, 2, 1],
    },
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
      // Shift Lock: yelka ortidan yaqinroq kamera va sichqoncha bilan burish
      mouseSensitivity: 0.0024,
      shiftDistance: 4.9,
      shiftMinDistance: 3.6,
      shiftMaxDistance: 7.2,
      shiftPitch: 0.34,
      shiftMinPitch: 0.12,
      shiftMaxPitch: 0.7,
      shiftLookHeight: 1.62,
      shiftLookAhead: 0.5,
      shiftShoulder: 0.72,
      cameraRadius: 0.3,
      cameraMinHeight: 0.62,
    },
    labelVisibleDistance: 34,
    // Mijozda harakatni yumshatish (server baribir asosiy hisoblanadi)
    reconcileDeadband: 0.35,
    reconcileSharpness: 4.5,
    reconcileSnapDistance: 1.8,
    remoteLerpSharpness: 11,
  },

  // 3-bosqich: auktsion, tokchalar, narxlar, xaridorlar, 7 kunlik musobaqa.
  market: {
    days: 7,
    // Bir kun davomiyligi (ms). Testlarda server options orqali qisqartirish mumkin.
    dayDurationMs: 45000,
    startingMoney: 1200,
    lotSize: 5,
    shelfCapacity: 12,
    stockCapacity: 40,
    // Har kuni auktsionda mavjud umumiy miqdor (dona)
    dailyAuctionUnits: 25,
    products: [
      { key: 'spice', name: 'Ziravorlar', basePrice: 24, auctionBase: 14, color: '#f09a1f' },
      { key: 'fruit', name: 'Mevalar', basePrice: 18, auctionBase: 10, color: '#ff6b3f' },
      { key: 'textile', name: 'Matolar', basePrice: 34, auctionBase: 20, color: '#2fa8a0' },
      { key: 'bakery', name: 'Nonlar', basePrice: 16, auctionBase: 9, color: '#d99738' },
    ],
    priceMinFactor: 0.55,
    priceMaxFactor: 1.8,
    auctionPoint: { x: 4.8, z: 6.8, radius: 3.35, hw: 1.02, hd: 0.68 },
    stallIndices: [4, 5, 6, 7],
    stallInteractRadius: 3.5,
    customers: {
      // Kun davomiyligiga qarab avtomatik moslashadi (kuniga ~18 xaridor)
      perDay: 18,
      minSpawnMs: 350,
      maxSpawnMs: 1800,
      maxActive: 9,
      walkSpeed: 2.9,
      buyMs: 1150,
      buyQtyMin: 1,
      buyQtyMax: 3,
    },
  },
};

export default CONFIG;
