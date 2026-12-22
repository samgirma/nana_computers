export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: Record<string, unknown>;
  version: string;
  platform: string;
  colorScheme: "light" | "dark";
  themeParams: {
    bg_color?: string;
    text_color?: string;
    hint_color?: string;
    link_color?: string;
    button_color?: string;
    button_text_color?: string;
    secondary_bg_color?: string;
    header_bg_color?: string;
    section_bg_color?: string;
  };
  headerColor: string;
  backgroundColor: string;
  isExpanded: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  startParam?: string;
  ready: () => void;
  expand: () => void;
  close: () => void;
  sendData: (data: string) => void;
  switchInlineQuery: (query: string, choose_chat_types?: string[]) => void;
  openLink: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink: (url: string) => void;
  showConfirm: (message: string, callback?: (confirmed: boolean) => void) => void;
  showAlert: (message: string, callback?: () => void) => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
  on?: (eventType: string, callback: () => void) => void;
  off?: (eventType: string, callback: () => void) => void;
  MainButton: {
    text: string;
    color: string;
    textColor: string;
    isVisible: boolean;
    isActive: boolean;
    isProgressVisible: boolean;
    setText: (text: string) => void;
    onClick: (callback: () => void) => void;
    offClick: (callback: () => void) => void;
    show: () => void;
    hide: () => void;
    enable: () => void;
    disable: () => void;
    showProgress: (leaveActive?: boolean) => void;
    hideProgress: () => void;
  };
  user?: {
    id: number;
    is_bot?: boolean;
    first_name: string;
    last_name?: string;
    username?: string;
    language_code?: string;
    is_premium?: boolean;
    photo_url?: string;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | undefined {
  if (typeof window === "undefined") return undefined;
  return window.Telegram?.WebApp;
}

export function isTelegramMiniApp(): boolean {
  if (typeof window === "undefined") return false;
  const tg = window.Telegram?.WebApp;
  return Boolean(tg && tg.initData && tg.initData.length > 0);
}

/**
 * Returns raw Telegram Mini App `initData` for server verification.
 * Falls back to `VITE_DEV_INIT_DATA` ONLY in local `vite dev` mode.
 */
export function getTelegramInitData(): string {
  const tgInitData = getTelegramWebApp()?.initData;
  if (tgInitData) return tgInitData;
  if (import.meta.env.DEV && import.meta.env.VITE_DEV_INIT_DATA) {
    return String(import.meta.env.VITE_DEV_INIT_DATA);
  }
  return "";
}

export function getStartParam(): string | null {
  if (typeof window === "undefined") return null;
  const tg = window.Telegram?.WebApp;
  if (tg?.startParam) return tg.startParam;

  const params = new URLSearchParams(window.location.search);
  return params.get("startapp");
}

export function applyTelegramThemeParams(tg?: TelegramWebApp): void {
  if (typeof document === "undefined" || !tg) return;
  const root = document.documentElement;
  const tp = tg.themeParams || {};

  if (tg.colorScheme === "light" || tg.colorScheme === "dark") {
    root.classList.remove("light", "dark");
    root.classList.add(tg.colorScheme);
    root.style.colorScheme = tg.colorScheme;
  }

  const map: Record<string, string | undefined> = {
    "--tg-theme-bg-color": tp.bg_color,
    "--tg-theme-text-color": tp.text_color,
    "--tg-theme-hint-color": tp.hint_color,
    "--tg-theme-link-color": tp.link_color,
    "--tg-theme-button-color": tp.button_color,
    "--tg-theme-button-text-color": tp.button_text_color,
    "--tg-theme-secondary-bg-color": tp.secondary_bg_color,
    "--background": tp.bg_color,
    "--foreground": tp.text_color,
    "--muted-foreground": tp.hint_color,
    "--primary": tp.button_color,
    "--primary-foreground": tp.button_text_color,
    "--card": tp.secondary_bg_color,
    "--secondary": tp.secondary_bg_color,
  };

  for (const [cssVar, value] of Object.entries(map)) {
    if (value) {
      root.style.setProperty(cssVar, value);
    }
  }
}

export function buildInquiryMessage(
  template: string | undefined,
  product: { id?: string; title: string; price: number; currency?: string; imageUrl?: string },
): string {
  const currency = product.currency || "ETB";
  const formattedPrice = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(product.price);

  const tpl =
    template ||
    "Hi! I am interested in {title} listed at {price} {currency}. Is it still available?";

  let caption = tpl
    .replace(/\s*\(ID:\s*\{id\}\)/gi, "")
    .replace(/\{id\}/g, "")
    .replace(/\{title\}/g, product.title)
    .replace(/\{price\}/g, formattedPrice)
    .replace(/\{currency\}/g, currency)
    .replace(/\{imageUrl\}/g, product.imageUrl || "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (product.imageUrl && !caption.includes(product.imageUrl)) {
    return `${product.imageUrl}\n\n${caption}`;
  }

  return caption;
}

export function openTelegramInquiry(
  adminUsername: string,
  product: { id?: string; title: string; price: number; currency?: string; imageUrl?: string },
  template?: string,
): void {
  const cleanUser = adminUsername.replace(/^@/, "").trim();
  if (!cleanUser) return;

  const text = buildInquiryMessage(template, product);
  const url = `https://t.me/${cleanUser}?text=${encodeURIComponent(text)}`;
  const tg = getTelegramWebApp();

  if (tg && typeof tg.openTelegramLink === "function" && tg.initData) {
    tg.openTelegramLink(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export function openTelegramCartInquiry(
  adminUsername: string,
  items: Array<{ title: string; price: number; currency?: string; quantity: number; imageUrl?: string }>,
  defaultCurrency = "ETB",
): void {
  const cleanUser = adminUsername.replace(/^@/, "").trim();
  if (!cleanUser || items.length === 0) return;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const lines = items.map((item, idx) => {
    const cur = item.currency || defaultCurrency;
    const photo = item.imageUrl ? `${item.imageUrl}\n` : "";
    return `${idx + 1}. ${photo}${item.title} × ${item.quantity} — ${fmt(item.price * item.quantity)} ${cur}`;
  });

  const text = `Hi! I would like to inquire about these items from Nano Computech:\n\n${lines.join(
    "\n\n",
  )}\n\nEstimated Total: ${fmt(total)} ${defaultCurrency}`;

  const url = `https://t.me/${cleanUser}?text=${encodeURIComponent(text)}`;
  const tg = getTelegramWebApp();

  if (tg && typeof tg.openTelegramLink === "function" && tg.initData) {
    tg.openTelegramLink(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
