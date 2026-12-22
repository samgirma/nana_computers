import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { env } from "@/lib/env";

export interface Settings {
  siteName: string;
  whatsappNumber: string;
  callNumber1: string;
  callNumber2: string;
  telegramHandle: string;
  adminTelegramUsername: string;
  adminUsername: string;
  inquiryTemplate: string;
  currency: string;
  miniAppUrl: string;
  contactEmail: string;
  facebookUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
  location: string;
  businessHours: string;
  shopGoogleMapUrl: string;
  shopMapAddress: string;
}

export const DEFAULT_SETTINGS: Settings = {
  siteName: "Nano Computech",
  whatsappNumber: "",
  callNumber1: "",
  callNumber2: "",
  telegramHandle: env.TELEGRAM_BOT_USERNAME || "NanocomputechBot",
  adminTelegramUsername: "Code_Architect01",
  adminUsername: "Code_Architect01",
  inquiryTemplate:
    "Hi! I am interested in {title} listed at {price} {currency}. Is it still available?",
  currency: "ETB",
  miniAppUrl: "",
  contactEmail: "",
  facebookUrl: "",
  instagramUrl: "",
  tiktokUrl: "",
  youtubeUrl: "",
  location: "",
  businessHours: "",
  shopGoogleMapUrl: "",
  shopMapAddress: "",
};

async function fetchSettings(): Promise<Settings> {
  const json = await apiFetch<{ data?: Partial<Settings> }>("/api/shop-settings");
  return { ...DEFAULT_SETTINGS, ...json.data };
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: fetchSettings,
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}
