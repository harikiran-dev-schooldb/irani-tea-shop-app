import { createClerkClient, type User } from "@clerk/backend";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { staffProfiles } from "@/db/schema";
import { resolveShopRole, type ShopRole } from "@/lib/shop-permissions";

type ShopIdentity = {
  source: "clerk" | "local" | "sites";
  userId: string;
  isOwner?: boolean;
  role: ShopRole;
};

function allowedEmails() {
  return new Set(
    (process.env.SHOP_ADMIN_EMAILS ?? "harikiran.dev.schooldb@gmail.com")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

function allowedSchoolDbSlugs() {
  return new Set(
    (process.env.SHOP_ADMIN_SCHOOL_SLUGS ?? "kotak")
      .split(",")
      .map((slug) => slug.trim().toLowerCase())
      .filter(Boolean),
  );
}

const SCHOOL_ADMIN_ROLES = new Set(["SUPER_ADMIN", "SCHOOL_ADMIN"]);


// Resolve the same shop permissions before issuing a ticket and on every API request.
export async function resolveExistingShopUserRole(user: User): Promise<ShopRole | null> {
    const userId = user.id;
    const permittedByEmail = user.emailAddresses.some((entry) =>
      entry.verification?.status === "verified" && allowedEmails().has(entry.emailAddress.toLowerCase()),
    );
    const metadata = user.publicMetadata;
    const schoolSlug = typeof metadata.schoolSlug === "string" ? metadata.schoolSlug : "";
    const role = typeof metadata.role === "string" ? metadata.role : "";
    const permittedBySchoolDb =
      allowedSchoolDbSlugs().has(schoolSlug.toLowerCase()) &&
      SCHOOL_ADMIN_ROLES.has(role);
    const legacyAllowed = permittedByEmail || permittedBySchoolDb;
    const ownerIds = new Set((process.env.SHOP_OWNER_USER_IDS ?? "").split(",").map(value=>value.trim()).filter(Boolean));
    const ownerEmails = new Set((process.env.SHOP_OWNER_EMAILS ?? "").split(",").map(value=>value.trim().toLowerCase()).filter(Boolean));
    const explicitOwner = ownerIds.has(userId) || user.emailAddresses.some(entry=>entry.verification?.status==="verified" && ownerEmails.has(entry.emailAddress.toLowerCase()));
    const staffEnabled = process.env.SHOP_STAFF_ACCESS_ENABLED === "true";
    let staff: {role:string;active:boolean}|undefined;
    if(staffEnabled && !(legacyAllowed&&explicitOwner)){
      [staff]=await getDb().select({role:staffProfiles.role,active:staffProfiles.active}).from(staffProfiles).where(eq(staffProfiles.clerkUserId,userId)).limit(1);
    }
    return resolveShopRole({legacyAllowed,explicitOwner,staffEnabled,staff});
}

export async function authorizeShopRequest(
  request: Request,
): Promise<ShopIdentity | NextResponse> {
  // The identity header is spoofable on a public endpoint. Only trust it
  // when a separately authenticated Sites ingress also supplies a server secret.
  const sitesUserId = request.headers.get("oai-authenticated-user-id")?.trim();
  const expectedSecret = process.env.SHOP_SITES_AUTH_SECRET?.trim();
  const receivedSecret = request.headers.get("x-shop-sites-secret")?.trim();
  if (sitesUserId && expectedSecret && receivedSecret &&
      receivedSecret.length === expectedSecret.length) {
    let mismatch = 0;
    for (let index = 0; index < expectedSecret.length; index++) {
      mismatch |= expectedSecret.charCodeAt(index) ^ receivedSecret.charCodeAt(index);
    }
    if (mismatch === 0) return { source: "sites", userId: sitesUserId, role: "manager" };
  }

  const requestHost = new URL(request.url).hostname;
  if (
    process.env.NODE_ENV !== "production" &&
    (requestHost === "localhost" || requestHost === "127.0.0.1") &&
    !request.headers.has("authorization")
  ) {
    return { source: "local", userId: "local-development", isOwner: true, role: "owner" };
  }

  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
  if (!secretKey || !publishableKey) {
    console.error("Clerk server credentials are not configured.");
    return NextResponse.json({ error: "Shop authentication is unavailable." }, { status: 503 });
  }

  try {
    const clerk = createClerkClient({ secretKey, publishableKey });
    const requestState = await clerk.authenticateRequest(request, {
      acceptsToken: "session_token",
    });
    if (!requestState.isAuthenticated) {
      return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    }

    const { userId } = requestState.toAuth();
    const user = await clerk.users.getUser(userId);
    const shopRole=await resolveExistingShopUserRole(user);
    if(!shopRole)return NextResponse.json({error:"This account is not authorised for the shop."},{status:403});
    return {source:"clerk",userId,isOwner:shopRole==="owner",role:shopRole};
  } catch (error) {
    console.error("Could not authenticate shop request", error);
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }
}
