import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { NextResponse } from "next/server";
import { getDb } from "@/db";
import { customerAccounts, customerSessions } from "@/db/schema";

export const CUSTOMER_SESSION_COOKIE = "irani_customer_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;

function tokenHash(token: string) {
  return createHash("sha256").update("customer-session:" + token).digest("hex");
}

function cookieValue(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}

export type CustomerAccount = typeof customerAccounts.$inferSelect;

export async function customerSession(request: Request) {
  const token = cookieValue(request, CUSTOMER_SESSION_COOKIE);
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) return null;
  const db = getDb();
  const [row] = await db.select({
    sessionId: customerSessions.id,
    account: customerAccounts,
  }).from(customerSessions).innerJoin(customerAccounts, eq(customerAccounts.id, customerSessions.accountId)).where(and(
    eq(customerSessions.tokenHash, tokenHash(token)),
    gt(customerSessions.expiresAt, new Date()),
  ));
  if (!row) return null;
  void db.update(customerSessions).set({ lastSeenAt: new Date() }).where(eq(customerSessions.id, row.sessionId));
  return { ...row, token };
}

export async function createCustomerSession(accountId: string) {
  const db = getDb(), token = randomBytes(32).toString("base64url");
  await db.insert(customerSessions).values({
    id: randomUUID(), accountId, tokenHash: tokenHash(token),
    expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
  });
  return token;
}

export function attachCustomerSession(response: NextResponse, token: string, remember = true) {
  response.cookies.set(CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    priority: "high",
    ...(remember ? { maxAge: SESSION_SECONDS } : {}),
  });
  return response;
}

export async function revokeCustomerSession(request: Request) {
  const session = await customerSession(request);
  if (session) await getDb().delete(customerSessions).where(eq(customerSessions.id, session.sessionId));
}

export function clearCustomerSession(response: NextResponse) {
  response.cookies.set(CUSTOMER_SESSION_COOKIE, "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0,
  });
  return response;
}
