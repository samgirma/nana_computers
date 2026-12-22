export const env = {
  API_URL: (import.meta.env.VITE_API_URL || "").replace(/\/$/, ""),
  SITE_URL: (import.meta.env.VITE_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "https://nanocomputech.com")).replace(/\/$/, ""),
  TELEGRAM_BOT_USERNAME: import.meta.env.VITE_TELEGRAM_BOT_USERNAME || "NanocomputechBot",
} as const;

export const SITE_URL = env.SITE_URL;

export const absoluteUrl = (path: string) =>
  path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
