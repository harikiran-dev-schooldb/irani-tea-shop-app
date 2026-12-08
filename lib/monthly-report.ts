import type { ShopData, Transaction } from "./shop-data";

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function businessDateKey(value: string | Date): string {
  const parts = formatter.formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return [get("year"), get("month"), get("day")].join("-");
}
export const monthKey = (value: string | Date) => businessDateKey(value).slice(0, 7);
export const monthLabel = (month: string) => new Intl.DateTimeFormat("en-IN", {
  month: "long", year: "numeric", timeZone: "UTC",
}).format(new Date(month + "-01T00:00:00Z"));

export function scopeMonth(data: ShopData, month: string): ShopData {
  const orders = data.orders.filter((item) => monthKey(item.createdAt) === month);
  const ids = new Set(orders.map((item) => item.id));
  return {
    ...data,
    orders,
    orderItems: data.orderItems.filter((item) => ids.has(item.orderId)),
    transactions: data.transactions.filter((item) => monthKey(item.createdAt) === month),
    closings: data.closings.filter((item) => item.businessDate.slice(0, 7) === month),
  };
}

export function monthlySummary(transactions: Transaction[]) {
  let cash = 0, online = 0, expenses = 0, cashExpenses = 0, saleCount = 0;
  for (const transaction of transactions) {
    if (transaction.type === "expense") {expenses += transaction.amount;if(transaction.paymentMode!=="online")cashExpenses+=transaction.amount;}
    else if (transaction.type === "sale") {
      if(transaction.amount>0)saleCount++;
      if (transaction.paymentMode === "online") online += transaction.amount;
      else cash += transaction.amount;
    }
  }
  return { cash, online, sales: cash + online, expenses, cashBalance: cash - cashExpenses, net: cash + online - expenses, saleCount };
}

export function monthlyDays(transactions: Transaction[], month: string, today = businessDateKey(new Date())) {
  const [year, monthNumber] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const grouped = new Map<string, Transaction[]>();
  for (const entry of transactions) {
    const day = businessDateKey(entry.createdAt);
    if (day.slice(0, 7) !== month) continue;
    const entries = grouped.get(day) ?? [];
    entries.push(entry);
    grouped.set(day, entries);
  }
  return Array.from({ length }, (_, i) => month + "-" + String(i + 1).padStart(2, "0"))
    .filter((date) => date <= today || grouped.has(date))
    .map((date) => ({ date, ...monthlySummary(grouped.get(date) ?? []) }));
}

/** Calendar bounds in IST; the upper bound is exclusive. */
export function monthBounds(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Number(month.slice(0,4)) < 2000 || Number(month.slice(0,4)) > 2099) throw new Error("Choose a valid month.");
  const [year, m] = month.split("-").map(Number);
  const next = m === 12 ? (year + 1) + "-01" : year + "-" + String(m + 1).padStart(2, "0");
  return { start: new Date(month + "-01T00:00:00+05:30"), end: new Date(next + "-01T00:00:00+05:30"), firstDay: month + "-01", nextDay: next + "-01" };
}
