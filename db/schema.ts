import { sql } from "drizzle-orm";
import {
  boolean,
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const orderStatus = pgEnum("order_status", [
  "preparing",
  "ready",
  "completed",
]);
export const transactionType = pgEnum("transaction_type", ["sale", "expense"]);
export const orderNumberSequence = pgSequence("order_number_seq", {
  startWith: 101,
});

export const menuItems = pgTable(
  "menu_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    price: integer("price").notNull(),
    isAvailable: boolean("is_available").notNull().default(true),
    stockQty: integer("stock_qty").notNull().default(50),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(10),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("menu_items_category_idx").on(table.category)],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderNo: integer("order_no")
      .notNull()
      .unique()
      .default(sql`nextval('order_number_seq')`),
    customer: text("customer").notNull().default("Walk-in"),
    itemCount: integer("item_count").notNull(),
    total: integer("total").notNull(),
    status: orderStatus("status").notNull().default("preparing"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("orders_created_at_idx").on(table.createdAt)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    menuItemId: uuid("menu_item_id").references(() => menuItems.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: integer("unit_price").notNull(),
    recipeCostPaise: bigint("recipe_cost_paise", {mode:"number"}),
  },
  (table) => [index("order_items_order_id_idx").on(table.orderId)],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: transactionType("type").notNull(),
    stockReceipt: boolean("stock_receipt").notNull().default(false),
    category: text("category").notNull(),
    amount: integer("amount").notNull(),
    note: text("note").notNull().default(""),
    paymentMode: text("payment_mode").notNull().default("cash"),
    orderId: uuid("order_id").references(() => orders.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("transactions_created_at_idx").on(table.createdAt),
    index("transactions_type_idx").on(table.type),
    index("transactions_payment_mode_idx").on(table.paymentMode),
  ],
);

export const dailyClosings = pgTable(
  "daily_closings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessDate: date("business_date").notNull(),
    openingCash: integer("opening_cash").notNull().default(0),
    expectedCash: integer("expected_cash").notNull(),
    actualCash: integer("actual_cash").notNull(),
    difference: integer("difference").notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("daily_closings_business_date_idx").on(table.businessDate),
  ],
);

/**
 * Ingredient quantities are stored in small base units: ml, g or pieces.
 * Unit costs use paise per base unit to avoid floating-point cost drift.
 */
export const ingredients = pgTable(
  "ingredients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    unit: text("unit").notNull(),
    stockQty: integer("stock_qty").notNull().default(0),
    reorderAt: integer("reorder_at").notNull().default(0),
    batchTracked: boolean("batch_tracked").notNull().default(false),
    unitCostPaise: integer("unit_cost_paise").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ingredients_name_unique").on(table.name)],
);

export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    menuItemId: uuid("menu_item_id").notNull().references(() => menuItems.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
  },
  (table) => [
    uniqueIndex("recipe_ingredients_item_ingredient_unique").on(table.menuItemId, table.ingredientId),
  ],
);

export const ingredientPurchases = pgTable(
  "ingredient_purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    totalCostPaise: integer("total_cost_paise").notNull(),
    supplier: text("supplier").notNull().default(""),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ingredient_purchases_created_at_idx").on(table.createdAt)],
);

export const ingredientMovements = pgTable(
  "ingredient_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "cascade" }),
    quantityChange: integer("quantity_change").notNull(),
    unitCostPaise: integer("unit_cost_paise").notNull(),
    reason: text("reason").notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ingredient_movements_ingredient_idx").on(table.ingredientId),
    index("ingredient_movements_order_idx").on(table.orderId),
    index("ingredient_movements_created_at_idx").on(table.createdAt),
  ],
);

