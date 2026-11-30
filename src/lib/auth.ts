import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { UserRole, UserSummary } from "./types";

export const SESSION_COOKIE_NAME = "sb_session";

function getAuthSecret(): string {
  return (process.env.AUTH_SECRET || "swiftbite-local-dev-secret-change-me").trim();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, originalHex] = storedHash.split(":");
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  return derived.length === original.length && crypto.timingSafeEqual(derived, original);
}

export interface SessionPayload {
  userId: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getAuthSecret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", getAuthSecret()).update(data).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionCookieValue(userId: string, role: UserRole): string {
  return signSessionToken({
    userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  });
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

export function mapUserRow(row: Record<string, unknown>): UserSummary {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone),
    role: row.role as UserRole,
    walletBalancePaise: Number(row.wallet_balance_paise || 0),
    loyaltyPoints: Number(row.loyalty_points || 0),
    createdAt: String(row.created_at),
  };
}
