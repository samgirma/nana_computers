import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ShoppingCart, Plus, Minus, Trash2, Send, ArrowRight, Loader2 } from "lucide-react";
import { Nav } from "@/components/Nav";
import { useCart } from "@/hooks/use-cart";
import { useSettings, DEFAULT_SETTINGS } from "@/hooks/use-settings";
import { formatPrice } from "@/lib/api/properties";
import { apiFetch } from "@/lib/api/client";

export const Route = createFileRoute("/cart")({
  component: CartPage,
});

function CartPage() {
  const navigate = useNavigate();
  const { items, totalCount, totalPrice, updateQuantity, removeItem, clearCart } = useCart();
  const { data: settings = DEFAULT_SETTINGS } = useSettings();
  const [sending, setSending] = useState(false);

  const handleInquireAll = async () => {
    if (items.length === 0 || sending) return;
    setSending(true);
    try {
      const currency = settings.currency || "ETB";
      const fmt = (n: number) =>
        new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
      const summaryLines = items.map(
        (item, idx) =>
          `${idx + 1}. ${item.title} × ${item.quantity} — ${fmt(item.price * item.quantity)} ${
            item.currency || currency
          }`,
      );
      const message = `Hi! I would like to inquire about these items:\n\n${summaryLines.join(
        "\n",
      )}\n\nEstimated Total: ${fmt(totalPrice)} ${currency}`;

      await apiFetch("/api/dm/messages", {
        method: "POST",
        body: JSON.stringify({
          message,
          productTitle:
            items.length === 1 ? items[0].title : `${items[0].title} (+${items.length - 1} more)`,
          productImage: items[0]?.imageUrl || undefined,
          productPrice: totalPrice,
        }),
      });

      clearCart();
      navigate({ to: "/notifications", search: { tab: "dm" } });
    } catch {
      navigate({ to: "/notifications", search: { tab: "dm" } });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground pb-28">
      <Nav />
      <main className="mx-auto max-w-3xl px-4 pt-5 md:pt-28">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-brand">Nano Computech</p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold">
              Your Cart{" "}
              {totalCount > 0 && (
                <span className="text-base font-normal text-muted-foreground">({totalCount})</span>
              )}
            </h1>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-destructive active:scale-95"
            >
              Clear
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center">
            <ShoppingCart className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
            <h2 className="font-display text-xl font-semibold">Your cart is empty</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Tap the + button on any product in the catalog to collect items and inquire together.
            </p>
            <Link
              to="/"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-brand px-5 py-2.5 text-xs font-semibold text-primary-foreground active:scale-95"
            >
              Browse Catalog <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
              >
                <Link
                  to="/property/$id"
                  params={{ id: item.id }}
                  className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted"
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    to="/property/$id"
                    params={{ id: item.id }}
                    className="block truncate text-sm font-semibold hover:text-brand"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">{item.category}</p>
                  <p className="mt-1 font-display text-sm font-bold text-gradient-brand">
                    {formatPrice(item.price * item.quantity)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => updateQuantity(item.id, -1)}
                    className="grid h-7 w-7 place-content-center rounded-full border border-border bg-background active:scale-90"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-5 text-center text-xs font-semibold">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => updateQuantity(item.id, 1)}
                    className="grid h-7 w-7 place-content-center rounded-full border border-border bg-background active:scale-90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove item"
                    onClick={() => removeItem(item.id)}
                    className="ml-1 grid h-7 w-7 place-content-center rounded-full text-muted-foreground hover:text-destructive active:scale-90"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <div className="mt-5 rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Estimated Total ({totalCount} items)</span>
                <span className="font-display text-xl font-bold text-gradient-brand">
                  {formatPrice(totalPrice)}
                </span>
              </div>
              <button
                type="button"
                disabled={sending}
                onClick={handleInquireAll}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Inquire Admin ({totalCount} items)
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
