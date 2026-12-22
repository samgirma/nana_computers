import { useQuery } from "@tanstack/react-query";
import { useState, useCallback, useEffect } from "react";
import { apiFetch } from "@/lib/api/client";

export interface StoreNotification {
  id: string;
  title: string;
  body: string;
  type: "FEATURED" | "NEW_ARRIVAL" | "STOCK_UPDATE";
  productId: string;
  imageUrl?: string;
  createdAt: string;
}

const READ_STORAGE_KEY = "nano_read_notifications";

function getStoredReadIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useNotifications() {
  const [readIds, setReadIds] = useState<string[]>([]);

  useEffect(() => {
    setReadIds(getStoredReadIds());
  }, []);

  const query = useQuery({
    queryKey: ["store-notifications"],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ data?: StoreNotification[] }>("/api/notifications/feed");
        return res.data || [];
      } catch {
        return [];
      }
    },
    staleTime: 60 * 1000,
    placeholderData: [],
  });

  const notifications = query.data || [];

  const markRead = useCallback((id: string) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-200);
      try {
        localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const markAllRead = useCallback(() => {
    const allIds = notifications.map((n) => n.id);
    setReadIds((prev) => {
      const next = Array.from(new Set([...prev, ...allIds])).slice(-200);
      try {
        localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [notifications]);

  const isRead = useCallback((id: string) => readIds.includes(id), [readIds]);
  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;

  return {
    notifications,
    unreadCount,
    isRead,
    markRead,
    markAllRead,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
