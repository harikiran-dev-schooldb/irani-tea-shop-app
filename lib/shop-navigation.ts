import { LayoutDashboard, ClipboardList, BookOpen, ChartNoAxesCombined, CalendarDays, ChartColumn, BrainCircuit, Landmark, UsersRound, Undo2, Calculator, Gift, ShoppingCart, ReceiptIndianRupee, Store, Package, Layers, Truck, ListChecks, Compass, QrCode, TrendingUp, BellRing, Settings2, Wallet } from "lucide-react";

// Single source of truth for sidebar and command search. Icons are distinct for every destination.
export const shopNavigation = [
  { id: "business-setup", label: "Business setup", description: "Guided stock catalogue, recipes, suppliers and automation", icon: Settings2 },
  { id: "operations-centre", label: "Operations centre", description: "Stock expense receipts, margins, alerts, payment review and system health", icon: BellRing },
  { id: "dashboard", label: "Dashboard", description: "Sales overview and quick actions", icon: LayoutDashboard },
  { id: "cash-register", label: "Cash register", description: "Daily cash drawer, cash movements, denomination counting and closing", icon: Wallet },
  { id: "orders", label: "Orders", description: "Track and manage counter orders", icon: ClipboardList },
  { id: "menu", label: "Menu", description: "Prices, availability and stock", icon: BookOpen },
  { id: "cashflow", label: "Cash flow & sales", description: "Cash, UPI, expenses and daily closing", icon: ChartNoAxesCombined },
  { id: "monthly", label: "Monthly report", description: "Month-wise sales, expenses, net balance and CSV export", icon: CalendarDays },
  { id: "analytics", label: "Business analytics", description: "Annual performance, peak hours, product rankings, stock forecast", icon: ChartColumn },
  { id: "smart", label: "Smart intelligence", description: "Seven-day demand, stock alerts and daily summaries", icon: BrainCircuit },
  { id: "finance", label: "Owner finance", description: "Capital movements, supplier invoices and payments", icon: Landmark },
  { id: "staff", label: "Staff management", description: "Profiles, attendance, shifts, salary and advances", icon: UsersRound },
  { id: "refunds", label: "Refunds", description: "Find protected receipts and record full refunds", icon: Undo2 },
  { id: "accounting", label: "Integrated accounting", description: "Consolidated cash flow and exact owner cash closing", icon: Calculator },
  { id: "loyalty", label: "Customer loyalty", description: "Anonymous membership, purchases and rewards", icon: Gift },
  { id: "online", label: "Online orders", description: "Customer QR, pickup and delivery request inbox", icon: ShoppingCart },
  { id: "expenses", label: "Expenses", description: "Paid expenses, cash and online spending, stock receipts and monthly register", icon: ReceiptIndianRupee },
  { id: "storefront", label: "Counter", description: "Point of sale and checkout", icon: Store },
  { id: "inventory", label: "Inventory", description: "Ingredients, recipes, purchases and wastage", icon: Package },
  { id: "batches", label: "Batch inventory", description: "Expiry tracking, batch purchases and disposal", icon: Layers },
  { id: "purchase-orders", label: "Purchase orders", description: "Supplier orders, incoming stock and partial receipts", icon: Truck },
  { id: "reconciliation", label: "Bank & UPI reconciliation", description: "Import credits, review payment matches and daily discrepancies", icon: ListChecks },
  { id: "owner-suite", label: "Owner decision centre", description: "Break-even, menu pricing, alerts and branch directory", icon: Compass },
  { id: "paytm", label: "Paytm QR pilot", description: "Gated dynamic QR and signed payment checks", icon: QrCode },
  { id: "profit", label: "Profit reports", description: "All-time profit, costs and CSV exports", icon: TrendingUp },
] as const;
export type ShopView = (typeof shopNavigation)[number]["id"];

// Shared categories keep every destination discoverable and support the page breadcrumb.
export const shopNavigationGroups = [
  { id: "operations", label: "Daily operations", ids: ["dashboard", "storefront", "cash-register", "orders", "online", "menu", "operations-centre"] },
  { id: "reports", label: "Reports & insights", ids: ["cashflow", "monthly", "analytics", "smart", "profit"] },
  { id: "finance", label: "Finance & payments", ids: ["expenses", "accounting", "finance", "reconciliation", "refunds", "paytm"] },
  { id: "inventory", label: "Stock & purchasing", ids: ["inventory", "batches", "purchase-orders"] },
  { id: "people", label: "People & customers", ids: ["staff", "loyalty"] },
  { id: "management", label: "Business management", ids: ["business-setup", "owner-suite"] },
] as const satisfies readonly {id:string;label:string;ids:readonly ShopView[]}[];

export function navigationGroupFor(view:ShopView) {
 return shopNavigationGroups.find(group=>(group.ids as readonly ShopView[]).includes(view));
}
