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

/**
 * Audit #2 F6 (group parity low): group charge skipped the occupancy
 * validation single charge applies. The group request carries one party
 * size for the whole order (no per-suite split in the UI), so the party
 * must fit the suites' combined limits — the per-suite analogue of
 * validateSuiteOccupancy summed across the group.
 */
export function validateGroupOccupancy(params: {
  adults: number;
  children: number;
  suites: Array<{ maxAdults: number; maxChildren: number; capacity: number }>;
}): { ok: true } | { ok: false; error: string } {
  let maxAdults = 0;
  let maxChildren = 0;
  let capacity = 0;
  for (const suite of params.suites) {
    const suiteMaxAdults = Math.max(1, Number(suite.maxAdults || 2));
    const suiteMaxChildren = Math.max(0, Number(suite.maxChildren || 0));
    maxAdults += suiteMaxAdults;
    maxChildren += suiteMaxChildren;
    capacity += Math.max(
      suiteMaxAdults,
      Number(suite.capacity || suiteMaxAdults + suiteMaxChildren)
    );
  }

  if (params.adults > maxAdults) {
    return {
      ok: false,
      error: `The selected suites accommodate up to ${maxAdults} adult${maxAdults === 1 ? "" : "s"} in total.`,
    };
  }
  if (params.children > maxChildren) {
    return {
      ok: false,
      error:
        maxChildren === 0
          ? "The selected suites are configured for adult guests only."
          : `The selected suites accommodate up to ${maxChildren} child${maxChildren === 1 ? "" : "ren"} in total.`,
    };
  }
  if (params.adults + params.children > capacity) {
    return {
      ok: false,
      error: `The selected suites have a maximum total occupancy of ${capacity} guests.`,
    };
  }
  return { ok: true };
}
