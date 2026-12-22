import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Star, Flame, Sparkles, Tag, Send, Plus, Check, Loader2 } from "lucide-react";
import type { Property } from "@/lib/api/properties";
import { formatPrice } from "@/lib/api/properties";
import { useLocale } from "@/providers/locale";
import { useSettings, DEFAULT_SETTINGS } from "@/hooks/use-settings";
import { useCart } from "@/hooks/use-cart";
import { sendProductDmInquiry } from "@/hooks/use-dm";

export function PropertyCard({ p }: { p: Property; index?: number }) {
  const { t } = useLocale();
  const navigate = useNavigate();
  const { data: settings = DEFAULT_SETTINGS } = useSettings();
  const { addItem, isInCart } = useCart();
  const [sending, setSending] = useState(false);
  const inCart = isInCart(p.id);

  const isBestSeller = p.isBestSeller || p.priority === "BEST_SELLER";
  const isTopPriority = p.priority === "TOP_PRIORITY" || p.isFeatured;
  const isHotDeal =
    p.isHotDeal || p.priority === "HOT_DEAL" || (p.discountPercent && p.discountPercent >= 10);
  const hasDiscount =
    (p.originalPrice && p.originalPrice > p.price) || (p.discountPercent && p.discountPercent > 0);

  const glowClass = isBestSeller
    ? "priority-gold-glow card-light-sweep"
    : isTopPriority
      ? "priority-cyan-glow card-light-sweep"
      : isHotDeal
        ? "priority-hot-glow card-light-sweep"
        : "";

  const handleInquire = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (sending) return;
    setSending(true);
    try {
      await sendProductDmInquiry(
        {
          title: p.title,
          price: p.price,
          currency: settings.currency || "ETB",
          imageUrl: p.hero,
        },
        settings.inquiryTemplate,
      );
      navigate({ to: "/notifications", search: { tab: "dm" } });
    } catch {
      navigate({ to: "/notifications", search: { tab: "dm" } });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={`group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-elegant transition-transform duration-150 active:scale-[0.98] hover:border-brand/60 ${glowClass}`}
    >
      <Link to="/property/$id" params={{ id: p.id }} className="flex flex-1 flex-col min-w-0">
        <div className="relative aspect-square overflow-hidden bg-muted">
          <img
            src={p.hero}
            alt={p.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />

          {(p.badge || isBestSeller || isTopPriority || hasDiscount) && (
            <div className="absolute right-2 top-2 z-10">
              {isBestSeller && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-950 shadow-sm">
                  <Star className="h-2.5 w-2.5 fill-amber-950" />
                  {p.badge || "Best"}
                </span>
              )}

              {!isBestSeller && isTopPriority && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                  <Sparkles className="h-2.5 w-2.5 fill-white" />
                  {p.badge || "Top"}
                </span>
              )}

              {!isBestSeller && !isTopPriority && hasDiscount && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-red-500 via-rose-500 to-orange-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                  <Flame className="h-2.5 w-2.5 fill-white" />
                  {p.discountPercent ? `-${p.discountPercent}%` : p.badge || "Deal"}
                </span>
              )}

              {!isBestSeller && !isTopPriority && !hasDiscount && p.badge && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                  <Tag className="h-2.5 w-2.5" />
                  {p.badge}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3.5 min-w-0">
          <div className="min-w-0">
            <p className="truncate text-[10px] uppercase tracking-widest text-muted-foreground">
              {p.brand || p.category}
            </p>
            <h3 className="mt-0.5 text-xs sm:text-sm font-medium text-foreground line-clamp-2 leading-snug">
              {p.title}
            </h3>
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-1.5 min-w-0">
            <div className="min-w-0">
              {p.originalPrice && p.originalPrice > p.price && (
                <span className="block truncate text-[10px] text-muted-foreground line-through">
                  {formatPrice(p.originalPrice)}
                </span>
              )}
              <span className="block truncate font-display text-sm sm:text-base font-bold text-gradient-brand">
                {formatPrice(p.price)}
              </span>
            </div>

            <span
              className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-medium ${
                p.inStock ? "text-green-500" : "text-red-500"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${p.inStock ? "bg-green-500" : "bg-red-500"}`}
              />
              {p.inStock ? t("property.inStock") : t("property.outOfStock")}
            </span>
          </div>
        </div>
      </Link>

      <div className="flex items-center gap-1.5 px-2.5 pb-2.5 sm:px-3.5 sm:pb-3.5">
        <button
          type="button"
          disabled={sending}
          onClick={handleInquire}
          className="flex flex-1 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-brand px-2.5 py-2 text-[11px] sm:text-xs font-semibold text-primary-foreground shadow-sm transition-transform active:scale-95 hover:opacity-90 disabled:opacity-60"
        >
          {sending ? (
            <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
          ) : (
            <Send className="h-3 w-3 shrink-0" />
          )}
          <span className="truncate">Inquire</span>
        </button>
        <button
          type="button"
          aria-label="Add to cart"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            addItem({
              id: p.id,
              title: p.title,
              price: p.price,
              currency: settings.currency || "ETB",
              imageUrl: p.hero,
              category: p.category,
            });
          }}
          className={`grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-content-center rounded-xl border transition-all active:scale-90 ${
            inCart
              ? "border-brand bg-brand/15 text-brand"
              : "border-border bg-background/70 text-foreground hover:bg-accent"
          }`}
        >
          {inCart ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function PropertyCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="aspect-square animate-pulse bg-muted" />
      <div className="space-y-2 p-3">
        <div className="h-2.5 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
