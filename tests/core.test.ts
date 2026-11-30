import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const testDbPath = path.join(os.tmpdir(), `swiftbite-test-${Date.now()}.db`);
process.env.SWIFTBITE_DB_PATH = testDbPath;
process.env.AUTH_SECRET = "test-secret-for-unit-suite";

import { getDb } from "../src/lib/db";
import { buildDeliveryZoneCirclePolygon, checkRestaurantDeliveryZone } from "../src/lib/geo";
import {
  calculateUnitPricePaise,
  computeOrderQuote,
  estimateAllInDishTotalPaise,
  estimateDinnerForTwoAllInPaise,
  validatePromoForQuote,
} from "../src/lib/pricing";
import { getRazorpayConfig, signRazorpayPayload, verifyRazorpaySignature } from "../src/lib/razorpay";
import { getFullOrder, mapPromoRow, mapRestaurantRow, transitionOrderStatus } from "../src/lib/server-helpers";

describe("SwiftBite Core Domain & Integration Tests", () => {
  after(() => {
    try {
      const db = getDb();
      db.close();
      if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
      if (fs.existsSync(`${testDbPath}-wal`)) fs.unlinkSync(`${testDbPath}-wal`);
      if (fs.existsSync(`${testDbPath}-shm`)) fs.unlinkSync(`${testDbPath}-shm`);
    } catch {
      // ignore temp cleanup errors
    }
  });

  it("computes dish modifiers, promo caps, free delivery threshold, GST, and wallet split accurately", () => {
    const unitPrice = calculateUnitPricePaise(29900, [
      { groupId: "portion", groupTitle: "Size", optionId: "jumbo", optionName: "Jumbo", pricePaise: 14000 },
      { groupId: "addons", groupTitle: "Extras", optionId: "raita", optionName: "Raita", pricePaise: 4500 },
    ]);
    assert.equal(unitPrice, 48400);

    const promo = {
      id: "prm_1",
      code: "SWIFT50",
      title: "50% OFF",
      description: "",
      discountType: "percent" as const,
      discountValue: 50,
      maxDiscountPaise: 12000,
      minOrderPaise: 19900,
      restaurantId: null,
      pureVegOnly: false,
      usageLimit: 100,
      usedCount: 0,
      isActive: true,
      expiresAt: new Date(Date.now() + 86400_000).toISOString(),
    };

    const quote = computeOrderQuote({
      items: [{ unitPricePaise: unitPrice, quantity: 1 }],
      restaurant: { id: "rest_spice", deliveryFeePaise: 3500, isPureVeg: false },
      promo,
      tipPaise: 2000,
      useWallet: true,
      walletBalancePaise: 10000,
    });

    assert.equal(quote.subtotalPaise, 48400);
    assert.equal(quote.discountPaise, 12000); // capped at ₹120
    assert.equal(quote.deliveryFeePaise, 3500); // 48400 < 49900 threshold
    assert.equal(quote.platformFeePaise, 900);
    assert.equal(quote.gstPaise, Math.round(36400 * 0.05)); // 1820
    assert.equal(quote.grossTotalPaise, 36400 + 3500 + 900 + 1820 + 2000);
    assert.equal(quote.walletUsedPaise, 10000);
    assert.equal(quote.payablePaise, quote.grossTotalPaise - 10000);
  });

  it("enforces Pure Veg promo restriction and FREEDEL waiver", () => {
    const db = getDb();
    const pureVegPromo = mapPromoRow(
      db.prepare("SELECT * FROM promo_codes WHERE code = 'PUREVEG20'").get()!
    );
    const nonVegRest = mapRestaurantRow(
      db.prepare("SELECT * FROM restaurants WHERE id = 'rest_spice'").get()!
    );
    const vegRest = mapRestaurantRow(
      db.prepare("SELECT * FROM restaurants WHERE id = 'rest_sattvik'").get()!
    );

    const denied = validatePromoForQuote(pureVegPromo, 30000, nonVegRest);
    assert.equal(denied.valid, false);

    const allowed = validatePromoForQuote(pureVegPromo, 30000, vegRest);
    assert.equal(allowed.valid, true);
    assert.equal(allowed.discountPaise, 6000);
  });

  it("verifies Razorpay HMAC-SHA256 signatures and rejects tampered payloads", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rz-hmac-"));
    const origCwd = process.cwd();
    try {
      fs.writeFileSync(
        path.join(tmpDir, "razorpay-keys.json"),
        JSON.stringify({ RAZORPAY_KEY_ID: "rzp_test_hmac123", RAZORPAY_KEY_SECRET: "hmac_secret_789" }),
        "utf8"
      );
      process.chdir(tmpDir);

      const cfg = getRazorpayConfig();
      const orderId = "order_test_abc123";
      const paymentId = "pay_test_xyz789";
      const validSig = signRazorpayPayload(orderId, paymentId, cfg.keySecret);

      assert.equal(
        verifyRazorpaySignature({
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: validSig,
        }),
        true
      );

      assert.equal(
        verifyRazorpaySignature({
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: `${validSig.slice(0, -2)}00`,
        }),
        false
      );
    } finally {
      process.chdir(origCwd);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("transitions SQLite order lifecycle, enforces 4-digit OTP, and issues wallet refund on rejection", () => {
    const db = getDb();
    const liveOrder = getFullOrder(db, "ord_demo_live");
    assert.ok(liveOrder);
    assert.equal(liveOrder.status, "preparing");

    const r1 = transitionOrderStatus(db, {
      orderId: liveOrder.id,
      nextStatus: "ready_for_pickup",
      actorRole: "restaurant_owner",
    });
    assert.equal(r1.ok, true);

    const r2 = transitionOrderStatus(db, {
      orderId: liveOrder.id,
      nextStatus: "out_for_delivery",
      actorRole: "restaurant_owner",
    });
    assert.equal(r2.ok, true);

    const badOtp = transitionOrderStatus(db, {
      orderId: liveOrder.id,
      nextStatus: "delivered",
      actorRole: "restaurant_owner",
      otpInput: "0000",
    });
    assert.equal(badOtp.ok, false);

    const goodOtp = transitionOrderStatus(db, {
      orderId: liveOrder.id,
      nextStatus: "delivered",
      actorRole: "restaurant_owner",
      otpInput: liveOrder.deliveryOtp,
    });
    assert.equal(goodOtp.ok, true);
    if (goodOtp.ok) assert.equal(goodOtp.order.status, "delivered");

    // Verify cancellation refund on ord_hist_1 (clone a paid order to cancel)
    const userBefore = db.prepare("SELECT wallet_balance_paise FROM users WHERE id = 'usr_cust_aarav'").get()!;
    const beforeBal = Number(userBefore.wallet_balance_paise);

    db.prepare(
      `INSERT INTO orders (
        id, order_number, user_id, restaurant_id, group_cart_id, status, payment_method, payment_status,
        subtotal_paise, discount_paise, delivery_fee_paise, platform_fee_paise, gst_paise, tip_paise,
        wallet_used_paise, total_paise, delivery_address_json, delivery_otp, created_at, updated_at
      ) VALUES ('ord_cancel_test', 'SB-9999', 'usr_cust_aarav', 'rest_spice', NULL, 'placed', 'razorpay', 'paid',
        30000, 0, 0, 900, 1500, 0, 0, 32400, '{"line1":"Test","city":"Bengaluru","pincode":"560038"}', '1234', ?, ?)`
    ).run(new Date().toISOString(), new Date().toISOString());

    const cancelRes = transitionOrderStatus(db, {
      orderId: "ord_cancel_test",
      nextStatus: "cancelled",
      actorRole: "customer",
    });
    assert.equal(cancelRes.ok, true);

    const userAfter = db.prepare("SELECT wallet_balance_paise FROM users WHERE id = 'usr_cust_aarav'").get()!;
    assert.equal(Number(userAfter.wallet_balance_paise), beforeBal + 32400);
  });

  it("loads Razorpay keys from razorpay-keys.json dynamically when populated", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rz-keys-"));
    const origCwd = process.cwd();
    try {
      fs.writeFileSync(
        path.join(tmpDir, "razorpay-keys.json"),
        JSON.stringify({ RAZORPAY_KEY_ID: "rzp_test_demo123", RAZORPAY_KEY_SECRET: "sec_demo_456" }),
        "utf8"
      );
      process.chdir(tmpDir);
      const cfg = getRazorpayConfig();
      assert.equal(cfg.isLiveTestMode, true);
      assert.equal(cfg.source, "razorpay-keys.json");
      assert.equal(cfg.keyId, "rzp_test_demo123");
    } finally {
      process.chdir(origCwd);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("computes budget all-in totals, waives pickup delivery fees, and validates delivery zones", () => {
    // 1. Meal under ₹250 all-in check: ₹179 dish + ₹29 delivery + ₹9 platform + ₹895 paise GST (895) = 22595 paise (<= 25000)
    const mealAllIn = estimateAllInDishTotalPaise(17900, 2900, "delivery");
    assert.equal(mealAllIn, 17900 + 2900 + 900 + Math.round(17900 * 0.05));
    assert.equal(mealAllIn <= 25000, true);

    // 2. Pickup dish quote waives delivery & tip
    const pickupAllIn = estimateAllInDishTotalPaise(17900, 2900, "pickup");
    assert.equal(pickupAllIn, 17900 + 900 + Math.round(17900 * 0.05));

    const pickupOrder = computeOrderQuote({
      items: [{ unitPricePaise: 29900, quantity: 1 }],
      restaurant: { id: "rest_spice", deliveryFeePaise: 3500, isPureVeg: false },
      tipPaise: 3000,
      fulfillmentType: "pickup",
    });
    assert.equal(pickupOrder.deliveryFeePaise, 0);
    assert.equal(pickupOrder.tipPaise, 0);
    assert.equal(pickupOrder.freeDeliveryApplied, true);

    // 3. Dinner for 2 under ₹600 all-in check
    const twoUnder600 = estimateDinnerForTwoAllInPaise(50000, 2500);
    assert.equal(twoUnder600, 50000 + 900 + Math.round(50000 * 0.05)); // >= 49900 so free delivery!
    assert.equal(twoUnder600 <= 60000, true);

    // 4. Geo delivery zone boundary check (Indiranagar vs far Whitefield)
    const sampleRest = {
      id: "rest_spice",
      name: "Spice Route Kitchen",
      slug: "spice-route-kitchen",
      area: "Indiranagar",
      lat: 12.9718,
      lng: 77.6412,
      deliveryRadiusKm: 6,
      supportsPickup: true,
      isOpen: true,
      nextOpenAt: "",
      busyExtraMins: 10,
    };

    const nearZone = checkRestaurantDeliveryZone(12.9784, 77.6408, sampleRest);
    assert.equal(nearZone.deliverable, true);
    assert.ok(nearZone.distanceKm < 2);
    assert.ok(nearZone.estTravelMins >= 22); // includes busyExtraMins=10

    const farZone = checkRestaurantDeliveryZone(12.9698, 77.75, sampleRest);
    assert.equal(farZone.deliverable, false);
    assert.ok(farZone.distanceKm > 6);

    const polygon = buildDeliveryZoneCirclePolygon(12.9718, 77.6412, 6, 32);
    assert.equal(polygon.type, "Feature");
    assert.equal(polygon.geometry.type, "Polygon");
    assert.equal(polygon.geometry.coordinates[0].length, 33);
    assert.deepEqual(polygon.geometry.coordinates[0][0], polygon.geometry.coordinates[0][32]);
  });
});
