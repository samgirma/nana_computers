import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";

export interface TelegramSession {
  authenticated: boolean;
  isAdmin: boolean;
  user: {
    id: number;
    firstName?: string;
    lastName?: string;
    username?: string;
    photoUrl?: string;
  } | null;
}

const DEFAULT_SESSION: TelegramSession = {
  authenticated: false,
  isAdmin: false,
  user: null,
};

export function useSession() {
  return useQuery({
    queryKey: ["telegram-session"],
    queryFn: async () => {
      try {
        return await apiFetch<TelegramSession>("/api/session");
      } catch {
        return DEFAULT_SESSION;
      }
    },
    staleTime: 60 * 1000,
    retry: false,
    placeholderData: DEFAULT_SESSION,
  });
}
