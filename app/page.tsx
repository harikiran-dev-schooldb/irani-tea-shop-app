"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import {
  Banknote,
  BellRing,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  ChevronDown,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  CircleDollarSign,
  Cloud,
  Coffee,
  Download,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pencil,
  Plus,
  Printer,
  ReceiptIndianRupee,
  RefreshCw,
  Search,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserRound,
  WalletCards,
  WifiOff,
  X,
} from "lucide-react";
import Image from "next/image";

import WhatsAppAuthGate from "@/components/WhatsAppAuthGate";
import ShopCommandMenu from "@/components/ShopCommandMenu";
import BusinessHub from "@/components/BusinessHub";
import PwaUpdateNotice from "@/components/PwaUpdateNotice";
import MonthlyReport, { MonthPicker } from "@/components/MonthlyReport";
import { businessDateKey, monthKey, monthLabel, monthlySummary } from "@/lib/monthly-report";
import MonthReportGate from "@/components/MonthReportGate";
import AnalyticsHub from "@/components/AnalyticsHub";
import SmartBusinessHub from "@/components/SmartBusinessHub";
import BatchInventoryHub from "@/components/BatchInventoryHub";
import PurchaseOrdersHub from "@/components/PurchaseOrdersHub";
import ReconciliationHub from "@/components/ReconciliationHub";
import OwnerSuite from "@/components/OwnerSuite";
import Phase20Hub from "@/components/Phase20Hub";
import PaytmPilot from "@/components/PaytmPilot";
import FinanceHub from "@/components/FinanceHub";
import StaffHub from "@/components/StaffHub";
import RefundHub from "@/components/RefundHub";
import AccountingHub from "@/components/AccountingHub";
import CashRegister from "@/components/CashRegister";
import LoyaltyHub from "@/components/LoyaltyHub";
import OnlineInbox from "@/components/OnlineInbox";
import OperationsCentre from "@/components/OperationsCentre";
import BusinessSetup from "@/components/BusinessSetup";
import { shopNavigation, shopNavigationGroups, navigationGroupFor, type ShopView } from "@/lib/shop-navigation";
import { canUseView } from "@/lib/shop-permissions";
import { readCheckoutQueue, appendCheckout, queuedQuantity, MAX_PENDING_CHECKOUTS, type PendingCheckout } from "@/lib/pos-checkout";
import type {
  DailyClosing,
  MenuItem,
  Order,
  ShopData,
  Transaction,
} from "@/lib/shop-data";

type EditTarget =
  | { kind: "transaction"; record: Transaction }
  | { kind: "order"; record: Order };
type ReceiptData = {
  orderNo: number;
  createdAt: string;
  paymentMode: "cash" | "online";
  total: number;
  items: { name: string; quantity: number; price: number }[];
};

type View = ShopView;
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

class ShopRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ShopRequestError";
  }
}

