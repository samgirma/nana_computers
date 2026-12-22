import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { z } from "zod";
import {
  Bell,
  CheckCheck,
  Sparkles,
  Package,
  AlertCircle,
  ArrowRight,
  Loader2,
  MessageSquare,
  Send,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import { useNotifications } from "@/hooks/use-notifications";
import { useShopperDm, useDmUnreadCount } from "@/hooks/use-dm";
import { formatPrice } from "@/lib/api/properties";

const searchSchema = z.object({
  tab: z.enum(["stock", "dm"]).optional(),
});

export const Route = createFileRoute("/notifications")({
  validateSearch: searchSchema,
  component: NotificationsPage,
});

function NotificationsPage() {
  const { tab: searchTab } = Route.useSearch();
  const navigate = useNavigate();
  const activeTab = searchTab === "dm" ? "dm" : "stock";

  const { notifications, unreadCount, isRead, markRead, markAllRead, isLoading } =
    useNotifications();
  const { data: dmUnread = 0 } = useDmUnreadCount();

  const setTab = (next: "stock" | "dm") => {
    navigate({ to: "/notifications", search: { tab: next }, replace: true });
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground pb-28">
      <Nav />
      <main className="mx-auto max-w-3xl px-4 pt-5 md:pt-28">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-brand">Nano Computech</p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold">Alerts & Messages</h1>
          </div>

          {activeTab === "stock" && unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium hover:bg-accent active:scale-95"
            >
              <CheckCheck className="h-3.5 w-3.5 text-brand" />
              Mark all read
            </button>
          )}
        </div>

        {/* Two Tabs: New Stock vs DM with Admin */}
        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setTab("stock")}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition-colors ${
              activeTab === "stock"
                ? "bg-gradient-brand text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Package className="h-4 w-4" />
            <span>New Stock</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-background/20 px-1.5 py-0.5 text-[10px]">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab("dm")}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition-colors ${
              activeTab === "dm"
                ? "bg-gradient-brand text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>DM with Admin</span>
            {dmUnread > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] text-white">
                {dmUnread}
              </span>
            )}
          </button>
        </div>

        {activeTab === "stock" ? (
          isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-brand" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <Bell className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              <h2 className="font-display text-lg font-semibold">No new stock alerts yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                New arrivals, featured drops, and stock updates will appear here.
              </p>
              <Link
                to="/"
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-brand px-5 py-2 text-xs font-semibold text-primary-foreground"
              >
                Browse Catalog <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((item) => {
                const read = isRead(item.id);
                const Icon =
                  item.type === "FEATURED"
                    ? Sparkles
                    : item.type === "STOCK_UPDATE"
                      ? AlertCircle
                      : Package;

                return (
                  <Link
                    key={item.id}
                    to="/property/$id"
                    params={{ id: item.productId }}
                    onClick={() => markRead(item.id)}
                    className={`flex items-center gap-4 rounded-2xl border p-4 transition-colors hover:bg-accent/40 ${
                      read
                        ? "border-border bg-card/70 opacity-80"
                        : "border-brand/30 bg-card shadow-sm"
                    }`}
                  >
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Icon className="h-5 w-5 text-brand" />
                      )}
                      {!read && (
                        <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-card" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold text-foreground">
                          {item.title}
                        </h3>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.body}</p>
                    </div>

                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                );
              })}
            </div>
          )
        ) : (
          <ShopperDmPanel />
        )}
      </main>
    </div>
  );
}

function ShopperDmPanel() {
  const { messages, isLoading, sendMessage, isSending } = useShopperDm(true);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;
    setDraft("");
    await sendMessage({ message: text });
  };

  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card overflow-hidden">
      <div className="max-h-[58vh] min-h-[300px] overflow-y-auto p-4 space-y-3">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-brand" />
          </div>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center">
            <MessageSquare className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">Start a conversation with Nano Computech</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tap Inquire on any product or send a message below.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isShopper = m.senderRole === "SHOPPER";
            return (
              <div key={m.id} className={`flex ${isShopper ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[82%] rounded-2xl p-3 text-xs sm:text-sm ${
                    isShopper
                      ? "bg-gradient-brand text-primary-foreground rounded-br-sm"
                      : "bg-muted text-foreground rounded-bl-sm"
                  }`}
                >
                  {m.productImage && (
                    <img
                      src={m.productImage}
                      alt={m.productTitle || "Product"}
                      className="mb-2 h-36 w-full rounded-xl object-cover"
                    />
                  )}
                  {m.productTitle && (
                    <p className="mb-1 text-[11px] font-semibold opacity-90">
                      {m.productTitle}
                      {m.productPrice ? ` · ${formatPrice(m.productPrice)}` : ""}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap break-words">{m.message}</p>
                  <p className="mt-1 text-[10px] opacity-70 text-right">
                    {isShopper ? "You" : "Admin"} ·{" "}
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border p-3 bg-background/60">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message Admin..."
          className="flex-1 rounded-full border border-border bg-card px-4 py-2 text-sm outline-none focus:border-brand"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isSending}
          className="grid h-9 w-9 shrink-0 place-content-center rounded-full bg-gradient-brand text-primary-foreground disabled:opacity-50 active:scale-95"
        >
          {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </div>
  );
}
