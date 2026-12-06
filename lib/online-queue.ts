export type QueueOrder = {
  status: string;
  createdAt: string;
  scheduledFor: string | null;
  estimatedReadyAt: string | null;
};
const MINUTE = 60000;
export const isKitchenOrder = (o: QueueOrder) => o.status === "accepted" || o.status === "preparing";
export function dueAt(o: QueueOrder, prepMinutes: number): number {
  const scheduled = o.scheduledFor ? Date.parse(o.scheduledFor) : NaN;
  const estimate = o.estimatedReadyAt ? Date.parse(o.estimatedReadyAt) : NaN;
  if (Number.isFinite(scheduled)) return Number.isFinite(estimate) ? Math.max(scheduled, estimate) : scheduled;
  return Number.isFinite(estimate) ? estimate : Date.parse(o.createdAt) + prepMinutes * MINUTE;
}
export function kitchenTiming(o: QueueOrder, now: number, prepMinutes: number) {
  const due = dueAt(o, prepMinutes);
  const minutes = Math.ceil((due - now) / MINUTE);
  const upcoming = o.status === "accepted" && !!o.scheduledFor && minutes > prepMinutes;
  return {due, minutes, upcoming, overdue: isKitchenOrder(o) && now > due, dueSoon: isKitchenOrder(o) && !upcoming && minutes >= 0 && minutes <= 5};
}
export function waitingMinutes(o: QueueOrder, now: number) {
  return Math.max(0, Math.floor((now - Date.parse(o.createdAt)) / MINUTE));
}
export function needsAttention(o: QueueOrder, now: number, prepMinutes: number) {
  return (o.status === "pending" && waitingMinutes(o, now) >= 5) || kitchenTiming(o, now, prepMinutes).overdue;
}
export function comparePriority(a: QueueOrder, b: QueueOrder, now: number, prepMinutes: number) {
  const rank = (o: QueueOrder) => o.status === "pending" ? 0 : needsAttention(o, now, prepMinutes) ? 1 : isKitchenOrder(o) ? 2 : 3;
  return rank(a) - rank(b) || (a.status === "pending" && b.status === "pending" ? Date.parse(a.createdAt) - Date.parse(b.createdAt) : dueAt(a, prepMinutes) - dueAt(b, prepMinutes)) || Date.parse(a.createdAt) - Date.parse(b.createdAt);
}
