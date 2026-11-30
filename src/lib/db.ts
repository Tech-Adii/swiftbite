import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { seedDatabaseIfEmpty } from "./seed";

export interface SqliteStatement {
  run: (...params: Array<string | number | null | Uint8Array>) => {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  };
  get: (...params: Array<string | number | null | Uint8Array>) => Record<string, unknown> | undefined;
  all: (...params: Array<string | number | null | Uint8Array>) => Array<Record<string, unknown>>;
}

export interface SqliteDb {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close: () => void;
}

const globalForDb = globalThis as unknown as {
  __swiftbiteDb?: SqliteDb;
  __swiftbiteDbPath?: string;
};

function getTargetDbPath(): string {
  if (process.env.SWIFTBITE_DB_PATH && process.env.SWIFTBITE_DB_PATH.trim().length > 0) {
    return path.resolve(process.env.SWIFTBITE_DB_PATH.trim());
  }
  if (process.env.VERCEL || process.env.NOW_REGION) {
    return path.join(os.tmpdir(), "swiftbite.db");
  }
  return path.join(process.cwd(), "data", "swiftbite.db");
}

function initSchema(db: SqliteDb) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('customer', 'restaurant_owner', 'admin')),
      wallet_balance_paise INTEGER NOT NULL DEFAULT 0,
      loyalty_points INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      line1 TEXT NOT NULL,
      line2 TEXT NOT NULL DEFAULT '',
      landmark TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL,
      pincode TEXT NOT NULL,
      lat REAL NOT NULL DEFAULT 12.9716,
      lng REAL NOT NULL DEFAULT 77.5946,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id),
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      cuisines_json TEXT NOT NULL,
      cover_image TEXT NOT NULL,
      area TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      rating REAL NOT NULL DEFAULT 4.5,
      review_count INTEGER NOT NULL DEFAULT 0,
      avg_delivery_mins INTEGER NOT NULL DEFAULT 28,
      delivery_fee_paise INTEGER NOT NULL DEFAULT 3500,
      min_order_paise INTEGER NOT NULL DEFAULT 14900,
      cost_for_two_paise INTEGER NOT NULL DEFAULT 60000,
      is_pure_veg INTEGER NOT NULL DEFAULT 0,
      is_open INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'suspended')),
      commission_bps INTEGER NOT NULL DEFAULT 1800,
      offer_banner TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_categories (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price_paise INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      dietary_tag TEXT NOT NULL CHECK (dietary_tag IN ('veg', 'non_veg', 'vegan', 'egg')),
      spice_level INTEGER NOT NULL DEFAULT 1,
      is_bestseller INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      prep_mins INTEGER NOT NULL DEFAULT 15,
      calories INTEGER NOT NULL DEFAULT 420,
      modifier_groups_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, restaurant_id)
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat')),
      discount_value INTEGER NOT NULL,
      max_discount_paise INTEGER NOT NULL DEFAULT 0,
      min_order_paise INTEGER NOT NULL DEFAULT 0,
      restaurant_id TEXT REFERENCES restaurants(id) ON DELETE SET NULL,
      pure_veg_only INTEGER NOT NULL DEFAULT 0,
      usage_limit INTEGER NOT NULL DEFAULT 1000,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS group_carts (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      host_user_id TEXT NOT NULL REFERENCES users(id),
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'locked', 'checked_out')),
      split_mode TEXT NOT NULL DEFAULT 'itemized' CHECK (split_mode IN ('host_pays', 'equal_split', 'itemized')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS group_cart_items (
      id TEXT PRIMARY KEY,
      group_cart_id TEXT NOT NULL REFERENCES group_carts(id) ON DELETE CASCADE,
      participant_name TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      selected_modifiers_json TEXT NOT NULL DEFAULT '[]',
      unit_price_paise INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id),
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
      group_cart_id TEXT REFERENCES group_carts(id),
      status TEXT NOT NULL CHECK (
        status IN (
          'pending_payment', 'placed', 'accepted', 'preparing',
          'ready_for_pickup', 'out_for_delivery', 'delivered',
          'cancelled', 'rejected'
        )
      ),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('razorpay', 'wallet', 'cod')),
      payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      razorpay_signature TEXT,
      subtotal_paise INTEGER NOT NULL,
      discount_paise INTEGER NOT NULL DEFAULT 0,
      delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
      platform_fee_paise INTEGER NOT NULL DEFAULT 0,
      gst_paise INTEGER NOT NULL DEFAULT 0,
      tip_paise INTEGER NOT NULL DEFAULT 0,
      wallet_used_paise INTEGER NOT NULL DEFAULT 0,
      total_paise INTEGER NOT NULL,
      promo_code TEXT,
      delivery_address_json TEXT NOT NULL,
      delivery_instructions TEXT NOT NULL DEFAULT '',
      scheduled_for TEXT,
      delivery_otp TEXT NOT NULL,
      rider_name TEXT,
      rider_phone TEXT,
      rider_vehicle TEXT,
      rider_lat REAL,
      rider_lng REAL,
      estimated_delivery_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      dietary_tag TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_paise INTEGER NOT NULL,
      selected_modifiers_json TEXT NOT NULL DEFAULT '[]',
      total_paise INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS order_events (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_messages (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('customer', 'rider', 'restaurant', 'system')),
      sender_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      food_rating INTEGER NOT NULL CHECK (food_rating BETWEEN 1 AND 5),
      delivery_rating INTEGER NOT NULL CHECK (delivery_rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('credit', 'debit', 'cashback', 'refund')),
      amount_paise INTEGER NOT NULL,
      description TEXT NOT NULL,
      reference_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_restaurants_status ON restaurants(status, is_open);
    CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON menu_items(restaurant_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_restaurant ON orders(restaurant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_order_messages_order ON order_messages(order_id, created_at ASC);
  `);
}

export function getDb(): SqliteDb {
  const targetPath = getTargetDbPath();
  if (globalForDb.__swiftbiteDb && globalForDb.__swiftbiteDbPath === targetPath) {
    return globalForDb.__swiftbiteDb;
  }

  if (globalForDb.__swiftbiteDb) {
    try {
      globalForDb.__swiftbiteDb.close();
    } catch {
      // ignore close error on path swap
    }
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const sqliteModule = (
    process as unknown as {
      getBuiltinModule: (id: string) => { DatabaseSync: new (filename: string) => SqliteDb };
    }
  ).getBuiltinModule("node:sqlite");
  const { DatabaseSync } = sqliteModule;

  const db = new DatabaseSync(targetPath);
  initSchema(db);
  seedDatabaseIfEmpty(db);

  globalForDb.__swiftbiteDb = db;
  globalForDb.__swiftbiteDbPath = targetPath;
  return db;
}

export function runInTransaction<T>(db: SqliteDb, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}