const nav = shopNavigation;

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const todayLabel = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
  day: "numeric",
  month: "long",
}).format(new Date());
const dateKey = businessDateKey;
const todayInput = dateKey(new Date());
const indiaTimeInput = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
const transactionStamp = (value: string) => {
  const date = new Date(value);
  const dateLabel = date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });
  const usesOldPlaceholderTime =
    date.getUTCHours() === 12 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0;
  if (usesOldPlaceholderTime) return `${dateLabel} · Time not recorded`;
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};
// Storage can be blocked or full; a successful server write must remain successful.
function readPreference(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function writePreference(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* Cache is optional. */ }
}
function removePreference(key: string) {
  try { window.localStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
}
const storageKey = "irani-tea-shop-menu-v3";
const starterMenu: MenuItem[] = [
  {
    id: "irani-tea",
    name: "Irani Tea",
    category: "Tea",
    price: 15,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "lemon-tea",
    name: "Lemon Tea",
    category: "Tea",
    price: 20,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "special-irani",
    name: "Special Irani Tea",
    category: "Tea",
    price: 20,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "horlicks",
    name: "Horlicks",
    category: "Health Drinks",
    price: 20,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "boost",
    name: "Boost",
    category: "Health Drinks",
    price: 20,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "osmania-1",
    name: "Osmania Biscuit (1 Pc)",
    category: "Biscuits",
    price: 5,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "osmania-2",
    name: "Osmania Biscuit (2 Pcs)",
    category: "Biscuits",
    price: 10,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "water-500",
    name: "Water Bottle 500 ml",
    category: "Water",
    price: 10,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
  {
    id: "water-1l",
    name: "Water Bottle 1 Litre",
    category: "Water",
    price: 20,
    isAvailable: true,
    stockQty: 50,
    lowStockThreshold: 10,
  },
];
const starterData: ShopData = {
  menu: starterMenu,
  orders: [],
  orderItems: [],
  transactions: [],
  closings: [],
};
const normalizeData = (value: ShopData): ShopData => ({
  ...starterData,
  ...value,
  menu: (value.menu ?? starterMenu).map((item) => ({
    ...item,
    stockQty: item.stockQty ?? 50,
    lowStockThreshold: item.lowStockThreshold ?? 10,
  })),
  orders: value.orders ?? [],
  orderItems: value.orderItems ?? [],
  transactions: value.transactions ?? [],
  closings: value.closings ?? [],
});

export default function Home() {
  return (
    <WhatsAppAuthGate>
      <ShopManager />
    </WhatsAppAuthGate>
  );
}

function ShopManager() {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const { user } = useUser();
  const [requestedView, setCurrentView] = useState<View>("dashboard");
  const setView = useCallback((next: View) => {
    setCurrentView(next);
    const url = new URL(window.location.href);
    if (next === "dashboard") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    if (url.href !== window.location.href) window.history.pushState(null, "", url.href);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const [data, setData] = useState<ShopData>(starterData);
  const visibleNav=nav.filter(item=>canUseView(data.accessRole,item.id));
  const view:View=canUseView(data.accessRole,requestedView)?requestedView:data.accessRole==="cashier"?"storefront":"dashboard";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<
    "menu" | "sale" | "expense" | "order" | null
  >(null);
  const [query, setQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [reportMonth, setReportMonth] = useState(() => monthKey(new Date()));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [operationsTab,setOperationsTab]=useState<"stock"|"alerts">("alerts");
  const [groupOverrides, setGroupOverrides] = useState<{view:View;expanded:Record<string,boolean>}>({view:"dashboard",expanded:{}});
  const currentGroup = navigationGroupFor(view);
  function groupExpanded(id:string){
    return (groupOverrides.view===view?groupOverrides.expanded[id]:undefined) ?? (id==="operations"||id===currentGroup?.id);
  }
  function toggleGroup(id:string){
    const expanded=!groupExpanded(id);
    setGroupOverrides(previous=>({view,expanded:{...(previous.view===view?previous.expanded:{}),[id]:expanded}}));
  }
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "transaction" | "order";
    id: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [syncState, setSyncState] = useState<"synced" | "local" | "offline">(
    "synced",
  );
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );
  const [signingOut, setSigningOut] = useState(false);
  const userId=user?.id;
  const cacheKey = userId ? `${storageKey}:${userId}` : null;
  const pendingCheckoutKey=userId?`irani-pos-pending-v1:${userId}`:null;
  const ownerName =
    user?.fullName || user?.primaryEmailAddress?.emailAddress || "Shop staff";
  const ownerRole =
    data.accessRole ?? "Verifying access";

  const loadData = useCallback(async () => {
    try {
      const token = await getToken();
      const response = await fetch("/api/shop", {
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new ShopRequestError(
          result.error || "Could not load shop data.",
          response.status,
        );
      }
      const fresh = normalizeData((await response.json()) as ShopData);
      setData(fresh);
      if (cacheKey) { removePreference(`irani-tea-shop-data-v2:${userId}`); writePreference(cacheKey, JSON.stringify({ ...starterData, menu:fresh.menu })); }
      setSyncState("synced");
      setError("");
    } catch (loadError) {
      if (
        loadError instanceof ShopRequestError &&
        (loadError.status === 401 || loadError.status === 403)
      ) {
        if (cacheKey) removePreference(cacheKey);
        setData(starterData);
        setSyncState("local");
        setError(loadError.message);
        return;
      }
      const saved = cacheKey ? readPreference(cacheKey) : null;
      try {
        const cached=saved?normalizeData(JSON.parse(saved) as ShopData):starterData;
        setData({...starterData,menu:cached.menu});
      } catch {
        if (cacheKey) removePreference(cacheKey);
        setData(starterData);
      }
      const state = navigator.onLine ? "local" : "offline";
      setSyncState(state);
      setError(
        state === "offline"
          ? "You’re offline. Reconnect to verify your access before viewing records or editing."
          : loadError instanceof Error
            ? `${loadError.message} Reconnect to verify your access.`
            : "Could not load shop data. Reconnect to verify your access.",
      );
    } finally {
      setLoading(false);
    }
  }, [getToken, cacheKey,userId]);

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    if (cacheKey) removePreference(cacheKey);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }, [signOut, signingOut, cacheKey]);

  useEffect(() => {
    const readView = () => {
      const requested = new URLSearchParams(window.location.search).get("view");
      setCurrentView(nav.find((item) => item.id === requested)?.id ?? "dashboard");
      setMobileNavOpen(false);
    };
    const frame = window.requestAnimationFrame(readView);
    window.addEventListener("popstate", readView);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("popstate", readView);
    };
  }, []);

  useEffect(() => {
    // Defer client-only preferences until after hydration.
    const frame = window.requestAnimationFrame(() => {
      setSidebarCollapsed(readPreference("irani-tea-sidebar-collapsed") === "true");
      const savedTheme = readPreference("irani-tea-workspace-theme");
      setTheme(savedTheme === "dark" || (savedTheme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light");
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setProfileOpen(false);
        setSearchOpen((current) => !current);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setProfileOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const onOutsideClick = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("pointerdown", onOutsideClick);
    return () => document.removeEventListener("pointerdown", onOutsideClick);
  }, [profileOpen]);

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const original = meta.content;
    meta.content = theme === "dark" ? "#15181b" : "#faf7f2";
    return () => { meta.content = original; };
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    writePreference("irani-tea-workspace-theme", next);
    setTheme(next);
  };

  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    writePreference("irani-tea-sidebar-collapsed", String(next));
    setSidebarCollapsed(next);
  };

  useEffect(() => {
    queueMicrotask(() => void loadData());
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const onOnline = () => loadData();
    const onOffline = () => setSyncState("offline");
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onInstall);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onInstall);
    };
  }, [loadData]);

  async function post(payload: Record<string, unknown>) {
    if (!navigator.onLine)
      throw new Error(
        "This entry needs an internet connection to sync with Neon.",
      );
    const token = await getToken();
    const response = await fetch("/api/shop", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const result = (await response.json()) as ShopData & { error?: string };
    if (!response.ok)
      throw new Error(result.error || "Could not save this entry.");
    if(result.checkoutReceipt){
      // Acknowledgement is independent of the larger shop snapshot. A failed
      // refresh must not turn a successful sale into a retry with a new ID.
      void loadData();
      return {...data,createdOrderId:result.createdOrderId,checkoutReceipt:result.checkoutReceipt};
    }
    const normalized = normalizeData(result);
    setData(normalized);
    if (cacheKey) writePreference(cacheKey, JSON.stringify({...starterData,menu:normalized.menu}));
    setSyncState("synced");
    return { ...normalized, createdOrderId: result.createdOrderId };
  }

  function removeRecord(kind: "transaction" | "order", id: string) {
    setDeleteError("");
    setDeleteTarget({ kind, id });
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await post({ kind: `${deleteTarget.kind}-delete`, id: deleteTarget.id });
      setDeleteTarget(null);
    } catch (deleteFailure) {
      setDeleteError(
        deleteFailure instanceof Error ? deleteFailure.message : "Could not delete this record.",
      );
    } finally {
      setDeleting(false);
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  }

  async function refreshData() {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }

  const scopedTransactions = selectedDate
    ? data.transactions.filter(
        (item) => dateKey(item.createdAt) === selectedDate,
      )
    : data.transactions;
  const scopedOrders = selectedDate
    ? data.orders.filter((item) => dateKey(item.createdAt) === selectedDate)
    : data.orders;
  const cashSales = scopedTransactions
    .filter(
      (item) => item.type === "sale" && (item.paymentMode ?? "cash") === "cash",
    )
    .reduce((sum, item) => sum + item.amount, 0);
  const expenses = scopedTransactions
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + item.amount, 0);
  const balance = cashSales - scopedTransactions.filter(item=>item.type==="expense"&&item.paymentMode!=="online").reduce((sum,item)=>sum+item.amount,0);
  const activeOrders = data.orders.filter(
    (order) => order.status !== "completed"&&!order.refunded,
  );
  const filteredMenu = data.menu.filter((item) =>
    `${item.name} ${item.category}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className={`app-shell${sidebarCollapsed ? " is-collapsed" : ""}${theme === "dark" ? " theme-dark" : ""}`}>
      <a className="skip-link" href="#workspace-main">Skip to main content</a>
      {mobileNavOpen ? (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}
      <aside id="workspace-navigation" className={`sidebar${mobileNavOpen ? " mobile-open" : ""}`}>
        <button type="button" className="mobile-nav-close" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}><X size={20}/><span>Close menu</span></button>
        <div className="workspace-brand-row">
        <div className="shop-brand">
          <span className="brand-cup">
            <Image
              src="/icon.svg"
              width={48}
              height={48}
              alt="Irani Tea logo"
              priority
            />
          </span>
          <div>
            <strong>Irani Tea</strong>
            <small>Business workspace</small>
          </div>
        </div>
        <button
          className="sidebar-toggle"
          type="button"
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={toggleSidebar}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
        </div>
        <nav className="side-nav" aria-label="App navigation">
          {shopNavigationGroups.map(group => {
            const items = group.ids.flatMap(id => visibleNav.filter(item => item.id === id));
            if (!items.length) return null;
            const expanded=groupExpanded(group.id), current=group.id===currentGroup?.id;
            return <section className="premium-nav-group" key={group.id} data-current={current} aria-label={group.label}>
              <button type="button" className="workspace-group-toggle" aria-expanded={expanded} aria-controls={"nav-group-"+group.id} onClick={()=>toggleGroup(group.id)}>
                <span>{group.label}</span><ChevronDown size={14} aria-hidden="true"/>
              </button>
              <div id={"nav-group-"+group.id} className="workspace-group-links" data-expanded={expanded}>
                {items.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-current={view === id ? "page" : undefined}
                    className={view === id ? "active workspace-nav-link" : "workspace-nav-link"}
                    onClick={() => { setView(id); setMobileNavOpen(false); }}
                  >
                    <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                    <span>{label}</span>
                    {id === "orders" && activeOrders.length > 0 ? <b>{activeOrders.length}</b> : null}
                  </button>
                ))}
              </div>
            </section>;
          })}
        </nav>
      </aside>

      <main className="workspace" id="workspace-main" tabIndex={-1}>
        <header className="topbar">
          <div className="topbar-title">
            <button
              className="mobile-menu"
              type="button"
              aria-expanded={mobileNavOpen}
              aria-controls="workspace-navigation"
              aria-label="Open main navigation"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={20} />
            </button>
            <Image
              className="mobile-logo"
              src="/icon.svg"
              width={42}
              height={42}
              alt=""
            />
            <div>
              <p className="workspace-breadcrumb"><span>Workspace</span><ChevronRight size={12} aria-hidden="true"/><span>{currentGroup?.label ?? "Operations"}</span></p>
              <h1>{nav.find((item) => item.id === view)?.label}</h1>
            </div>
          </div>
          <div className="top-actions">
            <button
              className="search-button"
              type="button"
              aria-label="Search workspace"
              title="Search workspace (⌘K / Ctrl+K)"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={19} />
              <span className="workspace-search-label">Search workspace</span><kbd className="search-shortcut">⌘ K</kbd>
            </button>
            <div className="workspace-toolbar-status">
              <span className="workspace-date"><CalendarDays size={14} aria-hidden="true"/>{todayLabel}</span>
            <span className={`sync-state ${syncState}`} role="status" aria-label={loading ? "Connecting to shop" : syncState === "synced" ? "Data synced" : syncState === "offline" ? "Offline" : "Local cache"}>
              {syncState === "synced" ? (
                <Cloud size={15} />
              ) : (
                <WifiOff size={15} />
              )}
              <span>
                {loading
                  ? "Connecting"
                  : syncState === "synced"
                  ? "Synced"
                  : syncState === "offline"
                    ? "Offline"
                    : "Local cache"}
              </span>
            </span>
            </div>
            {installPrompt ? (
              <button className="install-button" onClick={installApp}>
                <Download size={17} /> Install app
              </button>
            ) : null}
            <div className="workspace-toolbar-tools" aria-label="Workspace controls">
            {canUseView(data.accessRole,"operations-centre")&&<button type="button" className="theme-button" aria-label="Open operations alerts" title="Operations alerts" onClick={()=>{setOperationsTab("alerts");setView("operations-centre");}}><BellRing size={18}/></button>}
            <button
              className="theme-button"
              type="button"
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
              aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
              onClick={toggleTheme}
            >
              {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button
              className="refresh-button"
              aria-label="Refresh shop data"
              title="Refresh shop data"
              disabled={refreshing}
              onClick={refreshData}
            >
              <RefreshCw className={refreshing ? "spinning" : ""} size={18} />
            </button>
            </div>
            <button className="quick-order" type="button" aria-label="New order" disabled={!data.accessRole} onClick={() => data.accessRole==="cashier"?setView("storefront"):setModal("order")}>
              <Plus size={18} /> New order
            </button>
            <div className="profile-menu-shell" ref={profileRef}>
              <button
                className="profile-trigger"
                type="button"
                aria-label="Open account menu"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                onClick={() => setProfileOpen((current) => !current)}
              >
                <span className="profile-avatar"><UserRound size={18} /></span>
                <span className="profile-trigger-copy">
                  <strong>{ownerName}</strong>
                  <small>{ownerRole}</small>
                </span>
                <ChevronDown className="profile-chevron" size={16} />
              </button>
              {profileOpen ? (
                <div className="profile-dropdown" role="menu">
                  <div className="profile-dropdown-user">
                    <strong>{ownerName}</strong>
                    <small>{ownerRole}</small>
                  </div>
                  <button type="button" role="menuitem" onClick={() => {
                    setView("dashboard");
                    setProfileOpen(false);
                  }}>
                    <LayoutDashboard size={17} /> Dashboard
                  </button>
                  <button type="button" role="menuitem" disabled={refreshing} onClick={() => {setProfileOpen(false);void refreshData();}}>
                    <RefreshCw size={17} /> Refresh shop data
                  </button>
                  <button type="button" role="menuitem" disabled={signingOut} onClick={() => void handleSignOut()}>
                    <LogOut size={17} /> {signingOut ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <PwaUpdateNotice />
        {error ? (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button onClick={loadData}>Try again</button>
          </div>
        ) : null}
        {loading ? (
          <div className="loading" role="status">
            <Coffee size={30} />
            <span>Opening your shop…</span>
          </div>
        ) : null}
        {!loading && data.accessRole && (view === "dashboard" || view === "monthly") ? (
          <MonthReportGate month={reportMonth} revision={data} onMonthChange={setReportMonth}>
            {(monthData) => {
              const totals=monthlySummary(monthData.transactions);
              return view==="dashboard" ? <Dashboard data={monthData} sales={totals.sales} expenses={totals.expenses} balance={totals.cashBalance} overallNet={totals.net} reportMonth={reportMonth} setReportMonth={setReportMonth} setView={setView} open={setModal}/> :
                <MonthlyReport data={monthData} month={reportMonth} onMonthChange={setReportMonth}/>;
            }}
          </MonthReportGate>
        ) : null}
        {!loading && data.accessRole && view === "analytics" ? <AnalyticsHub/> : null}
        {!loading && data.accessRole && view === "smart" ? <SmartBusinessHub/> : null}
        {!loading && data.accessRole && view === "batches" ? <BatchInventoryHub owner={data.accessRole==="owner"}/> : null}
        {!loading && data.accessRole && view === "purchase-orders" ? <PurchaseOrdersHub/> : null}
        {!loading && data.accessRole && view === "reconciliation" ? <ReconciliationHub/> : null}
        {!loading && data.accessRole==="owner" && view==="business-setup" ? <BusinessSetup onNavigate={setView} onSaved={refreshData}/> : null}
        {!loading && data.accessRole && view === "operations-centre" ? <OperationsCentre key={operationsTab} initialTab={operationsTab} owner={data.accessRole==="owner"} onNavigate={setView} onSaved={refreshData}/> : null}
        {!loading && data.accessRole && view === "owner-suite" ? <><OwnerSuite/><Phase20Hub/></> : null}
        {!loading && data.accessRole && view === "paytm" ? <PaytmPilot/> : null}
        {!loading && data.accessRole && view === "finance" ? <FinanceHub/> : null}
        {!loading && data.accessRole && view === "staff" ? <StaffHub/> : null}
        {!loading && data.accessRole && view === "refunds" ? <RefundHub onRecorded={loadData}/> : null}
        {!loading && data.accessRole==="owner" && view === "cash-register" ? <CashRegister onNavigate={setView}/> : null}
        {!loading && data.accessRole && view === "accounting" ? <AccountingHub/> : null}
        {!loading && data.accessRole && view === "loyalty" ? <LoyaltyHub owner={data.accessRole==="owner"}/> : null}
        {!loading && data.accessRole && view === "online" ? <OnlineInbox/> : null}
        {!loading && data.accessRole && view === "orders" ? (
          <Orders
            orders={scopedOrders}
            reportDate={selectedDate}
            setReportDate={setSelectedDate}
            post={post}
            open={() => setModal("order")}
            edit={setEditTarget}
            remove={(id) => removeRecord("order", id)}
          />
        ) : null}
        {!loading && data.accessRole && view === "menu" ? (
          <MenuView
            menu={filteredMenu}
            query={query}
            setQuery={setQuery}
            post={post}
            open={() => setModal("menu")}
          />
        ) : null}
        {!loading && data.accessRole && view === "cashflow" ? (
          <Cashflow
            onOwnerAccounting={data.accessRole==="owner"?()=>setView("accounting"):undefined}
            transactions={data.transactions}
            expenses={expenses}
            balance={balance}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            open={setModal}
            closings={data.closings}
            post={post}
            edit={setEditTarget}
            remove={(id) => removeRecord("transaction", id)}
          />
        ) : null}
        {!loading && data.accessRole && view === "expenses" ? (
          <Expenses
            transactions={scopedTransactions.filter(
              (item) => item.type === "expense",
            )}
            total={expenses}
            reportDate={selectedDate}
            setReportDate={setSelectedDate}
            open={() => setModal("expense")}
            stockPurchase={()=>{setOperationsTab("stock");setView("operations-centre");}}
            edit={setEditTarget}
            remove={(id) => removeRecord("transaction", id)}
          />
        ) : null}
        {!loading && data.accessRole && (view === "inventory" || view === "profit") ? (
          <BusinessHub key={view} mode={view} />
        ) : null}
        {!loading && data.accessRole && view === "storefront" ? (
          <Counter
            pendingKey={pendingCheckoutKey}
            menu={data.menu.filter(
              (item) => item.isAvailable && item.stockQty > 0,
            )}
            post={post}
            showReceipt={setReceipt}
          />
        ) : null}
      </main>

      <nav className="staff-mobile-nav" aria-label="Quick mobile navigation">
        {visibleNav.filter(item => ["dashboard", "storefront", "orders", "menu"].includes(item.id))
          .sort((a, b) => ["dashboard", "storefront", "orders", "menu"].indexOf(a.id) - ["dashboard", "storefront", "orders", "menu"].indexOf(b.id))
          .map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-current={view === id ? "page" : undefined}
            onClick={() => { setView(id); setMobileNavOpen(false); window.scrollTo({ top: 0, behavior: "instant" }); }}>
            <Icon size={21} aria-hidden="true" />
            <span>{id === "dashboard" ? "Home" : label}</span>
          </button>
        ))}
        <button type="button" aria-label="Open all navigation options" aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(current => !current)}>
          <Menu size={21} aria-hidden="true" /><span>More</span>
        </button>
      </nav>

      <ShopCommandMenu
        key={searchOpen ? "open" : "closed"}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        menu={data.accessRole==="cashier"||!data.accessRole?[]:data.menu}
        allowedViews={visibleNav.map(item=>item.id)}
        onNavigate={(nextView) => {
          setView(nextView);
          setMobileNavOpen(false);
        }}
        onMenuSearch={(term) => {
          setQuery(term);
          setView("menu");
          setMobileNavOpen(false);
        }}
        onNewOrder={() => {
          if(data.accessRole==="cashier")setView("storefront");else if(data.accessRole)setModal("order");
          setSearchOpen(false);
        }}
      />

      {deleteTarget && data.accessRole && data.accessRole!=="cashier" ? (
        <div className="modal-backdrop" onClick={() => {
          if (!deleting) setDeleteTarget(null);
        }}>
          <section
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            aria-describedby="delete-dialog-description"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="confirm-dialog-icon"><Trash2 size={21} /></span>
            <h2 id="delete-dialog-title">Delete this {deleteTarget.kind}?</h2>
            <p id="delete-dialog-description">
              This action permanently removes the record from the shop. It cannot be undone.
            </p>
            {deleteError ? <p className="confirm-error" role="alert">{deleteError}</p> : null}
            <div className="confirm-dialog-actions">
              <button type="button" className="secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button type="button" className="danger-button" disabled={deleting} onClick={() => void confirmDelete()}>
                {deleting ? "Deleting…" : "Delete record"}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {modal && data.accessRole && data.accessRole!=="cashier" ? (
        <EntryModal kind={modal} close={() => setModal(null)} post={post} />
      ) : null}
      {editTarget && data.accessRole && data.accessRole!=="cashier" ? (
        <EditRecordModal
          target={editTarget}
          close={() => setEditTarget(null)}
          post={post}
        />
      ) : null}
      {receipt ? (
        <ReceiptModal receipt={receipt} close={() => setReceipt(null)} />
      ) : null}
    </div>
  );
}

function Dashboard({
  data,
  sales,
  expenses,
  balance,
  overallNet,
  reportMonth,
  setReportMonth,
  setView,
  open,
}: {
  data: ShopData;
  sales: number;
  expenses: number;
  balance: number;
  overallNet: number;
  reportMonth: string;
  setReportMonth: (value: string) => void;
  setView: (view: View) => void;
  open: (kind: "sale" | "expense" | "order") => void;
}) {
  const cards = [
    {
      label: "Net sales",
      value: sales,
      detail: `${data.transactions.filter((item) => item.type === "sale"&&item.amount>0).length} sale entries`,
      icon: TrendingUp,
      tone: "coffee",
    },
    {
      label: "Expenses",
      value: expenses,
      detail: `${data.transactions.filter((item) => item.type === "expense").length} entries`,
      icon: TrendingDown,
      tone: "red",
    },
    {
      label: "Cash balance",
      value: balance,
      detail: "Month cash sales minus cash expenses",
      icon: IndianRupee,
      tone: "gold",
    },
    {
      label: "Menu items",
      value: data.menu.length,
      detail: `${data.menu.filter((item) => item.isAvailable).length} available`,
      icon: Coffee,
      tone: "blue",
      plain: true,
    },
    {
      label: "Monthly net",
      value: overallNet,
      detail: "Month sales minus expenses",
      icon: CircleDollarSign,
      tone: overallNet >= 0 ? "gold" : "red",
      wide: true,
    },
  ];
  return (
    <div className="page-content">
      <section className="welcome">
        <div>
          <p className="eyebrow">
            {monthLabel(reportMonth)} at a glance
          </p>
          <h2>Business overview</h2>
          <p>
            Showing sales, expenses and net balance for {monthLabel(reportMonth)}.
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <button type="button" className="hero-action" onClick={() => setView("storefront")}><Store size={18} /> Open counter</button>
          <button type="button" className="hero-action hero-action-secondary" onClick={() => setView("monthly")}><CalendarDays size={18} /> Monthly report</button>
        </div>
      </section>
      <MonthPicker month={reportMonth} onChange={setReportMonth} />
      <div className="metric-grid">
        {cards.map(
          ({ label, value, detail, icon: Icon, tone, plain, wide }) => (
            <article
              className={`metric${wide ? " metric-wide" : ""}`}
              key={label}
            >
              <div className={`metric-icon ${tone}`}>
                <Icon size={20} />
              </div>
              <span>{label}</span>
              <strong>{plain ? value : money(value)}</strong>
              <small>{detail}</small>
            </article>
          ),
        )}
      </div>
      <section className="dashboard-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <span>Recent orders</span>
              <h3>Orders this month</h3>
            </div>
            <button onClick={() => setView("orders")}>
              View all <ChevronRight size={16} />
            </button>
          </div>
          <div className="order-list">
            {data.orders.length ? (
              data.orders
                .slice(0, 5)
                .map((order) => <OrderRow order={order} key={order.id} />)
            ) : (
              <Empty
                icon={<ShoppingBag />}
                title="No orders this month"
                text="Orders recorded during the selected month will appear here."
              />
            )}
          </div>
        </div>
        <div className="panel quick-panel">
          <div className="panel-head">
            <div>
              <span>Quick actions</span>
              <h3>Keep things moving</h3>
            </div>
          </div>
          <button onClick={() => open("order")}>
            <span className="quick-icon coffee">
              <ShoppingBag />
            </span>
            <div>
              <strong>New counter order</strong>
              <small>Record an order and sale</small>
            </div>
            <ChevronRight />
          </button>
          <button onClick={() => open("expense")}>
            <span className="quick-icon red">
              <ReceiptIndianRupee />
            </span>
            <div>
              <strong>Add an expense</strong>
              <small>Stock, rent or supplies</small>
            </div>
            <ChevronRight />
          </button>
          <button onClick={() => open("sale")}>
            <span className="quick-icon gold">
              <CircleDollarSign />
            </span>
            <div>
              <strong>Record a sale</strong>
              <small>Cash or online payment</small>
            </div>
            <ChevronRight />
          </button>
        </div>
      </section>
      <Insights data={data} month={reportMonth} />
    </div>
  );
}

function Insights({ data, month }: { data: ShopData; month: string }) {
  const periodOrders = data.orders.filter(o=>!o.refunded);
  const orderIds = new Set(periodOrders.map((order) => order.id));
  const topItems = Object.values(
    data.orderItems
      .filter((item) => orderIds.has(item.orderId))
      .reduce<
        Record<string, { name: string; quantity: number; revenue: number }>
      >((items, item) => {
        items[item.name] ??= { name: item.name, quantity: 0, revenue: 0 };
        items[item.name].quantity += item.quantity;
        items[item.name].revenue += item.quantity * item.unitPrice;
        return items;
      }, {}),
  )
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);
  const expenses = Object.entries(
    data.transactions
      .filter(
        (item) => item.type === "expense",
      )
      .reduce<Record<string, number>>((groups, item) => {
        groups[item.category] = (groups[item.category] ?? 0) + item.amount;
        return groups;
      }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const maxExpense = Math.max(...expenses.map(([, amount]) => amount), 1);
  const lowStock = data.menu.filter(
    (item) => item.stockQty <= item.lowStockThreshold,
  );

  return (
    <section className="insights-section">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">Business insights</p>
          <h2>{monthLabel(month)} insights</h2>
        </div>
      </div>
      <div className="insights-grid">
        <article className="panel insight-card">
          <div className="panel-head">
            <div>
              <span>Top sellers · excluding refunded bills</span>
              <h3>Popular items</h3>
            </div>
            <TrendingUp />
          </div>
          <div className="ranking-list">
            {topItems.length ? (
              topItems.map((item, index) => (
                <div key={item.name}>
                  <b>{index + 1}</b>
                  <span>
                    {item.name}
                    <small>{item.quantity} sold</small>
                  </span>
                  <strong>{money(item.revenue)}</strong>
                </div>
              ))
            ) : (
              <p className="mini-empty">Counter sales will appear here.</p>
            )}
          </div>
        </article>
        <article className="panel insight-card">
          <div className="panel-head">
            <div>
              <span>Expense split</span>
              <h3>Where money goes</h3>
            </div>
            <BarChart3 />
          </div>
          <div className="expense-bars">
            {expenses.length ? (
              expenses.map(([category, amount]) => (
                <div key={category}>
                  <span>
                    {category}
                    <b>{money(amount)}</b>
                  </span>
                  <i>
                    <em style={{ width: `${(amount / maxExpense) * 100}%` }} />
                  </i>
                </div>
              ))
            ) : (
              <p className="mini-empty">No expenses in this period.</p>
            )}
          </div>
        </article>
        <article className="panel insight-card stock-alerts">
          <div className="panel-head">
            <div>
              <span>Inventory</span>
              <h3>Low-stock alerts</h3>
            </div>
            <Package />
          </div>
          <div className="stock-alert-list">
            {lowStock.length ? (
              lowStock.map((item) => (
                <div key={item.id}>
                  <span>
                    {item.name}
                    <small>Reorder at {item.lowStockThreshold}</small>
                  </span>
                  <b>{item.stockQty} left</b>
                </div>
              ))
            ) : (
              <p className="mini-empty">All items have healthy stock.</p>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

function Orders({
  orders,
  reportDate,
  setReportDate,
  post,
  open,
  edit,
  remove,
}: {
  orders: Order[];
  reportDate: string;
  setReportDate: (value: string) => void;
  post: (payload: Record<string, unknown>) => Promise<ShopData>;
  open: () => void;
  edit: (target: EditTarget) => void;
  remove: (id: string) => void;
}) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(orders.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleOrders = orders.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="page-content">
      <ReportDateFilter value={reportDate} onChange={(value) => {
        setPage(1);
        setReportDate(value);
      }} />
      <div className="page-tools">
        <div>
          <p>Track every cup and snack from counter to collection.</p>
        </div>
        <button className="primary" onClick={open}>
          <Plus size={18} /> Add order
        </button>
      </div>
      <section className="panel full-panel">
        <div className="table-head">
          <span>Order</span>
          <span>Customer</span>
          <span>Items</span>
          <span>Total</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {orders.length ? (
          visibleOrders.map((order) => (
            <div className="table-row" key={order.id}>
              <strong>#{order.orderNo}</strong>
              <span>{order.customer}</span>
              <span>{order.itemCount}</span>
              <strong>{money(order.total)}</strong>
              <button
                className={`status ${order.status}`}
                disabled={order.status === "completed"||order.refunded}
                title={order.status === "completed" ? "Order completed" : "Move to next stage"}
                onClick={() =>
                  post({
                    kind: "order-status",
                    id: order.id,
                    status:
                      order.status === "preparing" ? "ready" : "completed",
                  })
                }
              >
                {order.refunded?"Refunded":order.status === "preparing"
                  ? "Preparing"
                  : order.status === "ready"
                    ? "Ready"
                    : "Completed"}
              </button>
              <span className="row-actions">
                <button
                  aria-label={`Edit order ${order.orderNo}`}
                  disabled={order.protectedReceipt||order.refunded}
                  onClick={() => edit({ kind: "order", record: order })}
                >
                  <Pencil />
                </button>
                <button
                  aria-label={`Delete order ${order.orderNo}`}
                  disabled={order.protectedReceipt||order.refunded}
                  onClick={() => remove(order.id)}
                >
                  <Trash2 />
                </button>
              </span>
            </div>
          ))
        ) : (
          <Empty
            icon={<ShoppingBag />}
            title="No orders recorded"
            text="Add your first counter order to start the day."
          />
        )}
        {orders.length > pageSize ? (
          <div className="table-pagination" aria-label="Orders pagination">
            <span>
              Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, orders.length)} of {orders.length} orders
            </span>
            <div>
              <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
                Previous
              </button>
              <strong>Page {currentPage} of {totalPages}</strong>
              <button type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>
                Next
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function MenuView({
  menu,
  query,
  setQuery,
  post,
  open,
}: {
  menu: MenuItem[];
  query: string;
  setQuery: (value: string) => void;
  post: (payload: Record<string, unknown>) => Promise<ShopData>;
  open: () => void;
}) {
  const [menuError, setMenuError] = useState("");
  async function updateMenu(payload: Record<string, unknown>) {
    setMenuError("");
    try {
      await post(payload);
    } catch (caught) {
      setMenuError(caught instanceof Error ? caught.message : "Could not update the menu.");
    }
  }
  return (
    <div className="page-content">
      {menuError ? <p className="inline-action-error" role="alert">{menuError}</p> : null}
      <div className="page-tools">
        <label className="search-field">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search menu"
          />
        </label>
        <button className="primary" onClick={open}>
          <Plus size={18} /> Add item
        </button>
      </div>
      <div className="menu-cards">
        {menu.map((item) => (
          <article className="menu-item" key={item.id}>
            <div className={`food-mark ${item.category.toLowerCase()}`}>
              <Coffee size={24} />
            </div>
            <div className="menu-copy">
              <span>{item.category}</span>
              <h3>{item.name}</h3>
              <strong>{money(item.price)}</strong>
              <small
                className={
                  item.stockQty <= item.lowStockThreshold ? "low-stock" : ""
                }
              >
                {item.stockQty <= item.lowStockThreshold ? "Low stock · " : ""}
                {item.stockQty} in stock
              </small>
            </div>
            <div className="menu-controls">
              <label className="switch">
                <input
                  type="checkbox"
                  checked={item.isAvailable}
                  onChange={(event) =>
                    updateMenu({
                      kind: "menu-toggle",
                      id: item.id,
                      isAvailable: event.target.checked,
                    })
                  }
                />
                <i />
              </label>
              <div className="stock-stepper" aria-label={`${item.name} stock`}>
                <button
                  onClick={() =>
                    updateMenu({ kind: "stock-adjust", id: item.id, delta: -1 })
                  }
                >
                  −
                </button>
                <b>{item.stockQty}</b>
                <button
                  onClick={() =>
                    updateMenu({ kind: "stock-adjust", id: item.id, delta: 1 })
                  }
                >
                  +
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function Cashflow({
  onOwnerAccounting,
  transactions,
  expenses,
  balance,
  selectedDate,
  setSelectedDate,
  open,
  closings,
  post,
  edit,
  remove,
}: {
  onOwnerAccounting?:()=>void;
  transactions: Transaction[];
  expenses: number;
  balance: number;
  selectedDate: string;
  setSelectedDate: (value: string) => void;
  open: (kind: "sale" | "expense") => void;
  closings: DailyClosing[];
  post: (payload: Record<string, unknown>) => Promise<ShopData>;
  edit: (target: EditTarget) => void;
  remove: (id: string) => void;
}) {
  const sales = transactions.filter((item) => item.type === "sale");
  const dailyReports = Object.values(
    sales.reduce<
      Record<
        string,
        { date: string; cash: number; online: number; count: number }
      >
    >((days, item) => {
      const date = dateKey(item.createdAt);
      const mode = item.paymentMode === "online" ? "online" : "cash";
      days[date] ??= { date, cash: 0, online: 0, count: 0 };
      days[date][mode] += item.amount;
      if(item.amount>0)days[date].count += 1;
      return days;
    }, {}),
  ).sort((a, b) => b.date.localeCompare(a.date));
  const visibleSales = selectedDate
    ? sales.filter((item) => dateKey(item.createdAt) === selectedDate)
    : sales;
  const cashTotal = visibleSales
    .filter((item) => (item.paymentMode ?? "cash") === "cash")
    .reduce((sum, item) => sum + item.amount, 0);
  const onlineTotal = visibleSales
    .filter((item) => item.paymentMode === "online")
    .reduce((sum, item) => sum + item.amount, 0);
  const visibleTransactions = selectedDate
    ? transactions.filter((item) => dateKey(item.createdAt) === selectedDate)
    : transactions;
  const cashOut=visibleTransactions.filter(x=>x.type==="expense"&&x.paymentMode!=="online").reduce((n,x)=>n+x.amount,0);
  const onlineOut=visibleTransactions.filter(x=>x.type==="expense"&&x.paymentMode==="online").reduce((n,x)=>n+x.amount,0);
  return (
    <div className="page-content">
      <div className="cash-hero">
        <div>
          <span>Recorded POS cash movement</span>
          <strong>{money(balance)}</strong>
          <small>
            Cash sales less cash expenses · Total recorded expenses {money(expenses)}
          </small>
        </div>
        <BarChart3 size={54} />
      </div>
      <div className="report-toolbar">
        <label>
          <CalendarDays size={18} />
          <span>Report date</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(event) => setSelectedDate(event.target.value)}
          />
        </label>
        {selectedDate ? (
          <button className="text-button" onClick={() => setSelectedDate("")}>
            Show all dates
          </button>
        ) : (
          <span>Showing all recorded dates</span>
        )}
      </div>
      <div className="payment-summary">
        <article>
          <span className="payment-icon cash">
            <Banknote />
          </span>
          <div>
            <small>Cash sales</small>
            <strong>{money(cashTotal)}</strong>
          </div>
        </article>
        <article>
          <span className="payment-icon online">
            <Smartphone />
          </span>
          <div>
            <small>UPI / Online sales</small>
            <strong>{money(onlineTotal)}</strong>
          </div>
        </article>
        <article>
          <span className="payment-icon total">
            <TrendingUp />
          </span>
          <div>
            <small>Total sales</small>
            <strong>{money(cashTotal + onlineTotal)}</strong>
          </div>
        </article>
      </div>
      <div className="biz-stat-grid">{[["Cash expenses",cashOut],["UPI / bank expenses",onlineOut],["Cash net movement",cashTotal-cashOut],["Online net movement",onlineTotal-onlineOut],["Combined POS movement",cashTotal+onlineTotal-cashOut-onlineOut]].map(([label,value])=><article className="biz-stat" key={label}><span>{label}</span><strong>{money(Number(value))}</strong></article>)}</div>
      <p className="monthly-note">Recorded POS movements only, not actual cash or bank balance. Owner accounting includes supplier payments, payroll and opening cash.</p>
      {onOwnerAccounting?<section className="panel" style={{padding:16}}><h3>Owner cash closing</h3><p>Use consolidated accounting to include owner capital, supplier payments and payroll. Historical POS-only closings are preserved.</p><button className="primary" onClick={onOwnerAccounting}>Open integrated accounting</button></section>:<DailyClosePanel
        key={selectedDate || todayInput}
        date={selectedDate || todayInput}
        transactions={transactions}
        closing={closings.find(
          (item) => item.businessDate === (selectedDate || todayInput),
        )}
        post={post}
      />}
      <div className="page-tools">
        <div>
          <p>Day-wise sales</p>
          <h3>
            {selectedDate
              ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString(
                  "en-IN",
                  { day: "numeric", month: "long", year: "numeric" },
                )
              : "Daily collection report"}
          </h3>
        </div>
        <div className="button-pair">
          <button className="secondary" onClick={() => open("expense")}>
            <TrendingDown size={17} /> Expense
          </button>
          <button className="primary" onClick={() => open("sale")}>
            <Plus size={17} /> Add sale
          </button>
        </div>
      </div>
      {!selectedDate ? (
        <section className="daily-report-list">
          {dailyReports.length ? (
            dailyReports.map((report) => (
              <article className="daily-report" key={report.date}>
                <div className="report-date">
                  <CalendarDays />
                  <div>
                    <strong>
                      {new Date(`${report.date}T12:00:00`).toLocaleDateString(
                        "en-IN",
                        {
                          weekday: "short",
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        },
                      )}
                    </strong>
                    <small>
                      {report.count} sale{report.count === 1 ? "" : "s"}
                    </small>
                  </div>
                </div>
                <div className="report-splits">
                  <span>
                    Cash <b>{money(report.cash)}</b>
                  </span>
                  <span>
                    UPI / Online <b>{money(report.online)}</b>
                  </span>
                  <strong>{money(report.cash + report.online)}</strong>
                </div>
                <button
                  aria-label={`View report for ${report.date}`}
                  onClick={() => setSelectedDate(report.date)}
                >
                  <ChevronRight />
                </button>
              </article>
            ))
          ) : (
            <Empty
              icon={<BarChart3 />}
              title="No sales yet"
              text="Add a cash or UPI / online sale to start your daily reports."
            />
          )}
        </section>
      ) : null}
      <section className="panel full-panel">
        <div className="panel-head transaction-heading">
          <div>
            <span>Transactions</span>
            <h3>{selectedDate ? "Selected day" : "Latest activity"}</h3>
          </div>
        </div>
        <div className="transaction-list">
          {visibleTransactions.length ? (
            visibleTransactions.map((item) => (
              <div className="transaction" key={item.id}>
                <span className={`transaction-icon ${item.type}`}>
                  {item.type === "sale" ? <TrendingUp /> : <TrendingDown />}
                </span>
                <div>
                  <strong>{item.note || item.category}</strong>
                  <small>
                    {item.category} · {transactionStamp(item.createdAt)}
                    <span
                        className={`payment-badge ${item.paymentMode === "online" ? "online" : "cash"}`}
                      >
                        {item.paymentMode === "online" ? "UPI / Online" : "Cash"}
                      </span>
                  </small>
                </div>
                <b className={item.type}>
                  {item.type === "sale"&&item.amount>=0 ? "+" : "−"}
                  {money(Math.abs(item.amount))}
                </b>
                <span className="row-actions transaction-actions">
                  <button
                    aria-label="Edit transaction"
                    disabled={item.amount<0||item.stockReceipt}
                    onClick={() => edit({ kind: "transaction", record: item })}
                  >
                    <Pencil />
                  </button>
                  <button
                    aria-label="Delete transaction"
                    disabled={item.amount<0||item.stockReceipt}
                    onClick={() => remove(item.id)}
                  >
                    <Trash2 />
                  </button>
                </span>
              </div>
            ))
          ) : (
            <Empty
              icon={<WalletCards />}
              title="No entries on this date"
              text="Choose another date or add a new sale."
            />
          )}
        </div>
      </section>
    </div>
  );
}

function DailyClosePanel({
  date,
  transactions,
  closing,
  post,
}: {
  date: string;
  transactions: Transaction[];
  closing?: DailyClosing;
  post: (payload: Record<string, unknown>) => Promise<ShopData>;
}) {
  const [openingCash, setOpeningCash] = useState(closing?.openingCash ?? 0);
  const [actualCash, setActualCash] = useState(closing?.actualCash ?? 0);
  const [saving, setSaving] = useState(false);
  const [closingError, setClosingError] = useState("");
  const dayEntries = transactions.filter(
    (item) => dateKey(item.createdAt) === date,
  );
  const cashSales = dayEntries
    .filter((item) => item.type === "sale" && item.paymentMode !== "online")
    .reduce((sum, item) => sum + item.amount, 0);
  const dayExpenses = dayEntries
    .filter((item) => item.type === "expense"&&item.paymentMode!=="online")
    .reduce((sum, item) => sum + item.amount, 0);
  const expectedCash = openingCash + cashSales - dayExpenses;
  const difference = actualCash - expectedCash;
  async function closeDay() {
    setSaving(true);
    setClosingError("");
    try {
      await post({
        kind: "daily-closing",
        businessDate: date,
        openingCash,
        expectedCash,
        actualCash,
      });
    } catch (caught) {
      setClosingError(caught instanceof Error ? caught.message : "Could not close the day.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="daily-close panel">
      <div className="daily-close-title">
        <div>
          <p className="eyebrow">POS-only daily closing</p>
          <h3>POS drawer estimate (excludes owner ledgers)</h3>
        </div>
        <span className={closing ? "closed" : "open"}>
          {closing ? "Day closed" : "Ready to close"}
        </span>
      </div>
      <div className="closing-grid">
        <label>
          Opening cash
          <input
            type="number"
            min="0"
            value={openingCash}
            onChange={(event) => setOpeningCash(Number(event.target.value))}
          />
        </label>
        <div>
          <span>Cash sales</span>
          <strong>{money(cashSales)}</strong>
        </div>
        <div>
          <span>Expenses</span>
          <strong>−{money(dayExpenses)}</strong>
        </div>
        <div>
          <span>Expected cash</span>
          <strong>{money(expectedCash)}</strong>
        </div>
        <label>
          Actual cash
          <input
            type="number"
            min="0"
            value={actualCash}
            onChange={(event) => setActualCash(Number(event.target.value))}
          />
        </label>
        <div
          className={
            difference === 0 ? "balanced" : difference < 0 ? "short" : "over"
          }
        >
          <span>Difference</span>
          <strong>
            {difference < 0 ? "−" : difference > 0 ? "+" : ""}
            {money(Math.abs(difference))}
          </strong>
        </div>
      </div>
      {closingError ? <p className="inline-action-error" role="alert">{closingError}</p> : null}
      <button
        className="primary close-day-button"
        disabled={saving}
        onClick={closeDay}
      >
        <Check />{" "}
        {saving ? "Closing…" : closing ? "Update closing" : "Close day"}
      </button>
    </section>
  );
}

function Expenses({
  transactions,
  total,
  reportDate,
  setReportDate,
  open,
  stockPurchase,
  edit,
  remove,
}: {
  transactions: Transaction[];
  total: number;
  reportDate: string;
  setReportDate: (value: string) => void;
  open: () => void;
  stockPurchase: () => void;
  edit: (target: EditTarget) => void;
  remove: (id: string) => void;
}) {
  return (
    <div className="page-content">
      <section className="expense-summary">
        <div>
          <span>Total expenses</span>
          <strong>{money(total)}</strong>
          <small>Across {transactions.length} entries</small>
        </div>
        <div className="button-pair"><button className="secondary" onClick={stockPurchase}><Package size={18}/> Add stock purchase</button><button className="primary" onClick={open}>
          <Plus size={18} /> Add expense
        </button></div>
      </section>
      <ReportDateFilter value={reportDate} onChange={setReportDate} />
      <div className="expense-grid">
        {transactions.length ? (
          transactions.map((item) => (
            <article className="expense-card" key={item.id}>
              <span className="expense-icon">
                <ReceiptIndianRupee />
              </span>
              <div>
                <small>{item.category} · {item.paymentMode==="online"?"UPI / bank":"Cash"}</small>
                <h3>{item.note || "Shop expense"}</h3>
                <p>
                  {new Date(item.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
              <strong>{money(item.amount)}</strong>
              {item.stockReceipt?<button type="button" className="secondary" onClick={stockPurchase}>View linked receipt</button>:<span className="row-actions">
                <button
                  aria-label="Edit expense"
                  onClick={() => edit({ kind: "transaction", record: item })}
                >
                  <Pencil />
                </button>
                <button
                  aria-label="Delete expense"
                  onClick={() => remove(item.id)}
                >
                  <Trash2 />
                </button>
              </span>}
            </article>
          ))
        ) : (
          <Empty
            icon={<ReceiptIndianRupee />}
            title="No expenses yet"
            text="Add stock, rent, wages or other shop costs."
          />
        )}
      </div>
    </div>
  );
}

function Counter({
  pendingKey,
  menu,
  post,
  showReceipt,
}: {
  pendingKey: string | null;
  menu: MenuItem[];
  post: (payload: Record<string, unknown>) => Promise<ShopData>;
  showReceipt: (receipt: ReceiptData) => void;
}) {
  const [basket, setBasket] = useState<MenuItem[]>([]);
  const [paymentMode, setPaymentMode] = useState<"cash" | "online">("cash");
  const [counterSaving, setCounterSaving] = useState(false);
  const checkoutInFlight = useRef(false);
  const [counterError, setCounterError] = useState("");
  const [queue,setQueue]=useState<PendingCheckout[]>([]);
  const pending=queue[0]??null;
  const queueBlocked=queue.length>=MAX_PENDING_CHECKOUTS||queue.some(p=>p.paymentMode==="online");
  const [queueReady,setQueueReady]=useState(false);
  useEffect(()=>{
    function refreshQueue(){try { if(!pendingKey)throw new Error("Sign in to use the counter."); setQueue(readCheckoutQueue(window.localStorage.getItem(pendingKey)));setQueueReady(true); }
      catch(error){setCounterError(error instanceof Error?error.message:"Cannot read pending checkout.");setQueueReady(false);}}
    const frame=window.requestAnimationFrame(refreshQueue);
    const onStorage=(e:StorageEvent)=>{if(e.key===pendingKey||e.key===null)refreshQueue();};
    window.addEventListener("storage",onStorage);
    return ()=>{window.cancelAnimationFrame(frame);window.removeEventListener("storage",onStorage);};
  },[pendingKey]);
  const [counterQuery, setCounterQuery] = useState("");
  const [counterCategory, setCounterCategory] = useState("All");
  const categories = ["All", ...new Set(menu.map((item) => item.category))];
  const visibleCounterItems = menu.filter((item) =>
    (counterCategory === "All" || item.category === counterCategory) &&
    `${item.name} ${item.category}`.toLowerCase().includes(counterQuery.trim().toLowerCase())
  );
  const total = basket.reduce((sum, item) => sum + item.price, 0);
  const itemCount = (id: string) =>
    basket.filter((basketItem) => basketItem.id === id).length;
  const basketLines = Array.from(
    new Map(basket.map((item) => [item.id, item])).values(),
  ).map((item) => ({ ...item, quantity: itemCount(item.id) }));
  const removeOne = (id: string) => {
    const index = basket.findLastIndex((item) => item.id === id);
    if (index < 0) return;
    setBasket((items) => items.filter((_, itemIndex) => itemIndex !== index));
  };
  async function finish(retry=false) {
    if((retry?!pending:!basket.length)||checkoutInFlight.current||!queueReady||!pendingKey)return;
    checkoutInFlight.current=true;setCounterSaving(true);setCounterError("");
    try{
      if(!navigator.locks)throw Error("Use a supported secure browser for retry-safe checkout.");
      await navigator.locks.request(pendingKey,async()=>{
        let queued=readCheckoutQueue(window.localStorage.getItem(pendingKey));
        if(JSON.stringify(queued.map(x=>x.requestId))!==JSON.stringify(queue.map(x=>x.requestId))){
          setQueue(queued);throw Error("The queue changed in another tab. Review it before continuing.");
        }
        if(!retry){
          if((!navigator.onLine||queued.length>0)&&paymentMode!=="cash")throw Error("Online payment requires connection and an empty pending queue.");
          if(queued.length>=MAX_PENDING_CHECKOUTS||queued.some(x=>x.paymentMode==="online"))throw Error("Resolve earlier pending payments first.");
          for(const item of basketLines){
            if(item.quantity+queuedQuantity(queued,item.id)>item.stockQty)throw Error("Pending and current quantities exceed cached stock. Sync first.");
          }
          const entry:PendingCheckout={requestId:crypto.randomUUID(),paymentMode,total,itemCount:basket.length,queuedAt:new Date().toISOString(),items:basketLines.map(item=>({id:item.id,name:item.name,quantity:item.quantity,price:item.price}))};
          const alreadyQueued=queued.length>0;
          queued=appendCheckout(queued,entry);
          window.localStorage.setItem(pendingKey,JSON.stringify(queued));setQueue(queued);
          setBasket([]);setPaymentMode("cash");
          if(alreadyQueued||!navigator.onLine){
            setCounterError("Cash sale saved locally, not recorded in the ledger. Sync in order when connected. Do not collect again.");return;
          }
        }
        if(!navigator.onLine)throw Error("Reconnect before confirming the first queued sale.");
        const first=queued[0];if(!first)throw Error("Queue changed. Refresh and review.");
        const result=await post({kind:"order",...first});
        if(!result.checkoutReceipt)throw Error("Confirmation unavailable. Retry the same queued sale.");
        const remaining=queued.slice(1);
        if(remaining.length)window.localStorage.setItem(pendingKey,JSON.stringify(remaining));else window.localStorage.removeItem(pendingKey);
        setQueue(remaining);showReceipt(result.checkoutReceipt);
      });
    }catch(caught){setCounterError(caught instanceof Error?caught.message:"Could not confirm this sale. Retry the same queued entry.");}
    finally{checkoutInFlight.current=false;setCounterSaving(false);}
  }
  return (
    <div className="counter-layout">
      <section>
        <div className="counter-heading">
          <div>
            <p className="eyebrow">Counter mode</p>
            <h2>Point of sale</h2>
          </div>
          <span>{menu.length} available</span>
        </div>
        <div className="counter-filters">
          <label className="counter-search">
            <Search size={17} />
            <input value={counterQuery} onChange={(event) => setCounterQuery(event.target.value)} placeholder="Find a drink or snack…" aria-label="Search counter menu" />
          </label>
          <div className="counter-categories" role="group" aria-label="Filter menu by category">
            {categories.map((category) => (
              <button type="button" key={category} aria-pressed={counterCategory === category} className={counterCategory === category ? "active" : ""} onClick={() => setCounterCategory(category)}>{category}</button>
            ))}
          </div>
        </div>
        <div className="counter-menu">
          {visibleCounterItems.length === 0 ? <p className="premium-counter-empty" role="status">No matching products. Try another category or search.</p> : null}
          {visibleCounterItems.map((item) => {
            const quantity = itemCount(item.id);
            return (
              <button
                className={quantity ? "selected" : ""}
                key={item.id}
                disabled={!queueReady||queueBlocked||counterSaving || quantity+queuedQuantity(queue,item.id) >= item.stockQty}
                onClick={() => {
                  setCounterError("");
                  setBasket((items) => [...items, item]);
                }}
              >
                <span className="counter-item-top">
                  <span className="counter-item-icon">
                    <Coffee />
                  </span>
                  <small>{item.category}</small>
                  {quantity ? <b>{quantity}</b> : null}
                </span>
                <span className="counter-item-name">{item.name}</span>
                <span className="counter-item-foot">
                  <strong>{money(item.price)}</strong>
                  <em>Add +</em>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <aside className="basket">
        <div className="panel-head">
          <div>
            <span>Current order</span>
            <h3>
              {basket.length} item{basket.length === 1 ? "" : "s"}
            </h3>
          </div>
          <button disabled={counterSaving} onClick={() => setBasket([])}>Clear</button>
        </div>
        <div className="basket-items">
          {basket.length ? (
            basketLines.map((item) => (
              <div className="basket-line" key={item.id}>
                <div className="basket-line-copy">
                  <strong>{item.name}</strong>
                  <small>{money(item.price)} each</small>
                </div>
                <div
                  className="quantity-stepper"
                  aria-label={`${item.name} quantity`}
                >
                  <button
                    type="button"
                    aria-label={`Remove one ${item.name}`}
                    disabled={counterSaving} onClick={() => removeOne(item.id)}
                  >
                    −
                  </button>
                  <b>{item.quantity}</b>
                  <button
                    type="button"
                    aria-label={`Add one ${item.name}`}
                    disabled={queueBlocked||counterSaving || item.quantity+queuedQuantity(queue,item.id) >= item.stockQty}
                    onClick={() => {
                      setCounterError("");
                      setBasket((items) => [...items, item]);
                    }}
                  >
                    +
                  </button>
                </div>
                <strong>{money(item.price * item.quantity)}</strong>
              </div>
            ))
          ) : (
            <Empty
              icon={<ShoppingBag />}
              title="Order is empty"
              text="Tap menu items to add them."
            />
          )}
        </div>
        <div className="basket-total">
          <span>Total</span>
          <strong>{money(total)}</strong>
        </div>
        <div className="payment-choice" aria-label="Payment method">
          <button
            className={paymentMode === "cash" ? "active" : ""}
            disabled={counterSaving} onClick={() => setPaymentMode("cash")}
          >
            <Banknote /> Cash
          </button>
          <button
            className={paymentMode === "online" ? "active" : ""}
            disabled={queue.length>0||counterSaving} onClick={() => setPaymentMode("online")}
          >
            <Smartphone /> Online
          </button>
        </div>
        {pending&&<div className="counter-error" role="status"><strong>{queue.length} pending sale{queue.length===1?"":"s"} · {money(queue.reduce((n,p)=>n+p.total,0))}</strong><p>Not confirmed in the ledger. Do not collect again. Sync the first sale, then the next; price and stock are rechecked. Rejected entries require owner review.</p>{queue.map((p,i)=><p key={p.requestId}>{i+1}. {money(p.total)} · {p.paymentMode} · {p.requestId.slice(0,8)}</p>)}<button className="secondary" disabled={!queueReady||counterSaving} onClick={()=>void finish(true)}>Sync first pending sale</button></div>}
        {counterError ? <div className="counter-error" role="alert">{counterError}</div> : null}
        <button
          className="checkout-btn"
          disabled={!queueReady||!basket.length||queueBlocked||counterSaving||(queue.length>0&&paymentMode!=="cash")}
          onClick={() => {if(queue.length||!navigator.onLine){if(!window.confirm("Confirm cash received for this new sale. It will be saved locally, not confirmed in the ledger."))return;}void finish(false);}}
        >
          {counterSaving ? <RefreshCw size={18} className="spinning" /> : <Check size={19} />}
          {counterSaving ? "Saving order…" : queue.length?"Queue new cash sale":"Complete order"}
        </button>
      </aside>
    </div>
  );
}

function OrderRow({ order }: { order: Order }) {
  return (
    <div className="order-row">
      <span className="order-number">#{order.orderNo}</span>
      <div>
        <strong>{order.customer}</strong>
        <small>
          {order.itemCount} item{order.itemCount === 1 ? "" : "s"}
        </small>
      </div>
      <strong>{money(order.total)}</strong>
      <span className={`status-dot ${order.refunded?"completed":order.status}`}>{order.refunded?"refunded":order.status}</span>
    </div>
  );
}

function ReportDateFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="report-toolbar page-date-filter">
      <label>
        <CalendarDays size={18} />
        <span>Report date</span>
        <input
          type="date"
          aria-label="Filter this report by date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <div className="date-presets" aria-label="Report date presets">
        <button type="button" className="text-button" aria-pressed={value === dateKey(new Date())} onClick={() => onChange(dateKey(new Date()))}>Today</button>
        <button type="button" className="text-button" aria-pressed={!value} onClick={() => onChange("")}>All dates</button>
      </div>
    </div>
  );
}

function Empty({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="empty-state">
      <span>{icon}</span>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}

function EntryModal({
  kind,
  close,
  post,
}: {
  kind: "menu" | "sale" | "expense" | "order";
  close: () => void;
  post: (payload: Record<string, unknown>) => Promise<ShopData>;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const titles = {
    menu: "Add menu item",
    sale: "Record a sale",
    expense: "Add expense",
    order: "New counter order",
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = { kind };
    form.forEach(
      (value, key) =>
        (payload[key] =
          key === "price" ||
          key === "amount" ||
          key === "total" ||
          key === "itemCount" ||
          key === "stockQty" ||
          key === "lowStockThreshold"
            ? Number(value)
            : value),
    );
    if (kind === "sale" || kind === "expense") payload.type = kind;
    try {
      await post(payload);
      close();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Could not save");
      setSaving(false);
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <section className="entry-modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <span>Irani Tea</span>
            <h2>{titles[kind]}</h2>
          </div>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        <form onSubmit={submit}>
          {kind === "menu" ? (
            <>
              <label>
                Item name
                <input name="name" required placeholder="e.g. Irani Chai" />
              </label>
              <div className="form-row">
                <label>
                  Category
                  <select name="category">
                    <option>Tea</option>
                    <option>Snacks</option>
                    <option>Drinks</option>
                    <option>Breakfast</option>
                  </select>
                </label>
                <label>
                  Price (₹)
                  <input
                    name="price"
                    type="number"
                    min="1"
                    required
                    placeholder="25"
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Opening stock
                  <input
                    name="stockQty"
                    type="number"
                    min="0"
                    defaultValue="50"
                    required
                  />
                </label>
                <label>
                  Low-stock warning
                  <input
                    name="lowStockThreshold"
                    type="number"
                    min="0"
                    defaultValue="10"
                    required
                  />
                </label>
              </div>
            </>
          ) : null}
          {kind === "expense" ? (
            <>
              <label>
                Expense category
                <select name="category">
                  <option>Stock</option>
                  <option>Milk & tea</option>
                  <option>Rent</option>
                  <option>Wages</option>
                  <option>Gas & electricity</option>
                  <option>Other</option>
                </select>
              </label>
              <label>
                Amount (₹)
                <input
                  name="amount"
                  type="number"
                  min="1"
                  required
                  placeholder="500"
                />
              </label>
              <div className="form-row">
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    defaultValue={todayInput}
                    required
                  />
                </label>
                <label>
                  Time
                  <input
                    name="time"
                    type="time"
                    defaultValue={indiaTimeInput()}
                    required
                  />
                </label>
              </div>
              <label>
                Payment method
                <select name="paymentMode"><option value="cash">Cash</option><option value="online">UPI / bank</option></select>
              </label>
              <label>
                Note
                <input name="note" required placeholder="What was this for?" />
              </label>
            </>
          ) : null}
          {kind === "sale" ? (
            <>
              <label>
                Amount received (₹)
                <input
                  name="amount"
                  type="number"
                  min="1"
                  required
                  placeholder="250"
                />
              </label>
              <div className="form-row">
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    defaultValue={todayInput}
                    required
                  />
                </label>
                <label>
                  Time
                  <input
                    name="time"
                    type="time"
                    defaultValue={indiaTimeInput()}
                    required
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Payment method
                  <select name="paymentMode">
                    <option value="cash">Cash</option>
                    <option value="online">Online / UPI</option>
                  </select>
                </label>
                <label>
                  Sale type
                  <select name="category">
                    <option>Counter sale</option>
                    <option>Delivery</option>
                    <option>Catering</option>
                    <option>Other income</option>
                  </select>
                </label>
              </div>
              <label>
                Note
                <input name="note" placeholder="Optional note" />
              </label>
            </>
          ) : null}
          {kind === "order" ? (
            <>
              <label>
                Customer
                <input name="customer" placeholder="Walk-in" />
              </label>
              <div className="form-row">
                <label>
                  Items
                  <input
                    name="itemCount"
                    type="number"
                    min="1"
                    defaultValue="1"
                    required
                  />
                </label>
                <label>
                  Total (₹)
                  <input
                    name="total"
                    type="number"
                    min="1"
                    required
                    placeholder="100"
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    defaultValue={todayInput}
                    required
                  />
                </label>
                <label>
                  Time
                  <input
                    name="time"
                    type="time"
                    defaultValue={indiaTimeInput()}
                    required
                  />
                </label>
              </div>
              <label>
                Payment method
                <select name="paymentMode">
                  <option value="cash">Cash</option>
                  <option value="online">Online / UPI</option>
                </select>
              </label>
            </>
          ) : null}
          {message ? <p className="form-error">{message}</p> : null}
          <button className="modal-submit" disabled={saving}>
            {saving ? "Saving…" : "Save entry"}
          </button>
        </form>
      </section>
    </div>
  );
}

function EditRecordModal({
  target,
  close,
  post,
}: {
  target: EditTarget;
  close: () => void;
  post: (payload: Record<string, unknown>) => Promise<ShopData>;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const recordDate = dateKey(target.record.createdAt);
  const recordTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(target.record.createdAt));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {
      kind: `${target.kind}-update`,
      id: target.record.id,
    };
    form.forEach((value, key) => {
      payload[key] = ["amount", "total", "itemCount"].includes(key)
        ? Number(value)
        : value;
    });
    if (target.kind === "transaction") payload.type = target.record.type;
    try {
      await post(payload);
      close();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Could not update");
      setSaving(false);
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <section className="entry-modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <span>Correct a record</span>
            <h2>Edit {target.kind}</h2>
          </div>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        <form onSubmit={submit}>
          {target.kind === "transaction" ? (
            <>
              <label>
                Category
                <input
                  name="category"
                  defaultValue={target.record.category}
                  required
                />
              </label>
              <label>
                Amount (₹)
                <input
                  name="amount"
                  type="number"
                  min="1"
                  defaultValue={target.record.amount}
                  required
                />
              </label>
              <div className="form-row">
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    defaultValue={recordDate}
                    required
                  />
                </label>
                <label>
                  Time
                  <input
                    name="time"
                    type="time"
                    defaultValue={recordTime}
                    required
                  />
                </label>
              </div>
              <label>
                  Payment method
                  <select
                    name="paymentMode"
                    defaultValue={target.record.paymentMode}
                  >
                    <option value="cash">Cash</option>
                    <option value="online">Online / UPI</option>
                  </select>
                </label>
              <label>
                Note
                <input name="note" defaultValue={target.record.note} />
              </label>
            </>
          ) : (
            <>
              <label>
                Customer
                <input
                  name="customer"
                  defaultValue={target.record.customer}
                  required
                />
              </label>
              <div className="form-row">
                <label>
                  Items
                  <input
                    name="itemCount"
                    type="number"
                    min="1"
                    defaultValue={target.record.itemCount}
                    required
                  />
                </label>
                <label>
                  Total (₹)
                  <input
                    name="total"
                    type="number"
                    min="1"
                    defaultValue={target.record.total}
                    required
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    defaultValue={recordDate}
                    required
                  />
                </label>
                <label>
                  Time
                  <input
                    name="time"
                    type="time"
                    defaultValue={recordTime}
                    required
                  />
                </label>
              </div>
            </>
          )}
          {message ? <p className="form-error">{message}</p> : null}
          <button className="modal-submit" disabled={saving}>
            {saving ? "Updating…" : "Update record"}
          </button>
        </form>
      </section>
    </div>
  );
}

function ReceiptModal({
  receipt,
  close,
}: {
  receipt: ReceiptData;
  close: () => void;
}) {
  const [paper,setPaper]=useState<"58"|"80">("58");
  const [shareError,setShareError]=useState("");
  const receiptText = [
    `Irani Tea · Receipt #${receipt.orderNo}`,
    ...receipt.items.map(
      (item) =>
        `${item.name} x${item.quantity} — ${money(item.price * item.quantity)}`,
    ),
    `Total: ${money(receipt.total)}`,
    `Paid by: ${receipt.paymentMode === "online" ? "Online / UPI" : "Cash"}`,
    "Thank you!",
  ].join("\n");
  async function shareReceipt() {
    setShareError("");
    try { if (navigator.share) {
      await navigator.share({
        title: `Irani Tea receipt #${receipt.orderNo}`,
        text: receiptText,
      });
      return;
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(receiptText)}`,
      "_blank",
      "noopener,noreferrer",
    ); } catch(error){if(!(error instanceof DOMException&&error.name==="AbortError"))setShareError("Receipt sharing was not completed. Try again.");}
  }
  return (
    <div className="modal-backdrop receipt-backdrop">
      <section className={`receipt-modal receipt-paper-${paper}`} role="dialog" aria-modal="true" aria-label="Confirmed sale receipt">
        <button
          className="receipt-close"
          onClick={close}
          aria-label="Close receipt"
        >
          <X />
        </button>
        <div className="receipt-brand">
          <Image src="/icon.svg" width={58} height={58} alt="Irani Tea" />
          <h2>Irani Tea</h2>
          <p>Freshly brewed with love</p>
        </div>
        <div className="receipt-meta">
          <span>Receipt #{receipt.orderNo}</span>
          <span>{transactionStamp(receipt.createdAt)}</span>
        </div>
        <div className="receipt-lines">
          {receipt.items.map((item) => (
            <div key={item.name}>
              <span>
                {item.name}
                <small>
                  {item.quantity} × {money(item.price)}
                </small>
              </span>
              <strong>{money(item.price * item.quantity)}</strong>
            </div>
          ))}
        </div>
        <div className="receipt-total">
          <span>Total</span>
          <strong>{money(receipt.total)}</strong>
        </div>
        <p className="receipt-payment">
          Paid by {receipt.paymentMode === "online" ? "Online / UPI" : "Cash"}
        </p>
        <div className="receipt-actions">
          <label className="receipt-paper-option">Paper <select value={paper} onChange={event=>setPaper(event.target.value==="80"?"80":"58")}><option value="58">58 mm</option><option value="80">80 mm</option></select></label>
          {shareError&&<p role="alert">{shareError}</p>}
          <button className="secondary" onClick={() => window.print()}>
            <Printer /> Print
          </button>
          <button className="primary" onClick={shareReceipt}>
            <ShareIcon /> Share
          </button>
        </div>
      </section>
    </div>
  );
}

function ShareIcon() {
  return <Smartphone size={17} />;
}
