import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Razorpay from "razorpay";

export interface RazorpayRuntimeConfig {
  keyId: string;
  keySecret: string;
  isLiveTestMode: boolean;
  source: "razorpay-keys.json" | "env" | "unconfigured";
}

function readKeysFile(): { keyId: string; keySecret: string } {
  try {
    const filePath = path.join(process.cwd(), "razorpay-keys.json");
    if (!fs.existsSync(filePath)) return { keyId: "", keySecret: "" };
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as {
      RAZORPAY_KEY_ID?: string;
      RAZORPAY_KEY_SECRET?: string;
    };
    return {
      keyId: (parsed.RAZORPAY_KEY_ID || "").trim(),
      keySecret: (parsed.RAZORPAY_KEY_SECRET || "").trim(),
    };
  } catch {
    return { keyId: "", keySecret: "" };
  }
}

export function getRazorpayConfig(): RazorpayRuntimeConfig {
  const fileKeys = readKeysFile();
  const envKeyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
  const envKeySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

  const keyId = fileKeys.keyId || envKeyId;
  const keySecret = fileKeys.keySecret || envKeySecret;
  const isLiveTestMode = keyId.startsWith("rzp_") && keySecret.length > 0;
  const source: RazorpayRuntimeConfig["source"] =
    fileKeys.keyId && fileKeys.keySecret
      ? "razorpay-keys.json"
      : envKeyId && envKeySecret
      ? "env"
      : "unconfigured";

  return {
    keyId,
    keySecret,
    isLiveTestMode,
    source,
  };
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  razorpayOrderId: string;
  amountPaise: number;
  currency: "INR";
  keyId: string;
}> {
  const cfg = getRazorpayConfig();
  if (!cfg.isLiveTestMode) {
    throw new Error("Razorpay keys are not configured in razorpay-keys.json or environment variables.");
  }

  const amountPaise = Math.max(100, Math.round(params.amountPaise));
  const client = new Razorpay({
    key_id: cfg.keyId,
    key_secret: cfg.keySecret,
  });

  const created = await client.orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt: params.receipt.slice(0, 40),
    notes: params.notes || {},
  });

  return {
    razorpayOrderId: created.id,
    amountPaise: Number(created.amount),
    currency: "INR",
    keyId: cfg.keyId,
  };
}

export function signRazorpayPayload(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const cfg = getRazorpayConfig();
  if (!cfg.isLiveTestMode || !cfg.keySecret) {
    return false;
  }
  if (!params.razorpayOrderId || !params.razorpayPaymentId || !params.razorpaySignature) {
    return false;
  }

  const expected = signRazorpayPayload(params.razorpayOrderId, params.razorpayPaymentId, cfg.keySecret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(params.razorpaySignature, "utf8");

  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}
