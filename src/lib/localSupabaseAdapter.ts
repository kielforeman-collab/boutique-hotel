import "server-only";

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_HOTEL_SETTINGS } from "@/lib/types/payments";
import { LOCAL_USERS } from "@/lib/localDevMode";

interface LocalDbSchema {
  profiles: Array<Record<string, unknown>>;
  rooms: Array<Record<string, unknown>>;
  hotel_settings: Array<Record<string, unknown>>;
  bookings: Array<Record<string, unknown>>;
  booking_payments: Array<Record<string, unknown>>;
  booking_refunds: Array<Record<string, unknown>>;
  square_webhook_events: Array<Record<string, unknown>>;
}

type TableName = keyof LocalDbSchema;

const DATA_DIR = path.join(process.cwd(), ".local-data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const VAULT_FILE = path.join(DATA_DIR, "vault.json");
const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");

function createInitialDb(): LocalDbSchema {
  const now = new Date().toISOString();
  return {
    profiles: [
      {
        id: LOCAL_USERS.admin.id,
        role: "admin",
        full_name: LOCAL_USERS.admin.user_metadata.full_name,
        avatar_url: null,
        created_at: now,
      },
      {
        id: LOCAL_USERS.guest.id,
        role: "user",
        full_name: LOCAL_USERS.guest.user_metadata.full_name,
        avatar_url: null,
        created_at: now,
      },
    ],
    rooms: [
      {
        id: "11111111-1111-4111-8111-111111111101",
        name: "The Laurentian Penthouse",
        description:
          "Expansive top-floor sanctuary with panoramic city views, private terrace, heated marble floors, and dedicated concierge service.",
        price_per_night: 540,
        category: "Luxury",
        capacity: 4,
        image_url:
          "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1400&q=80",
        is_featured: true,
        created_at: now,
      },
      {
        id: "11111111-1111-4111-8111-111111111102",
        name: "Harbour View King Suite",
        description:
          "Sunlit corner suite featuring a bespoke king bed, deep soaking tub, artisan espresso bar, and tranquil waterfront vistas.",
        price_per_night: 320,
        category: "Suite",
        capacity: 2,
        image_url:
          "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1400&q=80",
        is_featured: true,
        created_at: now,
      },
      {
        id: "11111111-1111-4111-8111-111111111103",
        name: "Heritage Garden Loft",
        description:
          "Warm architectural loft overlooking the private courtyard garden with custom oak millwork and spa-inspired rain shower.",
        price_per_night: 245,
        category: "Standard",
        capacity: 2,
        image_url:
          "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1400&q=80",
        is_featured: true,
        created_at: now,
      },
    ],
    hotel_settings: [
      {
        id: 1,
        ...DEFAULT_HOTEL_SETTINGS,
        updated_at: now,
        updated_by: LOCAL_USERS.admin.id,
      },
    ],
    bookings: [],
    booking_payments: [],
    booking_refunds: [],
    square_webhook_events: [],
  };
}

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function readDb(): LocalDbSchema {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDbSchema>;
    const defaults = createInitialDb();
    return {
      profiles: parsed.profiles ?? defaults.profiles,
      rooms: parsed.rooms ?? defaults.rooms,
      hotel_settings: parsed.hotel_settings ?? defaults.hotel_settings,
      bookings: parsed.bookings ?? [],
      booking_payments: parsed.booking_payments ?? [],
      booking_refunds: parsed.booking_refunds ?? [],
      square_webhook_events: parsed.square_webhook_events ?? [],
    };
  } catch {
    return createInitialDb();
  }
}

function writeDb(db: LocalDbSchema) {
  ensureDirs();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
}

function readVault(): Record<string, string> {
  ensureDirs();
  if (!fs.existsSync(VAULT_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(VAULT_FILE, "utf8")) as Record<
      string,
      string
    >;
  } catch {
    return {};
  }
}

