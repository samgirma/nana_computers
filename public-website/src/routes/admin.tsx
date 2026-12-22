import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  Plus,
  Pencil,
  Archive,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Settings as SettingsIcon,
  Package,
  ShieldAlert,
  ArrowLeft,
  Star,
  Loader2,
  X,
  Activity,
  Boxes,
  Layers,
  Eye,
  MessageSquare,
  RefreshCw,
  Store,
  Search,
  Send,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Upload,
  ChevronDown,
  Check,
  Tag,
  Smartphone,
  Laptop,
  Headphones,
  Watch,
  Monitor,
} from "lucide-react";
import { PRODUCT_OPTIONS, FIELD_LABELS } from "@/config/productOptions";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useSession } from "@/hooks/use-session";
import { UserAvatar } from "@/components/UserAvatar";
import { useSettings, DEFAULT_SETTINGS, type Settings } from "@/hooks/use-settings";
import { useDmUnreadCount, useAdminDmThreads, useAdminDmThread } from "@/hooks/use-dm";
import { useDebounce } from "@/hooks/use-debounce";
import { apiFetch } from "@/lib/api/client";
import { fetchCategories, formatPrice, type Category } from "@/lib/api/properties";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

interface AdminProduct {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  categoryId: string;
  brand: string;
  imageUrl: string;
  images: string[];
  inStock: boolean;
  stockQuantity: number;
  isActive: boolean;
  status: string;
  isFeatured: boolean;
  attributes?: Record<string, unknown>;
}

interface StockStats {
  updatedAt: string;
  stockSummary: {
    totalProducts: number;
    activeProducts: number;
    inStockProducts: number;
    outOfStockProducts: number;
    archivedProducts: number;
    totalUnitsInStock: number;
    totalCategories: number;
  };
  engagement: {
    totalViews: number;
    totalInquiries: number;
    totalDms?: number;
    totalDmThreads?: number;
    unreadDms?: number;
    totalShoppers?: number;
    totalBotVisits?: number;
  };
  recentShoppers?: Array<{
    telegramId: string;
    firstName: string;
    lastName: string;
    username: string;
    visitsCount: number;
    lastSeenAt: string;
  }>;
  stockDistribution: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  categoryBreakdown: Array<{
    name: string;
    products: number;
    stockUnits: number;
    views: number;
    inquiries: number;
  }>;
  topProducts: Array<{
    id: string;
    title: string;
    price: number;
    stockQuantity: number;
    viewsCount: number;
    inquiryClicks: number;
    category: string;
  }>;
  recentProducts: Array<{
    id: string;
    title: string;
    status: string;
    stockQuantity: number;
    updatedAt: string;
  }>;
}

const MAX_IMAGES = 5;

function compressImage(file: File): Promise<File> {
  return new Promise((resolve) => {
    if (!file.type.startsWith("image/")) return resolve(file);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1200;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(file);
          const ext = blob.type === "image/webp" ? "webp" : file.name.split(".").pop() || "jpg";
          const name = file.name.replace(/\.[^.]+$/, "") + "." + ext;
          resolve(new File([blob], name, { type: blob.type || `image/${ext}` }));
        },
        "image/webp",
        0.8,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

interface ProductFormState {
  title: string;
  price: string;
  originalPrice: string;
  currency: string;
  categoryId: string;
  brand: string;
  description: string;
  priority: string;
  stockQuantity: string;
  inStock: boolean;
  featured: boolean;
  attributes: Record<string, unknown>;
}

const EMPTY_FORM: ProductFormState = {
  title: "",
  price: "",
  originalPrice: "",
  currency: "ETB",
  categoryId: "",
  brand: "",
  description: "",
  priority: "NORMAL",
  stockQuantity: "1",
  inStock: true,
  featured: false,
  attributes: {},
};

type AdminTab = "monitor" | "products" | "dm" | "settings";

function AdminPage() {
  const { data: session, isLoading: sessionLoading } = useSession();
  const { data: dmUnread = 0 } = useDmUnreadCount();
  const [tab, setTab] = useState<AdminTab>("monitor");
  const [catalogSubTab, setCatalogSubTab] = useState<"products" | "categories">("products");
  const [createProductTrigger, setCreateProductTrigger] = useState(0);
  const [createCategoryTrigger, setCreateCategoryTrigger] = useState(0);
  const [fabOpen, setFabOpen] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);

  if (sessionLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-brand" />
      </div>
    );
  }

  if (!session?.isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-4 inline-flex rounded-full bg-destructive/10 p-4 text-destructive">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="font-display text-2xl font-semibold">Admin Access Required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {session?.authenticated
              ? "Your Telegram account is not in the Nano Computech admin allowlist."
              : "Open this Mini App from an authorized Telegram admin account."}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Catalog
          </Link>
        </div>
      </div>
    );
  }

  const headerTitle =
    tab === "monitor"
      ? "Stock & Users Monitor"
      : tab === "products"
        ? catalogSubTab === "categories"
          ? "Categories"
          : "Products"
        : tab === "dm"
          ? "Customer DMs"
          : "Store Settings";

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground pb-28">
      {/* Sticky native top app bar */}
      <header className="sticky top-0 z-50 border-b border-border/70 bg-background/90 backdrop-blur-lg">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
              Nano Computech Admin
            </p>
            <h1 className="truncate font-display text-xl font-semibold leading-tight">
              {headerTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <UserAvatar size="sm" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4">
        {tab === "monitor" && <StockMonitorPanel />}
        {tab === "products" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1">
              <button
                type="button"
                onClick={() => setCatalogSubTab("products")}
                className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                  catalogSubTab === "products"
                    ? "bg-gradient-brand text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Products
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab("categories")}
                className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                  catalogSubTab === "categories"
                    ? "bg-gradient-brand text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Categories
              </button>
            </div>

            {catalogSubTab === "products" ? (
              <ProductsAdminPanel
                createTrigger={createProductTrigger}
                onModalChange={setIsFormOpen}
              />
            ) : (
              <CategoriesAdminPanel
                createTrigger={createCategoryTrigger}
                onModalChange={setIsFormOpen}
              />
            )}
          </div>
        )}
        {tab === "dm" && <AdminDmInboxPanel />}
        {tab === "settings" && <ShopSettingsPanel />}
      </main>

      {/* Floating '+' Action Button at bottom-right just above navbar (hidden when modal form is open) */}
      {!isFormOpen && (
        <div className="fixed bottom-20 right-4 z-50 flex flex-col items-end gap-2">
          {fabOpen && (
            <div className="flex flex-col items-stretch gap-1 rounded-2xl border border-border bg-card/95 p-1.5 shadow-elegant backdrop-blur-xl min-w-[140px]">
              <button
                type="button"
                onClick={() => {
                  setFabOpen(false);
                  setTab("products");
                  setCatalogSubTab("products");
                  setCreateProductTrigger((n) => n + 1);
                }}
                className="rounded-xl px-4 py-2.5 text-left text-xs font-bold text-foreground hover:bg-accent active:scale-95 transition-all"
              >
                Products
              </button>
              <div className="h-px w-full bg-border" />
              <button
                type="button"
                onClick={() => {
                  setFabOpen(false);
                  setTab("products");
                  setCatalogSubTab("categories");
                  setCreateCategoryTrigger((n) => n + 1);
                }}
                className="rounded-xl px-4 py-2.5 text-left text-xs font-bold text-foreground hover:bg-accent active:scale-95 transition-all"
              >
                Categories
              </button>
            </div>
          )}
          <button
            type="button"
            aria-label="Quick Add Menu"
            onClick={() => setFabOpen((o) => !o)}
            className={`grid h-12 w-12 place-content-center rounded-full bg-gradient-brand text-primary-foreground shadow-lg transition-transform active:scale-90 ${
              fabOpen ? "rotate-45" : ""
            }`}
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Floating pill glass bottom dock (hidden when modal form is open) */}
      {!isFormOpen && (
        <nav
          aria-label="Admin Navigation"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-full glass border border-border px-1.5 py-1.5 shadow-elegant sm:gap-1 sm:px-2"
        >
          <BottomTabButton
            active={tab === "monitor"}
            onClick={() => setTab("monitor")}
            icon={<Activity className="h-5 w-5" />}
            label="Monitor"
          />
          <BottomTabButton
            active={tab === "products"}
            onClick={() => setTab("products")}
            icon={<Package className="h-5 w-5" />}
            label="Products"
          />
          <BottomTabButton
            active={tab === "dm"}
            onClick={() => setTab("dm")}
            icon={
              <span className="relative">
                <MessageSquare className="h-5 w-5" />
                {dmUnread > 0 && (
                  <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold text-white">
                    {dmUnread > 9 ? "9+" : dmUnread}
                  </span>
                )}
              </span>
            }
            label="DM"
          />
          <BottomTabButton
            active={tab === "settings"}
            onClick={() => setTab("settings")}
            icon={<SettingsIcon className="h-5 w-5" />}
            label="Settings"
          />
          <Link
            to="/"
            className="flex flex-col items-center justify-center gap-0.5 rounded-full px-3 py-1.5 text-[10px] font-medium text-muted-foreground transition-all hover:text-foreground active:scale-95 sm:px-4"
          >
            <Store className="h-5 w-5" />
            <span>Shop</span>
          </Link>
        </nav>
      )}
    </div>
  );
}

function BottomTabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-0.5 rounded-full px-3.5 py-1.5 text-[10px] font-medium transition-all active:scale-95 sm:px-4 ${
        active ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function StockMonitorPanel() {
  const [section, setSection] = useState<"overview" | "charts" | "activity">("overview");
  const { data, isLoading, isFetching, refetch, error } = useQuery({
    queryKey: ["admin-system-stats"],
    queryFn: async () => {
      const res = await apiFetch<{ data: StockStats }>("/api/admin/system-stats");
      return res.data;
    },
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-brand" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-5 text-sm text-destructive">
        Failed to load live stock & user metrics: {(error as Error)?.message || "Unknown error"}
      </div>
    );
  }

  const pieData = data.stockDistribution.filter((d) => d.value > 0);
  const topChartData = data.topProducts.map((p) => ({
    name: p.title.length > 14 ? `${p.title.slice(0, 14)}…` : p.title,
    Views: p.viewsCount,
    Inquiries: p.inquiryClicks,
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
          <span>Live DB · {new Date(data.updatedAt).toLocaleTimeString()}</span>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium active:scale-95"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Segmented control */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-card p-1">
        {(
          [
            { id: "overview", label: "Stock & Pie" },
            { id: "charts", label: "Bar Charts" },
            { id: "activity", label: "User Activity" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`rounded-xl py-2 text-xs font-medium transition-colors ${
              section === item.id
                ? "bg-gradient-brand text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {section === "overview" && (
        <div className="space-y-4">
          {/* 2x2 Stock & User Engagement KPI Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">Total Products</span>
                <Package className="h-4 w-4 shrink-0 text-brand" />
              </div>
              <p className="mt-2 truncate font-display text-xl font-semibold">
                {data.stockSummary.totalProducts}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {data.stockSummary.inStockProducts} in stock · {data.stockSummary.outOfStockProducts} out
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">Stock Units</span>
                <Boxes className="h-4 w-4 shrink-0 text-green-500" />
              </div>
              <p className="mt-2 truncate font-display text-xl font-semibold">
                {data.stockSummary.totalUnitsInStock.toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                Across {data.stockSummary.totalCategories} categories
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">Shoppers</span>
                <Eye className="h-4 w-4 shrink-0 text-cyan-400" />
              </div>
              <p className="mt-2 truncate font-display text-xl font-semibold">
                {(data.engagement.totalShoppers ?? 0).toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {(data.engagement.totalBotVisits ?? 0).toLocaleString()} opens · {data.engagement.totalViews.toLocaleString()} views
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">DM Inquiries</span>
                <MessageSquare className="h-4 w-4 shrink-0 text-amber-400" />
              </div>
              <p className="mt-2 truncate font-display text-xl font-semibold">
                {(data.engagement.totalDms ?? data.engagement.totalInquiries).toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {data.engagement.totalDmThreads ?? 0} chats · {data.engagement.unreadDms ?? 0} unread
              </p>
            </div>
          </div>

          {/* Stock Status Pie Chart */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-2 font-display text-sm font-semibold">Stock Status Distribution</h2>
            {pieData.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">No stock records yet.</p>
            ) : (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_auto]">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {pieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--card)",
                          borderColor: "var(--border)",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="flex flex-wrap justify-center gap-3 sm:flex-col sm:justify-start">
                  {data.stockDistribution.map((item) => (
                    <div key={item.name} className="flex items-center gap-2 text-xs">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-muted-foreground">{item.name}:</span>
                      <span className="font-semibold">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {section === "charts" && (
        <div className="space-y-4">
          {/* Category Stock Bar Chart */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold">Stock & Products by Category</h2>
              <Layers className="h-4 w-4 text-brand" />
            </div>
            {data.categoryBreakdown.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">No categories found.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.categoryBreakdown} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.4} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="products" name="Products" fill="#1878B4" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="stockUnits" name="Stock Units" fill="#22c55e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Shopper Views vs Inquiries Bar Chart */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-3 font-display text-sm font-semibold">
              User Engagement (Top Products)
            </h2>
            {topChartData.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">No engagement data yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.4} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="Views" fill="#22B8E6" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Inquiries" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {section === "activity" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-3 font-display text-sm font-semibold">Recent Bot Shoppers</h2>
            {!data.recentShoppers || data.recentShoppers.length === 0 ? (
              <p className="text-xs text-muted-foreground">No shoppers recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.recentShoppers.map((u) => {
                  const fullName = [u.firstName, u.lastName].filter(Boolean).join(" ") || "Telegram User";
                  return (
                    <div
                      key={u.telegramId}
                      className="flex items-center justify-between gap-3 border-b border-border/50 pb-2 last:border-0 last:pb-0 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{fullName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {u.username ? `@${u.username}` : `ID ${u.telegramId}`}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold text-cyan-400">{u.visitsCount} opens</p>
                        <p className="text-[10px] text-muted-foreground">
                          {new Date(u.lastSeenAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-3 font-display text-sm font-semibold">Top Engaged Products</h2>
            {data.topProducts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No engagement data yet.</p>
            ) : (
              <div className="space-y-3">
                {data.topProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 border-b border-border/50 pb-2.5 last:border-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.title}</p>
                      <p className="truncate text-muted-foreground">
                        {p.category} · {formatPrice(p.price)} · Stock: {p.stockQuantity}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold text-brand">{p.inquiryClicks} DM</p>
                      <p className="text-muted-foreground">{p.viewsCount} views</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-3 font-display text-sm font-semibold">Recent Stock Updates</h2>
            {data.recentProducts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No recent stock updates.</p>
            ) : (
              <div className="space-y-3">
                {data.recentProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 border-b border-border/50 pb-2.5 last:border-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.title}</p>
                      <p className="truncate text-muted-foreground">
                        {p.status} · Stock: {p.stockQuantity}
                      </p>
                    </div>
                    <span className="shrink-0 text-muted-foreground">
                      {new Date(p.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ProductsAdminPanel({
  createTrigger,
  onModalChange,
}: {
  createTrigger: number;
  onModalChange?: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    onModalChange?.(isModalOpen);
    return () => onModalChange?.(false);
  }, [isModalOpen, onModalChange]);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [showFieldDropdown, setShowFieldDropdown] = useState<string | null>(null);
  const [customMode, setCustomMode] = useState<string | null>(null);
  const [customValue, setCustomValue] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 250);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [filter, setFilter] = useState<"all" | "in_stock" | "out" | "archived">("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, categoryFilter, filter]);

  const { data: productPage, isLoading, isFetching } = useQuery({
    queryKey: ["admin-products", page, debouncedSearch, categoryFilter, filter],
    queryFn: async () => {
      const qs = new URLSearchParams({
        includeArchived: "true",
        page: String(page),
        limit: "12",
        statusFilter: filter,
      });
      if (debouncedSearch.trim()) qs.set("q", debouncedSearch.trim());
      if (categoryFilter !== "All") qs.set("category", categoryFilter);
      return apiFetch<{
        data: AdminProduct[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/products?${qs.toString()}`);
    },
    placeholderData: keepPreviousData,
  });

  const products = productPage?.data || [];
  const pagination = productPage?.pagination || { page: 1, limit: 12, total: 0, totalPages: 1 };

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories"],
    queryFn: fetchCategories,
  });

  useEffect(() => {
    if (createTrigger > 0) {
      setEditingProduct(null);
      setExistingImages([]);
      setNewFiles([]);
      setNewPreviews([]);
      setImageUrlInput("");
      setStep(1);
      setFieldErrors({});
      setShowCategoryDropdown(false);
      setCategorySearch("");
      setShowFieldDropdown(null);
      setCustomMode(null);
      setForm({ ...EMPTY_FORM, categoryId: categories[0]?.id || "" });
      setErrorMsg(null);
      setIsModalOpen(true);
    }
  }, [createTrigger, categories]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    queryClient.invalidateQueries({ queryKey: ["admin-system-stats"] });
    queryClient.invalidateQueries({ queryKey: ["properties"] });
  };

  const toggleMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiFetch(`/api/products/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidateAll,
  });

  const hardDeleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/products/${id}?hard=true`, { method: "DELETE" }),
    onSuccess: invalidateAll,
  });

  const totalImagesCount = existingImages.length + newFiles.length;

  const handleFilesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const remaining = MAX_IMAGES - totalImagesCount;
    if (remaining <= 0 || files.length === 0) return;
    setCompressing(true);
    try {
      const capped = files.slice(0, remaining);
      const compressed = await Promise.all(capped.map(compressImage));
      const previews = compressed.map((f) => URL.createObjectURL(f));
      setNewFiles((prev) => [...prev, ...compressed]);
      setNewPreviews((prev) => [...prev, ...previews]);
    } finally {
      setCompressing(false);
    }
  };

  const addImageUrl = () => {
    const url = imageUrlInput.trim();
    if (!url || totalImagesCount >= MAX_IMAGES) return;
    setExistingImages((prev) => [...prev, url]);
    setImageUrlInput("");
  };

  const removeExistingImage = (idx: number) => {
    setExistingImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const removeNewImage = (idx: number) => {
    setNewFiles((prev) => prev.filter((_, i) => i !== idx));
    setNewPreviews((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const endpoint = editingProduct ? `/api/products/${editingProduct.id}` : "/api/products";
      const method = editingProduct ? "PATCH" : "POST";

      const mergedAttributes: Record<string, unknown> = {
        ...form.attributes,
        priority: form.priority || "NORMAL",
        ...(form.originalPrice ? { originalPrice: Number(form.originalPrice) } : {}),
      };
      if (!form.originalPrice) {
        delete mergedAttributes.originalPrice;
      }

      if (newFiles.length > 0) {
        const fd = new FormData();
        fd.append("title", form.title.trim());
        fd.append("price", String(Number(form.price)));
        fd.append("currency", form.currency.trim() || "ETB");
        if (form.categoryId || categories[0]?.id) {
          fd.append("categoryId", form.categoryId || categories[0].id);
        }
        fd.append("brand", form.brand.trim());
        fd.append("description", form.description.trim());
        fd.append("stockQuantity", String(Math.max(0, parseInt(form.stockQuantity, 10) || 0)));
        fd.append("inStock", String(form.inStock));
        fd.append("featured", String(form.featured));
        fd.append("attributes", JSON.stringify(mergedAttributes));
        fd.append("existingImages", JSON.stringify(existingImages));
        newFiles.forEach((file) => fd.append("images", file));
        return apiFetch(endpoint, { method, body: fd });
      }

      const payload = {
        title: form.title.trim(),
        price: Number(form.price),
        currency: form.currency.trim() || "ETB",
        categoryId: form.categoryId || categories[0]?.id,
        brand: form.brand.trim(),
        description: form.description.trim(),
        existingImages,
        images: existingImages,
        attributes: mergedAttributes,
        stockQuantity: Math.max(0, parseInt(form.stockQuantity, 10) || 0),
        inStock: form.inStock,
        featured: form.featured,
      };

      return apiFetch(endpoint, {
        method,
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      invalidateAll();
      setIsModalOpen(false);
      setEditingProduct(null);
      setExistingImages([]);
      setNewFiles([]);
      setNewPreviews([]);
      setImageUrlInput("");
      setForm(EMPTY_FORM);
      setErrorMsg(null);
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  const openEdit = (p: AdminProduct) => {
    const attrs = p.attributes && typeof p.attributes === "object" ? p.attributes : {};
    setEditingProduct(p);
    setExistingImages(
      Array.isArray(p.images) && p.images.length > 0
        ? p.images.slice(0, MAX_IMAGES)
        : p.imageUrl
          ? [p.imageUrl]
          : [],
    );
    setNewFiles([]);
    setNewPreviews([]);
    setImageUrlInput("");
    setForm({
      title: p.title,
      price: String(p.price),
      originalPrice: attrs.originalPrice ? String(attrs.originalPrice) : "",
      currency: p.currency || "ETB",
      categoryId: p.categoryId || categories[0]?.id || "",
      brand: p.brand || "",
      description: p.description || "",
      priority: String(attrs.priority || "NORMAL"),
      stockQuantity: String(p.stockQuantity ?? 1),
      inStock: p.inStock,
      featured: p.isFeatured,
      attributes: attrs,
    });
    setStep(1);
    setFieldErrors({});
    setShowCategoryDropdown(false);
    setCategorySearch("");
    setShowFieldDropdown(null);
    setCustomMode(null);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const selectedCategory = categories.find((c) => c.id === form.categoryId);
  const schemaRules = selectedCategory?.schemaRules || [];

  const clearFieldError = (key: string) =>
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const isPresent = (value: unknown) => value !== undefined && value !== null && value !== "";

  const validateStep1 = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = "Product title is required";
    if (!isPresent(form.price) || Number.isNaN(Number(form.price)) || Number(form.price) <= 0) {
      errs.price = "Price must be a number greater than 0";
    }
    if (!form.categoryId) errs.categoryId = "Please select a category";
    if (
      !isPresent(form.stockQuantity) ||
      !Number.isInteger(Number(form.stockQuantity)) ||
      Number(form.stockQuantity) < 0
    ) {
      errs.stockQuantity = "Stock quantity must be 0 or more";
    }
    if (
      isPresent(form.originalPrice) &&
      (Number.isNaN(Number(form.originalPrice)) || Number(form.originalPrice) <= 0)
    ) {
      errs.originalPrice = "Original price must be greater than 0";
    }
    return errs;
  };

  const validateStep2 = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    for (const rule of schemaRules) {
      const label = FIELD_LABELS[rule.field] || rule.field;
      const value =
        rule.field === "brand" ? form.brand || form.attributes.brand : form.attributes[rule.field];
      const present = isPresent(value);
      if (rule.required && !present) {
        errs[`attr.${rule.field}`] = `${label} is required`;
        continue;
      }
      if (present && rule.type === "number" && Number.isNaN(Number(value))) {
        errs[`attr.${rule.field}`] = `${label} must be a valid number`;
      }
    }
    return errs;
  };

  const getFieldOptions = (fieldName: string): string[] => {
    const catName = selectedCategory?.name?.toUpperCase() || "";
    const catOptions = PRODUCT_OPTIONS[catName];
    if (!catOptions) {
      const rule = schemaRules.find((r) => r.field === fieldName);
      return Array.isArray(rule?.options) ? rule.options : [];
    }
    const options = catOptions[fieldName];
    if (!options) {
      const rule = schemaRules.find((r) => r.field === fieldName);
      return Array.isArray(rule?.options) ? rule.options : [];
    }
    if (fieldName === "model" && typeof options === "object" && !Array.isArray(options)) {
      const brandValue = String(form.brand || form.attributes.brand || "");
      return options[brandValue] || [];
    }
    return Array.isArray(options) ? options : [];
  };

  const goNextStep = () => {
    const errs = step === 1 ? validateStep1() : validateStep2();
    setFieldErrors(errs);
    if (Object.keys(errs).length === 0) {
      setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s));
    }
  };

  const handleFinalSubmit = () => {
    const errs1 = validateStep1();
    const errs2 = validateStep2();
    const allErrs = { ...errs1, ...errs2 };
    if (Object.keys(allErrs).length > 0) {
      setFieldErrors(allErrs);
      const firstKey = Object.keys(allErrs)[0];
      setStep(firstKey.startsWith("attr.") ? 2 : 1);
      return;
    }
    setFieldErrors({});
    saveMutation.mutate();
  };

  const CATEGORY_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
    smartphone: Smartphone,
    laptop: Laptop,
    headphones: Headphones,
    watch: Watch,
    tablet: Monitor,
  };

  const filteredModalCategories = categories.filter(
    (c) =>
      !categorySearch.trim() ||
      (c.displayName || c.name || "").toLowerCase().includes(categorySearch.trim().toLowerCase()),
  );

  return (
    <div className="space-y-4">
      {/* Top Filters */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_180px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-2xl border border-border bg-card py-2.5 pl-10 pr-4 text-sm outline-none focus:border-brand"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-2xl border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                { id: "all", label: "All" },
                { id: "in_stock", label: "In Stock" },
                { id: "out", label: "Out of Stock" },
                { id: "archived", label: "Archived" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  filter === chip.id
                    ? "border-transparent bg-gradient-brand text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {isFetching ? "Loading..." : `${pagination.total} items`}
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-brand" />
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center text-sm text-muted-foreground">
          No matching products found.
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {products.map((p) => (
              <div
                key={p.id}
                className={`rounded-2xl border border-border bg-card p-3.5 ${
                  !p.isActive ? "opacity-65" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-sm font-semibold">{p.title}</h3>
                      {p.isFeatured && (
                        <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.category} · {formatPrice(p.price)} · Qty: {p.stockQuantity}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/50 pt-2.5">
                  <button
                    type="button"
                    disabled={toggleMutation.isPending}
                    onClick={() =>
                      toggleMutation.mutate({ id: p.id, payload: { inStock: !p.inStock } })
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium active:scale-95 ${
                      p.inStock
                        ? "border-green-500/30 bg-green-500/10 text-green-500"
                        : "border-red-500/30 bg-red-500/10 text-red-500"
                    }`}
                  >
                    {p.inStock ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> In Stock
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" /> Out
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={toggleMutation.isPending}
                    onClick={() =>
                      toggleMutation.mutate({ id: p.id, payload: { isActive: !p.isActive } })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground active:scale-95"
                  >
                    {p.isActive ? (
                      <>
                        <Archive className="h-3.5 w-3.5" /> Archive
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </>
                    )}
                  </button>

                  {!p.isActive && (
                    <button
                      type="button"
                      aria-label="Permanently delete product"
                      disabled={hardDeleteMutation.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Permanently delete "${p.title}" from the database? This cannot be undone.`,
                          )
                        ) {
                          hardDeleteMutation.mutate(p.id);
                        }
                      }}
                      className="grid h-8 w-8 place-content-center rounded-full border border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive hover:text-white active:scale-95 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="ml-auto inline-flex items-center gap-1 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium hover:bg-accent active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium disabled:opacity-40 active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <span className="text-xs text-muted-foreground">
                Page <span className="font-semibold text-foreground">{pagination.page}</span> of{" "}
                {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => {
                  setPage((p) => Math.min(pagination.totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium disabled:opacity-40 active:scale-95"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-card p-5 pb-8 shadow-xl sm:rounded-2xl sm:p-6">
            {/* Header + Step Indicator */}
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold">
                  {editingProduct ? "Edit Product" : "Add New Product"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Step {step} of 3 —{" "}
                  {step === 1 ? "Basic Info" : step === 2 ? "Details & Specs" : "Product Photos"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-accent"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Progress Bar */}
            <div className="mb-5 flex gap-1.5">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    s <= step ? "bg-gradient-brand" : "bg-border"
                  }`}
                />
              ))}
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMsg}
              </div>
            )}

            {/* STEP 1: Basic Info */}
            {step === 1 && (
              <div className="space-y-3.5 text-sm">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Product Title <span className="text-destructive">*</span>
                  </label>
                  <input
                    value={form.title}
                    onChange={(e) => {
                      setForm({ ...form, title: e.target.value });
                      clearFieldError("title");
                    }}
                    className={`w-full rounded-xl border bg-background px-3 py-2.5 ${
                      fieldErrors.title ? "border-destructive" : "border-border"
                    }`}
                    placeholder="e.g. iPhone 15 Pro Max 256GB"
                  />
                  {fieldErrors.title && (
                    <p className="mt-1 text-xs text-destructive">{fieldErrors.title}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                    placeholder="Describe the product condition, features, warranty..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Price ({form.currency || "ETB"}) <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.price}
                      onChange={(e) => {
                        setForm({ ...form, price: e.target.value });
                        clearFieldError("price");
                      }}
                      className={`w-full rounded-xl border bg-background px-3 py-2.5 ${
                        fieldErrors.price ? "border-destructive" : "border-border"
                      }`}
                      placeholder="0"
                    />
                    {fieldErrors.price && (
                      <p className="mt-1 text-xs text-destructive">{fieldErrors.price}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Original Price (Discount Ad)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.originalPrice}
                      onChange={(e) => {
                        setForm({ ...form, originalPrice: e.target.value });
                        clearFieldError("originalPrice");
                      }}
                      className={`w-full rounded-xl border bg-background px-3 py-2.5 ${
                        fieldErrors.originalPrice ? "border-destructive" : "border-border"
                      }`}
                      placeholder="Optional"
                    />
                    {fieldErrors.originalPrice && (
                      <p className="mt-1 text-xs text-destructive">{fieldErrors.originalPrice}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Stock Qty <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.stockQuantity}
                      onChange={(e) => {
                        setForm({ ...form, stockQuantity: e.target.value });
                        clearFieldError("stockQuantity");
                      }}
                      className={`w-full rounded-xl border bg-background px-3 py-2.5 ${
                        fieldErrors.stockQuantity ? "border-destructive" : "border-border"
                      }`}
                    />
                    {fieldErrors.stockQuantity && (
                      <p className="mt-1 text-xs text-destructive">{fieldErrors.stockQuantity}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Currency
                    </label>
                    <input
                      value={form.currency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                      placeholder="ETB"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Priority
                    </label>
                    <select
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value })}
                      className="w-full rounded-xl border border-border bg-background px-2.5 py-2.5 text-xs"
                    >
                      <option value="NORMAL">Standard</option>
                      <option value="TOP_PRIORITY">Top Choice</option>
                      <option value="BEST_SELLER">Best Seller</option>
                      <option value="HOT_DEAL">Hot Deal</option>
                      <option value="FEATURED">Featured</option>
                    </select>
                  </div>
                </div>

                {/* Searchable Category Dropdown */}
                <div className="relative">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Category <span className="text-destructive">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCategoryDropdown((o) => !o)}
                    className={`flex w-full items-center justify-between rounded-xl border bg-background px-3 py-2.5 text-left text-sm ${
                      fieldErrors.categoryId ? "border-destructive" : "border-border"
                    }`}
                  >
                    {selectedCategory ? (
                      <span className="flex items-center gap-2">
                        {(() => {
                          const Icon = CATEGORY_ICON_MAP[selectedCategory.icon] || Tag;
                          return <Icon className="h-4 w-4 text-brand" />;
                        })()}
                        <span>{selectedCategory.displayName || selectedCategory.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Select category</span>
                    )}
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  </button>

                  {showCategoryDropdown && (
                    <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
                      <div className="border-b border-border p-2">
                        <input
                          type="text"
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          placeholder="Search categories..."
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none"
                        />
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {filteredModalCategories.map((c) => {
                          const Icon = CATEGORY_ICON_MAP[c.icon] || Tag;
                          const isSelected = selectedCategory?.id === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setForm({
                                  ...form,
                                  categoryId: c.id,
                                  brand: "",
                                  attributes: {},
                                });
                                clearFieldError("categoryId");
                                setShowCategoryDropdown(false);
                                setCategorySearch("");
                              }}
                              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs ${
                                isSelected ? "bg-brand/10 text-brand" : "hover:bg-accent"
                              }`}
                            >
                              <Icon className="h-4 w-4 shrink-0 text-brand" />
                              <span className="flex-1 truncate font-medium">
                                {c.displayName || c.name}
                              </span>
                              {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {fieldErrors.categoryId && (
                    <p className="mt-1 text-xs text-destructive">{fieldErrors.categoryId}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={form.inStock}
                      onChange={(e) => setForm({ ...form, inStock: e.target.checked })}
                    />
                    In Stock
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                    />
                    Featured
                  </label>
                </div>
              </div>
            )}

            {/* STEP 2: Category Details with Prefilled Dropdowns + Custom Input */}
            {step === 2 && (
              <div className="space-y-4 text-sm">
                <div className="flex items-center gap-2 text-xs font-semibold text-brand">
                  <Tag className="h-4 w-4" />
                  <span>{selectedCategory?.displayName || "Category"} Details</span>
                </div>

                {schemaRules.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                    No additional specs required for this category.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {schemaRules.map((rule) => {
                      const fieldLabel = FIELD_LABELS[rule.field] || rule.field;
                      const options = getFieldOptions(rule.field);
                      const attrError = fieldErrors[`attr.${rule.field}`];
                      const currentValue =
                        rule.field === "brand"
                          ? form.brand || String(form.attributes.brand || "")
                          : String(form.attributes[rule.field] ?? "");

                      const setAttrValue = (val: unknown) => {
                        clearFieldError(`attr.${rule.field}`);
                        if (rule.field === "brand") {
                          setForm((prev) => ({
                            ...prev,
                            brand: String(val),
                            attributes: { ...prev.attributes, brand: val, model: "" },
                          }));
                        } else {
                          setForm((prev) => ({
                            ...prev,
                            attributes: { ...prev.attributes, [rule.field]: val },
                          }));
                        }
                      };

                      if (rule.type === "boolean") {
                        const checked = Boolean(form.attributes[rule.field]);
                        return (
                          <div key={rule.field}>
                            <div
                              className={`flex items-center justify-between rounded-xl border bg-background px-3.5 py-2.5 ${
                                attrError ? "border-destructive" : "border-border"
                              }`}
                            >
                              <span className="text-xs font-medium">
                                {fieldLabel}
                                {rule.required && <span className="ml-0.5 text-destructive">*</span>}
                              </span>
                              <button
                                type="button"
                                onClick={() => setAttrValue(!checked)}
                                className={`relative h-6 w-11 rounded-full transition-colors ${
                                  checked ? "bg-brand" : "bg-border"
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                                    checked ? "left-5" : "left-0.5"
                                  }`}
                                />
                              </button>
                            </div>
                            {attrError && <p className="mt-1 text-xs text-destructive">{attrError}</p>}
                          </div>
                        );
                      }

                      if (options.length > 0) {
                        const isCustom = customMode === rule.field;
                        const isOther = Boolean(currentValue && !options.includes(currentValue));

                        if (isCustom) {
                          return (
                            <div key={rule.field}>
                              <div className="mb-1 flex items-center justify-between">
                                <label className="text-xs font-medium text-muted-foreground">
                                  {fieldLabel}
                                  {rule.required && <span className="ml-0.5 text-destructive">*</span>}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setCustomMode(null)}
                                  className="text-[11px] font-medium text-brand"
                                >
                                  Back to options
                                </button>
                              </div>
                              <div className="flex gap-2">
                                <input
                                  autoFocus
                                  value={customValue}
                                  onChange={(e) => setCustomValue(e.target.value)}
                                  placeholder={`Type custom ${fieldLabel.toLowerCase()}...`}
                                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (customValue.trim()) setAttrValue(customValue.trim());
                                    setCustomMode(null);
                                  }}
                                  className="rounded-xl bg-gradient-brand px-3.5 py-2 text-xs font-semibold text-primary-foreground"
                                >
                                  Set
                                </button>
                              </div>
                              {attrError && (
                                <p className="mt-1 text-xs text-destructive">{attrError}</p>
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={rule.field} className="relative">
                            <label className="mb-1 block text-xs font-medium text-muted-foreground">
                              {fieldLabel}
                              {rule.required && <span className="ml-0.5 text-destructive">*</span>}
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setShowFieldDropdown(
                                  showFieldDropdown === rule.field ? null : rule.field,
                                )
                              }
                              className={`flex w-full items-center justify-between rounded-xl border bg-background px-3 py-2.5 text-left text-sm ${
                                attrError ? "border-destructive" : "border-border"
                              }`}
                            >
                              <span
                                className={
                                  currentValue ? "text-foreground" : "text-muted-foreground"
                                }
                              >
                                {currentValue || `Select ${fieldLabel.toLowerCase()}`}
                              </span>
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            </button>

                            {showFieldDropdown === rule.field && (
                              <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto rounded-xl border border-border bg-card shadow-xl">
                                {options.map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => {
                                      setAttrValue(opt);
                                      setShowFieldDropdown(null);
                                    }}
                                    className={`block w-full px-3 py-2 text-left text-xs ${
                                      currentValue === opt
                                        ? "bg-brand/10 font-semibold text-brand"
                                        : "hover:bg-accent"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowFieldDropdown(null);
                                    setCustomMode(rule.field);
                                    setCustomValue(isOther ? currentValue : "");
                                  }}
                                  className="flex w-full items-center gap-1.5 border-t border-border bg-brand/5 px-3 py-2 text-left text-xs font-semibold text-brand"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Other (type custom)
                                </button>
                              </div>
                            )}
                            {attrError && (
                              <p className="mt-1 text-xs text-destructive">{attrError}</p>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div key={rule.field}>
                          <label className="mb-1 block text-xs font-medium text-muted-foreground">
                            {fieldLabel}
                            {rule.required && <span className="ml-0.5 text-destructive">*</span>}
                          </label>
                          <input
                            type={rule.type === "number" ? "number" : "text"}
                            value={currentValue}
                            onChange={(e) =>
                              setAttrValue(
                                rule.type === "number" && e.target.value
                                  ? Number(e.target.value)
                                  : e.target.value,
                              )
                            }
                            className={`w-full rounded-xl border bg-background px-3 py-2.5 text-sm ${
                              attrError ? "border-destructive" : "border-border"
                            }`}
                          />
                          {attrError && (
                            <p className="mt-1 text-xs text-destructive">{attrError}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: Up to 5 Photos */}
            {step === 3 && (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground">
                    Product Photos ({totalImagesCount}/{MAX_IMAGES})
                  </label>
                  {compressing && <span className="text-[11px] text-brand">Compressing...</span>}
                </div>

                {(existingImages.length > 0 || newPreviews.length > 0) && (
                  <div className="grid grid-cols-5 gap-2">
                    {existingImages.map((src, idx) => (
                      <div
                        key={`existing-${idx}-${src}`}
                        className="relative aspect-square overflow-hidden rounded-xl border border-border bg-muted"
                      >
                        <img
                          src={src}
                          alt={`Product ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 py-0.5 text-[9px] font-semibold text-white">
                            Cover
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeExistingImage(idx)}
                          aria-label="Remove image"
                          className="absolute right-1 top-1 grid h-5 w-5 place-content-center rounded-full bg-black/75 text-white hover:bg-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}

                    {newPreviews.map((src, idx) => (
                      <div
                        key={`new-${idx}`}
                        className="relative aspect-square overflow-hidden rounded-xl border border-brand/60 bg-muted"
                      >
                        <img
                          src={src}
                          alt={`New ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        {existingImages.length === 0 && idx === 0 && (
                          <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 py-0.5 text-[9px] font-semibold text-white">
                            Cover
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeNewImage(idx)}
                          aria-label="Remove new image"
                          className="absolute right-1 top-1 grid h-5 w-5 place-content-center rounded-full bg-black/75 text-white hover:bg-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {totalImagesCount < MAX_IMAGES && (
                  <>
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-border bg-background/60 px-3 py-5 text-xs font-medium hover:border-brand">
                      <Upload className="h-5 w-5 text-brand" />
                      <span>
                        Add up to {MAX_IMAGES - totalImagesCount} photo
                        {MAX_IMAGES - totalImagesCount === 1 ? "" : "s"} (max {MAX_IMAGES})
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={handleFilesSelect}
                      />
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={imageUrlInput}
                        onChange={(e) => setImageUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addImageUrl();
                          }
                        }}
                        className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                        placeholder="Or paste image URL..."
                      />
                      <button
                        type="button"
                        onClick={addImageUrl}
                        className="rounded-xl border border-border px-3 py-2 text-xs font-semibold hover:bg-accent"
                      >
                        Add URL
                      </button>
                    </div>
                  </>
                )}

                <p className="text-[11px] text-muted-foreground">
                  Upload up to {MAX_IMAGES} photos. First photo will be the cover.
                </p>
              </div>
            )}

            {/* Wizard Footer Navigation */}
            <div className="mt-6 flex items-center justify-between gap-2 border-t border-border/60 pt-4">
              <button
                type="button"
                onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3) : setIsModalOpen(false))}
                className="rounded-xl border border-border px-4 py-2.5 text-xs font-medium"
              >
                {step === 1 ? "Cancel" : "Back"}
              </button>

              {step < 3 ? (
                <button
                  type="button"
                  onClick={goNextStep}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-5 py-2.5 text-xs font-semibold text-primary-foreground"
                >
                  Next Step
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={handleFinalSubmit}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-xs font-semibold text-primary-foreground"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {editingProduct ? "Save Changes" : "Create Product"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CategoriesAdminPanel({
  createTrigger,
  onModalChange,
}: {
  createTrigger: number;
  onModalChange?: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    onModalChange?.(isModalOpen);
    return () => onModalChange?.(false);
  }, [isModalOpen, onModalChange]);
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [icon, setIcon] = useState("laptop");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: categories = [], isLoading } = useQuery<
    Array<Category & { listingCount?: number }>
  >({
    queryKey: ["admin-categories"],
    queryFn: async () => {
      const res = await apiFetch<{ data: Array<Category & { listingCount?: number }> }>(
        "/api/categories",
      );
      return res.data || [];
    },
  });

  useEffect(() => {
    if (createTrigger > 0) {
      setEditingCat(null);
      setName("");
      setDisplayName("");
      setIcon("laptop");
      setErrorMsg(null);
      setIsModalOpen(true);
    }
  }, [createTrigger]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-categories"] });
    queryClient.invalidateQueries({ queryKey: ["categories"] });
    queryClient.invalidateQueries({ queryKey: ["admin-system-stats"] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingCat) {
        return apiFetch(`/api/categories/${editingCat.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            displayName: displayName.trim(),
            icon: icon.trim() || "laptop",
          }),
        });
      }
      return apiFetch("/api/categories", {
        method: "POST",
        body: JSON.stringify({
          name: (name.trim() || displayName.trim()).toUpperCase().replace(/\s+/g, "_"),
          displayName: displayName.trim(),
          icon: icon.trim() || "laptop",
          schemaRules: [],
        }),
      });
    },
    onSuccess: () => {
      invalidate();
      setIsModalOpen(false);
      setEditingCat(null);
      setErrorMsg(null);
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/categories/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });

  const openEdit = (cat: Category) => {
    setEditingCat(cat);
    setName(cat.name);
    setDisplayName(cat.displayName);
    setIcon(cat.icon || "laptop");
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-brand" />
        </div>
      ) : categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center text-sm text-muted-foreground">
          No categories found. Tap + to create one.
        </div>
      ) : (
        categories.map((c) => (
          <div
            key={c.id}
            className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold">{c.displayName}</h3>
              <p className="truncate text-xs text-muted-foreground">
                {c.name} · {c.listingCount ?? 0} product(s) · icon: {c.icon}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => openEdit(c)}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent active:scale-95"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              {(c.listingCount ?? 0) === 0 && (
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(c.id)}
                  className="grid h-8 w-8 place-content-center rounded-full border border-border text-muted-foreground hover:text-destructive active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl border border-border bg-card p-5 pb-8 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {editingCat ? "Edit Category" : "New Category"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-accent"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMsg}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="space-y-3.5 text-sm"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Display Name *
                </label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                  placeholder="Gaming Laptops"
                />
              </div>

              {!editingCat && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    System Key (optional)
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                    placeholder="GAMING_LAPTOPS"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Icon</label>
                <select
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                >
                  <option value="laptop">Laptop</option>
                  <option value="smartphone">Smartphone</option>
                  <option value="tablet">Tablet</option>
                  <option value="headphones">Headphones</option>
                  <option value="watch">Watch</option>
                  <option value="tag">Tag / Accessory</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-border px-4 py-2.5 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-xs font-semibold text-primary-foreground"
                >
                  {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingCat ? "Save Category" : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminDmInboxPanel() {
  const { data: threads = [], isLoading } = useAdminDmThreads();
  const [selectedShopperId, setSelectedShopperId] = useState<string | null>(null);
  const { messages, isLoading: threadLoading, sendReply, isSending } =
    useAdminDmThread(selectedShopperId);
  const [replyText, setReplyText] = useState("");

  const activeThread = threads.find((t) => t.shopperId === selectedShopperId);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || isSending) return;
    setReplyText("");
    await sendReply(text);
  };

  if (selectedShopperId) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedShopperId(null)}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium active:scale-95"
          >
            <ChevronLeft className="h-4 w-4" />
            Inbox
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {activeThread?.shopperName || "Customer"}
            </p>
            {activeThread?.shopperUsername && (
              <p className="truncate text-[11px] text-muted-foreground">
                @{activeThread.shopperUsername}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
          <div className="max-h-[55vh] min-h-[280px] space-y-3 overflow-y-auto p-4">
            {threadLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-brand" />
              </div>
            ) : messages.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">No messages yet.</p>
            ) : (
              messages.map((m) => {
                const isAdminMsg = m.senderRole === "ADMIN";
                return (
                  <div
                    key={m.id}
                    className={`flex ${isAdminMsg ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl p-3 text-xs sm:text-sm ${
                        isAdminMsg
                          ? "rounded-br-sm bg-gradient-brand text-primary-foreground"
                          : "rounded-bl-sm bg-muted text-foreground"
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
                      <p className="mt-1 text-right text-[10px] opacity-70">
                        {isAdminMsg ? "You (Admin)" : m.shopperName} ·{" "}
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
          </div>

          <form
            onSubmit={handleReply}
            className="flex items-center gap-2 border-t border-border bg-background/60 p-3"
          >
            <input
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Reply to customer..."
              className="flex-1 rounded-full border border-border bg-card px-4 py-2 text-sm outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={!replyText.trim() || isSending}
              className="grid h-9 w-9 shrink-0 place-content-center rounded-full bg-gradient-brand text-primary-foreground disabled:opacity-50 active:scale-95"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-brand" />
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center">
          <MessageSquare className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium">No customer DMs yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Customer product inquiries will appear here for you to reply.
          </p>
        </div>
      ) : (
        threads.map((t) => (
          <button
            key={t.shopperId}
            type="button"
            onClick={() => setSelectedShopperId(t.shopperId)}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:bg-accent/40 active:scale-[0.99]"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold">{t.shopperName || "Customer"}</p>
                {t.shopperUsername && (
                  <span className="truncate text-xs text-muted-foreground">
                    @{t.shopperUsername}
                  </span>
                )}
              </div>
              {t.lastProductTitle && (
                <p className="mt-0.5 truncate text-[11px] font-medium text-brand">
                  Re: {t.lastProductTitle}
                </p>
              )}
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{t.lastMessage}</p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-[11px] text-muted-foreground">
                {new Date(t.lastMessageAt).toLocaleDateString()}
              </span>
              {t.unreadCount > 0 && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                  {t.unreadCount} new
                </span>
              )}
            </div>
          </button>
        ))
      )}
    </div>
  );
}

function ShopSettingsPanel() {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useSettings();
  const [form, setForm] = useState<Settings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (settings && !hydrated) {
      setForm({ ...DEFAULT_SETTINGS, ...settings });
      setHydrated(true);
    }
  }, [settings, hydrated]);

  const mutation = useMutation({
    mutationFn: (payload: Settings) =>
      apiFetch("/api/shop-settings", {
        method: "PATCH",
        body: JSON.stringify({
          siteName: payload.siteName.trim() || "Nano Computech",
          currency: payload.currency.trim().toUpperCase() || "ETB",
          adminUsername: payload.adminUsername.replace(/^@/, "").trim(),
          telegramHandle: payload.telegramHandle.replace(/^@/, "").trim(),
          inquiryTemplate: payload.inquiryTemplate.trim(),
          callNumber1: payload.callNumber1.trim(),
          callNumber2: payload.callNumber2.trim(),
          whatsappNumber: payload.whatsappNumber.trim(),
          contactEmail: payload.contactEmail.trim(),
          location: payload.location.trim(),
          businessHours: payload.businessHours.trim(),
          shopMapAddress: payload.shopMapAddress.trim(),
          shopGoogleMapUrl: payload.shopGoogleMapUrl.trim(),
          facebookUrl: payload.facebookUrl.trim(),
          instagramUrl: payload.instagramUrl.trim(),
          tiktokUrl: payload.tiktokUrl.trim(),
          youtubeUrl: payload.youtubeUrl.trim(),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      setAutosaveStatus("saved");
      setDirty(false);
    },
    onError: (err: Error) => {
      setAutosaveStatus("error");
      setErrorMsg(err.message);
    },
  });

  useEffect(() => {
    if (!hydrated || !dirty) return;
    setAutosaveStatus("saving");
    const timer = setTimeout(() => {
      mutation.mutate(form);
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, hydrated, dirty]);

  const updateField = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDirty(true);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  if (isLoading && !settings) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="space-y-4 text-sm">
      {/* Top Autosave Status Banner */}
      <div className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-2.5 text-xs">
        <span className="text-muted-foreground">Changes save automatically</span>
        <span className="font-medium">
          {autosaveStatus === "saving" && (
            <span className="inline-flex items-center gap-1.5 text-brand">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Autosaving...
            </span>
          )}
          {autosaveStatus === "saved" && (
            <span className="inline-flex items-center gap-1 text-green-500">
              <CheckCircle2 className="h-3.5 w-3.5" /> Autosaved
            </span>
          )}
          {autosaveStatus === "error" && (
            <span className="text-destructive">Save failed: {errorMsg}</span>
          )}
          {autosaveStatus === "idle" && <span className="text-muted-foreground">Up to date</span>}
        </span>
      </div>

      <div className="space-y-3.5 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-sm font-semibold">Store Identity</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SettingsInput
            label="Store Name"
            value={form.siteName}
            onChange={(v) => updateField("siteName", v)}
            placeholder="Nano Computech"
          />
          <SettingsInput
            label="Currency"
            value={form.currency}
            onChange={(v) => updateField("currency", v)}
            placeholder="ETB"
          />
        </div>
      </div>

      <div className="space-y-3.5 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-sm font-semibold">DM & Notification Settings</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SettingsInput
            label="Admin Telegram Username"
            value={form.adminUsername}
            onChange={(v) => updateField("adminUsername", v)}
            placeholder="Code_Architect01"
          />
          <SettingsInput
            label="Public Telegram Handle"
            value={form.telegramHandle}
            onChange={(v) => updateField("telegramHandle", v)}
            placeholder="NanocomputechBot"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            DM Caption Template (supports {"{title}"}, {"{price}"}, {"{currency}"})
          </label>
          <textarea
            rows={3}
            value={form.inquiryTemplate}
            onChange={(e) => updateField("inquiryTemplate", e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
          />
        </div>
      </div>

      <div className="space-y-3.5 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-sm font-semibold">Contacts (Shown on Contact & Product Pages)</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SettingsInput
            label="Primary Phone"
            value={form.callNumber1}
            onChange={(v) => updateField("callNumber1", v)}
            placeholder="+251..."
          />
          <SettingsInput
            label="Secondary Phone"
            value={form.callNumber2}
            onChange={(v) => updateField("callNumber2", v)}
            placeholder="+251..."
          />
          <SettingsInput
            label="WhatsApp Number"
            value={form.whatsappNumber}
            onChange={(v) => updateField("whatsappNumber", v)}
            placeholder="+251..."
          />
          <SettingsInput
            label="Contact Email"
            value={form.contactEmail}
            onChange={(v) => updateField("contactEmail", v)}
            placeholder="info@nanocomputech.com"
          />
        </div>
      </div>

      <div className="space-y-3.5 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-sm font-semibold">Location & Hours</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SettingsInput
            label="City / Location"
            value={form.location}
            onChange={(v) => updateField("location", v)}
            placeholder="Addis Ababa, Ethiopia"
          />
          <SettingsInput
            label="Business Hours"
            value={form.businessHours}
            onChange={(v) => updateField("businessHours", v)}
            placeholder="Mon – Sat, 9:00 AM – 7:00 PM"
          />
          <SettingsInput
            label="Shop Address Label"
            value={form.shopMapAddress}
            onChange={(v) => updateField("shopMapAddress", v)}
            placeholder="Bole Medhanialem..."
          />
          <SettingsInput
            label="Google Maps URL"
            value={form.shopGoogleMapUrl}
            onChange={(v) => updateField("shopGoogleMapUrl", v)}
            placeholder="https://maps.google.com/..."
          />
        </div>
      </div>

      <div className="space-y-3.5 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-sm font-semibold">Social Links</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SettingsInput
            label="Facebook URL"
            value={form.facebookUrl}
            onChange={(v) => updateField("facebookUrl", v)}
            placeholder="https://facebook.com/..."
          />
          <SettingsInput
            label="Instagram URL"
            value={form.instagramUrl}
            onChange={(v) => updateField("instagramUrl", v)}
            placeholder="https://instagram.com/..."
          />
          <SettingsInput
            label="TikTok URL"
            value={form.tiktokUrl}
            onChange={(v) => updateField("tiktokUrl", v)}
            placeholder="https://tiktok.com/@..."
          />
          <SettingsInput
            label="YouTube URL"
            value={form.youtubeUrl}
            onChange={(v) => updateField("youtubeUrl", v)}
            placeholder="https://youtube.com/@..."
          />
        </div>
      </div>
    </div>
  );
}

function SettingsInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
      />
    </div>
  );
}
