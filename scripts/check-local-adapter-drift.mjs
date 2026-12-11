#!/usr/bin/env node
/**
 * Local Dev Mode adapter drift guard.
 *
 * src/lib/localSupabaseAdapter.ts hand-mirrors the Supabase schema so the
 * app runs locally with zero env vars. Every migration that adds a table
 * or RPC must update the adapter in the same commit, or local dev breaks
 * silently. This script fails CI when they diverge:
 *
 *   1. Migration tables (CREATE TABLE public.*) == LocalDbSchema keys.
 *   2. Every table is seeded in createInitialDb() and backfilled in readDb().
 *   3. Every .rpc("...") call in src/ is either emulated by the adapter or
 *      listed in RPC_FALLBACKS below with a call-site fallback.
 *
 * Usage: node scripts/check-local-adapter-drift.mjs [repo-root]
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? process.cwd());
const adapterPath = path.join(root, "src/lib/localSupabaseAdapter.ts");
const migrationsDir = path.join(root, "supabase/migrations");
const srcDir = path.join(root, "src");

// RPCs intentionally not emulated: the call site detects the failure and
// falls back to plain table operations in Local Dev Mode.
const RPC_FALLBACKS = new Map([
  [
    "increment_promo_code_usage",
    "revenueService falls back to read-modify-write on promo_codes",
  ],
  [
    "redeem_gift_voucher",
    "voucherService skips the RPC entirely in Local Dev Mode; production fails closed (audit #2 B5)",
  ],
  [
    "restore_gift_voucher_for_booking",
    "voucherService local-dev fallback mirrors RPC void-skip; production fails closed (audit #2 B5/B7)",
  ],
  [
    "create_group_booking_holds",
    "group charge route skips the RPC in Local Dev Mode and writes holds via the adapter",
  ],
]);

const problems = [];

function readFile(p) {
  return fs.readFileSync(p, "utf8");
}

function walk(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

// --- 1. Migration tables vs LocalDbSchema keys -----------------------------
const migrationTables = new Set();
for (const file of walk(migrationsDir, [".sql"])) {
  const sql = readFile(file);
  for (const m of sql.matchAll(
    /create table (?:if not exists )?public\.([a-z_][a-z0-9_]*)/gi
  )) {
    migrationTables.add(m[1]);
  }
  for (const m of sql.matchAll(/drop table (?:if exists )?public\.([a-z_][a-z0-9_]*)/gi)) {
    migrationTables.delete(m[1]);
  }
}

const adapter = readFile(adapterPath);
const schemaBlock = adapter.match(/interface LocalDbSchema \{([\s\S]*?)\n\}/);
if (!schemaBlock) {
  console.error("Could not find LocalDbSchema in localSupabaseAdapter.ts");
  process.exit(1);
}
const adapterTables = new Set(
  [...schemaBlock[1].matchAll(/^\s+([a-z_][a-z0-9_]*):/gm)].map((m) => m[1])
);

for (const t of migrationTables) {
  if (!adapterTables.has(t)) {
    problems.push(
      `Table "${t}" exists in migrations but not in LocalDbSchema — add it to the adapter (schema, createInitialDb seed, readDb backfill).`
    );
  }
}
for (const t of adapterTables) {
  if (!migrationTables.has(t)) {
    problems.push(
      `Table "${t}" exists in LocalDbSchema but no migration creates it — remove it from the adapter or add the migration.`
    );
  }
}

// --- 2. Seed + backfill coverage -------------------------------------------
function sliceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + 1);
  return start === -1 || end === -1 ? "" : source.slice(start, end);
}
const seedBody = sliceBetween(adapter, "function createInitialDb", "function ensureDirs");
const readDbBody = sliceBetween(adapter, "function readDb", "function writeDb");
for (const t of adapterTables) {
  if (!new RegExp(`(^|\\s)${t}:`).test(seedBody)) {
    problems.push(`Table "${t}" is not seeded in createInitialDb().`);
  }
  if (!readDbBody.includes(t)) {
    problems.push(`Table "${t}" is not backfilled in readDb().`);
  }
}

// --- 3. RPC coverage ---------------------------------------------------------
const emulatedRpcs = new Set(
  [...adapter.matchAll(/fnName === "([a-z_][a-z0-9_]*)"/g)].map((m) => m[1])
);
const calledRpcs = new Set();
for (const file of walk(srcDir, [".ts", ".tsx"])) {
  if (file === adapterPath) continue;
  for (const m of readFile(file).matchAll(/\.rpc\(\s*"([a-z_][a-z0-9_]*)"/g)) {
    calledRpcs.add(m[1]);
  }
}
for (const rpc of calledRpcs) {
  if (!emulatedRpcs.has(rpc) && !RPC_FALLBACKS.has(rpc)) {
    problems.push(
      `RPC "${rpc}" is called in src/ but neither emulated in the adapter nor listed in RPC_FALLBACKS in this script — emulate it or add a call-site fallback and record it here.`
    );
  }
}
for (const rpc of RPC_FALLBACKS.keys()) {
  if (emulatedRpcs.has(rpc)) {
    problems.push(
      `RPC "${rpc}" is now emulated in the adapter — remove it from RPC_FALLBACKS in this script.`
    );
  }
  if (!calledRpcs.has(rpc)) {
    problems.push(
      `RPC "${rpc}" is listed in RPC_FALLBACKS but no longer called in src/ — remove the stale entry.`
    );
  }
}

// --- Report ------------------------------------------------------------------
if (problems.length > 0) {
  console.error("Local adapter drift detected:\n");
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    "\nSee the header contract in src/lib/localSupabaseAdapter.ts."
  );
  process.exit(1);
}
console.log(
  `Local adapter in sync: ${adapterTables.size} tables, ${emulatedRpcs.size} emulated RPCs, ${RPC_FALLBACKS.size} documented RPC fallbacks.`
);