function writeVault(vault: Record<string, string>) {
  ensureDirs();
  fs.writeFileSync(VAULT_FILE, JSON.stringify(vault, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
}

type FilterFn = (row: Record<string, unknown>) => boolean;

class LocalQueryBuilder {
  private table: TableName;
  private operation: "select" | "insert" | "update" | "upsert" | "delete" =
    "select";
  private selectSpec = "*";
  private selectOpts: { count?: string; head?: boolean } = {};
  private payload: unknown = null;
  private upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private filters: FilterFn[] = [];
  private orderCol: string | null = null;
  private orderAsc = true;
  private limitCount: number | null = null;
  private singleMode: "none" | "single" | "maybeSingle" = "none";

  constructor(table: TableName) {
    this.table = table;
  }

  select(columns = "*", opts: { count?: string; head?: boolean } = {}) {
    if (this.operation === "select") {
      this.selectSpec = columns;
      this.selectOpts = opts;
    } else {
      this.selectSpec = columns;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Array<Record<string, unknown>>) {
    this.operation = "insert";
    this.payload = Array.isArray(values) ? values : [values];
    return this;
  }

  update(values: Record<string, unknown>) {
    this.operation = "update";
    this.payload = values;
    return this;
  }

  upsert(
    values: Record<string, unknown> | Array<Record<string, unknown>>,
    opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}
  ) {
    this.operation = "upsert";
    this.payload = Array.isArray(values) ? values : [values];
    this.upsertOpts = opts;
    return this;
  }

  delete() {
    this.operation = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push((row) => row[col] === val);
    return this;
  }

  in(col: string, vals: unknown[]) {
    this.filters.push((row) => vals.includes(row[col]));
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push((row) => String(row[col] ?? "") >= String(val ?? ""));
    return this;
  }

  lt(col: string, val: unknown) {
    this.filters.push((row) => String(row[col] ?? "") < String(val ?? ""));
    return this;
  }

  not(col: string, op: string, val: unknown) {
    if (op === "is" && val === null) {
      this.filters.push(
        (row) => row[col] !== null && row[col] !== undefined && row[col] !== ""
      );
    } else if (op === "eq") {
      this.filters.push((row) => row[col] !== val);
    }
    return this;
  }

  order(col: string, opts: { ascending?: boolean } = {}) {
    this.orderCol = col;
    this.orderAsc = opts.ascending ?? true;
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  single() {
    this.singleMode = "single";
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybeSingle";
    return this;
  }

  private hydrateRelations(
    rows: Array<Record<string, unknown>>,
    db: LocalDbSchema
  ): Array<Record<string, unknown>> {
    if (this.table !== "bookings") return rows.map((r) => ({ ...r }));

    const includeRooms = /\brooms\s*\(/.test(this.selectSpec);
    const includePayments = /\bbooking_payments\s*\(/.test(this.selectSpec);
    const includeRefunds = /\bbooking_refunds\s*\(/.test(this.selectSpec);

    return rows.map((row) => {
      const copy: Record<string, unknown> = { ...row };
      if (includeRooms) {
        copy.rooms =
          db.rooms.find((r) => r.id === row.room_id) ?? null;
      }
      if (includePayments) {
        copy.booking_payments = db.booking_payments.filter(
          (p) => p.booking_id === row.id
        );
      }
      if (includeRefunds) {
        copy.booking_refunds = db.booking_refunds.filter(
          (r) => r.booking_id === row.id
        );
      }
      return copy;
    });
  }

  private applyFiltersAndOrder(rows: Array<Record<string, unknown>>) {
    let result = rows.filter((row) => this.filters.every((fn) => fn(row)));
    if (this.orderCol) {
      const col = this.orderCol;
      const asc = this.orderAsc;
      result = [...result].sort((a, b) => {
        const av = String(a[col] ?? "");
        const bv = String(b[col] ?? "");
        return asc ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }
    if (this.limitCount !== null) {
      result = result.slice(0, this.limitCount);
    }
    return result;
  }

  private formatReturn(
    rows: Array<Record<string, unknown>>,
    totalCount?: number
  ) {
    if (this.selectOpts.head) {
      return { data: null, error: null, count: totalCount ?? rows.length };
    }
    if (this.singleMode === "single") {
      if (rows.length === 0) {
        return {
          data: null,
          error: { message: "No rows found", code: "PGRST116" },
        };
      }
      return { data: rows[0], error: null };
    }
    if (this.singleMode === "maybeSingle") {
      return { data: rows[0] ?? null, error: null };
    }
    return { data: rows, error: null, count: totalCount ?? rows.length };
  }

  private execute() {
    const db = readDb();
    const list = db[this.table];

    if (this.operation === "select") {
      const matched = this.applyFiltersAndOrder(list);
      const hydrated = this.hydrateRelations(matched, db);
      return this.formatReturn(hydrated, matched.length);
    }

    if (this.operation === "insert") {
      const incoming = this.payload as Array<Record<string, unknown>>;
      const inserted: Array<Record<string, unknown>> = [];

      for (const item of incoming) {
        const now = new Date().toISOString();
        const record: Record<string, unknown> = {
          id:
            this.table === "square_webhook_events"
              ? undefined
              : item.id ?? crypto.randomUUID(),
          created_at: item.created_at ?? now,
          updated_at: item.updated_at ?? now,
          ...item,
        };
        if (record.id === undefined) delete record.id;

        // Enforce Postgres btree_gist overlap constraint on bookings
        if (
          this.table === "bookings" &&
          (record.status === "confirmed" ||
            record.status === "pending_payment")
        ) {
          const checkIn = String(record.check_in).slice(0, 10);
          const checkOut = String(record.check_out).slice(0, 10);
          const overlap = list.some((b) => {
            if (b.room_id !== record.room_id) return false;
            if (b.status !== "confirmed" && b.status !== "pending_payment")
              return false;
            const bIn = String(b.check_in).slice(0, 10);
            const bOut = String(b.check_out).slice(0, 10);
            return checkIn < bOut && checkOut > bIn;
          });
          if (overlap) {
            return {
              data: null,
              error: {
                code: "23P01",
                message: "bookings_no_room_overlap exclusion violation",
              },
            };
          }
        }

        // Enforce idempotency_key uniqueness on payments/refunds
        if (
          (this.table === "booking_payments" ||
            this.table === "booking_refunds") &&
          record.idempotency_key
        ) {
          const dup = list.some(
            (r) => r.idempotency_key === record.idempotency_key
          );
          if (dup) {
            return {
              data: null,
              error: { code: "23505", message: "Duplicate idempotency_key" },
            };
          }
        }

        list.push(record);
        inserted.push(record);
      }

      writeDb(db);
      return this.formatReturn(this.hydrateRelations(inserted, db));
    }

    if (this.operation === "upsert") {
      const incoming = this.payload as Array<Record<string, unknown>>;
      const conflictCol =
        this.upsertOpts.onConflict ||
        (this.table === "square_webhook_events" ? "event_id" : "id");
      const affected: Array<Record<string, unknown>> = [];

      for (const item of incoming) {
        const idx = list.findIndex(
          (r) =>
            item[conflictCol] !== undefined &&
            r[conflictCol] === item[conflictCol]
        );
        if (idx >= 0) {
          if (this.upsertOpts.ignoreDuplicates) {
            continue;
          }
          list[idx] = { ...list[idx], ...item };
          affected.push(list[idx]);
        } else {
          const now = new Date().toISOString();
          const record: Record<string, unknown> = {
            created_at: now,
            ...item,
          };
          list.push(record);
          affected.push(record);
        }
      }

      writeDb(db);
      return this.formatReturn(this.hydrateRelations(affected, db));
    }

    if (this.operation === "update") {
      const patch = this.payload as Record<string, unknown>;
      const updated: Array<Record<string, unknown>> = [];
      for (let i = 0; i < list.length; i++) {
        if (this.filters.every((fn) => fn(list[i]))) {
          // Filter out undefined values to mimic SQL patch semantics
          const cleanPatch: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(patch)) {
            if (v !== undefined) cleanPatch[k] = v;
          }
          list[i] = { ...list[i], ...cleanPatch };
          updated.push(list[i]);
        }
      }
      writeDb(db);
      return this.formatReturn(this.hydrateRelations(updated, db));
    }

    if (this.operation === "delete") {
      const remaining: Array<Record<string, unknown>> = [];
      const removed: Array<Record<string, unknown>> = [];
      for (const row of list) {
        if (this.filters.every((fn) => fn(row))) {
          removed.push(row);
        } else {
          remaining.push(row);
        }
      }
      db[this.table] = remaining;
      writeDb(db);
      return this.formatReturn(removed);
    }

    return { data: null, error: null };
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?:
      | ((value: ReturnType<LocalQueryBuilder["execute"]>) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

export function createLocalSupabaseAdapter(options?: {
  sessionRole?: "admin" | "guest" | null;
  onSignOut?: () => void;
}): SupabaseClient {
  const sessionRole = options?.sessionRole ?? null;
  const activeUser =
    sessionRole === "admin"
      ? LOCAL_USERS.admin
      : sessionRole === "guest"
        ? LOCAL_USERS.guest
        : null;

  const adapter = {
    from(table: string) {
      return new LocalQueryBuilder(table as TableName);
    },
    async rpc(fnName: string, args: Record<string, unknown> = {}) {
      if (fnName === "read_hotel_secret") {
        const vault = readVault();
        const key = String(args.p_name ?? "");
        return { data: vault[key] ?? null, error: null };
      }
      if (fnName === "upsert_hotel_secret") {
        const vault = readVault();
        const key = String(args.p_name ?? "");
        const secret = String(args.p_secret ?? "");
        vault[key] = secret;
        writeVault(vault);
        return { data: crypto.randomUUID(), error: null };
      }
      if (fnName === "expire_stale_booking_holds") {
        const db = readDb();
        const nowIso = new Date().toISOString();
        let affected = 0;
        for (const b of db.bookings) {
          if (
            b.status === "pending_payment" &&
            b.expires_at &&
            String(b.expires_at) < nowIso
          ) {
            b.status = "expired";
            if (b.payment_status === "pending") b.payment_status = "failed";
            b.updated_at = nowIso;
            affected++;
          }
        }
        if (affected > 0) writeDb(db);
        return { data: affected, error: null };
      }
      return { data: null, error: { message: `Unknown local RPC: ${fnName}` } };
    },
    storage: {
      from(_bucket: string) {
        void _bucket;
        return {
          async upload(filePath: string, data: ArrayBuffer | Buffer) {
            try {
              if (!fs.existsSync(UPLOADS_DIR)) {
                fs.mkdirSync(UPLOADS_DIR, { recursive: true });
              }
              const filename = path.basename(filePath);
              const dest = path.join(UPLOADS_DIR, filename);
              const buf =
                data instanceof ArrayBuffer
                  ? Buffer.from(data)
                  : Buffer.from(data);
              fs.writeFileSync(dest, buf);
              return { data: { path: filePath }, error: null };
            } catch (err) {
              return {
                data: null,
                error: {
                  message:
                    err instanceof Error ? err.message : "Local upload failed",
                },
              };
            }
          },
          getPublicUrl(filePath: string) {
            const filename = path.basename(filePath);
            return { data: { publicUrl: `/uploads/${filename}` } };
          },
        };
      },
    },
    auth: {
      async getUser() {
        return { data: { user: activeUser }, error: null };
      },
      async signOut() {
        options?.onSignOut?.();
        return { error: null };
      },
      admin: {
        async listUsers() {
          return {
            data: { users: [LOCAL_USERS.admin, LOCAL_USERS.guest] },
            error: null,
          };
        },
      },
    },
  };

  return adapter as unknown as SupabaseClient;
}
