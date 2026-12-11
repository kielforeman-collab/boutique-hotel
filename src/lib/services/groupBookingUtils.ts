import crypto from "node:crypto";

export { allocateGroupPaymentCents } from "./paymentUtils.ts";
export type { GroupAllocationInput, GroupAllocationResult } from "./paymentUtils.ts";
export const MAX_GROUP_SUITES = 4;

const GROUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generates an unambiguous group reservation code: GRP-PS-XXXXXX.
 */
export function generateGroupCode(): string {
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += GROUP_CODE_ALPHABET[bytes[i] % GROUP_CODE_ALPHABET.length];
  }
  return `GRP-PS-${suffix}`;
}


/**
 * Validates and deduplicates room IDs for a group reservation (2..MAX_GROUP_SUITES).
 */
export function validateGroupRoomIds(
  roomIds: string[],
  options?: { minSuites?: number; maxSuites?: number }
): { ok: true; roomIds: string[] } | { ok: false; error: string } {
  const minSuites = options?.minSuites ?? 2;
  const maxSuites = options?.maxSuites ?? MAX_GROUP_SUITES;
  const unique = Array.from(
    new Set(roomIds.map((id) => String(id || "").trim()).filter(Boolean))
  );

  if (unique.length < minSuites) {
    return {
      ok: false,
      error: `Please select at least ${minSuites} distinct suites for a group reservation.`,
    };
  }
  if (unique.length > maxSuites) {
    return {
      ok: false,
      error: `Online group checkout supports up to ${maxSuites} suites per transaction. For larger parties, please contact our concierge desk.`,
    };
  }
  return { ok: true, roomIds: unique };
}
