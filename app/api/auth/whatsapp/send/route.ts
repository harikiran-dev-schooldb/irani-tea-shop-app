import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({ error: "Staff OTP sign-in has been retired. Continue with Google on the shop login page." }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
