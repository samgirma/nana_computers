import { Link, useLocation } from "@tanstack/react-router";
import { LayoutGrid, Bell, Phone, MapPin, ShieldCheck, ShoppingCart } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatar } from "@/components/UserAvatar";
import { useLocale } from "@/providers/locale";
import { isTelegramMiniApp } from "@/lib/telegram";
import { useSettings, DEFAULT_SETTINGS } from "@/hooks/use-settings";
import { useSession } from "@/hooks/use-session";
import { useNotifications } from "@/hooks/use-notifications";
import { useCart } from "@/hooks/use-cart";
import { useDmUnreadCount } from "@/hooks/use-dm";

export function Nav() {
  const { t } = useLocale();
  const location = useLocation();
  const { data: s = DEFAULT_SETTINGS } = useSettings();
  const { data: session } = useSession();
  const { unreadCount: stockUnread } = useNotifications();
  const { data: dmUnread = 0 } = useDmUnreadCount();
  const unreadCount = stockUnread + dmUnread;
  const { totalCount: cartCount } = useCart();
  const isAdmin = Boolean(session?.isAdmin);
  const inTelegram = isTelegramMiniApp();

  // Admin route renders its own native app header & floating pill dock
  if (location.pathname.startsWith("/admin")) {
    return null;
  }

  const mapLabel = s.shopMapAddress || s.location;

  return (
    <>
      {/* Telegram Mini App & Mobile native top bar */}
      <div
        className={`sticky top-0 z-50 flex w-full items-center justify-between border-b border-border/60 bg-background/90 px-4 py-2.5 backdrop-blur-lg ${
          inTelegram ? "" : "md:hidden"
        }`}
      >
        <Link to="/" className="font-display text-lg tracking-wide">
          Nano<span className="text-gradient-brand"> Computech</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-2.5 py-1 text-[11px] font-semibold text-primary-foreground active:scale-95 transition-transform"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </Link>
          )}
          <UserAvatar size="sm" />
        </div>
      </div>

      {/* Desktop top nav (when outside Telegram) */}
      {!inTelegram && (
        <header className="fixed top-0 z-50 hidden w-full md:block">
          <div className="mx-auto mt-4 flex max-w-7xl items-center justify-between rounded-full glass px-6 py-3">
            <Link to="/" className="font-display text-xl tracking-wide">
              Nano<span className="text-gradient-brand"> Computech</span>
            </Link>
            <nav className="flex items-center gap-8 text-sm">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
              >
                <LayoutGrid className="h-4 w-4" />
                {t("nav.catalog")}
              </Link>
              <Link
                to="/notifications"
                className="relative inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
              >
                <Bell className="h-4 w-4" />
                Notifications
                {unreadCount > 0 && (
                  <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>
              <Link
                to="/cart"
                className="relative inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
              >
                <ShoppingCart className="h-4 w-4" />
                Cart
                {cartCount > 0 && (
                  <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                    {cartCount > 9 ? "9+" : cartCount}
                  </span>
                )}
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
              >
                <Phone className="h-4 w-4" />
                {t("nav.contact")}
              </Link>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 font-medium text-brand hover:opacity-80 transition-opacity"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Admin
                </Link>
              )}
              {s.shopGoogleMapUrl && (
                <a
                  href={s.shopGoogleMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-muted-foreground hover:text-brand transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{mapLabel}</span>
                </a>
              )}
            </nav>
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <UserAvatar size="sm" />
            </div>
          </div>
        </header>
      )}

      {/* Floating pill glass bottom dock (Telegram Mini App & mobile) */}
      <nav
        aria-label="Store Navigation"
        className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full glass border border-border px-2 py-1.5 shadow-elegant ${
          inTelegram ? "" : "md:hidden"
        }`}
      >
        <DockLink
          to="/"
          active={location.pathname === "/" || location.pathname === "/catalog"}
          icon={<LayoutGrid className="h-5 w-5" />}
          label={t("nav.catalog")}
        />
        <DockLink
          to="/cart"
          active={location.pathname === "/cart"}
          icon={
            <span className="relative">
              <ShoppingCart className="h-5 w-5" />
              {cartCount > 0 && (
                <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold text-white">
                  {cartCount > 9 ? "9+" : cartCount}
                </span>
              )}
            </span>
          }
          label="Cart"
        />
        <DockLink
          to="/notifications"
          active={location.pathname === "/notifications"}
          icon={
            <span className="relative">
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </span>
          }
          label="Alerts"
        />
        <DockLink
          to="/contact"
          active={location.pathname === "/contact"}
          icon={<Phone className="h-5 w-5" />}
          label={t("nav.contact")}
        />
        {isAdmin && (
          <DockLink
            to="/admin"
            active={location.pathname.startsWith("/admin")}
            icon={<ShieldCheck className="h-5 w-5" />}
            label="Admin"
          />
        )}
      </nav>
    </>
  );
}

function DockLink({
  to,
  active,
  icon,
  label,
}: {
  to: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      to={to}
      className={`flex flex-col items-center gap-0.5 rounded-full px-3.5 py-1.5 text-[10px] font-medium transition-all active:scale-95 sm:px-4 ${
        active ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
}
