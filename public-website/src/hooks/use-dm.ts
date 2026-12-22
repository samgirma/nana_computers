import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { buildInquiryMessage } from "@/lib/telegram";

export interface DmMessage {
  id: string;
  shopperId: string;
  shopperName: string;
  shopperUsername: string;
  senderRole: "SHOPPER" | "ADMIN";
  productTitle?: string | null;
  productImage?: string | null;
  productPrice?: number | null;
  message: string;
  createdAt: string;
}

export interface DmThread {
  shopperId: string;
  shopperName: string;
  shopperUsername: string;
  lastMessage: string;
  lastProductTitle?: string | null;
  lastMessageAt: string;
  unreadCount: number;
}

export function useDmUnreadCount() {
  return useQuery({
    queryKey: ["dm-unread"],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ unreadCount: number }>("/api/dm/unread");
        return res.unreadCount || 0;
      } catch {
        return 0;
      }
    },
    refetchInterval: 10000,
    staleTime: 5000,
  });
}

export function useShopperDm(enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["shopper-dm"],
    queryFn: async () => {
      const res = await apiFetch<{ data: DmMessage[] }>("/api/dm/messages");
      queryClient.invalidateQueries({ queryKey: ["dm-unread"] });
      return res.data || [];
    },
    enabled,
    refetchInterval: enabled ? 5000 : false,
  });

  const sendMutation = useMutation({
    mutationFn: (payload: {
      message: string;
      productTitle?: string;
      productImage?: string;
      productPrice?: number;
    }) =>
      apiFetch<{ data: DmMessage }>("/api/dm/messages", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopper-dm"] });
      queryClient.invalidateQueries({ queryKey: ["dm-unread"] });
    },
  });

  return {
    messages: query.data || [],
    isLoading: query.isLoading,
    sendMessage: sendMutation.mutateAsync,
    isSending: sendMutation.isPending,
  };
}

export async function sendProductDmInquiry(
  product: { title: string; price: number; currency?: string; imageUrl?: string },
  template?: string,
) {
  const caption = buildInquiryMessage(template, {
    title: product.title,
    price: product.price,
    currency: product.currency,
  });

  return apiFetch<{ data: DmMessage }>("/api/dm/messages", {
    method: "POST",
    body: JSON.stringify({
      message: caption,
      productTitle: product.title,
      productImage: product.imageUrl || undefined,
      productPrice: product.price,
    }),
  });
}

export function useAdminDmThreads() {
  return useQuery({
    queryKey: ["admin-dm-threads"],
    queryFn: async () => {
      const res = await apiFetch<{ data: DmThread[] }>("/api/dm/threads");
      return res.data || [];
    },
    refetchInterval: 6000,
  });
}

export function useAdminDmThread(shopperId: string | null) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["admin-dm-thread", shopperId],
    queryFn: async () => {
      const res = await apiFetch<{ data: DmMessage[] }>(`/api/dm/threads/${shopperId}`);
      queryClient.invalidateQueries({ queryKey: ["admin-dm-threads"] });
      queryClient.invalidateQueries({ queryKey: ["dm-unread"] });
      return res.data || [];
    },
    enabled: Boolean(shopperId),
    refetchInterval: shopperId ? 5000 : false,
  });

  const replyMutation = useMutation({
    mutationFn: (message: string) =>
      apiFetch<{ data: DmMessage }>(`/api/dm/threads/${shopperId}/reply`, {
        method: "POST",
        body: JSON.stringify({ message }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-dm-thread", shopperId] });
      queryClient.invalidateQueries({ queryKey: ["admin-dm-threads"] });
    },
  });

  return {
    messages: query.data || [],
    isLoading: query.isLoading,
    sendReply: replyMutation.mutateAsync,
    isSending: replyMutation.isPending,
  };
}
