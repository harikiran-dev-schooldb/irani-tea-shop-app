"use client";

import { CalendarDays, Download, TrendingUp, TrendingDown, Banknote, Smartphone, IndianRupee, WalletCards } from "lucide-react";
import type { ShopData } from "@/lib/shop-data";
import { businessDateKey, monthKey, monthLabel, monthlyDays, monthlySummary } from "@/lib/monthly-report";

const money = (value: number) => value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export function MonthPicker({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const currentMonth = monthKey(new Date());
  return (
    <div className="report-toolbar page-date-filter monthly-picker">
      <label>
        <CalendarDays size={18} />
        <span>Report month</span>
        <input type="month" aria-label="Select report month" value={month} max={currentMonth}
          onChange={(event) => { if (/^\d{4}-\d{2}$/.test(event.target.value) && event.target.value <= currentMonth) onChange(event.target.value); }} />
      </label>
      <div className="date-presets">
        <button type="button" className="text-button" aria-pressed={month === currentMonth} onClick={() => onChange(currentMonth)}>This month</button>
      </div>
    </div>
  );
}

export default function MonthlyReport({ data, month, onMonthChange }: { data: ShopData; month: string; onMonthChange: (month: string) => void }) {
  const totals = monthlySummary(data.transactions);
  const days = monthlyDays(data.transactions, month);
  const max = Math.max(1, ...days.flatMap((day) => [day.sales, day.expenses]));
  const refunds=data.transactions.filter(t=>t.type==="sale"&&t.amount<0).reduce((n,t)=>n-t.amount,0);
  const cards = [
    { label: "Net sales", value: totals.sales, icon: TrendingUp, tone: "coffee" },
    { label: "Cash sales", value: totals.cash, icon: Banknote, tone: "gold" },
    { label: "UPI / Online", value: totals.online, icon: Smartphone, tone: "blue" },
    { label: "Expenses", value: totals.expenses, icon: TrendingDown, tone: "red" },
    { label: "Cash balance", value: totals.cashBalance, icon: WalletCards, tone: "gold" },
    { label: "Monthly net", value: totals.net, icon: IndianRupee, tone: totals.net < 0 ? "red" : "coffee" },
  ];
  function downloadCsv() {
    const rows = [
      ["Date", "Cash sales", "UPI sales", "Net sales", "Expenses", "Cash balance", "Net", "Sale entries"],
      ...days.map((day) => [day.date, day.cash, day.online, day.sales, day.expenses, day.cashBalance, day.net, day.saleCount]),
      ["TOTAL", totals.cash, totals.online, totals.sales, totals.expenses, totals.cashBalance, totals.net, totals.saleCount],
    ];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map((row) => row.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "irani-monthly-report-" + month + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="page-content monthly-report">
      <div className="page-tools monthly-heading">
        <div><p>Business reporting</p><h3>{monthLabel(month)}</h3></div>
        <button className="primary" type="button" onClick={downloadCsv}><Download size={17} /> Export CSV</button>
      </div>
      <MonthPicker month={month} onChange={onMonthChange} />
      <div className="metric-grid monthly-metrics">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <article className="metric" key={label}>
            <div className={"metric-icon " + tone}><Icon size={20} /></div>
            <span>{label}</span><strong>{money(value)}</strong>
          </article>
        ))}
      </div>
      <p className="monthly-note">Net sales include refunds recorded in this month ({money(refunds)}). Cash balance = net cash sales minus recorded expenses. Monthly net is not inventory-adjusted profit. All dates use IST. Negative daily sales are shown in the table; bars show positive values only.</p>
      <section className="panel monthly-trend">
        <div className="panel-head"><div><span>Daily performance</span><h3>Sales vs expenses</h3></div></div>
        <div className="monthly-chart-scroll">
          <div className="monthly-chart" aria-label="Daily sales and expenses chart; exact values in the table below">
            {days.map((day) => (
              <div className="monthly-chart-day" key={day.date} title={day.date + ": Sales " + money(day.sales) + ", expenses " + money(day.expenses)}>
                <div className="monthly-bars"><i style={{ height: (Math.max(0,day.sales) / max * 100) + "%" }} /><i style={{ height: (day.expenses / max * 100) + "%" }} /></div>
                <small>{Number(day.date.slice(-2))}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="monthly-legend"><span><i /> Sales</span><span><i /> Expenses</span></div>
      </section>
      <section className="panel">
        <div className="panel-head"><div><span>{totals.saleCount} sale entries · {data.orders.length} orders</span><h3>Day-wise monthly statement</h3></div></div>
        <div className="monthly-table-scroll">
          <table className="monthly-table">
            <caption className="sr-only">Daily financial report for {monthLabel(month)}</caption>
            <thead><tr>{["Date", "Cash", "UPI", "Sales", "Expenses", "Cash balance", "Net"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{days.map((day) => (
              <tr key={day.date}><th scope="row">{new Date(day.date + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</th>
                {[day.cash, day.online, day.sales, day.expenses, day.cashBalance, day.net].map((value, index) => <td className={value < 0 ? "monthly-negative" : ""} key={index}>{money(value)}</td>)}
              </tr>
            ))}</tbody>
            <tfoot><tr><th scope="row">Total</th>{[totals.cash, totals.online, totals.sales, totals.expenses, totals.cashBalance, totals.net].map((value, index) => <td className={value < 0 ? "monthly-negative" : ""} key={index}>{money(value)}</td>)}</tr></tfoot>
          </table>
        </div>
        {!data.transactions.length && <p className="monthly-note">No transactions recorded for {monthLabel(month)}.</p>}
      </section>
      <p className="monthly-note">Report as of {businessDateKey(new Date())}. Historical months include all calendar days; this month includes elapsed days and any future-dated recorded entries.</p>
    </div>
  );
}