/** Owner capital movements are not operating sales or expenses. */
export const capitalMovements = pgTable("capital_movements", {
  id: uuid("id").primaryKey(),
  kind: text("kind").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  paymentMode: text("payment_mode").notNull(),
  businessDate: date("business_date").notNull(),
  note: text("note").notNull().default(""),
  recordedBy: text("recorded_by").notNull(),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, t=>[
  index("capital_movements_date_idx").on(t.businessDate),
  check("capital_kind_valid",sql`${t.kind} in ('investment','withdrawal')`),
  check("capital_amount_positive",sql`${t.amountPaise} > 0`),
  check("capital_mode_valid",sql`${t.paymentMode} in ('cash','online')`),
]);

/** One payable per explicitly registered ingredient purchase; no inferred debt. */
export const supplierInvoices = pgTable("supplier_invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  purchaseId: uuid("purchase_id").notNull().references(()=>ingredientPurchases.id,{onDelete:"restrict"}),
  supplier: text("supplier").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  paidPaise: integer("paid_paise").notNull().default(0),
  invoiceDate: date("invoice_date").notNull(),
  dueDate: date("due_date"),
  reference: text("reference").notNull().default(""),
  recordedBy: text("recorded_by").notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[
  uniqueIndex("supplier_invoices_purchase_unique").on(t.purchaseId),
  index("supplier_invoices_due_idx").on(t.dueDate),
  check("supplier_invoice_amount_positive",sql`${t.amountPaise} > 0`),
  check("supplier_invoice_paid_range",sql`${t.paidPaise} >= 0 and ${t.paidPaise} <= ${t.amountPaise}`),
  check("supplier_invoice_due_valid",sql`${t.dueDate} is null or ${t.dueDate} >= ${t.invoiceDate}`),
]);

export const supplierPayments = pgTable("supplier_payments", {
  id: uuid("id").primaryKey(),
  invoiceId: uuid("invoice_id").notNull().references(()=>supplierInvoices.id,{onDelete:"restrict"}),
  amountPaise: integer("amount_paise").notNull(),
  paymentMode: text("payment_mode").notNull(),
  businessDate: date("business_date").notNull(),
  note: text("note").notNull().default(""),
  recordedBy: text("recorded_by").notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[
  index("supplier_payments_invoice_idx").on(t.invoiceId),
  index("supplier_payments_date_idx").on(t.businessDate),
  check("supplier_payment_amount_positive",sql`${t.amountPaise} > 0`),
  check("supplier_payment_mode_valid",sql`${t.paymentMode} in ('cash','online')`),
]);

export const staffProfiles = pgTable("staff_profiles", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  clerkUserId: text("clerk_user_id"),
  role: text("role").notNull().default("employee"),
  active: boolean("active").notNull().default(true),
  monthlySalaryPaise: integer("monthly_salary_paise").notNull().default(0),
  shiftStart: text("shift_start").notNull().default("04:30"),
  shiftEnd: text("shift_end").notNull().default("11:00"),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[
  uniqueIndex("staff_profiles_clerk_unique").on(t.clerkUserId),
  check("staff_role_valid",sql`${t.role} in ('employee','cashier')`),
  check("staff_salary_nonnegative",sql`${t.monthlySalaryPaise} >= 0`),
  check("staff_shift_valid",sql`${t.shiftStart} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and ${t.shiftEnd} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and ${t.shiftStart} <> ${t.shiftEnd}`),
]);

export const staffAttendance = pgTable("staff_attendance", {
  id: uuid("id").primaryKey(),
  staffId: uuid("staff_id").notNull().references(()=>staffProfiles.id,{onDelete:"restrict"}),
  businessDate: date("business_date").notNull(),
  checkIn: timestamp("check_in",{withTimezone:true}).notNull(),
  checkOut: timestamp("check_out",{withTimezone:true}),
  recordedBy: text("recorded_by").notNull(),
},t=>[
  index("staff_attendance_date_idx").on(t.businessDate),
  uniqueIndex("staff_attendance_open_unique").on(t.staffId).where(sql`${t.checkOut} is null`),
  check("staff_attendance_time_valid",sql`${t.checkOut} is null or ${t.checkOut} > ${t.checkIn}`),
]);

export const staffPayroll = pgTable("staff_payroll", {
  id: uuid("id").primaryKey(),
  staffId: uuid("staff_id").notNull().references(()=>staffProfiles.id,{onDelete:"restrict"}),
  kind: text("kind").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  payMonth: text("pay_month").notNull(),
  businessDate: date("business_date").notNull(),
  paymentMode: text("payment_mode").notNull(),
  note: text("note").notNull().default(""),
  recordedBy: text("recorded_by").notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[
  index("staff_payroll_month_idx").on(t.payMonth),
  check("staff_payroll_kind_valid",sql`${t.kind} in ('salary','advance')`),
  check("staff_payroll_amount_positive",sql`${t.amountPaise} > 0`),
  check("staff_payroll_mode_valid",sql`${t.paymentMode} in ('cash','online')`),
  check("staff_payroll_month_valid",sql`${t.payMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
]);

export const staffAudit = pgTable("staff_audit", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(),
  targetId: text("target_id").notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("staff_audit_created_idx").on(t.createdAt)]);

/** Immutable checkout acknowledgement. No cascading FK: a retry must never
 * create another order even if a historical order is removed. */
export const checkoutRequests = pgTable("checkout_requests",{
  id:uuid("id").primaryKey(),
  actorId:text("actor_id").notNull(),
  fingerprint:text("fingerprint").notNull(),
  orderId:uuid("order_id").notNull(),
  receipt:jsonb("receipt").notNull().$type<import("../lib/pos-checkout").CheckoutReceipt>(),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex("checkout_requests_order_unique").on(t.orderId)]);

export const orderRefunds=pgTable("order_refunds",{
  id:uuid("id").primaryKey(),
  orderId:uuid("order_id").notNull().references(()=>orders.id,{onDelete:"restrict"}),
  originalTransactionId:uuid("original_transaction_id").notNull().references(()=>transactions.id,{onDelete:"restrict"}),
  amount:integer("amount").notNull(),
  paymentMode:text("payment_mode").notNull(),
  reason:text("reason").notNull(),
  reference:text("reference").notNull().default(""),
  restocked:boolean("restocked").notNull().default(false),
  actorId:text("actor_id").notNull(),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[
  uniqueIndex("order_refunds_order_unique").on(t.orderId),
  index("order_refunds_created_idx").on(t.createdAt),
  check("order_refunds_amount_positive",sql`${t.amount}>0`),
  check("order_refunds_mode_valid",sql`${t.paymentMode} in ('cash','online')`),
]);

/** Owner cash reconciliation. Historical integer-rupee POS closings are preserved. */
export const accountingClosings=pgTable("accounting_closings",{
 businessDate:date("business_date").primaryKey(),
 openingPaise:bigint("opening_paise",{mode:"number"}).notNull(),
 cashMovementPaise:bigint("cash_movement_paise",{mode:"number"}).notNull(),
 expectedPaise:bigint("expected_paise",{mode:"number"}).notNull(),
 actualPaise:bigint("actual_paise",{mode:"number"}).notNull(),
 differencePaise:bigint("difference_paise",{mode:"number"}).notNull(),
 recordedBy:text("recorded_by").notNull(),
 closedAt:timestamp("closed_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[
 check("accounting_closing_amounts_valid",sql`${t.openingPaise}>=0 and ${t.actualPaise}>=0`),
 check("accounting_closing_expected_valid",sql`${t.expectedPaise}=${t.openingPaise}+${t.cashMovementPaise} and ${t.differencePaise}=${t.actualPaise}-${t.expectedPaise}`),
]);

export const loyaltyMembers=pgTable("loyalty_members",{
 id:uuid("id").primaryKey(),code:text("code").notNull(),nickname:text("nickname").notNull().default(""),
 active:boolean("active").notNull().default(true),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex("loyalty_members_code_unique").on(t.code),check("loyalty_code_valid",sql`${t.code} ~ '^[A-F0-9]{12}$'`)]);
export const loyaltyClaims=pgTable("loyalty_claims",{
 orderId:uuid("order_id").primaryKey().references(()=>orders.id,{onDelete:"restrict"}),
 memberId:uuid("member_id").notNull().references(()=>loyaltyMembers.id,{onDelete:"restrict"}),
 points:integer("points").notNull(),actorId:text("actor_id").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("loyalty_claims_member_idx").on(t.memberId),check("loyalty_claim_points_valid",sql`${t.points}>0`)]);
export const loyaltyRewards=pgTable("loyalty_rewards",{
 id:uuid("id").primaryKey(),memberId:uuid("member_id").notNull().references(()=>loyaltyMembers.id,{onDelete:"restrict"}),
 menuItemId:uuid("menu_item_id").references(()=>menuItems.id,{onDelete:"set null"}),itemName:text("item_name").notNull(),
 points:integer("points").notNull(),actorId:text("actor_id").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("loyalty_rewards_member_idx").on(t.memberId),check("loyalty_reward_points_valid",sql`${t.points}=10`)]);

type OnlineLine = { id: string; name: string; quantity: number; unitPrice: number };
export const customerAccounts = pgTable("customer_accounts", {
  id: uuid("id").primaryKey(),
  phone: text("phone").notNull(),
  name: text("name").notNull().default(""),
  address: text("address").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("customer_accounts_phone_unique").on(table.phone),
  check("customer_accounts_phone_valid", sql`${table.phone} ~ '^[6-9][0-9]{9}$'`),
]);

export const customerSessions = pgTable("customer_sessions", {
  id: uuid("id").primaryKey(),
  accountId: uuid("account_id").notNull().references(() => customerAccounts.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("customer_sessions_token_unique").on(table.tokenHash),
  index("customer_sessions_account_idx").on(table.accountId),
  index("customer_sessions_expiry_idx").on(table.expiresAt),
]);

export const customerOtpChallenges = pgTable("customer_otp_challenges", {
  id: uuid("id").primaryKey(),
  phone: text("phone").notNull(),
  purpose: text("purpose").notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("customer_otp_phone_idx").on(table.phone),
  index("customer_otp_expiry_idx").on(table.expiresAt),
  check("customer_otp_purpose_valid", sql`${table.purpose} in ('checkout','signin')`),
  check("customer_otp_attempts_valid", sql`${table.attempts} between 0 and 5`),
]);

export const onlineOrders = pgTable("online_orders", {
  id: uuid("id").primaryKey(),
  customerAccountId: uuid("customer_account_id").references(() => customerAccounts.id, { onDelete: "set null" }),
  customer: text("customer").notNull(),
  phone: text("phone").notNull(),
  address: text("address").notNull().default(""),
  fulfillment: text("fulfillment").notNull(),
  status: text("status").notNull().default("pending"),
  lines: jsonb("lines").$type<OnlineLine[]>().notNull(),
  subtotal: integer("subtotal").notNull(),
  deliveryFee: integer("delivery_fee").notNull().default(0),
  total: integer("total").notNull(),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
  estimatedReadyAt: timestamp("estimated_ready_at", { withTimezone: true }),
  paymentMethod: text("payment_method").notNull().default("cash"),
  loyaltyCode: text("loyalty_code"),
  posOrderId: uuid("pos_order_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("online_orders_created_idx").on(table.createdAt),
  index("online_orders_customer_idx").on(table.customerAccountId, table.createdAt),
  uniqueIndex("online_orders_active_phone_idx").on(table.phone).where(sql`status in ('awaiting_payment','pending','accepted','preparing','ready','out_for_delivery')`),
]);

type OnlineWindow = { start: string; end: string };
export const onlineShopSettings = pgTable("online_shop_settings", {
  id: text("id").primaryKey().default("primary"),
  acceptingOrders: boolean("accepting_orders").notNull().default(true),
  deliveryEnabled: boolean("delivery_enabled").notNull().default(false),
  prepMinutes: integer("prep_minutes").notNull().default(20),
  windows: jsonb("windows").$type<OnlineWindow[]>().notNull().default(sql`'[{"start":"04:30","end":"11:00"},{"start":"15:00","end":"20:00"}]'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [check("online_prep_minutes_valid", sql`${table.prepMinutes} between 5 and 180`)]);

export const onlinePaymentIntents = pgTable("online_payment_intents", {
  orderId: uuid("order_id").primaryKey().references(() => onlineOrders.id, { onDelete: "restrict" }),
  merchantId: text("merchant_id").notNull(),
  mode: text("mode").notNull(),
  providerOrderId: text("provider_order_id").notNull(),
  state: text("state").notNull().default("creating"),
  qrImage: text("qr_image"),
  txnId: text("txn_id"),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("online_payment_provider_unique").on(table.providerOrderId),
  uniqueIndex("online_payment_txn_unique").on(table.merchantId, table.txnId).where(sql`${table.txnId} is not null`),
  check("online_payment_mode_valid", sql`${table.mode} in ('staging','production')`),
  check("online_payment_state_valid", sql`${table.state} in ('creating','ready','verified','review','failed')`),
]);

export const onlineRateLimits = pgTable("online_rate_limits", {
  key: text("key").primaryKey(),
  bucket: integer("bucket").notNull(),
  hits: integer("hits").notNull().default(1),
});

/** Immutable first automatic operating summary per completed IST day. */
export const dailyBusinessSummaries=pgTable("daily_business_summaries",{
 businessDate:date("business_date").primaryKey(),
 summary:jsonb("summary").$type<import("../lib/smart-business").DailySummary>().notNull(),
 generatedAt:timestamp("generated_at",{withTimezone:true}).notNull().defaultNow(),
});

export const ingredientBatches=pgTable("ingredient_batches",{
 id:uuid("id").primaryKey(),ingredientId:uuid("ingredient_id").notNull().references(()=>ingredients.id,{onDelete:"restrict"}),
 label:text("label").notNull(),receivedOn:date("received_on").notNull(),expiresOn:date("expires_on"),
 receivedQty:integer("received_qty").notNull(),remainingQty:integer("remaining_qty").notNull(),
 unitCostPaise:integer("unit_cost_paise").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("ingredient_batches_ingredient_idx").on(t.ingredientId),check("ingredient_batch_quantities",sql`${t.receivedQty}>0 and ${t.remainingQty}>=0 and ${t.remainingQty}<=${t.receivedQty} and ${t.unitCostPaise}>=0`)]);
export const ingredientBatchEvents=pgTable("ingredient_batch_events",{
 id:uuid("id").primaryKey().defaultRandom(),ingredientId:uuid("ingredient_id").notNull().references(()=>ingredients.id,{onDelete:"restrict"}),
 batchId:uuid("batch_id").references(()=>ingredientBatches.id,{onDelete:"restrict"}),kind:text("kind").notNull(),
 quantity:integer("quantity").notNull(),actorId:text("actor_id").notNull(),detail:jsonb("detail").notNull(),
 createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("ingredient_batch_events_ingredient_idx").on(t.ingredientId)]);

export const purchaseOrders=pgTable("purchase_orders",{
 id:uuid("id").primaryKey(),supplier:text("supplier").notNull(),status:text("status").notNull().default("draft"),
 expectedOn:date("expected_on"),note:text("note").notNull().default(""),createdBy:text("created_by").notNull(),
 createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("purchase_orders_status_idx").on(t.status),check("po_status_valid",sql`${t.status} in ('draft','issued','partial','received','cancelled')`),check("po_supplier_valid",sql`length(trim(${t.supplier})) between 1 and 120`)]);
export const purchaseOrderLines=pgTable("purchase_order_lines",{
 id:uuid("id").primaryKey(),orderId:uuid("order_id").notNull().references(()=>purchaseOrders.id,{onDelete:"restrict"}),
 ingredientId:uuid("ingredient_id").notNull().references(()=>ingredients.id,{onDelete:"restrict"}),
 orderedQty:integer("ordered_qty").notNull(),receivedQty:integer("received_qty").notNull().default(0),estimatedCostPaise:integer("estimated_cost_paise").notNull(),
},t=>[uniqueIndex("po_line_ingredient_unique").on(t.orderId,t.ingredientId),check("po_line_quantity_valid",sql`${t.orderedQty} between 1 and 1000000 and ${t.receivedQty} between 0 and ${t.orderedQty}`),check("po_line_cost_valid",sql`${t.estimatedCostPaise} between 0 and 2000000000`)]);
export const purchaseOrderEvents=pgTable("purchase_order_events",{
 id:uuid("id").primaryKey(),orderId:uuid("order_id").notNull().references(()=>purchaseOrders.id,{onDelete:"restrict"}),
 kind:text("kind").notNull(),actorId:text("actor_id").notNull(),detail:jsonb("detail").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("purchase_order_events_order_idx").on(t.orderId)]);
export const purchaseOrderReceipts=pgTable("purchase_order_receipts",{
 id:uuid("id").primaryKey().references(()=>ingredientPurchases.id,{onDelete:"restrict"}),
 lineId:uuid("line_id").notNull().references(()=>purchaseOrderLines.id,{onDelete:"restrict"}),
 quantity:integer("quantity").notNull(),actualCostPaise:integer("actual_cost_paise").notNull(),
 payableRegistered:boolean("payable_registered").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("purchase_order_receipts_line_idx").on(t.lineId),check("po_receipt_valid",sql`${t.quantity}>0 and ${t.actualCostPaise}>0`)]);

export const reconciliationCredits=pgTable("reconciliation_credits",{
 id:uuid("id").primaryKey().defaultRandom(),accountAlias:text("account_alias").notNull(),reference:text("reference").notNull(),
 businessDate:date("business_date").notNull(),amountPaise:integer("amount_paise").notNull(),excludedReason:text("excluded_reason"),
 importedBy:text("imported_by").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex("reconciliation_credit_unique").on(t.accountAlias,t.reference),index("reconciliation_credit_date_idx").on(t.businessDate),check("recon_credit_amount_valid",sql`${t.amountPaise} between 1 and 2000000000`),check("recon_credit_account_valid",sql`length(${t.accountAlias}) between 1 and 40`),check("recon_credit_reference_valid",sql`length(${t.reference}) between 1 and 80`)]);
export const reconciliationLinks=pgTable("reconciliation_links",{
 creditId:uuid("credit_id").primaryKey().references(()=>reconciliationCredits.id,{onDelete:"restrict"}),
 saleId:uuid("sale_id").notNull().references(()=>transactions.id,{onDelete:"restrict"}),
 matchedBy:text("matched_by").notNull(),matchedAt:timestamp("matched_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex("reconciliation_sale_unique").on(t.saleId)]);
export const reconciliationEvents=pgTable("reconciliation_events",{
 id:uuid("id").primaryKey(),kind:text("kind").notNull(),actorId:text("actor_id").notNull(),
 fingerprint:text("fingerprint").notNull(),detail:jsonb("detail").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("reconciliation_events_time_idx").on(t.createdAt)]);

export const dailyReportDeliveries=pgTable("daily_report_deliveries",{
 businessDate:date("business_date").primaryKey(),status:text("status").notNull().default("attempting"),
 providerMessageId:text("provider_message_id"),attemptedAt:timestamp("attempted_at",{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp("updated_at",{withTimezone:true}).notNull().defaultNow()
},t=>[check("daily_report_delivery_status",sql`${t.status} in ('attempting','accepted','failed','unknown')`)]);
export const paytmCheckoutIntents=pgTable("paytm_checkout_intents",{
 id:uuid("id").primaryKey(),actorId:text("actor_id").notNull(),merchantId:text("merchant_id").notNull(),mode:text("mode").notNull(),
 providerOrderId:text("provider_order_id").notNull(),fingerprint:text("fingerprint").notNull(),intent:jsonb("intent").$type<{requestId:string;paymentMode:"online";total:number;itemCount:number;items:{id:string;quantity:number}[]}>().notNull(),
 amountRupees:integer("amount_rupees").notNull(),state:text("state").notNull().default("creating"),qrImage:text("qr_image"),txnId:text("txn_id"),
 checkedAt:timestamp("checked_at",{withTimezone:true}),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow()
},t=>[uniqueIndex("paytm_provider_order_unique").on(t.providerOrderId),uniqueIndex("paytm_txn_unique").on(t.merchantId,t.txnId).where(sql`${t.txnId} is not null`),uniqueIndex("paytm_actor_open_unique").on(t.actorId).where(sql`${t.state} in ('creating','ready','verified','review')`),check("paytm_amount_valid",sql`${t.amountRupees}>0`),check("paytm_mode_valid",sql`${t.mode} in ('staging','production')`),check("paytm_state_valid",sql`${t.state} in ('creating','ready','verified','review','failed','completed','test-verified')`)]);

export const stockExpenseReceipts=pgTable("stock_expense_receipts",{
 id:uuid("id").primaryKey().references(()=>transactions.id,{onDelete:"restrict"}),
 actorId:text("actor_id").notNull(),fingerprint:text("fingerprint").notNull(),
 supplier:text("supplier").notNull(),invoiceReference:text("invoice_reference").notNull().default(""),
 lines:jsonb("lines").notNull(),attachmentBase64:text("attachment_base64"),attachmentMime:text("attachment_mime"),
 createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("stock_expense_receipts_created_idx").on(t.createdAt)]);

export const businessSetupRequests=pgTable("business_setup_requests",{id:uuid("id").primaryKey(),actorId:text("actor_id").notNull(),fingerprint:text("fingerprint").notNull(),kind:text("kind").notNull(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow()});
export const shopSupplierDirectory=pgTable("shop_supplier_directory",{id:uuid("id").primaryKey().defaultRandom(),name:text("name").notNull(),note:text("note").notNull().default(""),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow()},t=>[uniqueIndex("shop_supplier_directory_name_idx").on(sql`lower(trim(${t.name}))`)]);
export const businessAutomationRuns=pgTable("business_automation_runs",{businessDate:date("business_date").primaryKey(),snapshot:jsonb("snapshot").notNull(),generatedAt:timestamp("generated_at",{withTimezone:true}).notNull().defaultNow()});

export const shopPushDevices=pgTable("shop_push_devices",{
 endpointHash:text("endpoint_hash").primaryKey(),endpoint:text("endpoint").notNull(),actorId:text("actor_id").notNull(),
 orders:boolean("orders").notNull().default(true),stock:boolean("stock").notNull().default(true),daily:boolean("daily").notNull().default(true),
 lastTestAt:timestamp("last_test_at",{withTimezone:true}),updatedAt:timestamp("updated_at",{withTimezone:true}).notNull().defaultNow()
},t=>[index("shop_push_devices_actor_idx").on(t.actorId)]);
export const shopPushEvents=pgTable("shop_push_events",{eventKey:text("event_key").primaryKey(),createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow()});
