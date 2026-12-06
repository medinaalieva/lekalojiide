export const LEGAL_PENDING_STATUS = "Реквизиты уточняются до коммерческого запуска";

export const LEGAL_CONFIG = {
  brandName: "LEKALO ZHIIDE",
  jurisdiction: "Кыргызская Республика",
  city: "г. Бишкек",
  support: {
    email: "admin@lekalojiide.com",
    phone: LEGAL_PENDING_STATUS,
    hours: "Пн–Пт, 10:00 – 19:00 (KGT / UTC+6)",
  },
  seller: {
    isVerifiedForLaunch: false,
    legalName: LEGAL_PENDING_STATUS,
    inn: LEGAL_PENDING_STATUS,
    okpo: LEGAL_PENDING_STATUS,
    legalAddress: LEGAL_PENDING_STATUS,
    bankDetails: LEGAL_PENDING_STATUS,
  },
  routes: {
    terms: "/terms",
    privacy: "/privacy",
    returns: "/returns",
    delivery: "/delivery",
    contacts: "/contacts",
  },
} as const;
